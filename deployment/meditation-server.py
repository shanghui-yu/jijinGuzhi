#!/usr/bin/env python3
"""Anonymous real-time presence & daily completion counter for 回撤静坐室."""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import signal
import sys
import tempfile
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

BJ_TZ = timezone(timedelta(hours=8))
SID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
ROOM_RE = re.compile(r"^\d{6}$")
MAX_BODY_BYTES = 2048
SESSION_TTL_SECONDS = 75.0
MAX_ACTIVE_SESSIONS = 2000
MAX_VISIBLE_SITTERS = 36
COMPLETE_COOLDOWN_SECONDS = 50.0
ALLOWED_EVENTS = (
    "fund_search",
    "holding_add",
    "penetration_run",
    "reconcile_view",
    "push_subscribe",
    "share_click",
)
EVENT_PAGE_RE = re.compile(r"^/[A-Za-z0-9_./-]{0,79}$")
ISO_TS_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$")


def beijing_iso_str(ts: float | None = None) -> str:
    dt = datetime.fromtimestamp(ts if ts is not None else time.time(), tz=BJ_TZ)
    return dt.isoformat(timespec="seconds")


def sanitize_event_page(raw: object) -> str:
    s = str(raw or "").strip()
    if not s:
        return "/zh/"
    parsed = urlparse(s)
    path = parsed.path or "/zh/"
    if not path.startswith("/"):
        path = "/" + path
    path = re.sub(r"/{2,}", "/", path)[:80]
    return path if EVENT_PAGE_RE.fullmatch(path) else "/zh/"


def sanitize_event_code(raw: object) -> str:
    s = str(raw or "").strip()
    return s if ROOM_RE.fullmatch(s) else ""


def beijing_date_str(ts: float | None = None) -> str:
    dt = datetime.fromtimestamp(ts if ts is not None else time.time(), tz=BJ_TZ)
    return dt.strftime("%Y-%m-%d")


def sanitize_sid(raw: object) -> str | None:
    s = str(raw or "").strip()
    return s if SID_RE.fullmatch(s) else None


def sanitize_room(raw: object) -> str:
    s = str(raw or "").strip()
    return s if ROOM_RE.fullmatch(s) else "all"


def sanitize_alias(raw: object) -> str:
    s = re.sub(r"[\x00-\x1f\x7f<>&\"']", "", str(raw or ""))
    s = re.sub(r"\s+", " ", s).strip()
    if not s:
        return "静坐行者"
    return s[:14]


