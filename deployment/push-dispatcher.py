#!/usr/bin/env python3
"""P1-1 Web Push dual-touchpoint dispatcher for 持仓视界 (113688.xyz).

Touchpoints (A-share trading days ONLY):
- 14:30 CST: 「持仓估值已更新，15:00 前决策窗」
- 20:45 CST: 「今晚对账出炉，今日偏差 X.XX%」

Strict privacy rules:
- Only pushes to explicitly opted-in subscribers with active holdings (hasHoldings=True).
- Skips weekends & CN statutory market holidays automatically.
- Copy NEVER includes holding amounts, shares, or cost — percentages only.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import webpush_crypto as wpc

BJ_TZ = timezone(timedelta(hours=8))

# CN A-share non-weekend market holidays (YYYY-MM-DD, maintained per year)
CN_MARKET_HOLIDAYS = {
    # 2026
    "2026-01-01", "2026-01-02",
    "2026-02-16", "2026-02-17", "2026-02-18", "2026-02-19", "2026-02-20", "2026-02-23",
    "2026-04-06",
    "2026-05-01", "2026-05-04", "2026-05-05",
    "2026-06-19",
    "2026-09-25",
    "2026-10-01", "2026-10-02", "2026-10-05", "2026-10-06", "2026-10-07",
    # 2027
    "2027-01-01",
    "2027-02-05", "2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11",
    "2027-04-05",
    "2027-05-03", "2027-05-04", "2027-05-05",
    "2027-06-09",
    "2027-09-15",
    "2027-10-01", "2027-10-04", "2027-10-05", "2027-10-06", "2027-10-07",
}


def is_cn_trading_day(dt: datetime | None = None) -> bool:
    bj = dt.astimezone(BJ_TZ) if dt else datetime.now(tz=BJ_TZ)
    if bj.weekday() >= 5:
        return False
    return bj.strftime("%Y-%m-%d") not in CN_MARKET_HOLIDAYS


def compute_subscriber_deviation_pct(codes: list[str], snapshot: dict | None) -> float | None:
    if not isinstance(snapshot, dict):
        return None
    funds = snapshot.get("funds") or {}
    if not isinstance(funds, dict):
        return None
    devs: list[float] = []
    target_codes = [c for c in codes if c in funds] if codes else list(funds.keys())
    for c in target_codes:
        f = funds.get(c) or {}
        live = f.get("liveReview") or []
        paired = [r for r in live if r.get("deviation") is not None]
        if paired:
            devs.append(abs(float(paired[0]["deviation"])))
            continue
        bt = f.get("backtestReview") or {}
        if bt.get("mae") is not None:
            devs.append(abs(float(bt["mae"])))
    if not devs:
        return None
    return round(sum(devs) / len(devs), 2)


def build_push_message(slot: str, codes: list[str], snapshot: dict | None = None) -> dict:
    """Build strictly amount-free push notification payload."""
    if slot == "1430":
        return {
            "title": "持仓视界 · 14:30 盘中估值提醒",
            "body": "持仓估值已更新，15:00 前决策窗",
            "url": "/zh/#my-holdings",
            "tag": "jijin-1430",
            "slot": "1430",
        }
    if slot == "2045":
        dev = compute_subscriber_deviation_pct(codes, snapshot)
        dev_text = f"{dev:.2f}%" if dev is not None else "待公布"
        return {
            "title": "持仓视界 · 20:45 晚间对账出炉",
            "body": f"今晚对账出炉，今日偏差 {dev_text}",
            "url": "/zh/#my-holdings",
            "tag": "jijin-2045",
            "slot": "2045",
        }
    raise ValueError(f"unsupported slot: {slot}")


def send_web_push(subscription: dict, payload_dict: dict, vapid_keys: dict, subject: str = "mailto:admin@113688.xyz", timeout: float = 8.0) -> tuple[int, str]:
    endpoint = str(subscription.get("endpoint") or "").strip()
    keys = subscription.get("keys") or {}
    p256dh = str(keys.get("p256dh") or "").strip()
    auth = str(keys.get("auth") or "").strip()
    if not endpoint.startswith("https://") or not p256dh or not auth:
        return 400, "invalid subscription"

    parsed = urlparse(endpoint)
    audience = f"{parsed.scheme}://{parsed.netloc}"
    plaintext = json.dumps(payload_dict, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    encrypted = wpc.encrypt_rfc8291_aes128gcm(plaintext, p256dh, auth)
    vapid_hdrs = wpc.build_vapid_headers(audience, subject, vapid_keys)

    headers = {
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        "TTL": "1800",
        "Urgency": "normal",
        **vapid_hdrs,
    }
    req = urllib.request.Request(endpoint, data=encrypted, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, ""
    except urllib.error.HTTPError as e:
        return e.code, str(e)
    except Exception as e:
        return 0, str(e)


def dispatch_slot(
    slot: str,
    subs_file: str,
    vapid_file: str,
    snapshot_file: str,
    *,
    now_dt: datetime | None = None,
    dry_run: bool = False,
    force_trading_day: bool = False,
) -> dict:
    if not force_trading_day and not is_cn_trading_day(now_dt):
        return {"ok": True, "skipped": True, "reason": "non_trading_day", "sent": 0, "eligible": 0}

    if not os.path.exists(subs_file):
        return {"ok": True, "skipped": False, "sent": 0, "eligible": 0, "removed": 0}

    with open(subs_file, encoding="utf-8") as fh:
        store_data = json.load(fh)
    subs = store_data.get("subscriptions") if isinstance(store_data, dict) else []
    if not isinstance(subs, list):
        subs = []

    snapshot = None
    if snapshot_file and os.path.exists(snapshot_file):
        try:
            with open(snapshot_file, encoding="utf-8") as fh:
                snapshot = json.load(fh)
        except Exception:
            snapshot = None

    vapid_keys = wpc.load_or_create_vapid_keys(vapid_file)
    eligible = [s for s in subs if isinstance(s, dict) and s.get("hasHoldings") is True and s.get("endpoint")]

    sent = 0
    failed = 0
    stale_endpoints: set[str] = set()
    previews: list[dict] = []

    for sub in eligible:
        codes = [str(c) for c in (sub.get("codes") or []) if isinstance(c, str) and len(c) == 6]
        msg = build_push_message(slot, codes, snapshot)
        if dry_run:
            previews.append({"endpoint": sub["endpoint"][:48], "message": msg})
            sent += 1
            continue
        sc, err = send_web_push(sub, msg, vapid_keys)
        if 200 <= sc < 300:
            sent += 1
        elif sc in (404, 410):
            stale_endpoints.add(sub["endpoint"])
        else:
            failed += 1

    if stale_endpoints and not dry_run:
        kept = [s for s in subs if s.get("endpoint") not in stale_endpoints]
        tmp = subs_file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"subscriptions": kept}, fh, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, subs_file)

    return {
        "ok": True,
        "skipped": False,
        "slot": slot,
        "eligible": len(eligible),
        "sent": sent,
        "failed": failed,
        "removed": len(stale_endpoints),
        "previews": previews[:5],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Dispatch 14:30 / 20:45 Web Push notifications on trading days")
    parser.add_argument("--slot", choices=["1430", "2045"], required=True)
    parser.add_argument("--subs-file", default="/var/lib/jijinGuzhi/meditation/push-subscriptions.json")
    parser.add_argument("--vapid-file", default="/var/lib/jijinGuzhi/meditation/vapid-keys.json")
    parser.add_argument("--snapshot-file", default="/var/www/jijinGuzhi/zh/fund-catalog-snapshot.json")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force-trading-day", action="store_true")
    args = parser.parse_args()

    res = dispatch_slot(
        args.slot,
        args.subs_file,
        args.vapid_file,
        args.snapshot_file,
        dry_run=args.dry_run,
        force_trading_day=args.force_trading_day,
    )
    print(json.dumps(res, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
