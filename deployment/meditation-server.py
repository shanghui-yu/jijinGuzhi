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


def make_handler(store: MeditationStore):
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
            if parsed.path != "/api/meditation/status":
                self._send_json(404, {"ok": False, "error": "not found"})
                return
            qs = parse_qs(parsed.query)
            room = (qs.get("room") or ["all"])[0]
            self._send_json(200, store.status(room))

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
            else:
                sc, res = 404, {"ok": False, "error": "not found"}
            self._send_json(sc, res)

    return MeditationHandler


def main() -> int:
    parser = argparse.ArgumentParser(description="Anonymous presence service for 回撤静坐室")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--stats-file", default="/var/lib/jijinGuzhi/meditation/stats.json")
    args = parser.parse_args()

    store = MeditationStore(stats_file=args.stats_file)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(store))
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
