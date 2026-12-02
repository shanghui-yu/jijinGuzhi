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
import urllib.error
import urllib.request

BJ_TZ = timezone(timedelta(hours=8))
SID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
ROOM_RE = re.compile(r"^\d{6}$")
MAX_BODY_BYTES = 32768
SYNC_ID_RE = re.compile(r"^[0-9a-f]{16}$")
SYNC_TTL_SECONDS = 30 * 86400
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


class MarketUlistCache:
    """45s TTL cache + circuit breaker for /api/market(-delay)/(ulist|clist).

    Never returns 5xx to clients: when upstream Eastmoney times out or returns 5xx,
    serves the most recent valid cached payload (from memory or disk) labeled with
    cachedAt timestamp, or 204 on cold-start total outage.
    """

    def __init__(
        self,
        cache_file: str | None = None,
        live_base: str = "https://push2.eastmoney.com/api/qt",
        delay_base: str = "https://push2delay.eastmoney.com/api/qt",
        ttl_seconds: float = 45.0,
        timeout_seconds: float = 2.5,
        breaker_threshold: int = 2,
        breaker_cooldown_seconds: float = 60.0,
        now_fn=time.time,
    ) -> None:
        self.cache_file = cache_file
        self.live_base = live_base.rstrip("/")
        self.delay_base = delay_base.rstrip("/")
        self.ttl_seconds = max(30.0, min(60.0, float(ttl_seconds)))
        self.timeout_seconds = max(0.2, float(timeout_seconds))
        self.breaker_threshold = max(1, int(breaker_threshold))
        self.breaker_cooldown_seconds = max(5.0, float(breaker_cooldown_seconds))
        self.now_fn = now_fn
        self._lock = threading.Lock()
        self.entries: dict[str, dict] = {}
        self.failures: dict[str, int] = {}
        self.breaker_until: dict[str, float] = {}
        self._load_disk()

    def _load_disk(self) -> None:
        if not self.cache_file or not os.path.exists(self.cache_file):
            return
        try:
            with open(self.cache_file, encoding="utf-8") as fh:
                loaded = json.load(fh)
            if isinstance(loaded, dict) and isinstance(loaded.get("entries"), dict):
                for k, v in loaded["entries"].items():
                    if isinstance(v, dict) and isinstance(v.get("payload"), dict):
                        self.entries[str(k)] = v
        except Exception:
            pass

    def _save_disk_locked(self) -> None:
        if not self.cache_file:
            return
        try:
            # Keep most recent 40 keys on disk
            ordered = sorted(self.entries.items(), key=lambda kv: float(kv[1].get("cachedAtEpoch") or 0), reverse=True)[:40]
            atomic_write_json(self.cache_file, {"entries": dict(ordered)})
        except Exception:
            pass

    def _upstream_url(self, channel: str, endpoint: str, query: str) -> str:
        base = self.delay_base if channel == "market-delay" else self.live_base
        sub = "ulist.np/get" if endpoint == "ulist" else "clist/get"
        return f"{base}/{sub}" + (f"?{query}" if query else "")

    def _fetch_upstream(self, url: str) -> dict:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; HoldingsVistaCache/1.0)",
                "Referer": "https://quote.eastmoney.com/",
                "Accept": "application/json, text/plain, */*",
            },
        )
        with urllib.request.urlopen(req, timeout=self.timeout_seconds) as resp:
            if resp.status != 200:
                raise RuntimeError(f"upstream status {resp.status}")
            raw = resp.read(262144)
        payload = json.loads(raw.decode("utf-8"))
        if not isinstance(payload, dict) or not isinstance((payload.get("data") or {}).get("diff"), list):
            raise ValueError("invalid upstream market payload")
        return payload

    def _make_response(self, entry: dict, cache_state: str, circuit_state: str, reason: str = "") -> tuple[int, dict, dict]:
        payload = dict(entry["payload"])
        cached_iso = str(entry.get("cachedAt") or beijing_iso_str(self.now_fn()))
        display_hm = cached_iso[11:16] if len(cached_iso) >= 16 else ""
        payload["_cache"] = {
            "state": cache_state,
            "stale": cache_state == "STALE",
            "cachedAt": cached_iso,
            "displayTime": display_hm,
            "circuit": circuit_state,
            "reason": reason,
        }
        headers = {
            "X-Market-Cache-State": cache_state,
            "X-Market-Cached-At": cached_iso,
            "X-Market-Circuit": circuit_state,
        }
        return 200, payload, headers

    def get(self, channel: str, endpoint: str, query: str) -> tuple[int, dict | None, dict]:
        if channel not in ("market", "market-delay") or endpoint not in ("ulist", "clist"):
            return 404, {"ok": False, "error": "not found"}, {}
        cache_key = f"{channel}:{endpoint}:{query}"
        now = self.now_fn()

        with self._lock:
            entry = self.entries.get(cache_key)
            if entry and (now - float(entry.get("cachedAtEpoch") or 0)) < self.ttl_seconds:
                return self._make_response(entry, "HIT", "CLOSED")
            open_until = float(self.breaker_until.get(channel) or 0)
            if open_until > now:
                if entry:
                    return self._make_response(entry, "STALE", "OPEN", "circuit_open")
                return 204, None, {"X-Market-Upstream": "error", "X-Market-Circuit": "OPEN"}

        url = self._upstream_url(channel, endpoint, query)
        try:
            fresh_payload = self._fetch_upstream(url)
            now_ok = self.now_fn()
            new_entry = {
                "payload": fresh_payload,
                "cachedAtEpoch": now_ok,
                "cachedAt": beijing_iso_str(now_ok),
            }
            with self._lock:
                self.entries[cache_key] = new_entry
                self.failures[channel] = 0
                self.breaker_until.pop(channel, None)
                self._save_disk_locked()
            return self._make_response(new_entry, "MISS", "CLOSED")
        except Exception as exc:
            now_fail = self.now_fn()
            reason = type(exc).__name__
            with self._lock:
                fails = int(self.failures.get(channel, 0)) + 1
                self.failures[channel] = fails
                circuit = "CLOSED"
                if fails >= self.breaker_threshold:
                    self.breaker_until[channel] = now_fail + self.breaker_cooldown_seconds
                    circuit = "OPEN"
                fallback = self.entries.get(cache_key)
                if fallback:
                    return self._make_response(fallback, "STALE", circuit, reason)
            return 204, None, {"X-Market-Upstream": "error", "X-Market-Circuit": circuit}