def sanitize_avatar(raw: object) -> int:
    try:
        v = int(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0
    return max(0, min(11, v))


def sanitize_pct(raw: object) -> float | None:
    if raw is None or raw == "":
        return None
    try:
        v = float(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    if not math.isfinite(v):
        return None
    return round(max(-30.0, min(30.0, v)), 2)


def atomic_write_json(path: str, data: dict) -> None:
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".med-", suffix=".tmp", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
            fh.write("\n")
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, path)
    finally:
        if os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


class MeditationStore:
    def __init__(self, stats_file: str | None = None, now_fn=time.time) -> None:
        self.stats_file = stats_file
        self.now_fn = now_fn
        self._lock = threading.Lock()
        self.sessions: dict[str, dict] = {}
        self.last_completed: dict[tuple[str, str], float] = {}
        self.stats = {
            "date": beijing_date_str(self.now_fn()),
            "todayCompleted": 0,
            "totalCompleted": 0,
            "roomCompleted": {},
        }
        self._load_stats()

    def _load_stats(self) -> None:
        if not self.stats_file or not os.path.exists(self.stats_file):
            return
        try:
            with open(self.stats_file, encoding="utf-8") as fh:
                loaded = json.load(fh)
            if isinstance(loaded, dict):
                self.stats["totalCompleted"] = max(0, int(loaded.get("totalCompleted") or 0))
                if loaded.get("date") == beijing_date_str(self.now_fn()):
                    self.stats["date"] = loaded["date"]
                    self.stats["todayCompleted"] = max(0, int(loaded.get("todayCompleted") or 0))
                    rc = loaded.get("roomCompleted")
                    if isinstance(rc, dict):
                        self.stats["roomCompleted"] = {
                            str(k): max(0, int(v)) for k, v in rc.items() if k
                        }
        except Exception:
            pass

    def _save_stats(self) -> None:
        if not self.stats_file:
            return
        try:
            atomic_write_json(self.stats_file, self.stats)
        except Exception:
            pass

    def _rollover_date_locked(self, now: float) -> None:
        today = beijing_date_str(now)
        if self.stats["date"] != today:
            self.stats["date"] = today
            self.stats["todayCompleted"] = 0
            self.stats["roomCompleted"] = {}
            self._save_stats()

    def _prune_locked(self, now: float) -> None:
        expired = [k for k, v in self.sessions.items() if now - v["lastSeen"] > SESSION_TTL_SECONDS]
        for k in expired:
            del self.sessions[k]
        if len(self.sessions) > MAX_ACTIVE_SESSIONS:
            by_age = sorted(self.sessions.items(), key=lambda kv: kv[1]["lastSeen"])
            for k, _ in by_age[: len(self.sessions) - MAX_ACTIVE_SESSIONS]:
                del self.sessions[k]
        stale_cd = [k for k, ts in self.last_completed.items() if now - ts > COMPLETE_COOLDOWN_SECONDS * 2]
        for k in stale_cd:
            del self.last_completed[k]

    def _snapshot_locked(self, room: str, now: float, self_sid: str | None = None) -> dict:
        room_list = [
            (sid, s) for sid, s in self.sessions.items() if room == "all" or s["room"] == room
        ]
        room_list.sort(key=lambda item: item[1]["joinedAt"])
        sitters = []
        self_included = False
        for sid, s in room_list[:MAX_VISIBLE_SITTERS]:
            is_self = bool(self_sid and sid == self_sid)
            if is_self:
                self_included = True
            sitters.append({
                "alias": s["alias"],
                "avatar": s["avatar"],
                "pct": s["pct"],
                "sinceSec": max(0, int(now - s["joinedAt"])),
                "isSelf": is_self,
            })
        if self_sid and not self_included and self_sid in self.sessions:
            s = self.sessions[self_sid]
            if room == "all" or s["room"] == room:
                entry = {
                    "alias": s["alias"],
                    "avatar": s["avatar"],
                    "pct": s["pct"],
                    "sinceSec": max(0, int(now - s["joinedAt"])),
                    "isSelf": True,
                }
                if len(sitters) >= MAX_VISIBLE_SITTERS:
                    sitters[-1] = entry
                else:
                    sitters.append(entry)

        return {
            "ok": True,
            "date": self.stats["date"],
            "room": room,
            "roomLiveCount": len(room_list),
            "totalLiveCount": len(self.sessions),
            "todayCompleted": self.stats["todayCompleted"],
            "totalCompleted": self.stats["totalCompleted"],
            "roomCompleted": int(self.stats["roomCompleted"].get(room, 0)),
            "sitters": sitters,
        }

    def status(self, room: str = "all") -> dict:
        clean_room = sanitize_room(room)
        with self._lock:
            now = self.now_fn()
            self._rollover_date_locked(now)
            self._prune_locked(now)
            return self._snapshot_locked(clean_room, now, None)

    def heartbeat(self, payload: dict) -> tuple[int, dict]:
        sid = sanitize_sid(payload.get("sid"))
        if not sid:
            return 400, {"ok": False, "error": "invalid sid"}
        room = sanitize_room(payload.get("room"))
        alias = sanitize_alias(payload.get("alias"))
        avatar = sanitize_avatar(payload.get("avatar"))
        pct = sanitize_pct(payload.get("pct"))
        with self._lock:
            now = self.now_fn()
            self._rollover_date_locked(now)
            self._prune_locked(now)
            prev = self.sessions.get(sid)
            joined_at = prev["joinedAt"] if prev and prev["room"] == room else now
            self.sessions[sid] = {
                "room": room,
                "alias": alias,
                "avatar": avatar,
                "pct": pct,
                "joinedAt": joined_at,
                "lastSeen": now,
            }
            return 200, self._snapshot_locked(room, now, sid)

    def complete(self, payload: dict) -> tuple[int, dict]:
        sid = sanitize_sid(payload.get("sid"))
        if not sid:
            return 400, {"ok": False, "error": "invalid sid"}
        room = sanitize_room(payload.get("room"))
        with self._lock:
            now = self.now_fn()
            self._rollover_date_locked(now)
            self._prune_locked(now)
            cd_key = (sid, room)
            last_ts = self.last_completed.get(cd_key, -1e18)
            duplicate = (now - last_ts) < COMPLETE_COOLDOWN_SECONDS
            if not duplicate:
                self.last_completed[cd_key] = now
                self.stats["todayCompleted"] += 1
                self.stats["totalCompleted"] += 1
                self.stats["roomCompleted"][room] = int(self.stats["roomCompleted"].get(room, 0)) + 1
                self._save_stats()
            return 200, {
                "ok": True,
                "duplicate": duplicate,
                "date": self.stats["date"],
                "todayCompleted": self.stats["todayCompleted"],
                "totalCompleted": self.stats["totalCompleted"],
                "roomCompleted": int(self.stats["roomCompleted"].get(room, 0)),
            }

    def leave(self, payload: dict) -> tuple[int, dict]:
        sid = sanitize_sid(payload.get("sid"))
        if not sid:
            return 400, {"ok": False, "error": "invalid sid"}
        with self._lock:
            existed = self.sessions.pop(sid, None) is not None
            return 200, {"ok": True, "left": existed, "totalLiveCount": len(self.sessions)}


class EventStore:
    """Lightweight privacy-safe 6-event recorder & daily local aggregator.

    Strictly stores ONLY: {event, ts, page, code, isDemo}.
    Never records amounts, shares, costs, IP addresses, cookies, or User-Agent.
    """

    def __init__(self, events_dir: str | None = None, now_fn=time.time) -> None:
        self.events_dir = events_dir
        self.now_fn = now_fn
        self._lock = threading.Lock()
        self.daily: dict[str, dict] = {}
        self._load_summary()

    def _summary_path(self) -> str | None:
        if not self.events_dir:
            return None
        return os.path.join(self.events_dir, "daily-summary.json")

    def _jsonl_path(self, date_str: str) -> str | None:
        if not self.events_dir:
            return None
        return os.path.join(self.events_dir, f"events-{date_str}.jsonl")

    def _empty_day(self) -> dict:
        return {
            "total": 0,
            "demoCount": 0,
            "realCount": 0,
            "events": {ev: 0 for ev in ALLOWED_EVENTS},
            "topCodes": {},
        }

    def _load_summary(self) -> None:
        sp = self._summary_path()
        if not sp or not os.path.exists(sp):
            return
        try:
            with open(sp, encoding="utf-8") as fh:
                loaded = json.load(fh)
            by_date = loaded.get("byDate") if isinstance(loaded, dict) else None
            if isinstance(by_date, dict):
                for d_key, d_val in by_date.items():
                    if not isinstance(d_val, dict):
                        continue
                    bucket = self._empty_day()
                    bucket["total"] = max(0, int(d_val.get("total") or 0))
                    bucket["demoCount"] = max(0, int(d_val.get("demoCount") or 0))
                    bucket["realCount"] = max(0, int(d_val.get("realCount") or 0))
                    evs = d_val.get("events")
                    if isinstance(evs, dict):
                        for ev in ALLOWED_EVENTS:
                            bucket["events"][ev] = max(0, int(evs.get(ev) or 0))
                    tc = d_val.get("topCodes")
                    if isinstance(tc, dict):
                        bucket["topCodes"] = {
                            str(k): max(0, int(v)) for k, v in tc.items() if ROOM_RE.fullmatch(str(k))
                        }
                    self.daily[str(d_key)] = bucket
        except Exception:
            pass

    def _save_summary_locked(self) -> None:
        sp = self._summary_path()
        if not sp:
            return
        try:
            # Keep most recent 120 days in summary JSON
            trimmed_keys = sorted(self.daily.keys())[-120:]
            payload = {
                "updatedAt": beijing_iso_str(self.now_fn()),
                "allowedEvents": list(ALLOWED_EVENTS),
                "byDate": {k: self.daily[k] for k in trimmed_keys},
            }
            atomic_write_json(sp, payload)
        except Exception:
            pass

    def record(self, payload: dict) -> tuple[int, dict]:
        event_name = str(payload.get("event") or "").strip()
        if event_name not in ALLOWED_EVENTS:
            return 400, {"ok": False, "error": "invalid event"}
        now = self.now_fn()
        raw_ts = str(payload.get("ts") or "").strip()
        ts_str = raw_ts if ISO_TS_RE.fullmatch(raw_ts) else beijing_iso_str(now)
        date_str = beijing_date_str(now)
        page = sanitize_event_page(payload.get("page"))
        code = sanitize_event_code(payload.get("code"))
        is_demo = bool(payload.get("isDemo"))

        clean_record = {
            "event": event_name,
            "ts": ts_str,
            "page": page,
            "code": code,
            "isDemo": is_demo,
        }

        with self._lock:
            if self.events_dir:
                os.makedirs(self.events_dir, exist_ok=True)
                jp = self._jsonl_path(date_str)
                if jp:
                    line = json.dumps(clean_record, ensure_ascii=False, separators=(",", ":")) + "\n"
                    with open(jp, "a", encoding="utf-8") as fh:
                        fh.write(line)
            day_bucket = self.daily.setdefault(date_str, self._empty_day())
            day_bucket["total"] += 1
            if is_demo:
                day_bucket["demoCount"] += 1
            else:
                day_bucket["realCount"] += 1
            day_bucket["events"][event_name] = int(day_bucket["events"].get(event_name, 0)) + 1
            if code:
                day_bucket["topCodes"][code] = int(day_bucket["topCodes"].get(code, 0)) + 1
            self._save_summary_locked()

        return 200, {"ok": True, "record": clean_record}

    def summary(self, days: int = 7) -> dict:
        clean_days = max(1, min(90, int(days)))
        with self._lock:
            now = self.now_fn()
            dates = [
                beijing_date_str(now - i * 86400.0)
                for i in range(clean_days - 1, -1, -1)
            ]
            totals = {ev: 0 for ev in ALLOWED_EVENTS}
            grand_total = 0
            demo_total = 0
            real_total = 0
            rows = []
            for d in dates:
                b = self.daily.get(d) or self._empty_day()
                ev_map = {ev: int(b["events"].get(ev, 0)) for ev in ALLOWED_EVENTS}
                for ev, cnt in ev_map.items():
                    totals[ev] += cnt
                grand_total += int(b["total"])
                demo_total += int(b["demoCount"])
                real_total += int(b["realCount"])
                top_codes = sorted(b["topCodes"].items(), key=lambda kv: (-kv[1], kv[0]))[:10]
                rows.append({
                    "date": d,
                    "total": int(b["total"]),
                    "demoCount": int(b["demoCount"]),
                    "realCount": int(b["realCount"]),
                    "events": ev_map,
                    "topCodes": [{"code": k, "count": v} for k, v in top_codes],
                })
            return {
                "ok": True,
                "days": clean_days,
                "total": grand_total,
                "demoCount": demo_total,
                "realCount": real_total,
                "totalsByEvent": totals,
                "daily": rows,
            }


def make_handler(store: MeditationStore, event_store: EventStore | None = None):
    active_events = event_store or EventStore(events_dir=None)

    class MeditationHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args) -> None:  # noqa: A002
            return

        def _send_json(self, code: int, obj: dict) -> None:
            raw = (json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def _read_json_body(self) -> tuple[int, dict | None]:
            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                return 400, None
            if length <= 0 or length > MAX_BODY_BYTES:
                return 400, None
            raw = self.rfile.read(length)
            try:
                data = json.loads(raw.decode("utf-8"))
                return (200, data) if isinstance(data, dict) else (400, None)
            except Exception:
                return 400, None

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            qs = parse_qs(parsed.query)
            if parsed.path == "/api/meditation/status":
                room = (qs.get("room") or ["all"])[0]
                self._send_json(200, store.status(room))
                return
            if parsed.path == "/api/event/summary":
                try:
                    days = int((qs.get("days") or ["7"])[0])
                except ValueError:
                    days = 7
                self._send_json(200, active_events.summary(days))
                return
            self._send_json(404, {"ok": False, "error": "not found"})

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            code, payload = self._read_json_body()
            if code != 200 or payload is None:
                self._send_json(400, {"ok": False, "error": "invalid body"})
                return
            if parsed.path == "/api/meditation/heartbeat":
                sc, res = store.heartbeat(payload)
            elif parsed.path == "/api/meditation/complete":
                sc, res = store.complete(payload)
            elif parsed.path == "/api/meditation/leave":
                sc, res = store.leave(payload)
            elif parsed.path == "/api/event":
                sc, res = active_events.record(payload)
            else:
                sc, res = 404, {"ok": False, "error": "not found"}
            self._send_json(sc, res)

    return MeditationHandler


def main() -> int:
    parser = argparse.ArgumentParser(description="Anonymous presence & core event service")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--stats-file", default="/var/lib/jijinGuzhi/meditation/stats.json")
    parser.add_argument("--events-dir", default="")
    args = parser.parse_args()

    events_dir = args.events_dir or os.path.join(os.path.dirname(os.path.abspath(args.stats_file)), "events")
    store = MeditationStore(stats_file=args.stats_file)
    event_store = EventStore(events_dir=events_dir)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(store, event_store))
    server.daemon_threads = True

    def _stop(signum, frame):  # noqa: ANN001
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    try:
        server.serve_forever()
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
