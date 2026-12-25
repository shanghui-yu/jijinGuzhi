#!/usr/bin/env python3
"""Fast, strictly read-only metrics collector for 113688.xyz.

Queries Bing Webmaster API, Cloudflare REST + GraphQL APIs, and origin server
read-only SSH logs in parallel using only Python 3 standard library modules.
Never prints raw API keys or tokens.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_ENV_FILE = ROOT_DIR / ".env.metrics.local"
DEFAULT_SITE_URL = "https://113688.xyz/"
DEFAULT_ZONE_NAME = "113688.xyz"
DEFAULT_SSH_HOST = "root@35.208.116.7"


def load_env_file(path: Path) -> dict[str, str]:
    """Parse KEY=VALUE pairs from a local env file without mutating global env."""
    loaded: dict[str, str] = {}
    if not path.is_file():
        return loaded
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        if key:
            loaded[key] = val
    return loaded


def get_cfg(env_file_vars: dict[str, str], *names: str, default: str = "") -> str:
    """Resolve configuration value from process environment first, then env file."""
    for name in names:
        val = os.environ.get(name, "").strip()
        if val:
            return val
        val = env_file_vars.get(name, "").strip()
        if val:
            return val
    return default


def http_json(
    url: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    payload: dict[str, Any] | None = None,
    timeout: int = 20,
) -> Any:
    """Perform an HTTP request and parse JSON response cleanly."""
    req_headers = {"Accept": "application/json", "User-Agent": "113688-metrics-readonly/1.0"}
    if headers:
        req_headers.update(headers)
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:400]
        raise RuntimeError(f"HTTP {exc.code} on {url.split('?')[0]}: {body}") from None
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error on {url.split('?')[0]}: {exc.reason}") from None


def parse_bing_date(raw: Any) -> str:
    """Convert Bing /Date(ms[+-]offset)/ strings or ISO strings to YYYY-MM-DD."""
    s = str(raw or "")
    m = re.search(r"/Date\((\d+)", s)
    if m:
        ms = int(m.group(1))
        return dt.datetime.fromtimestamp(ms / 1000, tz=dt.timezone.utc).strftime("%Y-%m-%d")
    m_iso = re.match(r"(\d{4}-\d{2}-\d{2})", s)
    return m_iso.group(1) if m_iso else s


def fetch_bing(api_key: str, site_url: str) -> dict[str, Any]:
    """Fetch Bing Webmaster stats via official read-only JSON API."""
    if not api_key:
        return {"status": "missing_key", "error": "BING_API_KEY not configured"}

    base = "https://ssl.bing.com/webmaster/api.svc/json"
    qs = urllib.parse.urlencode({"siteUrl": site_url, "apikey": api_key})

    def call(endpoint: str) -> Any:
        res = http_json(f"{base}/{endpoint}?{qs}")
        return res.get("d", res) if isinstance(res, dict) else res

    out: dict[str, Any] = {"status": "ok", "siteUrl": site_url, "errors": {}}
    endpoints = {
        "rank_traffic": "GetRankAndTrafficStats",
        "queries": "GetQueryStats",
        "pages": "GetPageStats",
        "crawl": "GetCrawlStats",
        "feeds": "GetFeeds",
    }
    for key, ep in endpoints.items():
        try:
            out[key] = call(ep)
        except Exception as exc:
            out[key] = None
            out["errors"][key] = str(exc)

    # Normalize daily traffic series
    traffic_rows = out.get("rank_traffic") or []
    daily = []
    for row in traffic_rows:
        if isinstance(row, dict):
            daily.append({
                "date": parse_bing_date(row.get("Date")),
                "clicks": int(row.get("Clicks") or 0),
                "impressions": int(row.get("Impressions") or 0),
            })
    daily.sort(key=lambda r: r["date"])
    out["daily"] = daily

    if daily:
        last_30 = daily[-30:]
        last_7 = daily[-7:]
        out["summary"] = {
            "latest_date": daily[-1]["date"],
            "d30_start": last_30[0]["date"],
            "d30_end": last_30[-1]["date"],
            "d30_clicks": sum(r["clicks"] for r in last_30),
            "d30_impressions": sum(r["impressions"] for r in last_30),
            "d7_start": last_7[0]["date"],
            "d7_end": last_7[-1]["date"],
            "d7_clicks": sum(r["clicks"] for r in last_7),
            "d7_impressions": sum(r["impressions"] for r in last_7),
        }
    else:
        out["summary"] = {}

    # Aggregate queries (Bing often returns daily rows per query)
    q_agg: dict[str, dict[str, Any]] = {}
    for row in out.get("queries") or []:
        if not isinstance(row, dict):
            continue
        q = str(row.get("Query") or "").strip()
        if not q:
            continue
        clicks = int(row.get("Clicks") or 0)
        imps = int(row.get("Impressions") or 0)
        pos = float(row.get("AvgImpressionPosition") or 0)
        entry = q_agg.setdefault(q, {"query": q, "clicks": 0, "impressions": 0, "weighted_pos": 0.0})
        entry["clicks"] += clicks
        entry["impressions"] += imps
        if imps > 0 and pos > 0:
            entry["weighted_pos"] += pos * imps
    queries_sorted = []
    for entry in q_agg.values():
        imps = entry["impressions"]
        avg_pos = round(entry["weighted_pos"] / imps, 2) if imps > 0 and entry["weighted_pos"] > 0 else 0.0
        queries_sorted.append({
            "query": entry["query"],
            "clicks": entry["clicks"],
            "impressions": imps,
            "avg_position": avg_pos,
        })
    queries_sorted.sort(key=lambda r: (-r["impressions"], -r["clicks"], r["query"]))
    out["top_queries"] = queries_sorted[:20]
    out["clicked_queries"] = sorted(
        [q for q in queries_sorted if q["clicks"] > 0],
        key=lambda r: (-r["clicks"], -r["impressions"]),
    )

    # Aggregate pages
    p_agg: dict[str, dict[str, Any]] = {}
    for row in out.get("pages") or []:
        if not isinstance(row, dict):
            continue
        url = str(row.get("Query") or row.get("Url") or row.get("Page") or "").strip()
        if not url:
            continue
        clicks = int(row.get("Clicks") or 0)
        imps = int(row.get("Impressions") or 0)
        pos = float(row.get("AvgImpressionPosition") or 0)
        entry = p_agg.setdefault(url, {"url": url, "clicks": 0, "impressions": 0, "weighted_pos": 0.0})
        entry["clicks"] += clicks
        entry["impressions"] += imps
        if imps > 0 and pos > 0:
            entry["weighted_pos"] += pos * imps
    pages_sorted = []
    for entry in p_agg.values():
        imps = entry["impressions"]
        avg_pos = round(entry["weighted_pos"] / imps, 2) if imps > 0 and entry["weighted_pos"] > 0 else 0.0
        pages_sorted.append({
            "url": entry["url"],
            "clicks": entry["clicks"],
            "impressions": imps,
            "avg_position": avg_pos,
        })
    pages_sorted.sort(key=lambda r: (-r["impressions"], -r["clicks"]))
    out["top_pages"] = pages_sorted[:15]

    # Normalize crawl stats (latest rows)
    crawl_rows = []
    for row in out.get("crawl") or []:
        if isinstance(row, dict):
            crawl_rows.append({
                "date": parse_bing_date(row.get("Date")),
                "crawled_pages": int(row.get("CrawledPages") or 0),
                "in_index": int(row.get("InIndex") or 0),
                "crawl_errors": int(row.get("CrawlErrors") or 0),
            })
    crawl_rows.sort(key=lambda r: r["date"])
    out["recent_crawl"] = crawl_rows[-7:]

    feeds_norm = []
    for row in out.get("feeds") or []:
        if isinstance(row, dict):
            feeds_norm.append({
                "url": row.get("Url"),
                "status": row.get("Status"),
                "submitted": parse_bing_date(row.get("Submitted")),
                "last_crawled": parse_bing_date(row.get("LastCrawled")),
                "url_count": int(row.get("UrlCount") or 0),
                "errors": int(row.get("Errors") or 0),
                "warnings": int(row.get("Warnings") or 0),
            })
    out["sitemaps"] = feeds_norm
    return out


def cf_graphql(token: str, query: str, variables: dict[str, Any]) -> dict[str, Any]:
    """Execute a read-only Cloudflare GraphQL query."""
    res = http_json(
        "https://api.cloudflare.com/client/v4/graphql",
        method="POST",
        headers={"Authorization": f"Bearer {token}"},
        payload={"query": query, "variables": variables},
        timeout=25,
    )
    if res.get("errors"):
        msgs = "; ".join(str(e.get("message", e)) for e in res["errors"])
        raise RuntimeError(f"GraphQL error: {msgs}")
    return res.get("data") or {}


def summarize_cf_http_groups(groups: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate Cloudflare httpRequests1h/1d groups into summary counters."""
    requests = 0
    cached_requests = 0
    bytes_total = 0
    cached_bytes = 0
    page_views = 0
    uniques = 0
    status_buckets = {"2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0}
    for g in groups:
        s = g.get("sum") or {}
        u = g.get("uniq") or {}
        requests += int(s.get("requests") or 0)
        cached_requests += int(s.get("cachedRequests") or 0)
        bytes_total += int(s.get("bytes") or 0)
        cached_bytes += int(s.get("cachedBytes") or 0)
        page_views += int(s.get("pageViews") or 0)
        uniques += int(u.get("uniques") or 0)
        for sm in s.get("responseStatusMap") or []:
            code = int(sm.get("edgeResponseStatus") or 0)
            cnt = int(sm.get("requests") or 0)
            if 200 <= code < 300:
                status_buckets["2xx"] += cnt
            elif 300 <= code < 400:
                status_buckets["3xx"] += cnt
            elif 400 <= code < 500:
                status_buckets["4xx"] += cnt
            elif 500 <= code < 600:
                status_buckets["5xx"] += cnt
    pct_cached = round((cached_bytes / bytes_total) * 100, 2) if bytes_total > 0 else 0.0
    req_cached_pct = round((cached_requests / requests) * 100, 2) if requests > 0 else 0.0
    rate_5xx = round((status_buckets["5xx"] / requests) * 100, 3) if requests > 0 else 0.0
    return {
        "requests": requests,
        "cached_requests": cached_requests,
        "req_cached_pct": req_cached_pct,
        "bytes": bytes_total,
        "cached_bytes": cached_bytes,
        "bytes_cached_pct": pct_cached,
        "page_views": page_views,
        "uniques": uniques,
        "status": status_buckets,
        "rate_5xx_pct": rate_5xx,
    }


def fetch_cloudflare(
    token: str,
    zone_name: str,
    zone_id: str = "",
    account_id: str = "",
    rum_site_tag: str = "",
) -> dict[str, Any]:
    """Fetch Cloudflare Zone Traffic + RUM Web Analytics + AI Crawler stats."""
    if not token:
        return {"status": "missing_token", "error": "CLOUDFLARE_API_TOKEN not configured"}

    out: dict[str, Any] = {"status": "ok", "zone_name": zone_name, "errors": {}}
    headers = {"Authorization": f"Bearer {token}"}

    # Auto-discover zone_id and account_id if omitted
    if not zone_id or not account_id:
        try:
            zres = http_json(
                f"https://api.cloudflare.com/client/v4/zones?name={urllib.parse.quote(zone_name)}",
                headers=headers,
            )
            zones = zres.get("result") or []
            if zones:
                zone_id = zone_id or str(zones[0].get("id") or "")
                account_id = account_id or str((zones[0].get("account") or {}).get("id") or "")
        except Exception as exc:
            out["errors"]["zone_lookup"] = str(exc)

    out["zone_id"] = zone_id
    out["account_id"] = account_id

    if not rum_site_tag and account_id:
        try:
            rres = http_json(
                f"https://api.cloudflare.com/client/v4/accounts/{account_id}/rum/site_info/list",
                headers=headers,
            )
            for site in rres.get("result") or []:
                host = str(site.get("host") or site.get("site_name") or "")
                if zone_name in host or site.get("auto_install"):
                    rum_site_tag = str(site.get("site_tag") or "")
                    if zone_name in host:
                        break
        except Exception as exc:
            out["errors"]["rum_site_lookup"] = str(exc)
    out["rum_site_tag"] = rum_site_tag

    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    since_24h = (now - dt.timedelta(hours=24)).strftime("%Y-%m-%dT%H:%M:%SZ")
    until_now = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    since_7d_date = (now.date() - dt.timedelta(days=7)).strftime("%Y-%m-%d")
    until_date = (now.date() + dt.timedelta(days=1)).strftime("%Y-%m-%d")
    since_7d_dt = (now - dt.timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")

    if zone_id:
        zone_q = """
        query($zoneTag: string!, $since24h: Time!, $untilNow: Time!, $since7d: Date!, $untilDate: Date!) {
          viewer {
            zones(filter: { zoneTag: $zoneTag }) {
              h24: httpRequests1hGroups(limit: 48, filter: { datetime_geq: $since24h, datetime_lt: $untilNow }) {
                sum {
                  requests
                  cachedRequests
                  bytes
                  cachedBytes
                  pageViews
                  responseStatusMap { edgeResponseStatus requests }
                }
                uniq { uniques }
              }
              d7: httpRequests1dGroups(limit: 14, filter: { date_geq: $since7d, date_lt: $untilDate }) {
                dimensions { date }
                sum {
                  requests
                  cachedRequests
                  bytes
                  cachedBytes
                  pageViews
                  responseStatusMap { edgeResponseStatus requests }
                }
                uniq { uniques }
              }
            }
          }
        }
        """
        try:
            data = cf_graphql(
                token,
                zone_q,
                {
                    "zoneTag": zone_id,
                    "since24h": since_24h,
                    "untilNow": until_now,
                    "since7d": since_7d_date,
                    "untilDate": until_date,
                },
            )
            zones = ((data.get("viewer") or {}).get("zones")) or []
            if zones:
                out["traffic_24h"] = summarize_cf_http_groups(zones[0].get("h24") or [])
                d7_groups = zones[0].get("d7") or []
                out["traffic_7d"] = summarize_cf_http_groups(d7_groups)
                out["traffic_daily"] = [
                    {
                        "date": (g.get("dimensions") or {}).get("date"),
                        **summarize_cf_http_groups([g]),
                    }
                    for g in sorted(d7_groups, key=lambda x: str((x.get("dimensions") or {}).get("date")))
                ]
        except Exception as exc:
            out["errors"]["zone_traffic"] = str(exc)

    if account_id:
        rum_filter_base = {"bot": 0}
        if rum_site_tag:
            rum_filter_base["siteTag"] = rum_site_tag

        rum_q = """
        query(
          $accountTag: string!,
          $pFilter24h: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject,
          $pFilter7d: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject,
          $perfFilter24h: AccountRumPerformanceEventsAdaptiveGroupsFilter_InputObject,
          $perfFilter7d: AccountRumPerformanceEventsAdaptiveGroupsFilter_InputObject
        ) {
          viewer {
            accounts(filter: { accountTag: $accountTag }) {
              p24: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $pFilter24h) {
                count
                sum { visits }
              }
              p7d: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $pFilter7d) {
                count
                sum { visits }
              }
              refs24h: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $pFilter24h, orderBy: [sum_visits_DESC]) {
                count
                sum { visits }
                dimensions { refererHost }
              }
              countries24h: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $pFilter24h, orderBy: [sum_visits_DESC]) {
                count
                sum { visits }
                dimensions { countryName }
              }
              countries7d: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $pFilter7d, orderBy: [sum_visits_DESC]) {
                count
                sum { visits }
                dimensions { countryName }
              }
              paths7d: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $pFilter7d, orderBy: [sum_visits_DESC]) {
                count
                sum { visits }
                dimensions { requestPath }
              }
              refs7d: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $pFilter7d, orderBy: [sum_visits_DESC]) {
                count
                sum { visits }
                dimensions { refererHost }
              }
              perf24h: rumPerformanceEventsAdaptiveGroups(limit: 1, filter: $perfFilter24h) {
                count
                quantiles {
                  pageLoadTimeP75
                  firstPaintP75
                  firstContentfulPaintP75
                  pageRenderTimeP75
                  requestTimeP75
                  responseTimeP75
                }
              }
              perf7d: rumPerformanceEventsAdaptiveGroups(limit: 1, filter: $perfFilter7d) {
                count
                quantiles {
                  pageLoadTimeP75
                  firstPaintP75
                  firstContentfulPaintP75
                  pageRenderTimeP75
                  requestTimeP75
                  responseTimeP75
                }
              }
              perfCountries7d: rumPerformanceEventsAdaptiveGroups(limit: 8, filter: $perfFilter7d, orderBy: [count_DESC]) {
                count
                dimensions { countryName }
                quantiles { pageLoadTimeP75 }
              }
            }
          }
        }
        """
        try:
            f24 = {**rum_filter_base, "datetime_geq": since_24h, "datetime_lt": until_now}
            f7 = {**rum_filter_base, "datetime_geq": since_7d_dt, "datetime_lt": until_now}
            data = cf_graphql(
                token,
                rum_q,
                {
                    "accountTag": account_id,
                    "pFilter24h": f24,
                    "pFilter7d": f7,
                    "perfFilter24h": f24,
                    "perfFilter7d": f7,
                },
            )
            accts = ((data.get("viewer") or {}).get("accounts")) or []
            if accts:
                a = accts[0]
                out["rum"] = {
                    "h24": (a.get("p24") or [{}])[0] if a.get("p24") else {},
                    "d7": (a.get("p7d") or [{}])[0] if a.get("p7d") else {},
                    "perf_24h": (a.get("perf24h") or [{}])[0] if a.get("perf24h") else {},
                    "perf_7d": (a.get("perf7d") or [{}])[0] if a.get("perf7d") else {},
                    "referrers_24h": a.get("refs24h") or [],
                    "countries_24h": a.get("countries24h") or [],
                    "countries_7d": a.get("countries7d") or [],
                    "perf_countries_7d": a.get("perfCountries7d") or [],
                    "paths_7d": a.get("paths7d") or [],
                    "referrers_7d": a.get("refs7d") or [],
                }
        except Exception as exc:
            out["errors"]["rum"] = str(exc)

        cwv_q = """
        query($accountTag: string!, $filter7d: AccountRumWebVitalsEventsAdaptiveGroupsFilter_InputObject) {
          viewer {
            accounts(filter: { accountTag: $accountTag }) {
              cwv7d: rumWebVitalsEventsAdaptiveGroups(limit: 1, filter: $filter7d) {
                count
                sum {
                  lcpGood lcpNeedsImprovement lcpPoor lcpTotal
                  inpGood inpNeedsImprovement inpPoor inpTotal
                  clsGood clsNeedsImprovement clsPoor clsTotal
                }
                quantiles {
                  largestContentfulPaintP50
                  largestContentfulPaintP75
                  interactionToNextPaintP75
                  cumulativeLayoutShiftP75
                  timeToFirstByteP75
                  lcpElementRenderDelayP75
                }
              }
            }
          }
        }
        """
        try:
            cwv_filter = {**rum_filter_base, "datetime_geq": since_7d_dt, "datetime_lt": until_now}
            data = cf_graphql(token, cwv_q, {"accountTag": account_id, "filter7d": cwv_filter})
            accts = ((data.get("viewer") or {}).get("accounts")) or []
            if accts:
                out["cwv_7d"] = (accts[0].get("cwv7d") or [{}])[0] if accts[0].get("cwv7d") else {}
        except Exception as exc:
            out["errors"]["cwv"] = str(exc)

    return out


ORIGIN_PYTHON = r"""
import glob, gzip, json, os, re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

now = datetime.now(timezone.utc)
res = {"utc_now": now.strftime("%Y-%m-%d %H:%M:%S UTC")}

# 1. NAV refresh log (last 20 lines)
try:
    with open("/var/log/jijin-nav-refresh.log", "r", encoding="utf-8", errors="replace") as f:
        lines = [l.rstrip("\n") for l in f]
    res["nav_log_tail"] = lines[-20:]
except Exception as e:
    res["nav_log_error"] = str(e)

# 2. Fund profiles
try:
    with open("/var/lib/jijinGuzhi/fund-profiles.json", "r", encoding="utf-8") as f:
        profiles = json.load(f)
    items = list(profiles.items()) if isinstance(profiles, dict) else [(p.get("code", str(i)), p) for i, p in enumerate(profiles)]
    nd_counts = Counter()
    lagging = defaultdict(list)
    for code, info in items:
        if isinstance(info, dict):
            nd = info.get("navDate")
            nd_counts[nd] += 1
            lagging[nd].append(code)
    top_nd = max(nd_counts.keys(), key=lambda k: str(k or "")) if nd_counts else None
    res["fund_profiles"] = {
        "total": len(items),
        "nav_dates": dict(nd_counts),
        "lagging": {str(k): sorted(v) for k, v in lagging.items() if k != top_nd},
    }
except Exception as e:
    res["fund_profiles_error"] = str(e)

# 3. Static files & sitemaps
static_info = {}
for rel in ["sitemap.xml", "sitemap-zh.xml", "sitemap-en.xml", "sitemap-pages.xml", "zh/fund-catalog-snapshot.json", "zh/fund-name-index.json", "zh/fund-name-index.json.gz"]:
    p = os.path.join("/var/www/jijinGuzhi", rel)
    if os.path.exists(p):
        st = os.stat(p)
        item = {
            "size": st.st_size,
            "mtime": datetime.fromtimestamp(st.st_mtime, timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        }
        if rel.endswith(".xml"):
            with open(p, "r", encoding="utf-8", errors="replace") as f:
                item["locs"] = len(re.findall(r"<loc>(.*?)</loc>", f.read()))
        static_info[rel] = item
res["static_files"] = static_info

# 4. Nginx access logs (last 3 UTC dates)
target_days = {(now - timedelta(days=i)).strftime("%d/%b/%Y") for i in range(3)}
cutoff = (now - timedelta(days=3)).timestamp()
relevant_logs = [lf for lf in sorted(glob.glob("/var/log/nginx/access.log*")) if os.stat(lf).st_mtime >= cutoff]
log_re = re.compile(r'^(\S+) \S+ \S+ \[([^\]]+)\] "([^"]*)" (\d{3}) (\d+) "([^"]*)" "([^"]*)"')

bot_patterns = [
    ("googlebot", re.compile(r"googlebot|google-inspectiontool|storebot-google|googleother", re.I)),
    ("bingbot", re.compile(r"bingbot|adidxbot", re.I)),
    ("yandexbot", re.compile(r"yandex", re.I)),
    ("applebot", re.compile(r"applebot", re.I)),
    ("pinterest", re.compile(r"pinterest", re.I)),
    ("ahrefsbot", re.compile(r"ahrefsbot", re.I)),
    ("semrushbot", re.compile(r"semrushbot", re.I)),
    ("oai-searchbot", re.compile(r"oai-searchbot", re.I)),
]

daily_status = defaultdict(Counter)
daily_total = Counter()
daily_bots = defaultdict(lambda: defaultdict(Counter))
daily_google_paths = defaultdict(Counter)
daily_google_spoof = Counter()
daily_bing_paths = defaultdict(Counter)
daily_api = defaultdict(lambda: defaultdict(Counter))
daily_calm_page = defaultdict(lambda: {"status": Counter(), "ips": set()})
daily_meditation = defaultdict(lambda: defaultdict(lambda: {"status": Counter(), "ips": set()}))

for lf in relevant_logs:
    opener = gzip.open if lf.endswith(".gz") else open
    with opener(lf, "rt", encoding="utf-8", errors="replace") as f:
        for line in f:
            m = log_re.match(line)
            if not m:
                continue
            ip, ts, req, status, size, ref, ua = m.groups()
            day = ts.split(":")[0]
            if day not in target_days:
                continue
            daily_total[day] += 1
            daily_status[day][status] += 1
            parts = req.split(" ")
            path = parts[1] if len(parts) >= 2 else req
            clean_path = path.split("?", 1)[0]
            is_bot_ua = False
            for bname, bre in bot_patterns:
                if bre.search(ua):
                    is_bot_ua = True
                    if bname == "googlebot" and not ip.startswith("66.249."):
                        if status != "444":
                            daily_google_spoof[day] += 1
                        break
                    daily_bots[day][bname][status] += 1
                    if bname == "googlebot" and status != "444":
                        daily_google_paths[day][(status, path)] += 1
                    if bname == "bingbot" and status != "444":
                        daily_bing_paths[day][(status, path)] += 1
                    break
            if clean_path in ("/zh/calm.html", "/zh/calm") and not is_bot_ua and status != "444":
                daily_calm_page[day]["status"][status] += 1
                daily_calm_page[day]["ips"].add(ip)
            elif clean_path.startswith("/api/meditation/"):
                action = clean_path.split("/api/meditation/", 1)[1].strip("/")
                if action == "status":
                    action = "status_room" if "room=" in path else "status_badge"
                daily_meditation[day][action]["status"][status] += 1
                daily_meditation[day][action]["ips"].add(ip)
            for prefix in ["/api/tx-quote", "/api/sina-fund", "/api/server-time", "/api/meditation", "/api/fund-valuation", "/api/market-delay", "/api/market"]:
                if path.startswith(prefix):
                    daily_api[day][prefix][status] += 1
                    break

days_out = {}
for day in sorted(daily_total.keys(), key=lambda d: datetime.strptime(d, "%d/%b/%Y")):
    days_out[day] = {
        "total": daily_total[day],
        "status": dict(daily_status[day]),
        "bots": {b: dict(c) for b, c in sorted(daily_bots[day].items())},
        "googlebot_spoof_non444": daily_google_spoof[day],
        "googlebot_non444": {f"{s} {p}": c for (s, p), c in daily_google_paths[day].most_common(15)},
        "bingbot_non444": {f"{s} {p}": c for (s, p), c in daily_bing_paths[day].most_common(15)},
        "calm_page": {
            "status": dict(daily_calm_page[day]["status"]),
            "uniq_ips": len(daily_calm_page[day]["ips"]),
        },
        "meditation": {
            act: {"status": dict(d["status"]), "uniq_ips": len(d["ips"])}
            for act, d in sorted(daily_meditation[day].items())
        },
        "api": {k: dict(v) for k, v in sorted(daily_api[day].items())},
    }
res["nginx_daily"] = days_out

# 5. Error logs (current + .1)
err_out = {}
for rel_err in ["/var/log/nginx/error.log", "/var/log/nginx/error.log.1"]:
    if os.path.exists(rel_err):
        cnt = 0
        kinds = Counter()
        with open(rel_err, "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                cnt += 1
                if "upstream timed out" in line:
                    m_u = re.search(r'request: "([^"]+)"', line)
                    kinds["upstream_timeout:" + (m_u.group(1).split("?")[0] if m_u else "")] += 1
                elif "access forbidden by rule" in line:
                    kinds["access_forbidden_by_rule"] += 1
                elif "bad key share" in line or "SSL_do_handshake" in line:
                    kinds["ssl_handshake_noise"] += 1
                else:
                    msg = re.sub(r"\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2} \[\w+\] \d+#\d+: (?:\*\d+ )?", "", line).split(", client:")[0].strip()
                    kinds[msg[:80]] += 1
        err_out[os.path.basename(rel_err)] = {"total": cnt, "top": dict(kinds.most_common(10))}
res["error_logs"] = err_out

# 6. Product event funnel (/var/lib/jijinGuzhi/meditation/events/events-*.jsonl) + push log
try:
    ev_allowed = ("fund_search", "holding_add", "penetration_run", "reconcile_view", "push_subscribe", "share_click")
    ev_files = sorted(glob.glob("/var/lib/jijinGuzhi/meditation/events/events-*.jsonl"))[-14:]
    ev_totals = {k: 0 for k in ev_allowed}
    ev_daily = []
    ev_real = 0
    ev_demo = 0
    for ef in ev_files:
        dstr = os.path.basename(ef).replace("events-", "").replace(".jsonl", "")
        dc = {k: 0 for k in ev_allowed}
        d_real = 0
        d_demo = 0
        d_codes = Counter()
        with open(ef, "r", encoding="utf-8", errors="replace") as f:
            for raw in f:
                raw = raw.strip()
                if not raw:
                    continue
                try:
                    rec = json.loads(raw)
                except Exception:
                    continue
                ev = rec.get("event")
                if ev not in dc:
                    continue
                dc[ev] += 1
                ev_totals[ev] += 1
                if rec.get("isDemo"):
                    d_demo += 1
                    ev_demo += 1
                else:
                    d_real += 1
                    ev_real += 1
                code = str(rec.get("code") or "")
                if code:
                    d_codes[code] += 1
        ev_daily.append({
            "date": dstr,
            "total": d_real + d_demo,
            "real": d_real,
            "demo": d_demo,
            "events": dc,
            "top_codes": dict(d_codes.most_common(5)),
        })
    push_last = None
    if os.path.exists("/var/log/jijin-push.log"):
        with open("/var/log/jijin-push.log", "r", encoding="utf-8", errors="replace") as f:
            plines = [l.strip() for l in f if l.strip()]
        if plines:
            try:
                push_last = json.loads(plines[-1])
            except Exception:
                push_last = {"raw": plines[-1][:120]}
    res["product_events"] = {
        "days": len(ev_daily),
        "total": ev_real + ev_demo,
        "real": ev_real,
        "demo": ev_demo,
        "totals": ev_totals,
        "daily": ev_daily,
        "push_last": push_last,
    }
except Exception as e:
    res["product_events_error"] = str(e)

print(json.dumps(res, ensure_ascii=False))
"""


def fetch_origin(ssh_host: str) -> dict[str, Any]:
    """Run read-only SSH inspection on origin server."""
    try:
        proc = subprocess.run(
            ["ssh", "-o", "ConnectTimeout=12", "-o", "BatchMode=yes", ssh_host, "python3 -"],
            input=ORIGIN_PYTHON,
            text=True,
            capture_output=True,
            timeout=35,
        )
        if proc.returncode != 0:
            return {"status": "error", "error": (proc.stderr or proc.stdout).strip()[:400]}
        return {"status": "ok", **json.loads(proc.stdout)}
    except Exception as exc:
        return {"status": "error", "error": str(exc)}


def us_to_ms(val: Any) -> str:
    if val is None:
        return "—"
    try:
        return f"{round(float(val) / 1000.0):,} ms"
    except Exception:
        return str(val)


def fmt_cwv_pct(good: Any, ni: Any, poor: Any, total: Any) -> str:
    t = int(total or 0)
    if t <= 0:
        return "无样本"
    g, n, p = int(good or 0), int(ni or 0), int(poor or 0)
    return f"好 {round(g / t * 100)}%({g}) / 需改进 {round(n / t * 100)}%({n}) / 差 {round(p / t * 100)}%({p})"


def format_mb(num_bytes: int) -> str:
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def render_markdown(data: dict[str, Any]) -> str:
    lines: list[str] = []
    lines.append(f"# 快速只读数据快报：113688.xyz（{data['generated_at_pst']}）")
    lines.append("")
    lines.append(f"- **生成耗时**：`{data['elapsed_sec']:.2f}s`（并行 API + 源站只读 SSH，零浏览器截图开销）")

    # 1. Bing
    bing = data.get("bing") or {}
    lines.append("")
    lines.append("## 1. Bing Webmaster API")
    if bing.get("status") != "ok":
        lines.append(f"- **状态**：未配置或读取失败（`{bing.get('error')}`）")
    else:
        s = bing.get("summary") or {}
        if s:
            ctr30 = (s["d30_clicks"] / s["d30_impressions"] * 100) if s["d30_impressions"] else 0.0
            ctr7 = (s["d7_clicks"] / s["d7_impressions"] * 100) if s["d7_impressions"] else 0.0
            lines.append(f"- **最新出数日期**：`{s.get('latest_date')}`")
            lines.append(
                f"- **最近 30 天**（`{s['d30_start']} – {s['d30_end']}`）：点击 **{s['d30_clicks']}** / 曝光 **{s['d30_impressions']}** / CTR **{ctr30:.2f}%**"
            )
            lines.append(
                f"- **最近 7 天**（`{s['d7_start']} – {s['d7_end']}`）：点击 **{s['d7_clicks']}** / 曝光 **{s['d7_impressions']}** / CTR **{ctr7:.2f}%**"
            )
        daily = bing.get("daily") or []
        if daily:
            recent_seq = " · ".join(f"`{r['date'][5:]}` {r['clicks']}/{r['impressions']}" for r in daily[-10:])
            lines.append(f"- **近 10 天逐日（点击/曝光）**：{recent_seq}")
        top_q = bing.get("top_queries") or []
        if top_q:
            q_str = " · ".join(
                f"`{r['query']}`({r['clicks']}/{r['impressions']}/#{r['avg_position']})"
                for r in top_q[:10]
            )
            lines.append(f"- **曝光前 10 词**：{q_str}")
        clicked_q = bing.get("clicked_queries") or []
        if clicked_q:
            cq_str = " · ".join(f"`{r['query']}`({r['clicks']}/{r['impressions']})" for r in clicked_q[:12])
            lines.append(f"- **有点击查询**：{cq_str}")
        top_p = bing.get("top_pages") or []
        if top_p:
            p_str = " · ".join(f"`{r['url'].replace('https://113688.xyz', '')}`({r['clicks']}/{r['impressions']}/#{r['avg_position']})" for r in top_p[:8])
            lines.append(f"- **热门网页**：{p_str}")
        crawl = bing.get("recent_crawl") or []
        if crawl:
            lc = crawl[-1]
            lines.append(f"- **最新抓取快照（`{lc['date']}`）**：InIndex **{lc['in_index']}** / Crawled {lc['crawled_pages']} / Errors {lc['crawl_errors']}")
        sitemaps = bing.get("sitemaps") or []
        if sitemaps:
            for sm in sitemaps:
                lines.append(f"- **Sitemap**：`{sm['url']}`（{sm['status']} · {sm['url_count']} URLs · 上次抓取 {sm['last_crawled']}）")
        if bing.get("errors"):
            lines.append(f"- **部分接口告警**：{bing['errors']}")

    # 2. Cloudflare
    cf = data.get("cloudflare") or {}
    lines.append("")
    lines.append("## 2. Cloudflare GraphQL API")
    if cf.get("status") != "ok":
        lines.append(f"- **状态**：未配置或读取失败（`{cf.get('error')}`）")
    else:
        t24 = cf.get("traffic_24h") or {}
        t7 = cf.get("traffic_7d") or {}
        if t24:
            st = t24["status"]
            lines.append(
                f"- **24 小时全站请求**：总请求 **{t24['requests']}**（缓存率 {t24['bytes_cached_pct']}% · 传输 {format_mb(t24['bytes'])}）· "
                f"`2xx:{st['2xx']} / 3xx:{st['3xx']} / 4xx:{st['4xx']} / 5xx:{st['5xx']} ({t24['rate_5xx_pct']}%)`"
            )
        if t7:
            st = t7["status"]
            lines.append(
                f"- **7 天全站请求**：总请求 **{t7['requests']}**（缓存率 {t7['bytes_cached_pct']}% · 传输 {format_mb(t7['bytes'])}）· "
                f"`2xx:{st['2xx']} / 3xx:{st['3xx']} / 4xx:{st['4xx']} / 5xx:{st['5xx']} ({t7['rate_5xx_pct']}%)`"
            )
        rum = cf.get("rum") or {}
        if rum:
            h24 = rum.get("h24") or {}
            d7 = rum.get("d7") or {}
            p24q = (rum.get("perf_24h") or {}).get("quantiles") or {}
            p7q = (rum.get("perf_7d") or {}).get("quantiles") or {}
            h24_v = (h24.get("sum") or {}).get("visits", 0)
            h24_pv = h24.get("count", 0)
            d7_v = (d7.get("sum") or {}).get("visits", 0)
            d7_pv = d7.get("count", 0)
            lines.append(
                f"- **Web Analytics（排除机器人）**：24h Visits **{h24_v}** / PV **{h24_pv}**（Load P75: `{us_to_ms(p24q.get('pageLoadTimeP75'))}` · FCP: `{us_to_ms(p24q.get('firstContentfulPaintP75'))}` · Processing: `{us_to_ms(p24q.get('pageRenderTimeP75'))}`）"
            )
            lines.append(
                f"  - 7d Visits **{d7_v}** / PV **{d7_pv}**（Load P75: `{us_to_ms(p7q.get('pageLoadTimeP75'))}` · FCP: `{us_to_ms(p7q.get('firstContentfulPaintP75'))}` · Processing: `{us_to_ms(p7q.get('pageRenderTimeP75'))}`）"
            )
            r24 = rum.get("referrers_24h") or []
            if r24:
                r24_str = " · ".join(
                    f"`{(x.get('dimensions') or {}).get('refererHost') or '直接'}`:{(x.get('sum') or {}).get('visits')}/{x.get('count')}"
                    for x in r24[:5]
                )
                lines.append(f"- **24h 来源（Visits/PV）**：{r24_str}")
            r7 = rum.get("referrers_7d") or []
            if r7:
                r_str = " · ".join(
                    f"`{(x.get('dimensions') or {}).get('refererHost') or '直接'}`:{(x.get('sum') or {}).get('visits')}/{x.get('count')}"
                    for x in r7[:6]
                )
                lines.append(f"- **7d 来源（Visits/PV）**：{r_str}")
            perf_c7 = {
                (x.get("dimensions") or {}).get("countryName"): (x.get("quantiles") or {}).get("pageLoadTimeP75")
                for x in (rum.get("perf_countries_7d") or [])
            }
            c7 = rum.get("countries_7d") or []
            if c7:
                c_str = " · ".join(
                    f"{(x.get('dimensions') or {}).get('countryName')}:{(x.get('sum') or {}).get('visits')}/{x.get('count')}({us_to_ms(perf_c7.get((x.get('dimensions') or {}).get('countryName')))})"
                    for x in c7[:5]
                )
                lines.append(f"- **7d 国家（Visits/PV/LoadP75）**：{c_str}")
            paths7 = rum.get("paths_7d") or []
            if paths7:
                pt_str = " · ".join(
                    f"`{(x.get('dimensions') or {}).get('requestPath')}`:{(x.get('sum') or {}).get('visits')}/{x.get('count')}"
                    for x in paths7[:6]
                )
                lines.append(f"- **7d 热门路径**：{pt_str}")
        cwv = cf.get("cwv_7d") or {}
        if cwv:
            q = cwv.get("quantiles") or {}
            s = cwv.get("sum") or {}
            lines.append(
                f"- **7d CWV**：LCP {fmt_cwv_pct(s.get('lcpGood'), s.get('lcpNeedsImprovement'), s.get('lcpPoor'), s.get('lcpTotal'))}（P50 `{us_to_ms(q.get('largestContentfulPaintP50'))}` / P75 `{us_to_ms(q.get('largestContentfulPaintP75'))}` / TTFB `{us_to_ms(q.get('timeToFirstByteP75'))}` / Render `{us_to_ms(q.get('lcpElementRenderDelayP75'))}`）"
            )
            lines.append(
                f"  - INP {fmt_cwv_pct(s.get('inpGood'), s.get('inpNeedsImprovement'), s.get('inpPoor'), s.get('inpTotal'))}（P75 `{us_to_ms(q.get('interactionToNextPaintP75'))}`） · CLS {fmt_cwv_pct(s.get('clsGood'), s.get('clsNeedsImprovement'), s.get('clsPoor'), s.get('clsTotal'))}（P75 `{q.get('cumulativeLayoutShiftP75')}`）"
            )
        if cf.get("errors"):
            lines.append(f"- **部分接口告警**：{cf['errors']}")

    # 3. Origin SSH
    origin = data.get("origin") or {}
    lines.append("")
    lines.append("## 3. 源站只读 SSH 核查")
    if origin.get("status") != "ok":
        lines.append(f"- **状态**：读取失败（`{origin.get('error')}`）")
    else:
        fp = origin.get("fund_profiles") or {}
        lines.append(f"- **基金净值状态（共 {fp.get('total')} 只）**：`{fp.get('nav_dates')}`")
        nginx = origin.get("nginx_daily") or {}
        for day, info in nginx.items():
            st = info.get("status") or {}
            c5 = sum(int(v) for k, v in st.items() if str(k).startswith("5"))
            bots = info.get("bots") or {}
            g_cnt = sum((bots.get("googlebot") or {}).values()) - (bots.get("googlebot") or {}).get("444", 0)
            g_spoof = int(info.get("googlebot_spoof_non444") or 0)
            g_label = f"`{g_cnt}`（伪造 UA `{g_spoof}`）" if g_spoof else f"`{g_cnt}`"
            b_cnt = sum((bots.get("bingbot") or {}).values()) - (bots.get("bingbot") or {}).get("444", 0)
            lines.append(
                f"- **Nginx `{day}`**：总请求 **{info.get('total')}**（`200`: {st.get('200', 0)}, `301`: {st.get('301', 0)}, `444`: {st.get('444', 0)}, `499`: {st.get('499', 0)}, **`5xx`: {c5}**）· 真爬（Google `66.249.*` 非444）Google {g_label} / Bing `{b_cnt}`"
            )
            if info.get("googlebot_non444"):
                lines.append(f"  - Googlebot 路径：`{info['googlebot_non444']}`")
            if info.get("bingbot_non444"):
                lines.append(f"  - Bingbot 路径：`{info['bingbot_non444']}`")
            cp = info.get("calm_page") or {}
            med = info.get("meditation") or {}
            if cp.get("status") or med:
                med_parts = []
                for act in ("status_badge", "status_room", "heartbeat", "leave", "complete"):
                    ad = med.get(act)
                    if ad:
                        st_s = "/".join(f"{k}:{v}" for k, v in sorted((ad.get("status") or {}).items()))
                        med_parts.append(f"`{act}` {st_s} ({ad.get('uniq_ips', 0)} IP)")
                cp_st = "/".join(f"{k}:{v}" for k, v in sorted((cp.get("status") or {}).items())) or "0"
                med_str = " · ".join(med_parts) if med_parts else "无"
                lines.append(f"  - 静坐室：`/zh/calm.html` {cp_st} ({cp.get('uniq_ips', 0)} IP) | `/api/meditation/*` {med_str}")
        errs = origin.get("error_logs") or {}
        lines.append(f"- **Nginx error.log**：`{errs}`")
        pe = origin.get("product_events") or {}
        if pe:
            lines.append("")
            lines.append("## 4. 产品核心埋点（`/api/event` 近 14 天）")
            t = pe.get("totals") or {}
            lines.append(
                f"- **累计（{pe.get('days', 0)} 个有数日）**：总计 **{pe.get('total', 0)}**（真实 `{pe.get('real', 0)}` / 示例 `{pe.get('demo', 0)}`）· "
                f"`search:{t.get('fund_search', 0)} / add:{t.get('holding_add', 0)} / penet:{t.get('penetration_run', 0)} / "
                f"recon:{t.get('reconcile_view', 0)} / push:{t.get('push_subscribe', 0)} / share:{t.get('share_click', 0)}`"
            )
            daily_ev = pe.get("daily") or []
            if daily_ev:
                seq = " · ".join(
                    f"`{d['date'][5:]}` {d['total']}(s{d['events']['fund_search']}/a{d['events']['holding_add']}/r{d['events']['reconcile_view']}/sh{d['events']['share_click']})"
                    for d in daily_ev[-7:]
                )
                lines.append(f"- **近 7 个有数日明细**：{seq}")
            pl = pe.get("push_last")
            if isinstance(pl, dict):
                lines.append(f"- **最新 Web Push 调度**：`eligible={pl.get('eligible', 0)} / sent={pl.get('sent', 0)} / skipped={pl.get('skipped')}`")

    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Fast read-only daily metrics collector for 113688.xyz")
    parser.add_argument("--env-file", default=str(DEFAULT_ENV_FILE), help="Path to local env file with API keys")
    parser.add_argument("--json", action="store_true", help="Output raw JSON instead of Markdown")
    parser.add_argument("--out", default="", help="Optional path to write report")
    args = parser.parse_args()

    t0 = dt.datetime.now(dt.timezone.utc)
    env_vars = load_env_file(Path(args.env_file))

    bing_key = get_cfg(env_vars, "BING_API_KEY", "BING_WEBMASTER_API_KEY")
    site_url = get_cfg(env_vars, "BING_SITE_URL", default=DEFAULT_SITE_URL)
    cf_token = get_cfg(env_vars, "CLOUDFLARE_API_TOKEN", "CF_API_TOKEN")
    cf_zone_name = get_cfg(env_vars, "CLOUDFLARE_ZONE_NAME", default=DEFAULT_ZONE_NAME)
    cf_zone_id = get_cfg(env_vars, "CLOUDFLARE_ZONE_ID", "CF_ZONE_ID")
    cf_account_id = get_cfg(env_vars, "CLOUDFLARE_ACCOUNT_ID", "CF_ACCOUNT_ID")
    cf_rum_site_tag = get_cfg(env_vars, "CLOUDFLARE_RUM_SITE_TAG", "CF_RUM_SITE_TAG")
    ssh_host = get_cfg(env_vars, "ORIGIN_SSH_HOST", default=DEFAULT_SSH_HOST)

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        f_bing = pool.submit(fetch_bing, bing_key, site_url)
        f_cf = pool.submit(fetch_cloudflare, cf_token, cf_zone_name, cf_zone_id, cf_account_id, cf_rum_site_tag)
        f_origin = pool.submit(fetch_origin, ssh_host)
        bing_res = f_bing.result()
        cf_res = f_cf.result()
        origin_res = f_origin.result()

    elapsed = (dt.datetime.now(dt.timezone.utc) - t0).total_seconds()
    pst_tz = dt.timezone(dt.timedelta(hours=-8))
    payload = {
        "generated_at_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "generated_at_pst": dt.datetime.now(pst_tz).strftime("%Y-%m-%d %H:%M:%S PST"),
        "elapsed_sec": round(elapsed, 2),
        "bing": bing_res,
        "cloudflare": cf_res,
        "origin": origin_res,
    }

    output = json.dumps(payload, ensure_ascii=False, indent=2) if args.json else render_markdown(payload)
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(output, encoding="utf-8")
    sys.stdout.write(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