class PushStore:
    """Privacy-safe Web Push subscription registry (P1-1).

    Strictly stores ONLY endpoint, push encryption keys, boolean hasHoldings,
    and 6-digit fund codes — NEVER holding amounts, shares, or cost.
    """

    def __init__(self, subs_file: str | None = None, vapid_file: str | None = None, now_fn=time.time) -> None:
        self.subs_file = subs_file
        self.vapid_file = vapid_file
        self.now_fn = now_fn
        self._lock = threading.Lock()
        self.subscriptions: dict[str, dict] = {}
        self.vapid_keys: dict | None = None
        self._load()

    def _load(self) -> None:
        if self.subs_file and os.path.exists(self.subs_file):
            try:
                with open(self.subs_file, encoding="utf-8") as fh:
                    loaded = json.load(fh)
                items = loaded.get("subscriptions") if isinstance(loaded, dict) else []
                if isinstance(items, list):
                    for item in items:
                        ep = str((item or {}).get("endpoint") or "").strip()
                        if ep.startswith("https://"):
                            self.subscriptions[ep] = item
            except Exception:
                pass

    def _save_locked(self) -> None:
        if not self.subs_file:
            return
        try:
            atomic_write_json(self.subs_file, {"subscriptions": list(self.subscriptions.values())})
        except Exception:
            pass

    def get_public_key(self) -> tuple[int, dict]:
        with self._lock:
            if self.vapid_keys is None:
                import importlib.util
                crypto_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "webpush_crypto.py")
                spec = importlib.util.spec_from_file_location("webpush_crypto", crypto_path)
                mod = importlib.util.module_from_spec(spec)
                assert spec and spec.loader
                spec.loader.exec_module(mod)
                if self.vapid_file:
                    self.vapid_keys = mod.load_or_create_vapid_keys(self.vapid_file)
                else:
                    priv, pub = mod.generate_p256_keypair()
                    self.vapid_keys = {"privateKey": mod.b64url_encode(priv), "publicKey": mod.b64url_encode(pub)}
            return 200, {"ok": True, "publicKey": self.vapid_keys["publicKey"]}

    def subscribe(self, payload: dict) -> tuple[int, dict]:
        sub = payload.get("subscription") if isinstance(payload.get("subscription"), dict) else payload
        endpoint = str(sub.get("endpoint") or "").strip()
        keys = sub.get("keys") if isinstance(sub.get("keys"), dict) else {}
        p256dh = str(keys.get("p256dh") or "").strip()
        auth = str(keys.get("auth") or "").strip()
        if not endpoint.startswith("https://") or len(endpoint) > 600 or not p256dh or not auth:
            return 400, {"ok": False, "error": "invalid push subscription"}
        raw_codes = payload.get("codes") if isinstance(payload.get("codes"), list) else []
        clean_codes = sorted({str(c).strip() for c in raw_codes if ROOM_RE.fullmatch(str(c).strip())})[:30]
        has_holdings = bool(payload.get("hasHoldings")) and len(clean_codes) > 0
        record = {
            "endpoint": endpoint,
            "keys": {"p256dh": p256dh[:200], "auth": auth[:120]},
            "hasHoldings": has_holdings,
            "codes": clean_codes,
            "updatedAt": beijing_iso_str(self.now_fn()),
        }
        with self._lock:
            self.subscriptions[endpoint] = record
            self._save_locked()
            count = len(self.subscriptions)
        return 200, {"ok": True, "hasHoldings": has_holdings, "codeCount": len(clean_codes), "totalSubscribers": count}

    def unsubscribe(self, payload: dict) -> tuple[int, dict]:
        endpoint = str(payload.get("endpoint") or "").strip()
        if not endpoint:
            return 400, {"ok": False, "error": "missing endpoint"}
        with self._lock:
            existed = self.subscriptions.pop(endpoint, None) is not None
            self._save_locked()
        return 200, {"ok": True, "removed": existed}


