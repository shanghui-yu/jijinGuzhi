#!/usr/bin/env python3
"""Daily summary CLI for /api/event privacy-safe 6-event JSONL logs."""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys

ALLOWED_EVENTS = (
    "fund_search",
    "holding_add",
    "penetration_run",
    "reconcile_view",
    "push_subscribe",
    "share_click",
)
ALLOWED_KEYS = {"event", "ts", "page", "code", "isDemo"}


def load_daily_from_jsonl(events_dir: str, days: int) -> dict:
    files = sorted(glob.glob(os.path.join(events_dir, "events-*.jsonl")))
    if days > 0:
        files = files[-days:]
    daily = []
    totals = {ev: 0 for ev in ALLOWED_EVENTS}
    grand_total = 0
    demo_total = 0
    real_total = 0
    privacy_violations = 0

    for fp in files:
        base = os.path.basename(fp)
        date_str = base.replace("events-", "").replace(".jsonl", "")
        ev_counts = {ev: 0 for ev in ALLOWED_EVENTS}
        code_counts: dict[str, int] = {}
        day_total = 0
        day_demo = 0
        day_real = 0
        with open(fp, encoding="utf-8") as fh:
            for raw in fh:
                line = raw.strip()
                if not line:
                    continue
                rec = json.loads(line)
                if set(rec.keys()) - ALLOWED_KEYS:
                    privacy_violations += 1
                ev = rec.get("event")
                if ev not in ev_counts:
                    continue
                ev_counts[ev] += 1
                totals[ev] += 1
                day_total += 1
                grand_total += 1
                if rec.get("isDemo"):
                    day_demo += 1
                    demo_total += 1
                else:
                    day_real += 1
                    real_total += 1
                code = str(rec.get("code") or "")
                if code:
                    code_counts[code] = code_counts.get(code, 0) + 1
        top_codes = sorted(code_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
        daily.append({
            "date": date_str,
            "total": day_total,
            "demoCount": day_demo,
            "realCount": day_real,
            "events": ev_counts,
            "topCodes": [{"code": k, "count": v} for k, v in top_codes],
        })

    return {
        "eventsDir": events_dir,
        "daysLoaded": len(daily),
        "total": grand_total,
        "demoCount": demo_total,
        "realCount": real_total,
        "privacyViolations": privacy_violations,
        "totalsByEvent": totals,
        "daily": daily,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Inspect daily summary of 6 core events")
    parser.add_argument("--events-dir", default="/var/lib/jijinGuzhi/meditation/events")
    parser.add_argument("--days", type=int, default=7)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    report = load_daily_from_jsonl(args.events_dir, args.days)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if report["privacyViolations"] == 0 else 2

    print(f"=== 核心埋点按日汇总 ({report['eventsDir']}) ===")
    print(
        f"统计天数: {report['daysLoaded']} | 总事件: {report['total']} "
        f"(真实持仓/访客: {report['realCount']}, 示例组合: {report['demoCount']}) "
        f"| 隐私越界字段数: {report['privacyViolations']}"
    )
    header = (
        f"{'日期':<12} {'总计':>5} {'真实':>5} {'示例':>5} | "
        f"{'search':>6} {'add':>5} {'penet':>6} {'recon':>6} {'push':>5} {'share':>6} | 热门代码"
    )
    print("-" * len(header))
    print(header)
    print("-" * len(header))
    for row in report["daily"]:
        ev = row["events"]
        codes = ",".join(f"{c['code']}({c['count']})" for c in row["topCodes"]) or "-"
        print(
            f"{row['date']:<12} {row['total']:>5} {row['realCount']:>5} {row['demoCount']:>5} | "
            f"{ev['fund_search']:>6} {ev['holding_add']:>5} {ev['penetration_run']:>6} "
            f"{ev['reconcile_view']:>6} {ev['push_subscribe']:>5} {ev['share_click']:>6} | {codes}"
        )
    print("-" * len(header))
    tot = report["totalsByEvent"]
    print(
        f"{'合计':<12} {report['total']:>5} {report['realCount']:>5} {report['demoCount']:>5} | "
        f"{tot['fund_search']:>6} {tot['holding_add']:>5} {tot['penetration_run']:>6} "
        f"{tot['reconcile_view']:>6} {tot['push_subscribe']:>5} {tot['share_click']:>6} |"
    )
    return 0 if report["privacyViolations"] == 0 else 2


if __name__ == "__main__":
    sys.exit(main())