class SyncStore:
    """Zero-knowledge opaque ciphertext blob store for optional Sync Code (P1-3).

    Server NEVER receives decryption keys or plaintext holdings. Stores ONLY
    opaque AES-GCM ciphertext + IV + SHA-256 delete token hash with 30-day TTL.
    """

    def __init__(self, sync_dir: str | None = None, now_fn=time.time) -> None:
        self.sync_dir = sync_dir
        self.now_fn = now_fn
        self._lock = threading.Lock()
        self.memory: dict[str, dict] = {}

    def _blob_path(self, sync_id: str) -> str | None:
        if not self.sync_dir or not SYNC_ID_RE.fullmatch(sync_id):
            return None
        return os.path.join(self.sync_dir, f"{sync_id}.json")

    def _prune_expired_locked(self, now: float) -> None:
        for k in [sid for sid, rec in self.memory.items() if float(rec.get("expiresAtEpoch") or 0) <= now]:
            self.memory.pop(k, None)
        if not self.sync_dir or not os.path.isdir(self.sync_dir):
            return
        try:
            for name in os.listdir(self.sync_dir):
                if not name.endswith(".json"):
                    continue
                fp = os.path.join(self.sync_dir, name)
                try:
                    with open(fp, encoding="utf-8") as fh:
                        rec = json.load(fh)
                    if float(rec.get("expiresAtEpoch") or 0) <= now:
                        os.unlink(fp)
                except Exception:
                    pass
        except OSError:
            pass

    def put(self, payload: dict) -> tuple[int, dict]:
        # Strictly reject plaintext fields so server never stores unencrypted holdings
        forbidden = {"holdings", "amount", "costAmount", "shares", "costPrice", "key", "secretKey"}
        if any(k in payload for k in forbidden):
            return 400, {"ok": False, "error": "plaintext fields rejected"}
        sync_id = str(payload.get("id") or "").strip().lower()
        iv = str(payload.get("iv") or "").strip()
        ciphertext = str(payload.get("ciphertext") or "").strip()
        delete_hash = str(payload.get("deleteTokenHash") or "").strip().lower()
        if (
            not SYNC_ID_RE.fullmatch(sync_id)
            or not re.fullmatch(r"^[A-Za-z0-9_-]{12,32}$", iv)
            or not re.fullmatch(r"^[A-Za-z0-9_-]{16,28000}$", ciphertext)
            or not re.fullmatch(r"^[0-9a-f]{64}$", delete_hash)
        ):
            return 400, {"ok": False, "error": "invalid encrypted sync payload"}
        now = self.now_fn()
        expires_epoch = now + SYNC_TTL_SECONDS
        rec = {
            "id": sync_id,
            "v": 1,
            "alg": "AES-128-GCM",
            "iv": iv,
            "ciphertext": ciphertext,
            "deleteTokenHash": delete_hash,
            "updatedAt": beijing_iso_str(now),
            "expiresAt": beijing_iso_str(expires_epoch),
            "expiresAtEpoch": expires_epoch,
        }
        with self._lock:
            self._prune_expired_locked(now)
            bp = self._blob_path(sync_id)
            if bp:
                atomic_write_json(bp, rec)
            else:
                self.memory[sync_id] = rec
        return 200, {"ok": True, "id": sync_id, "updatedAt": rec["updatedAt"], "expiresAt": rec["expiresAt"]}

    def get(self, sync_id: str) -> tuple[int, dict]:
        sid = str(sync_id or "").strip().lower()
        if not SYNC_ID_RE.fullmatch(sid):
            return 400, {"ok": False, "error": "invalid sync id"}
        now = self.now_fn()
        with self._lock:
            rec = None
            bp = self._blob_path(sid)
            if bp and os.path.exists(bp):
                try:
                    with open(bp, encoding="utf-8") as fh:
                        rec = json.load(fh)
                except Exception:
                    rec = None
            elif sid in self.memory:
                rec = self.memory[sid]
            if not rec or float(rec.get("expiresAtEpoch") or 0) <= now:
                if bp and os.path.exists(bp):
                    try:
                        os.unlink(bp)
                    except OSError:
                        pass
                self.memory.pop(sid, None)
                return 404, {"ok": False, "error": "sync code not found or expired"}
            return 200, {
                "ok": True,
                "id": rec["id"],
                "v": rec.get("v", 1),
                "alg": rec.get("alg", "AES-128-GCM"),
                "iv": rec["iv"],
                "ciphertext": rec["ciphertext"],
                "updatedAt": rec["updatedAt"],
                "expiresAt": rec["expiresAt"],
            }

    def delete(self, sync_id: str, delete_token_hash: str) -> tuple[int, dict]:
        sid = str(sync_id or "").strip().lower()
        tok = str(delete_token_hash or "").strip().lower()
        if not SYNC_ID_RE.fullmatch(sid) or not re.fullmatch(r"^[0-9a-f]{64}$", tok):
            return 400, {"ok": False, "error": "invalid delete request"}
        with self._lock:
            bp = self._blob_path(sid)
            rec = None
            if bp and os.path.exists(bp):
                try:
                    with open(bp, encoding="utf-8") as fh:
                        rec = json.load(fh)
                except Exception:
                    rec = None
            elif sid in self.memory:
                rec = self.memory[sid]
            if not rec:
                return 404, {"ok": False, "error": "already deleted or not found"}
            if rec.get("deleteTokenHash") != tok:
                return 403, {"ok": False, "error": "delete token mismatch"}
            if bp and os.path.exists(bp):
                os.unlink(bp)
            self.memory.pop(sid, None)
            return 200, {"ok": True, "deleted": True, "id": sid}


def make_handler(
    store: MeditationStore,
    event_store: EventStore | None = None,
    market_cache: MarketUlistCache | None = None,
    push_store: PushStore | None = None,
    sync_store: SyncStore | None = None,
):
    active_events = event_store or EventStore(events_dir=None)
    active_market = market_cache or MarketUlistCache(cache_file=None)
    active_push = push_store or PushStore(subs_file=None, vapid_file=None)
    active_sync = sync_store or SyncStore(sync_dir=None)

    class MeditationHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args) -> None:  # noqa: A002
            return

        def _send_json(self, code: int, obj: dict | None, extra_headers: dict | None = None) -> None:
            self.send_response(code)
            if extra_headers:
                for hk, hv in extra_headers.items():
                    self.send_header(hk, str(hv))
            self.send_header("Cache-Control", "no-store")
            if code == 204 or obj is None:
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            raw = (json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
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
            if parsed.path == "/api/push/vapid-public-key":
                sc, body = active_push.get_public_key()
                self._send_json(sc, body)
                return
            msync = re.fullmatch(r"/api/sync/([0-9a-f]{16})", parsed.path)
            if msync:
                sc, body = active_sync.get(msync.group(1))
                self._send_json(sc, body)
                return
            m = re.fullmatch(r"/api/(market|market-delay)/(ulist|clist)", parsed.path)
            if m:
                sc, body, hdrs = active_market.get(m.group(1), m.group(2), parsed.query)
                self._send_json(sc, body, hdrs)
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
            elif parsed.path == "/api/push/subscribe":
                sc, res = active_push.subscribe(payload)
            elif parsed.path == "/api/push/unsubscribe":
                sc, res = active_push.unsubscribe(payload)
            elif parsed.path == "/api/sync":
                sc, res = active_sync.put(payload)
            else:
                sc, res = 404, {"ok": False, "error": "not found"}
            self._send_json(sc, res)

        def do_DELETE(self) -> None:
            parsed = urlparse(self.path)
            msync = re.fullmatch(r"/api/sync/([0-9a-f]{16})", parsed.path)
            if not msync:
                self._send_json(404, {"ok": False, "error": "not found"})
                return
            tok = str(self.headers.get("X-Sync-Delete-Token") or "").strip()
            sc, res = active_sync.delete(msync.group(1), tok)
            self._send_json(sc, res)

    return MeditationHandler


def main() -> int:
    parser = argparse.ArgumentParser(description="Anonymous presence, core events & market cache service")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--stats-file", default="/var/lib/jijinGuzhi/meditation/stats.json")
    parser.add_argument("--events-dir", default="")
    parser.add_argument("--market-cache-file", default="")
    parser.add_argument("--market-live-base", default="https://push2.eastmoney.com/api/qt")
    parser.add_argument("--market-delay-base", default="https://push2delay.eastmoney.com/api/qt")
    parser.add_argument("--market-ttl", type=float, default=45.0)
    parser.add_argument("--market-timeout", type=float, default=2.5)
    parser.add_argument("--market-breaker-cooldown", type=float, default=60.0)
    args = parser.parse_args()

    base_dir = os.path.dirname(os.path.abspath(args.stats_file))
    events_dir = args.events_dir or os.path.join(base_dir, "events")
    market_cache_file = args.market_cache_file or os.path.join(base_dir, "market-cache.json")
    push_subs_file = os.path.join(base_dir, "push-subscriptions.json")
    push_vapid_file = os.path.join(base_dir, "vapid-keys.json")
    store = MeditationStore(stats_file=args.stats_file)
    event_store = EventStore(events_dir=events_dir)
    market_cache = MarketUlistCache(
        cache_file=market_cache_file,
        live_base=args.market_live_base,
        delay_base=args.market_delay_base,
        ttl_seconds=args.market_ttl,
        timeout_seconds=args.market_timeout,
        breaker_cooldown_seconds=args.market_breaker_cooldown,
    )
    push_store = PushStore(subs_file=push_subs_file, vapid_file=push_vapid_file)
    sync_store = SyncStore(sync_dir=os.path.join(base_dir, "sync"))
    server = ThreadingHTTPServer((args.host, args.port), make_handler(store, event_store, market_cache, push_store, sync_store))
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
