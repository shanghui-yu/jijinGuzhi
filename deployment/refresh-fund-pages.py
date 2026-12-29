#!/usr/bin/env python3
"""
Nightly official NAV, 30-day model calibration, close-snapshot & SSR page updater for 113688.xyz.
Runs directly on the origin server via cron so:
  - /zh/fund/<code>.html, /zh/index.html, guzhi2.html, sitemap*.xml stay fresh
  - /zh/fund-catalog-snapshot.json provides pre-computed structural profiles,
    30-day regression calibrations, backtest reviews, and 15:00 live close pairs
  - --capture-close records 15:02 CST intraday close estimates for real live reconciliation
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import html
import json
import math
import os
import re
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

SITE_URL = "https://113688.xyz"
INDEXNOW_KEY = "1152e64f2c9f6076f568e9dfe349bc24"
DEFAULT_WEB_ROOT = "/var/www/jijinGuzhi"
DEFAULT_STATE_FILE = "/var/lib/jijinGuzhi/fund-profiles.json"
DEFAULT_CLOSE_FILE = "/var/lib/jijinGuzhi/close-estimates.json"

NAV_SOURCE_OVERRIDES = {
    "005827": "https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_CWZB.php?symbol=005827",
    "012348": "https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_ZCPZ.php?symbol=012348",
    "000961": "https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_SGSH.php?symbol=000961",
}

STYLE_FACTOR_ETFS = [
    {"code": "510300", "symbol": "sh510300", "name": "沪深300ETF"},
    {"code": "563300", "symbol": "sh563300", "name": "中证2000ETF"},
    {"code": "511380", "symbol": "sh511380", "name": "可转债ETF"},
    {"code": "511260", "symbol": "sh511260", "name": "十年国债ETF"},
]

INDEX_QUOTE_EXACT_MAP = {
    "000300": {"txSymbol": "sh000300", "klineSymbol": "sh000300", "market": "CN", "isProxyETF": False},
    "000905": {"txSymbol": "sh000905", "klineSymbol": "sh000905", "market": "CN", "isProxyETF": False},
    "000852": {"txSymbol": "sh000852", "klineSymbol": "sh000852", "market": "CN", "isProxyETF": False},
    "000016": {"txSymbol": "sh000016", "klineSymbol": "sh000016", "market": "CN", "isProxyETF": False},
    "000688": {"txSymbol": "sh000688", "klineSymbol": "sh000688", "market": "CN", "isProxyETF": False},
    "000991": {"txSymbol": "sh000991", "klineSymbol": "sh000991", "market": "CN", "isProxyETF": False},
    "000932": {"txSymbol": "sh000932", "klineSymbol": "sh000932", "market": "CN", "isProxyETF": False},
    "000922": {"txSymbol": "sh000922", "klineSymbol": "sh000922", "market": "CN", "isProxyETF": False},
    "HSTECH": {"txSymbol": "r_hkHSTECH", "klineSymbol": "hkHSTECH", "market": "HK", "isProxyETF": False},
    "HSI": {"txSymbol": "r_hkHSI", "klineSymbol": "hkHSI", "market": "HK", "isProxyETF": False},
    "HSCEI": {"txSymbol": "r_hkHSCEI", "klineSymbol": "hkHSCEI", "market": "HK", "isProxyETF": False},
    "H30007": {"txSymbol": "sh516920", "klineSymbol": "sh516920", "market": "CN", "isProxyETF": True},
    "930652": {"txSymbol": "sz159997", "klineSymbol": "sz159997", "market": "CN", "isProxyETF": True},
    "930651": {"txSymbol": "sz159998", "klineSymbol": "sz159998", "market": "CN", "isProxyETF": True},
    "931594": {"txSymbol": "sh562420", "klineSymbol": "sh562420", "market": "CN", "isProxyETF": True},
    "AU9999": {"txSymbol": "sz159937", "klineSymbol": "sz159937", "market": "CN", "isProxyETF": True},
}

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
CODE_RE = re.compile(r"^\d{6}$")
BEIJING_TZ = timezone(timedelta(hours=8))

EASTMONEY_MOBILE_HEADERS = {
    "User-Agent": "okhttp/3.12.13",
    "Referer": "https://mpservice.com/516939c37bdb4ba2b1138c50cf69a2e1/release/pages/home/index",
    "Accept": "application/json, text/plain, */*",
    "Cache-Control": "no-cache",
}
EASTMONEY_WEB_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Referer": "https://fundf10.eastmoney.com/",
    "Accept": "application/json, text/plain, */*",
    "Cache-Control": "no-cache",
}
SINA_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Referer": "https://finance.sina.com.cn/",
    "Cache-Control": "no-cache",
}
_EASTMONEY_RATE_LOCK = threading.Lock()
_EASTMONEY_NEXT_AT = 0.0
EASTMONEY_MIN_INTERVAL_SEC = 0.25


def _pace_eastmoney(url: str) -> None:
    global _EASTMONEY_NEXT_AT
    if "fundmobapi.eastmoney.com" not in url:
        return
    with _EASTMONEY_RATE_LOCK:
        now = time.monotonic()
        wait = _EASTMONEY_NEXT_AT - now
        if wait > 0:
            time.sleep(wait)
        _EASTMONEY_NEXT_AT = max(now, _EASTMONEY_NEXT_AT) + EASTMONEY_MIN_INTERVAL_SEC


def log(msg: str) -> None:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    print(f"[{ts}] {msg}", flush=True)


def beijing_today() -> str:
    return datetime.now(BEIJING_TZ).strftime("%Y-%m-%d")


def fetch_text(url: str, timeout: int = 12, retries: int = 2, encoding: str = "utf-8", headers: dict | None = None) -> str:
    req_headers = {"User-Agent": "Mozilla/5.0", "Cache-Control": "no-cache"}
    if headers:
        req_headers.update(headers)
    last_err = None
    for attempt in range(retries + 1):
        try:
            _pace_eastmoney(url)
            req = urllib.request.Request(url, headers=req_headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}")
                return resp.read().decode(encoding, errors="replace")
        except urllib.error.HTTPError as err:
            last_err = err
            if attempt < retries and err.code in (403, 429, 500, 502, 503, 504):
                time.sleep(0.8 * (2 ** attempt))
                continue
            if attempt >= retries or err.code not in (403, 429, 500, 502, 503, 504):
                break
        except Exception as err:
            last_err = err
            if attempt < retries:
                time.sleep(0.8 * (2 ** attempt))
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


def fetch_json(url: str, timeout: int = 12, retries: int = 2, headers: dict | None = None) -> dict:
    return json.loads(fetch_text(url, timeout=timeout, retries=retries, headers=headers))


def escape_html(value: str) -> str:
    return html.escape(str(value), quote=True)


def infer_category(name: str, linked_etf: str | None, top_holdings: list) -> str:
    if any(k in name for k in ("债券", "纯债", "短债")):
        return "债券基金"
    if linked_etf or "联接" in name:
        return "ETF联接"
    if "QDII" in name or "沪港深" in name:
        return "港股/跨境混合"
    if "指数" in name or "LOF" in name:
        return "指数基金"
    if top_holdings:
        return "主动偏股混合"
    return "公募基金"


def nullable_float(value) -> float | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text or text in ("--", "null", "None"):
        return None
    try:
        num = float(text)
        return num if math.isfinite(num) else None
    except (TypeError, ValueError):
        return None


def resolve_stock_quote_meta(raw_code, raw_exch=None) -> dict:
    code = str(raw_code or "").strip()
    exch = "" if raw_exch is None else str(raw_exch).strip()
    if not code or exch == "--":
        return {"symbol": None, "txSymbol": None, "klineSymbol": None, "market": None}
    if exch == "116" or (not exch and re.match(r"^\d{5}$", code)):
        hk_code = code.zfill(5)
        return {"symbol": None, "txSymbol": f"r_hk{hk_code}", "klineSymbol": f"hk{hk_code}", "market": "HK"}
    if exch in ("105", "106", "107"):
        ticker = code.split(".")[0].strip().upper()
        if re.match(r"^[A-Z]{1,8}$", ticker):
            return {"symbol": None, "txSymbol": f"us{ticker}", "klineSymbol": None, "market": "US"}
        return {"symbol": None, "txSymbol": None, "klineSymbol": None, "market": None}
    symbol = None
    if re.match(r"^6\d{5}$", code):
        symbol = f"sh{code}"
    elif re.match(r"^[03]\d{5}$", code):
        symbol = f"sz{code}"
    elif re.match(r"^(?:[48]\d{5}|92\d{4})$", code):
        symbol = f"bj{code}"
    kline_symbol = symbol if symbol and not symbol.startswith("bj") else None
    return {"symbol": symbol, "txSymbol": symbol, "klineSymbol": kline_symbol, "market": "CN" if symbol else None}


def resolve_index_quote_target(index_code: str, index_name: str = "") -> dict | None:
    code = str(index_code or "").strip().upper()
    if not code or code == "--":
        return None
    if code in INDEX_QUOTE_EXACT_MAP:
        return {**INDEX_QUOTE_EXACT_MAP[code], "indexCode": code, "indexName": index_name}
    if re.match(r"^(?:399\d{3}|98\d{4})$", code):
        return {"txSymbol": f"sz{code}", "klineSymbol": f"sz{code}", "market": "CN", "isProxyETF": False, "indexCode": code, "indexName": index_name}
    if re.match(r"^899\d{3}$", code):
        return {"txSymbol": f"bj{code}", "klineSymbol": None, "market": "CN", "isProxyETF": False, "indexCode": code, "indexName": index_name}
    if re.match(r"^000\d{3}$", code):
        return {"txSymbol": f"sh{code}", "klineSymbol": f"sh{code}", "market": "CN", "isProxyETF": False, "indexCode": code, "indexName": index_name}
    return None


def fetch_fund_mobile(endpoint: str, code: str, extra: dict | None = None) -> dict:
    params = {
        "FCODE": code,
        "plat": "Android",
        "appType": "ttjj",
        "product": "EFund",
        "Version": "6.5.5",
        "deviceid": "ttjj_android_1",
    }
    if extra:
        params.update(extra)
    qs = urllib.parse.urlencode(params)
    payload = fetch_json(
        f"https://fundmobapi.eastmoney.com/FundMNewApi/{endpoint}?{qs}",
        timeout=12,
        retries=2,
        headers=EASTMONEY_MOBILE_HEADERS,
    )
    if payload.get("Success") is not True or payload.get("ErrCode") != 0:
        raise RuntimeError(f"{endpoint} returned ErrCode={payload.get('ErrCode')}")
    return payload


def fetch_sina_official_navs(codes: list[str]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    valid_codes = [c for c in codes if CODE_RE.match(str(c or ""))]
    for i in range(0, len(valid_codes), 30):
        chunk = valid_codes[i:i + 30]
        symbols = ",".join(f"f_{c}" for c in chunk)
        try:
            text = fetch_text(
                f"https://hq.sinajs.cn/list={symbols}",
                timeout=12,
                retries=2,
                encoding="gb18030",
                headers=SINA_HEADERS,
            )
            for match in re.finditer(r'var\s+hq_str_f_(\d{6})="([^"]*)";', text):
                code = match.group(1)
                fields = match.group(2).split(",")
                if len(fields) < 5:
                    continue
                name = fields[0].strip()
                nav = nullable_float(fields[1])
                prev_nav = nullable_float(fields[3])
                pdate = fields[4].strip()
                if not DATE_RE.match(pdate) or nav is None or nav <= 0:
                    continue
                nav_chgrt = round((nav / prev_nav - 1.0) * 100.0, 2) if prev_nav and prev_nav > 0 else None
                found[code] = {
                    "FCODE": code,
                    "SHORTNAME": name,
                    "NAV": f"{nav:.4f}",
                    "PDATE": pdate,
                    "NAVCHGRT": nav_chgrt,
                }
        except Exception as err:
            log(f"WARN sina official NAV fallback failed: {err}")
    return found


def fetch_tencent_daily_returns(kline_symbol: str, kline_cache: dict[str, dict[str, float]], limit: int = 45, cache_lock: threading.Lock | None = None) -> dict[str, float]:
    if not kline_symbol:
        return {}
    if cache_lock:
        with cache_lock:
            if kline_symbol in kline_cache:
                return kline_cache[kline_symbol]
    elif kline_symbol in kline_cache:
        return kline_cache[kline_symbol]
    returns: dict[str, float] = {}
    try:
        param = urllib.parse.quote(f"{kline_symbol},day,,,{limit},qfq", safe="")
        url = f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={param}"
        payload = fetch_json(url, timeout=6, retries=1)
        obj = (payload.get("data") or {}).get(kline_symbol) or {}
        bars = obj.get("qfqday") or obj.get("day") or []
        prev_close = None
        for bar in bars:
            if not isinstance(bar, list) or len(bar) < 3:
                continue
            d = str(bar[0] or "")
            close = nullable_float(bar[2])
            if not DATE_RE.match(d) or close is None or close <= 0:
                continue
            if prev_close is not None and prev_close > 0:
                returns[d] = (close / prev_close - 1.0) * 100.0
            prev_close = close
    except Exception:
        pass
    if cache_lock:
        with cache_lock:
            kline_cache[kline_symbol] = returns
    else:
        kline_cache[kline_symbol] = returns
    return returns


def fetch_fund_nav_history(code: str, limit: int = 45) -> dict[str, dict]:
    history: dict[str, dict] = {}
    try:
        payload = fetch_fund_mobile("FundMNHisNetList", code, {"pageIndex": "1", "pageSize": str(limit)})
        datas = payload.get("Datas") or []
        for row in datas:
            d = str(row.get("FSRQ") or "")
            nav = nullable_float(row.get("DWJZ"))
            pct = nullable_float(row.get("JZZZL"))
            if DATE_RE.match(d) and nav is not None and nav > 0:
                history[d] = {"nav": nav, "pct": pct}
    except Exception:
        pass
    if history:
        return history
    try:
        page_size = min(max(int(limit), 1), 40)
        qs = urllib.parse.urlencode({
            "fundCode": code,
            "pageIndex": "1",
            "pageSize": str(page_size),
        })
        payload = fetch_json(
            f"https://api.fund.eastmoney.com/f10/lsjz?{qs}",
            timeout=12,
            retries=1,
            headers=EASTMONEY_WEB_HEADERS,
        )
        rows = ((payload.get("Data") or {}).get("LSJZList")) or []
        for row in rows:
            d = str(row.get("FSRQ") or "")
            nav = nullable_float(row.get("DWJZ"))
            pct = nullable_float(row.get("JZZZL"))
            if DATE_RE.match(d) and nav is not None and nav > 0:
                history[d] = {"nav": nav, "pct": pct}
    except Exception:
        pass
    return history


def fetch_etf_daily_returns(etf_code: str, nav_cache: dict[str, dict[str, float]], limit: int = 45, cache_lock: threading.Lock | None = None) -> dict[str, float]:
    key = f"nav:{etf_code}"
    if cache_lock:
        with cache_lock:
            if key in nav_cache:
                return nav_cache[key]
    elif key in nav_cache:
        return nav_cache[key]
    hist = fetch_fund_nav_history(etf_code, limit=limit)
    rets = {d: v["pct"] for d, v in hist.items() if v.get("pct") is not None}
    if cache_lock:
        with cache_lock:
            nav_cache[key] = rets
    else:
        nav_cache[key] = rets
    return rets


def needs_style_model(profile: dict) -> bool:
    ftype = profile.get("ftype") or ""
    if "货币" in ftype or "理财" in ftype:
        return False
    disclosure = profile.get("disclosure") or {}
    if disclosure.get("etfSymbol"):
        return False
    idx_code = profile.get("indexCode") or ""
    if ("指数" in ftype or idx_code) and idx_code and resolve_index_quote_target(idx_code, profile.get("indexName") or ""):
        return False
    rows = disclosure.get("rows") or []
    valid_weight_sum = sum(
        (r.get("weight") or 0.0)
        for r in rows
        if (r.get("txSymbol") or r.get("symbol")) and r.get("weight") is not None
    )
    stock_ratio = profile.get("stockRatio")
    is_bond_or_mix = ("债券" in ftype or "偏债" in ftype) and not (stock_ratio is not None and stock_ratio >= 25)
    return valid_weight_sum < 25 or is_bond_or_mix


def _build_backtest_review(mode: str, dates: list[str], preds: list[float], actuals: list[float], nav_history: dict[str, dict], r2: float, mae: float) -> dict:
    days = []
    abs_errs = []
    hits_05 = 0
    for d, pred, actual in zip(dates, preds, actuals):
        dev = pred - actual
        abs_errs.append(abs(dev))
        if abs(dev) <= 0.5:
            hits_05 += 1
        official_nav = (nav_history.get(d) or {}).get("nav")
        days.append({
            "date": d,
            "estPct": round(pred, 3),
            "officialPct": round(actual, 3),
            "officialNav": round(official_nav, 4) if official_nav else None,
            "deviation": round(dev, 3),
        })
    days.reverse()  # newest first
    n = len(days)
    return {
        "mode": mode,
        "sampleDays": n,
        "r2": round(r2, 3),
        "mae": round(mae, 3),
        "maxAbsDev": round(max(abs_errs), 3) if abs_errs else 0.0,
        "hitRate05": round((hits_05 / n) * 100.0, 1) if n else 0.0,
        "days": days,
    }


def calibrate_fund_regression(mode: str, fund_returns: dict[str, float], primary_series: dict[str, float], benchmark_series: dict[str, float] | None, nav_history: dict[str, dict], today: str) -> tuple[dict | None, dict | None]:
    if not fund_returns or not primary_series:
        return None, None
    dates = sorted(
        d for d in fund_returns
        if DATE_RE.match(d) and d < today and d in primary_series
    )
    if len(dates) < 15:
        return None, None
    window = dates[-30:]
    n = len(window)
    y = [fund_returns[d] for d in window]
    x1 = [primary_series[d] for d in window]
    has_bench = mode == "holdings" and benchmark_series is not None and all(d in benchmark_series for d in window)
    x2 = [benchmark_series[d] for d in window] if has_bench else None

    clamp = lambda v, lo, hi: max(lo, min(hi, v))
    beta1 = 1.0
    beta2 = 0.0

    if mode in ("etf", "index"):
        lam = 2.0
        sxx = sum(v * v for v in x1)
        sxy = sum(vx * vy for vx, vy in zip(x1, y))
        beta1 = clamp((sxy + lam * 1.0) / (sxx + lam), 0.75, 1.08)
    elif has_bench and x2 is not None:
        lam = 3.0
        a11 = lam + sum(v * v for v in x1)
        a12 = sum(v1 * v2 for v1, v2 in zip(x1, x2))
        a22 = lam + sum(v * v for v in x2)
        b1 = lam * 1.0 + sum(v1 * vy for v1, vy in zip(x1, y))
        b2 = sum(v2 * vy for v2, vy in zip(x2, y))
        det = a11 * a22 - a12 * a12
        if abs(det) > 1e-9:
            beta1 = clamp((b1 * a22 - b2 * a12) / det, 0.25, 1.35)
            beta2 = clamp((a11 * b2 - a12 * b1) / det, -0.30, 0.85)
    else:
        lam = 3.0
        sxx = sum(v * v for v in x1)
        sxy = sum(vx * vy for vx, vy in zip(x1, y))
        beta1 = clamp((sxy + lam * 1.0) / (sxx + lam), 0.25, 1.35)

    preds = [beta1 * x1[i] + (beta2 * x2[i] if has_bench and x2 is not None else 0.0) for i in range(n)]
    abs_errs = [abs(y[i] - preds[i]) for i in range(n)]
    mean_y = sum(y) / n
    ss_res = sum((y[i] - preds[i]) ** 2 for i in range(n))
    ss_tot = sum((y[i] - mean_y) ** 2 for i in range(n))
    r2 = max(-1.0, 1.0 - ss_res / ss_tot) if ss_tot > 1e-6 else 1.0
    mae30 = sum(abs_errs) / n
    split = max(0, n - 10)
    recent_errs = abs_errs[split:]
    prior_errs = abs_errs[:split]
    mae10 = sum(recent_errs) / len(recent_errs)
    mae_prior = (sum(prior_errs) / len(prior_errs)) if prior_errs else mae10

    drift_suspected = (
        mode == "holdings"
        and mae10 >= 0.65
        and (mae10 > 1.6 * max(mae_prior, 0.25) or r2 < 0.55 or beta1 < 0.55)
    )
    if mode in ("etf", "index"):
        confidence = "high" if mae30 < 0.35 else "medium"
    else:
        confidence = "low" if (drift_suspected or mae10 >= 0.85) else ("high" if (mae10 < 0.45 and r2 >= 0.78) else "medium")

    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    cal = {
        "mode": mode,
        "sampleDays": n,
        "beta1": round(beta1, 4),
        "beta2": round(beta2, 4),
        "r2": round(r2, 3),
        "mae30": round(mae30, 3),
        "mae10": round(mae10, 3),
        "maePrior": round(mae_prior, 3),
        "driftSuspected": drift_suspected,
        "confidence": confidence,
        "calibratedAt": now_ms,
    }
    backtest = _build_backtest_review(mode, window, preds, y, nav_history, r2, mae30)
    cal["hitRate05"] = backtest["hitRate05"]
    cal["maxAbsDev"] = backtest["maxAbsDev"]
    return cal, backtest


def calibrate_style_regression(fund_returns: dict[str, float], factor_series_map: dict[str, dict[str, float]], nav_history: dict[str, dict], today: str) -> tuple[dict | None, dict | None]:
    active_defs = [d for d in STYLE_FACTOR_ETFS if len(factor_series_map.get(d["code"], {})) >= 15]
    if not active_defs:
        return None, None
    dates = sorted(
        d for d in fund_returns
        if DATE_RE.match(d) and d < today and all(d in factor_series_map[df["code"]] for df in active_defs)
    )
    if len(dates) < 15:
        return None, None
    window = dates[-30:]
    n = len(window)
    p = len(active_defs)
    y = [fund_returns[d] for d in window]
    X = [[factor_series_map[df["code"]][d] for df in active_defs] for d in window]

    lam = 2.0
    A = [[(lam if i == j else 0.0) for j in range(p)] for i in range(p)]
    b = [0.0] * p
    for r in range(n):
        for i in range(p):
            b[i] += X[r][i] * y[r]
            for j in range(p):
                A[i][j] += X[r][i] * X[r][j]

    for i in range(p):
        max_row = max(range(i, p), key=lambda r: abs(A[r][i]))
        if max_row != i:
            A[i], A[max_row] = A[max_row], A[i]
            b[i], b[max_row] = b[max_row], b[i]
        piv = A[i][i]
        if abs(piv) < 1e-9:
            return None, None
        for j in range(i, p):
            A[i][j] /= piv
        b[i] /= piv
        for k in range(p):
            if k == i:
                continue
            factor = A[k][i]
            for j in range(i, p):
                A[k][j] -= factor * A[i][j]
            b[k] -= factor * b[i]

    clamp = lambda v, lo, hi: max(lo, min(hi, v))
    betas = [round(clamp(v, -0.45, 1.35), 4) for v in b]
    preds = [sum(betas[j] * X[r][j] for j in range(p)) for r in range(n)]
    abs_errs = [abs(y[r] - preds[r]) for r in range(n)]
    mean_y = sum(y) / n
    ss_res = sum((y[r] - preds[r]) ** 2 for r in range(n))
    ss_tot = sum((y[r] - mean_y) ** 2 for r in range(n))
    r2 = max(-1.0, 1.0 - ss_res / ss_tot) if ss_tot > 1e-6 else 1.0
    if r2 < 0.45:
        return None, None

    mae30 = sum(abs_errs) / n
    split = max(0, n - 10)
    recent_errs = abs_errs[split:]
    prior_errs = abs_errs[:split]
    mae10 = sum(recent_errs) / len(recent_errs)
    mae_prior = (sum(prior_errs) / len(prior_errs)) if prior_errs else mae10
    drift_suspected = mae10 >= 0.65 and mae10 > 1.6 * max(mae_prior, 0.25)
    confidence = "high" if (not drift_suspected and r2 >= 0.80 and mae10 < 0.45) else ("medium" if (r2 >= 0.65 and mae10 < 0.80) else "low")

    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    cal = {
        "mode": "style",
        "sampleDays": n,
        "factors": [{**df, "beta": betas[i]} for i, df in enumerate(active_defs)],
        "beta1": betas[0] if len(betas) > 0 else 0.0,
        "beta2": betas[1] if len(betas) > 1 else 0.0,
        "r2": round(r2, 3),
        "mae30": round(mae30, 3),
        "mae10": round(mae10, 3),
        "maePrior": round(mae_prior, 3),
        "driftSuspected": drift_suspected,
        "confidence": confidence,
        "calibratedAt": now_ms,
    }
    backtest = _build_backtest_review("style", window, preds, y, nav_history, r2, mae30)
    cal["hitRate05"] = backtest["hitRate05"]
    cal["maxAbsDev"] = backtest["maxAbsDev"]
    return cal, backtest


def compute_drawdown_recovery(nav_history: dict[str, dict]) -> dict | None:
    rows = sorted(
        (d, v["nav"], v.get("pct"))
        for d, v in nav_history.items()
        if v and v.get("nav") and v["nav"] > 0
    )
    if len(rows) < 20:
        return None

    wealth = [1.0]
    for i in range(1, len(rows)):
        pct = rows[i][2]
        if pct is not None and pct > -95.0:
            wealth.append(wealth[-1] * (1.0 + pct / 100.0))
        else:
            wealth.append(wealth[-1] * (rows[i][1] / rows[i - 1][1]))

    peak_val = wealth[0]
    peak_idx = 0
    trough_val = wealth[0]
    trough_idx = 0
    in_dip = False
    max_dd = 0.0
    recovered_days: list[int] = []
    dip_count5 = 0

    for i, w in enumerate(wealth):
        if w >= peak_val:
            if in_dip:
                dip_count5 += 1
                recovered_days.append(max(1, i - trough_idx))
            peak_val = w
            peak_idx = i
            trough_val = w
            trough_idx = i
            in_dip = False
        else:
            dd = (w / peak_val - 1.0) * 100.0
            if dd < max_dd:
                max_dd = dd
            if w < trough_val:
                trough_val = w
                trough_idx = i
            if dd <= -5.0:
                in_dip = True

    if in_dip:
        dip_count5 += 1
    current_dd = (wealth[-1] / peak_val - 1.0) * 100.0

    def _median_int(vals: list[int]) -> int | None:
        if not vals:
            return None
        s = sorted(vals)
        return int(s[len(s) // 2])

    sharp_thresh = -2.0
    sharp_indices = [i for i in range(1, len(rows)) if rows[i][2] is not None and rows[i][2] <= -2.0]
    if not sharp_indices:
        sharp_thresh = -1.5
        sharp_indices = [i for i in range(1, len(rows)) if rows[i][2] is not None and rows[i][2] <= -1.5]

    sharp_rec_days: list[int] = []
    for idx in sharp_indices:
        pre_level = wealth[idx - 1]
        for j in range(idx + 1, len(wealth)):
            if wealth[j] >= pre_level:
                sharp_rec_days.append(j - idx)
                break

    return {
        "sampleDays": len(rows),
        "maxDrawdownPct": round(max_dd, 2),
        "currentDrawdownPct": round(current_dd, 2),
        "dipCount5": dip_count5,
        "recoveredCount5": len(recovered_days),
        "medianRecoveryDays5": _median_int(recovered_days),
        "sharpThreshold": sharp_thresh,
        "sharpDropCount": len(sharp_indices),
        "sharpDropRecovered": len(sharp_rec_days),
        "sharpDropMedianDays": _median_int(sharp_rec_days),
    }


def compute_calibration_and_backtest(code: str, structural: dict, nav_history: dict[str, dict], kline_cache: dict[str, dict[str, float]], today: str, cache_lock: threading.Lock | None = None) -> tuple[dict | None, dict | None]:
    fund_returns = {d: v["pct"] for d, v in nav_history.items() if v.get("pct") is not None}
    if len(fund_returns) < 15:
        return None, None

    disclosure = structural.get("disclosure") or {}
    etf_code = disclosure.get("etfCode") or ""
    etf_symbol = disclosure.get("etfSymbol") or ""
    etf_kline = etf_symbol if etf_symbol and not etf_symbol.startswith("bj") else ""
    index_code = structural.get("indexCode") or ""
    index_name = structural.get("indexName") or ""
    idx_target = resolve_index_quote_target(index_code, index_name) if index_code else None
    ftype = structural.get("ftype") or ""
    fund_ratio = structural.get("fundRatio")
    stock_ratio = structural.get("stockRatio")

    if etf_kline:
        raw_etf = fetch_etf_daily_returns(etf_code, kline_cache, 45, cache_lock) if etf_code else {}
        if len(raw_etf) < 15:
            raw_etf = fetch_tencent_daily_returns(etf_kline, kline_cache, 45, cache_lock)
        if fund_ratio is not None and fund_ratio > 50:
            w_etf = min(0.99, (fund_ratio + max(0.0, stock_ratio or 0.0)) / 100.0)
        elif stock_ratio is not None and stock_ratio > 50:
            w_etf = min(0.99, stock_ratio / 100.0)
        else:
            w_etf = 0.94
        primary = {d: w_etf * v for d, v in raw_etf.items()}
        return calibrate_fund_regression("etf", fund_returns, primary, None, nav_history, today)

    if ("指数" in ftype or index_code) and idx_target:
        raw_idx: dict[str, float] = {}
        if idx_target.get("isProxyETF"):
            proxy_code = re.sub(r"^[a-z]+", "", idx_target["txSymbol"])
            raw_idx = fetch_etf_daily_returns(proxy_code, kline_cache, 45, cache_lock)
        if len(raw_idx) < 15 and idx_target.get("klineSymbol"):
            raw_idx = fetch_tencent_daily_returns(idx_target["klineSymbol"], kline_cache, 45, cache_lock)
        w_idx = min(0.99, stock_ratio / 100.0) if (stock_ratio is not None and stock_ratio > 50) else 0.94
        primary = {d: w_idx * v for d, v in raw_idx.items()}
        return calibrate_fund_regression("index", fund_returns, primary, None, nav_history, today)

    if needs_style_model(structural):
        factor_series_map = {
            df["code"]: fetch_etf_daily_returns(df["code"], kline_cache, 45, cache_lock)
            for df in STYLE_FACTOR_ETFS
        }
        return calibrate_style_regression(fund_returns, factor_series_map, nav_history, today)

    rows = disclosure.get("rows") or []
    if rows and not ("债券" in ftype or "货币" in ftype):
        if any(r.get("market") == "US" for r in rows):
            return None, None
        kline_rows = [r for r in rows if r.get("klineSymbol") and (r.get("weight") or 0) > 0]
        if not kline_rows:
            return None, None
        series_pairs = [(r, fetch_tencent_daily_returns(r["klineSymbol"], kline_cache, 45, cache_lock)) for r in kline_rows]
        benchmark_series = fetch_tencent_daily_returns("sh000300", kline_cache, 45, cache_lock)
        stock_pct_sum = sum(r["weight"] for r in kline_rows)
        if stock_ratio is not None and stock_ratio > 15:
            w_stock = min(0.98, stock_ratio / 100.0)
        else:
            w_stock = min(0.92, max(stock_pct_sum / 100.0, 0.75))
        primary = {}
        for d in fund_returns:
            if d >= today:
                continue
            w_sum = 0.0
            weighted_ret = 0.0
            for r, ret in series_pairs:
                if d in ret:
                    w_sum += r["weight"]
                    weighted_ret += r["weight"] * ret[d]
            if w_sum >= 25:
                primary[d] = w_stock * (weighted_ret / w_sum)
        return calibrate_fund_regression("holdings", fund_returns, primary, benchmark_series, nav_history, today)

    return None, None


def build_summary(fund: dict) -> str:
    code = fund["code"]
    name = fund["name"]
    nav_date = fund["navDate"]
    nav = fund["nav"]
    nav_change = fund.get("navChange")
    linked_etf = fund.get("linkedETF")
    top_holdings = fund.get("topHoldings") or []
    change_part = f"，日涨跌 {nav_change}" if nav_change else ""
    lead = f"{name}（{code}）最新净值 {nav} 元（{nav_date}{change_part}）。免登录查盘中参考估值，"
    if linked_etf:
        detail = f"跟踪{linked_etf}，支持历史净值与偏差复盘，仅供参考。"
    elif len(top_holdings) >= 3:
        names = "、".join(item["name"] for item in top_holdings[:3])
        detail = f"重仓{names}等，支持重仓穿透与偏差复盘，仅供参考。"
    else:
        detail = "支持前十大重仓穿透与晚间净值偏差复盘，仅供参考。"
    return lead + detail


def fund_deviation_explanation(fund: dict) -> str:
    top_holdings = fund.get("topHoldings") or []
    has_hk = any(re.match(r"^\d{5}$", str(h.get("code", ""))) for h in top_holdings)
    name = fund["name"]
    code = fund["code"]
    if fund.get("linkedETF"):
        return (
            f"{name}（{code}）属于 ETF 联接基金，主要跟踪{fund['linkedETF']}。"
            "盘中估值通常按目标 ETF 实时涨跌估算，而正式净值还会受预留现金比例、大额申赎摊薄及跟踪误差影响。"
        )
    if has_hk or "QDII" in name or "沪港深" in name:
        return (
            f"{name}（{code}）涉及港股或跨境持仓，盘中估值按公开季报前十大重仓推算，"
            "实际正式净值还会受港股/海外交易时段差异、汇率中间价折算以及基金经理季报后调仓影响。"
        )
    hdate = fund.get("holdingsDate") or "最新"
    return (
        f"{name}（{code}）的盘中估值主要依据{hdate}季报披露的前十大重仓股实时涨跌加权估算，"
        "未覆盖全部持仓且存在季报后调仓滞后，正式净值以基金公司当晚公告为准。"
    )


def serialize_json_ld(data: dict) -> str:
    raw = json.dumps(data, ensure_ascii=False, indent=2).replace("</", "<\\/")
    return f'<script type="application/ld+json">\n{raw}\n</script>'


def replace_region(text: str, name: str, content: str) -> str:
    pattern = re.compile(rf"<!--build:{re.escape(name)}-->\n[\s\S]*?\n<!--/build:{re.escape(name)}-->\n")
    matches = list(pattern.finditer(text))
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one build:{name} region; found {len(matches)}")
    replacement = f"<!--build:{name}-->\n{content}\n<!--/build:{name}-->\n"
    return pattern.sub(lambda _: replacement, text, count=1)


def extract_fund_codes(home_html: str) -> list[str]:
    m = re.search(r"<!--build:fund-links-->\n([\s\S]*?)\n<!--/build:fund-links-->", home_html)
    if not m:
        raise ValueError("Missing <!--build:fund-links--> region in zh/index.html")
    raw_matches = re.findall(r'href="/zh/(?:fund/(\d{6})\.html|\?code=(\d{6}))"', m.group(1))
    codes = [a or b for a, b in raw_matches]
    seen = set()
    ordered = []
    for c in codes:
        if c not in seen:
            seen.add(c)
            ordered.append(c)
    if not ordered:
        raise ValueError("No fund codes found in <!--build:fund-links-->")
    return ordered


def format_weight(value) -> str:
    if value is None:
        return ""
    num = float(value)
    return str(int(num)) if num.is_integer() else f"{num:g}"


def format_signed_pct(value, digits: int = 2) -> str:
    if value is None:
        return "—"
    num = float(value)
    if abs(num) < 0.5 * (10 ** (-digits)):
        num = 0.0
    q = Decimal("10") ** (-digits)
    rounded = Decimal.from_float(num).quantize(q, rounding=ROUND_HALF_UP)
    if rounded == 0:
        rounded = Decimal("0").quantize(q)
    return f"{'+' if rounded >= 0 else ''}{rounded}%"


def render_home_ssr_snapshot(profiles: list[dict], snapshot_funds: dict[str, dict]) -> str:
    latest_date = max((p.get("navDate") or "" for p in profiles), default="")
    rows_html = []
    for p in profiles:
        code = p["code"]
        snap = snapshot_funds.get(code) or {}
        bt = snap.get("backtestReview") or {}
        mae_text = f"{bt['mae']:.2f}%" if bt.get("mae") is not None else "—"
        chg = p.get("navChange") or "—"
        chg_cls = "gain" if chg.startswith("+") else ("loss" if chg.startswith("-") else "")
        if p.get("linkedETF"):
            focus = f"跟踪 {escape_html(p['linkedETF'])}"
        elif p.get("topHoldings"):
            focus = "、".join(escape_html(h["name"]) for h in p["topHoldings"][:3])
        else:
            focus = "—"
        rows_html.append(
            f'<tr><td><a href="/zh/fund/{code}.html">{escape_html(p["name"])}</a></td>'
            f'<td><code>{code}</code></td>'
            f'<td>{escape_html(p.get("category") or "")}</td>'
            f'<td class="right">{escape_html(p["nav"])}</td>'
            f'<td class="right {chg_cls}">{escape_html(chg)}</td>'
            f'<td>{focus}</td>'
            f'<td class="right">{mae_text}</td></tr>'
        )
    return "\n".join([
        '        <section class="ssr-summary-skeleton" id="zh-firstpaint-skeleton" aria-label="首屏摘要骨架">',
        '            <div class="ssr-skel-card"><span>今日组合收益</span><strong>准备就绪…</strong></div>',
        '            <div class="ssr-skel-card"><span>重仓穿透检测</span><strong>2–6 只对比</strong></div>',
        '            <div class="ssr-skel-card"><span>15:00 定格对账</span><strong>每晚公开复盘</strong></div>',
        '            <div class="ssr-skel-card"><span>数据隐私存储</span><strong>仅存本机浏览器</strong></div>',
        '        </section>',
        '        <section class="ssr-board-card" id="fund-screener" aria-labelledby="ssr-board-title">',
        '            <div class="ssr-board-head">',
        f'                <h2 id="ssr-board-title">精选 {len(profiles)} 只热门场外基金 · 最新净值与模型精度快照（截至 {escape_html(latest_date)}）</h2>',
        '                <p>本表为服务端预渲染的热门基金最新官方净值与近 30 日模型偏差基线；浏览器加载后会自动切换为实时筛选榜单与盘中估值。全市场任意 6 位基金代码均可在上方搜索框查询。</p>',
        '            </div>',
        '            <div class="ssr-table-wrap">',
        '                <table class="ssr-fund-table">',
        '                    <thead><tr><th>基金名称</th><th>代码</th><th>类型</th><th class="right">最新净值</th><th class="right">日涨跌</th><th>重仓 / 跟踪标的</th><th class="right">30日MAE</th></tr></thead>',
        '                    <tbody>',
        "\n".join(f"                        {r}" for r in rows_html),
        '                    </tbody>',
        '                </table>',
        '            </div>',
        '        </section>',
        '        <section class="ssr-static-card" id="fund-overlap">',
        '            <h2>多基金重仓股穿透与重叠度对比</h2>',
        '            <p>支持输入任意 2–6 只公募基金代码（不限热门榜单），自动读取最新季报前十大重仓股并按等权或投入金额加权汇总，计算每只股票的穿透总仓位与两两基金重合度。热门示例：<a href="/zh/fund/005827.html">易方达蓝筹精选 (005827)</a> · <a href="/zh/fund/161725.html">招商中证白酒 (161725)</a> · <a href="/zh/fund/320007.html">诺安成长 (320007)</a>。</p>',
        '        </section>',
        '        <section class="ssr-static-card" id="my-holdings">',
        '            <h2>本机持仓账本与估值对账</h2>',
        '            <p>无需注册登录，所有持仓金额、分组与估值采样记录仅保存于本机浏览器 localStorage 中，支持随时导出 JSON 备份。</p>',
        '        </section>',
        '        <section class="ssr-static-card" id="calm-room">',
        '            <h2>回撤静坐室（60 秒冷静陪伴）</h2>',
        '            <p>大跌的时候，先来这里坐一会儿再决定卖不卖。匿名同坐、禁言无喊单，展示真实穿透仓位、历史回本周期与今日最大拖累重仓股。<a href="/zh/calm.html">进入 3D 东方水镜回撤静坐室 →</a></p>',
        '        </section>',
        '        <section class="ssr-static-card" id="dca-108">',
        '            <h2>定投 108 挑战</h2>',
        '            <p>每定投一期点亮一颗念珠，108 期圆满成一圈，记录全部保存在本机浏览器。</p>',
        '        </section>',
    ])


def render_fund_ssr_snapshot(fund: dict, snapshot_fund: dict | None, all_profiles: list[dict]) -> str:
    code = fund["code"]
    name = fund["name"]
    snap = snapshot_fund or {}
    disclosure = snap.get("disclosure") or {}
    rows = disclosure.get("rows") or fund.get("topHoldings") or []
    bt = snap.get("backtestReview") or {}
    live_rows = snap.get("liveReview") or []

    holdings_block = ""
    if rows and (not fund.get("linkedETF") or (rows[0].get("weight") or 0) >= 1):
        tr_list = []
        for r in rows[:10]:
            w = r.get("weight")
            w_str = f"{float(w):.2f}%" if w is not None else "—"
            tr_list.append(f'<tr><td>{escape_html(r.get("name") or r.get("code"))}</td><td><code>{escape_html(r.get("code") or "")}</code></td><td class="right">{w_str}</td></tr>')
        holdings_block = "\n".join([
            f'            <h3>{escape_html(name)}（{code}）前十大披露重仓（报告期 {escape_html(disclosure.get("date") or fund.get("holdingsDate") or "最新")}）</h3>',
            '            <div class="ssr-table-wrap"><table class="ssr-fund-table">',
            '                <thead><tr><th>股票名称</th><th>代码</th><th class="right">占净值比</th></tr></thead>',
            '                <tbody>' + "".join(tr_list) + '</tbody>',
            '            </table></div>',
        ])
    elif fund.get("linkedETF"):
        holdings_block = f'            <p>本基金为 ETF 联接基金，主要跟踪 <strong>{escape_html(fund["linkedETF"])}</strong>，盘中估值优先依据目标 ETF 实时 IOPV 与仓位比例联动估算。</p>'

    backtest_block = ""
    if bt and bt.get("days"):
        bt_rows = "".join(
            f'<tr><td>{escape_html(d["date"])}</td>'
            f'<td class="right">{format_signed_pct(d["estPct"], 2)}</td>'
            f'<td class="right">{format_signed_pct(d["officialPct"], 2)}</td>'
            f'<td class="right">{format_signed_pct(d["deviation"], 3)}</td></tr>'
            for d in bt["days"][:30]
        )
        backtest_block = "\n".join([
            f'            <h3>近 {bt["sampleDays"]} 个交易日穿透模型拟合复盘（MAE {bt["mae"]:.3f}% · 偏差 ≤0.5% 命中率 {bt["hitRate05"]:.1f}%）</h3>',
            '            <div class="ssr-table-wrap"><table class="ssr-fund-table">',
            '                <thead><tr><th>净值日期</th><th class="right">模型拟合涨跌</th><th class="right">官方正式涨跌</th><th class="right">日偏差</th></tr></thead>',
            f'                <tbody>{bt_rows}</tbody>',
            '            </table></div>',
        ])

    live_block = ""
    paired_live = [r for r in live_rows if r.get("deviation") is not None][:30]
    if paired_live:
        lr_rows = "".join(
            f'<tr><td>{escape_html(r["date"])}</td>'
            f'<td class="right">{r["estNav"]:.4f}</td>'
            f'<td class="right">{r["officialNav"]:.4f}</td>'
            f'<td class="right">{format_signed_pct(r["deviation"], 3)}</td></tr>'
            for r in paired_live
        )
        live_block = "\n".join([
            '            <h3>服务端 15:00 实盘定格对账记录</h3>',
            '            <div class="ssr-table-wrap"><table class="ssr-fund-table">',
            '                <thead><tr><th>净值日期</th><th class="right">15:00定格估值</th><th class="right">官方净值</th><th class="right">净值偏差</th></tr></thead>',
            f'                <tbody>{lr_rows}</tbody>',
            '            </table></div>',
        ])

    peers = [p for p in all_profiles if p["code"] != code and p.get("category") == fund.get("category")][:6]
    if not peers:
        peers = [p for p in all_profiles if p["code"] != code][:6]
    peer_links = " · ".join(f'<a href="/zh/fund/{p["code"]}.html">{escape_html(p["name"])} ({p["code"]})</a>' for p in peers)

    return "\n".join([
        '        <section class="ssr-board-card" id="fund-dossier-snapshot">',
        f'            <h2>{escape_html(name)}（{code}）重仓明细与估值复盘快照</h2>',
        holdings_block,
        backtest_block,
        live_block,
        '        </section>',
        '        <section class="ssr-static-card" id="fund-dossier-overlap">',
        '            <h2>同类型基金重仓穿透与对比</h2>',
        f'            <p>可将 {escape_html(name)}（{code}）加入重仓穿透对比台，检测隐藏单股集中度。同类热门基金：{peer_links}。</p>',
        '        </section>',
        '        <section class="ssr-static-card" id="fund-dossier-holdings">',
        '            <h2>本机持仓账本</h2>',
        '            <p>支持免登录将本基金加入个人本机持仓账本，实时追踪每日估盈亏与官方对账偏差。</p>',
        '        </section>',
        '        <section class="ssr-static-card" id="fund-dossier-calm">',
        '            <h2>回撤静坐室（60 秒冷静陪伴）</h2>',
        '            <p>大跌的时候，先来这里坐一会儿再决定卖不卖。匿名同坐、禁言无喊单，展示真实穿透仓位、历史回本周期与今日最大拖累重仓股。<a href="/zh/calm.html">进入 3D 东方水镜回撤静坐室 →</a></p>',
        '        </section>',
        '        <section class="ssr-static-card" id="fund-dossier-dca">',
        '            <h2>定投 108 挑战</h2>',
        '            <p>每定投一期点亮一颗念珠，108 期圆满成一圈，记录全部保存在本机浏览器。</p>',
        '        </section>',
    ])


def render_fund_profile(home_html: str, fund: dict, site_url: str = SITE_URL, snapshot_fund: dict | None = None, all_profiles: list[dict] | None = None) -> str:
    code = fund["code"]
    name = fund["name"]
    category = fund.get("category")
    summary = fund["summary"]
    nav_date = fund["navDate"]
    nav = fund["nav"]
    nav_change = fund.get("navChange")
    nav_source = fund["navSource"]
    holdings_date = fund.get("holdingsDate")
    linked_etf = fund.get("linkedETF")
    top_holdings = fund.get("topHoldings") or []
    url = f"{site_url}/zh/fund/{code}.html"

    title = f"{code} {escape_html(name)} 最新净值与盘中估值（免登录）| 持仓视界"
    description = escape_html(summary)
    nav_change_html = f"（日涨跌 {escape_html(nav_change)}）" if nav_change else ""
    has_sig_holdings = bool(top_holdings) and (not linked_etf or (top_holdings[0].get("weight") or 0) >= 1)

    meta_parts = []
    if category:
        meta_parts.append(f"类型：{escape_html(category)}")
    if linked_etf:
        meta_parts.append(f"跟踪目标 ETF：<strong>{escape_html(linked_etf)}</strong>")
    if has_sig_holdings:
        items = "、".join(
            f"{escape_html(h['name'])}" + (f"（{format_weight(h['weight'])}%）" if h.get("weight") is not None else "")
            for h in top_holdings
        )
        prefix = f"{escape_html(holdings_date)} " if holdings_date else ""
        meta_parts.append(f"{prefix}季报前五大重仓：{items}")
    holdings_line = f'\n                <p class="fund-profile-meta">{" · ".join(meta_parts)}</p>' if meta_parts else ""

    deviation_text = fund_deviation_explanation(fund)
    change_note = f"（日涨跌 {nav_change}）" if nav_change else ""
    nav_answer_text = (
        f"{name}（{code}）截至 {nav_date} 的最新官方单位净值为 {nav} 元{change_note}。"
        "交易日盘中 09:30–15:00 可在本页查看实时估值，当日正式净值一般于当晚 19:00–23:30 公布。"
    )

    fund_json_ld = serialize_json_ld({
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": f"{url}#webpage",
                "url": url,
                "name": f"{code} {name} 最新净值与盘中估值",
                "description": summary,
                "inLanguage": "zh-CN",
                "dateModified": nav_date,
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"{url}#breadcrumb",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "基金实时估值", "item": f"{site_url}/zh/"},
                    {"@type": "ListItem", "position": 2, "name": f"{name}（{code}）", "item": url},
                ],
            },
            {
                "@type": "FAQPage",
                "@id": f"{url}#faq",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": f"{name}（{code}）最新官方单位净值是多少？",
                        "acceptedAnswer": {"@type": "Answer", "text": nav_answer_text},
                    },
                    {
                        "@type": "Question",
                        "name": f"为什么 {name}（{code}）盘中估值和正式净值会有偏差？",
                        "acceptedAnswer": {"@type": "Answer", "text": deviation_text},
                    },
                ],
            },
        ],
    })

    out = replace_region(home_html, "zh-jsonld", fund_json_ld)
    if "<!--build:ssr-snapshot-->" in out:
        out = replace_region(out, "ssr-snapshot", render_fund_ssr_snapshot(fund, snapshot_fund, all_profiles or [fund]))
    out = out.replace(
        '<div id="zh-ssr-snapshot" class="ssr-snapshot-wrap">',
        '<div id="zh-ssr-snapshot" class="ssr-snapshot-wrap fund-ssr-dossier" v-pre>',
        1,
    )
    out = re.sub(r'\s*<details class="hot-chips-drawer">[\s\S]*?</details>', "", out, count=1)
    out = re.sub(r'\s*<details class="zh-seo-guide zh-guide-accordion"[\s\S]*?</details>', "", out, count=1)
    out = re.sub(r'\s*<script type="text/x-template" id="zh-workspace-template">[\s\S]*?</script>', "", out, count=1)
    out = re.sub(r'(<title id="page-title">)[^<]*', lambda m: m.group(1) + title, out, count=1)
    out = re.sub(
        r'(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*',
        lambda m: m.group(1) + description,
        out,
    )
    out = re.sub(
        r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*',
        lambda m: m.group(1) + title,
        out,
    )
    out = re.sub(
        r'(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*',
        lambda m: m.group(1) + escape_html(url),
        out,
    )
    style_tag = (
        "<style>#app[v-cloak] .fund-profile { visibility: visible; } "
        ".fund-profile-meta { font-size: 13px; line-height: 1.65; margin-top: 8px; opacity: .9; } "
        ".fund-profile-faq { margin-top: 10px; font-size: 13px; line-height: 1.65; opacity: .88; } "
        ".fund-profile-faq summary { cursor: pointer; font-weight: 600; } "
        ".fund-profile-faq p { margin: 6px 0 0; }</style>\n</head>"
    )
    out = out.replace("</head>", style_tag, 1)

    def hero_repl(m: re.Match) -> str:
        fallback = re.sub(r"<h1\b[^>]*>", '<div class="toolsite-heading">', m.group(1), count=1)
        fallback = fallback.replace("</h1>", "</div>", 1)
        return (
            f'            <div class="fund-profile" v-if="detailCode === \'{code}\'">\n'
            f'                <h1 id="toolsite-title">{escape_html(name)}（{code}）</h1>\n'
            f"                <p>{description}</p>\n"
            f'                <p><time datetime="{nav_date}">{nav_date}</time> 单位净值快照 <strong>{nav} 元</strong>{nav_change_html} · '
            f'<a href="{escape_html(nav_source)}" style="color:inherit;text-decoration:underline">净值来源</a> · <span>估值仅供参考，以官方净值为准</span> '
            f'<button type="button" class="btn btn-primary btn-sm fund-today-card-btn" id="fund-profile-today-card" @click="openSingleFundTodayCard(\'{code}\')">生成今日卡</button></p>{holdings_line}\n'
            f'                <details class="fund-profile-faq">\n'
            f"                    <summary>{escape_html(name)}（{code}）估值偏差与净值更新说明</summary>\n"
            f"                    <p>{escape_html(nav_answer_text)}</p>\n"
            f"                    <p>{escape_html(deviation_text)} 延伸阅读："
            f'<a href="/learn/valuation-gap.html" style="color:inherit;text-decoration:underline">盘中估值偏差原因</a> · '
            f'<a href="/learn/top-holdings.html" style="color:inherit;text-decoration:underline">重仓股披露如何影响估值</a></p>\n'
            f"                </details>\n"
            f"            </div>\n"
            f"            <template v-else>{fallback}            </template>"
        )

    out, n = re.subn(r"<!--fund-hero-->([\s\S]*?)<!--/fund-hero-->", hero_repl, out, count=1)
    if n != 1:
        raise ValueError("Missing <!--fund-hero--> markers in zh/index.html")
    validate_rendered_fund_html(out, fund, url)
    return out


def validate_rendered_fund_html(page_html: str, fund: dict, url: str) -> None:
    if f'<link rel="canonical" href="{url}">' not in page_html:
        raise ValueError(f"{fund['code']}: canonical validation failed")
    if not re.search(rf'<h1 id="toolsite-title"[^>]*>{re.escape(escape_html(fund["name"]))}（{fund["code"]}）</h1>', page_html):
        raise ValueError(f"{fund['code']}: h1 validation failed")
    if f'<time datetime="{fund["navDate"]}">{fund["navDate"]}</time> 单位净值快照 <strong>{fund["nav"]} 元</strong>' not in page_html:
        raise ValueError(f"{fund['code']}: nav snapshot validation failed")
    m = re.search(
        r'<!--build:zh-jsonld-->\s*<script type="application/ld\+json">\s*([\s\S]*?)\s*</script>\s*<!--/build:zh-jsonld-->',
        page_html,
    )
    if not m:
        raise ValueError(f"{fund['code']}: JSON-LD block missing")
    parsed = json.loads(m.group(1))
    types = [node.get("@type") for node in parsed.get("@graph", [])]
    if types != ["WebPage", "BreadcrumbList", "FAQPage"]:
        raise ValueError(f"{fund['code']}: unexpected JSON-LD types {types}")


def update_sitemap_lastmods(xml_text: str, updates: dict[str, str]) -> str:
    def repl(m: re.Match) -> str:
        loc = m.group(1)
        if loc not in updates:
            return m.group(0)
        new_date = updates[loc]
        block = m.group(0)
        if "<lastmod>" in block:
            return re.sub(r"<lastmod>[^<]+</lastmod>", f"<lastmod>{new_date}</lastmod>", block, count=1)
        return block.replace(f"<loc>{loc}</loc>", f"<loc>{loc}</loc>\n    <lastmod>{new_date}</lastmod>", 1)

    if "<sitemapindex" in xml_text:
        return re.sub(r"  <sitemap>\n    <loc>([^<]+)</loc>[\s\S]*?\n  </sitemap>", repl, xml_text)
    return re.sub(r"  <url>\n    <loc>([^<]+)</loc>[\s\S]*?\n  </url>", repl, xml_text)


def atomic_write(path: str, content: str, gzip_twin: bool = False) -> None:
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".refresh-", dir=parent or ".")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(content)
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, path)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise
    if gzip_twin:
        gz_path = f"{path}.gz"
        gz_fd, gz_tmp = tempfile.mkstemp(prefix=".refresh-gz-", dir=parent or ".")
        try:
            with os.fdopen(gz_fd, "wb") as gz_fh:
                gz_fh.write(gzip.compress(content.encode("utf-8"), compresslevel=9, mtime=0))
            os.chmod(gz_tmp, 0o644)
            os.replace(gz_tmp, gz_path)
        except Exception:
            if os.path.exists(gz_tmp):
                os.unlink(gz_tmp)
            raise


def submit_indexnow(urls: list[str], site_url: str, key: str) -> int:
    host = urllib.parse.urlparse(site_url).netloc
    payload = json.dumps({
        "host": host,
        "key": key,
        "keyLocation": f"{site_url}/{key}.txt",
        "urlList": urls,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.indexnow.org/indexnow",
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "Mozilla/5.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.status


def fetch_intraday_close_estimates(codes: list[str], today: str) -> dict[str, dict]:
    captured: dict[str, dict] = {}
    for i in range(0, len(codes), 30):
        chunk = codes[i:i + 30]
        symbols = ",".join(f"fu_{c}" for c in chunk)
        try:
            text = fetch_text(
                f"http://hq.sinajs.cn/list={symbols}",
                timeout=10,
                retries=1,
                encoding="gb18030",
                headers={"Referer": "https://finance.sina.com.cn/"},
            )
            for match in re.finditer(r'var\s+hq_str_fu_(\d{6})="([^"]*)";', text):
                code = match.group(1)
                fields = match.group(2).split(",")
                if len(fields) < 8 or fields[7] != today:
                    continue
                gsz = nullable_float(fields[2])
                pct = nullable_float(fields[6])
                t = fields[1].strip()
                if gsz and gsz > 0 and pct is not None:
                    captured[code] = {
                        "estNav": round(gsz, 4),
                        "estPct": round(pct, 2),
                        "estTime": f"{today} {t}".strip(),
                        "estSource": "sina",
                    }
        except Exception as err:
            log(f"WARN sina close fetch failed: {err}")

    missing = [c for c in codes if c not in captured]
    for i in range(0, len(missing), 25):
        chunk = missing[i:i + 25]
        qs = urllib.parse.urlencode({
            "FCODES": ",".join(chunk),
            "FIELDS": "FCODE,SHORTNAME,GSZZL,GZTIME,GSZ,NAV,PDATE",
        })
        try:
            payload = fetch_json(f"https://fundcomapi.tiantianfunds.com/mm/newCore/FundValuationLast?{qs}", timeout=10, retries=1)
            for raw in payload.get("data") or []:
                code = str(raw.get("FCODE") or "")
                gztime = str(raw.get("GZTIME") or "")
                gsz = nullable_float(raw.get("GSZ"))
                pct = nullable_float(raw.get("GSZZL"))
                if CODE_RE.match(code) and gztime.startswith(today) and gsz and gsz > 0 and pct is not None:
                    captured[code] = {
                        "estNav": round(gsz, 4),
                        "estPct": round(pct, 2),
                        "estTime": gztime,
                        "estSource": "realtime",
                    }
        except Exception as err:
            log(f"WARN tiantian close fallback failed: {err}")

    return captured


def build_live_review(close_entries: dict[str, dict], nav_history: dict[str, dict], current_nav_date: str, current_nav: float) -> list[dict]:
    rows = []
    for date_str, item in sorted(close_entries.items(), reverse=True)[:90]:
        est_nav = nullable_float(item.get("estNav"))
        est_pct = nullable_float(item.get("estPct"))
        if not est_nav or est_nav <= 0:
            continue
        hist_row = nav_history.get(date_str)
        official_nav = hist_row["nav"] if hist_row else (current_nav if date_str == current_nav_date and current_nav > 0 else None)
        official_pct = hist_row.get("pct") if hist_row else None
        deviation = round((est_nav / official_nav - 1.0) * 100.0, 3) if official_nav and official_nav > 0 else None
        rows.append({
            "date": date_str,
            "estNav": round(est_nav, 4),
            "estPct": round(est_pct, 2) if est_pct is not None else None,
            "estTime": item.get("estTime") or f"{date_str} 15:00:00",
            "estSource": item.get("estSource") or "server-close",
            "officialNav": round(official_nav, 4) if official_nav else None,
            "officialPct": round(official_pct, 2) if official_pct is not None else None,
            "deviation": deviation,
        })
    return rows


def fetch_latest_profiles_and_snapshot(
    codes: list[str],
    existing_by_code: dict[str, dict],
    prev_snapshot_funds: dict[str, dict],
    close_map: dict[str, dict],
) -> tuple[list[dict], dict[str, dict]]:
    nav_by_code = {}
    for i in range(0, len(codes), 30):
        chunk = codes[i:i + 30]
        nav_qs = urllib.parse.urlencode({
            "pageIndex": "1",
            "pageSize": str(max(len(chunk), 30)),
            "plat": "Android",
            "appType": "ttjj",
            "product": "EFund",
            "Version": "6.5.5",
            "deviceid": "ttjj_android_1",
            "Fcodes": ",".join(chunk),
        })
        try:
            nav_payload = fetch_json(
                f"https://fundmobapi.eastmoney.com/FundMNewApi/FundMNFInfo?{nav_qs}",
                headers=EASTMONEY_MOBILE_HEADERS,
            )
            datas = nav_payload.get("Datas")
            if isinstance(datas, list):
                for item in datas:
                    if isinstance(item, dict) and item.get("FCODE"):
                        nav_by_code[str(item["FCODE"])] = item
        except Exception as err:
            log(f"WARN FundMNFInfo batch failed ({err}), will fall back to Sina official NAV")
    missing_nav_codes = [c for c in codes if c not in nav_by_code]
    if missing_nav_codes:
        sina_navs = fetch_sina_official_navs(missing_nav_codes)
        if sina_navs:
            log(f"Recovered {len(sina_navs)}/{len(missing_nav_codes)} official NAVs from Sina fallback.")
            nav_by_code.update(sina_navs)
    if not nav_by_code:
        raise RuntimeError("Empty Datas from Eastmoney FundMNFInfo and Sina official NAV fallback")

    today = beijing_today()
    kline_cache: dict[str, dict[str, float]] = {}
    cache_lock = threading.Lock()
    valid_codes = [c for c in codes if CODE_RE.match(c)]

    def process_one(code: str) -> tuple[str, dict, dict | None]:
        prev = existing_by_code.get(code) or {}
        prev_snap = prev_snapshot_funds.get(code) or {}
        row = nav_by_code.get(code)
        if not row:
            if prev.get("navDate") and prev.get("nav"):
                log(f"WARN {code}: missing from FundMNFInfo, keeping previous snapshot ({prev['navDate']})")
                return code, prev, prev_snap or None
            raise RuntimeError(f"Missing official NAV for {code} and no previous snapshot")

        pdate = str(row.get("PDATE") or "")
        try:
            nav_num = float(row.get("NAV"))
        except (TypeError, ValueError):
            nav_num = 0.0
        if not DATE_RE.match(pdate) or nav_num <= 0:
            if prev.get("navDate") and prev.get("nav"):
                log(f"WARN {code}: invalid NAV/PDATE ({pdate}/{row.get('NAV')}), keeping previous")
                return code, prev, prev_snap or None
            raise RuntimeError(f"Invalid NAV/PDATE for {code}: {pdate} / {row.get('NAV')}")

        if prev.get("navDate") and pdate < prev["navDate"]:
            log(f"WARN {code}: upstream PDATE {pdate} < cached {prev['navDate']}, keeping cached")
            return code, prev, prev_snap or None

        name = str(row.get("SHORTNAME") or prev.get("name") or "").strip()
        nav = f"{nav_num:.4f}"
        nav_change = None
        chg = nullable_float(row.get("NAVCHGRT"))
        if chg is not None:
            nav_change = f"{'+' if chg > 0 else ''}{chg:.2f}%"

        holdings_date = prev.get("holdingsDate")
        linked_etf = prev.get("linkedETF")
        top_holdings = prev.get("topHoldings") or []
        prev_disc = prev_snap.get("disclosure") or {}
        disclosure = dict(prev_disc) if prev_disc else None

        try:
            pos_payload = fetch_fund_mobile("FundMNInverstPosition", code)
            exp = str(pos_payload.get("Expansion") or "")
            if DATE_RE.match(exp):
                holdings_date = exp
            datas = pos_payload.get("Datas") or {}
            etf_name = str(datas.get("ETFSHORTNAME") or "").strip()
            if etf_name:
                linked_etf = etf_name
            raw_etf_code = str(datas.get("ETFCODE") or "").strip()
            etf_code = raw_etf_code if CODE_RE.match(raw_etf_code) else ""
            etf_symbol = ("sh" + etf_code if etf_code.startswith("5") else ("sz" + etf_code if etf_code.startswith("1") else None)) if etf_code else None
            raw_stocks = datas.get("fundStocks")
            if isinstance(raw_stocks, list) and raw_stocks:
                full_rows = []
                for s in raw_stocks[:10]:
                    scode = str(s.get("GPDM") or "").strip()
                    sname = str(s.get("GPJC") or scode).strip()
                    w = nullable_float(s.get("JZBL"))
                    weight = round(w, 2) if (w is not None and 0 <= w <= 100) else None
                    meta = resolve_stock_quote_meta(scode, s.get("NEWTEXCH"))
                    if scode and sname:
                        full_rows.append({"code": scode, "name": sname, "weight": weight, **meta})
                if full_rows:
                    sorted_top = sorted(
                        [{"code": r["code"], "name": r["name"], "weight": r["weight"]} for r in full_rows],
                        key=lambda s: (-(s["weight"] if s["weight"] is not None else -1), s["code"]),
                    )[:5]
                    top_holdings = sorted_top
                    disclosure = {
                        "date": holdings_date,
                        "rows": full_rows,
                        "linkedETF": linked_etf or "",
                        "etfCode": etf_code,
                        "etfSymbol": etf_symbol,
                    }
            elif etf_code or linked_etf:
                disclosure = {
                    "date": holdings_date,
                    "rows": [],
                    "linkedETF": linked_etf or "",
                    "etfCode": etf_code,
                    "etfSymbol": etf_symbol,
                }
        except Exception as err:
            log(f"WARN {code}: holdings fetch failed ({err}), keeping previous holdings")

        stock_ratio = prev_snap.get("stockRatio")
        fund_ratio = prev_snap.get("fundRatio")
        cash_ratio = prev_snap.get("cashRatio")
        alloc_date = prev_snap.get("allocDate")
        try:
            alloc_payload = fetch_fund_mobile("FundMNAssetAllocation", code)
            alloc_list = alloc_payload.get("Datas") or []
            if isinstance(alloc_list, list) and alloc_list:
                latest_alloc = max(alloc_list, key=lambda x: str(x.get("FSRQ") or ""))
                sr = nullable_float(latest_alloc.get("GP"))
                fr = nullable_float(latest_alloc.get("JJ"))
                cr = nullable_float(latest_alloc.get("HB"))
                ad = str(latest_alloc.get("FSRQ") or "")
                if sr is not None:
                    stock_ratio = sr
                if fr is not None:
                    fund_ratio = fr
                if cr is not None:
                    cash_ratio = cr
                if DATE_RE.match(ad):
                    alloc_date = ad
        except Exception:
            pass

        ftype = prev_snap.get("ftype") or ""
        index_code = prev_snap.get("indexCode") or ""
        index_name = prev_snap.get("indexName") or ""
        try:
            det_payload = fetch_fund_mobile("FundMNDetailInformation", code)
            det = det_payload.get("Datas") or {}
            if det.get("FTYPE"):
                ftype = str(det["FTYPE"]).strip()
            raw_idx = str(det.get("INDEXCODE") or "").strip()
            if raw_idx and raw_idx != "--":
                index_code = raw_idx
            raw_idx_name = str(det.get("INDEXNAME") or "").strip()
            if raw_idx_name and raw_idx_name != "--":
                index_name = raw_idx_name
        except Exception:
            pass

        nav_history_long = fetch_fund_nav_history(code, limit=500)
        recent_dates = sorted(nav_history_long.keys(), reverse=True)[:45]
        nav_history = {d: nav_history_long[d] for d in recent_dates}
        structural = {
            "code": code,
            "name": name,
            "ftype": ftype,
            "indexCode": index_code,
            "indexName": index_name,
            "stockRatio": stock_ratio,
            "fundRatio": fund_ratio,
            "cashRatio": cash_ratio,
            "allocDate": alloc_date,
            "disclosure": disclosure,
        }
        cal, backtest = compute_calibration_and_backtest(code, structural, nav_history, kline_cache, today, cache_lock)
        if not cal and prev_snap.get("calibration"):
            cal = prev_snap.get("calibration")
        if not backtest and prev_snap.get("backtestReview"):
            backtest = prev_snap.get("backtestReview")

        drawdown_rec = compute_drawdown_recovery(nav_history_long)
        if not drawdown_rec and prev_snap.get("drawdownRecovery"):
            drawdown_rec = prev_snap.get("drawdownRecovery")

        live_review = build_live_review(close_map.get(code) or {}, nav_history, pdate, nav_num)
        if not live_review and prev_snap.get("liveReview"):
            live_review = prev_snap["liveReview"]

        category = infer_category(name, linked_etf, top_holdings)
        nav_source = (
            NAV_SOURCE_OVERRIDES.get(code)
            or prev.get("navSource")
            or f"https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_LSJZ.php?symbol={code}"
        )
        profile = {
            "code": code,
            "name": name,
            "category": category,
            "navDate": pdate,
            "nav": nav,
            "navSource": nav_source,
        }
        if nav_change:
            profile["navChange"] = nav_change
        if holdings_date:
            profile["holdingsDate"] = holdings_date
        if linked_etf:
            profile["linkedETF"] = linked_etf
        if top_holdings:
            profile["topHoldings"] = top_holdings
        profile["summary"] = build_summary(profile)

        snap_entry = {
            **structural,
            "category": category,
            "navDate": pdate,
            "nav": nav,
            "navChange": nav_change,
            "navChangeNum": round(chg, 2) if chg is not None else None,
        }
        if cal:
            snap_entry["calibration"] = cal
        if backtest:
            snap_entry["backtestReview"] = backtest
        if live_review:
            snap_entry["liveReview"] = live_review
        if drawdown_rec:
            snap_entry["drawdownRecovery"] = drawdown_rec
        return code, profile, snap_entry

    profiles: list[dict] = []
    snapshot_funds: dict[str, dict] = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for code, profile, snap_entry in pool.map(process_one, valid_codes):
            profiles.append(profile)
            if snap_entry:
                snapshot_funds[code] = snap_entry

    return profiles, snapshot_funds


def refresh_fund_name_index(web_root: str, force: bool = False) -> bool:
    index_path = os.path.join(web_root, "zh/fund-name-index.json")
    try:
        if not force and os.path.exists(index_path):
            age_sec = datetime.now(timezone.utc).timestamp() - os.path.getmtime(index_path)
            if age_sec < 24 * 3600:
                return False
        raw = fetch_text("https://fund.eastmoney.com/js/fundcode_search.js", timeout=15, retries=1)
        m = re.search(r"var\s+r\s*=\s*(\[[\s\S]*\])\s*;?", raw)
        if not m:
            return False
        arr = json.loads(m.group(1))
        seen: set[str] = set()
        funds: list[list[str]] = []
        for row in arr:
            if isinstance(row, list) and len(row) >= 3:
                code = str(row[0]).strip()
                name = str(row[2]).strip()
                if CODE_RE.match(code) and name and code not in seen:
                    seen.add(code)
                    funds.append([code, name])
        if len(funds) < 1000:
            return False
        payload = json.dumps({
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "count": len(funds),
            "funds": funds,
        }, ensure_ascii=False, separators=(",", ":")) + "\n"
        atomic_write(index_path, payload, gzip_twin=True)
        utf8_bytes = len(payload.encode("utf-8"))
        gz_bytes = os.path.getsize(index_path + ".gz") if os.path.exists(index_path + ".gz") else 0
        log(f"Refreshed zh/fund-name-index.json ({len(funds)} funds, {utf8_bytes} bytes, gz={gz_bytes} bytes).")
        return True
    except Exception as err:
        log(f"WARN refresh_fund_name_index failed: {err}")
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh SSR fund pages & pre-computed catalog snapshot.")
    parser.add_argument("--web-root", default=DEFAULT_WEB_ROOT)
    parser.add_argument("--state-file", default=DEFAULT_STATE_FILE)
    parser.add_argument("--close-file", default=DEFAULT_CLOSE_FILE)
    parser.add_argument("--snapshot-file", default=None)
    parser.add_argument("--site-url", default=SITE_URL)
    parser.add_argument("--indexnow-key", default=INDEXNOW_KEY)
    parser.add_argument("--capture-close", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--no-indexnow", action="store_true")
    args = parser.parse_args()

    zh_home_path = os.path.join(args.web_root, "zh/index.html")
    guzhi_path = os.path.join(args.web_root, "guzhi2.html")
    fund_dir = os.path.join(args.web_root, "zh/fund")
    snapshot_path = args.snapshot_file or os.path.join(args.web_root, "zh/fund-catalog-snapshot.json")

    with open(zh_home_path, encoding="utf-8") as fh:
        home_html = fh.read()
    codes = extract_fund_codes(home_html)

    close_map: dict[str, dict] = {}
    if os.path.exists(args.close_file):
        try:
            with open(args.close_file, encoding="utf-8") as fh:
                loaded_close = json.load(fh)
            if isinstance(loaded_close, dict):
                close_map = loaded_close
        except Exception:
            close_map = {}

    if args.capture_close:
        today = beijing_today()
        captured = fetch_intraday_close_estimates(codes, today)
        for code, entry in captured.items():
            per_fund = close_map.get(code) or {}
            per_fund[today] = entry
            sorted_dates = sorted(per_fund.keys())[-90:]
            close_map[code] = {d: per_fund[d] for d in sorted_dates}
        if args.dry_run:
            log(f"DRY RUN capture-close: captured {len(captured)}/{len(codes)} estimates for {today}.")
            return 0
        atomic_write(args.close_file, json.dumps(close_map, ensure_ascii=False, indent=2) + "\n")
        if os.path.exists(snapshot_path):
            try:
                with open(snapshot_path, encoding="utf-8") as fh:
                    snap_obj = json.load(fh)
                funds_obj = snap_obj.get("funds") or {}
                for code, entry in captured.items():
                    if code in funds_obj:
                        f_obj = funds_obj[code]
                        cur_nav = nullable_float(f_obj.get("nav")) or 0.0
                        prev_hist = {
                            r["date"]: {"nav": r["officialNav"], "pct": r.get("officialPct")}
                            for r in (f_obj.get("liveReview") or [])
                            if isinstance(r, dict) and r.get("date") and (nullable_float(r.get("officialNav")) or 0) > 0
                        }
                        f_obj["liveReview"] = build_live_review(close_map.get(code) or {}, prev_hist, f_obj.get("navDate") or "", cur_nav)
                snap_obj["generatedAt"] = datetime.now(timezone.utc).isoformat()
                atomic_write(snapshot_path, json.dumps(snap_obj, ensure_ascii=False, separators=(",", ":")) + "\n", gzip_twin=True)
            except Exception as err:
                log(f"WARN updating snapshot during capture-close failed: {err}")
        log(f"Captured {len(captured)}/{len(codes)} close estimates for {today}.")
        return 0

    existing_list = []
    if os.path.exists(args.state_file):
        with open(args.state_file, encoding="utf-8") as fh:
            existing_list = json.load(fh)
    existing_by_code = {item["code"]: item for item in existing_list if isinstance(item, dict) and "code" in item}

    prev_snapshot_funds: dict[str, dict] = {}
    if os.path.exists(snapshot_path):
        try:
            with open(snapshot_path, encoding="utf-8") as fh:
                prev_snapshot_funds = (json.load(fh).get("funds") or {})
        except Exception:
            prev_snapshot_funds = {}

    profiles, snapshot_funds = fetch_latest_profiles_and_snapshot(codes, existing_by_code, prev_snapshot_funds, close_map)

    new_links = "\n".join(
        f'            <a class="hot-chip-link" href="/zh/fund/{p["code"]}.html">{escape_html(p["name"])} <span class="hot-chip-code">{p["code"]}</span></a>'
        for p in profiles
    )
    updated_home_html = replace_region(home_html, "fund-links", new_links)
    if "<!--build:ssr-snapshot-->" in updated_home_html:
        updated_home_html = replace_region(updated_home_html, "ssr-snapshot", render_home_ssr_snapshot(profiles, snapshot_funds))
    home_changed = updated_home_html != home_html

    rendered_pages: dict[str, str] = {}
    changed_codes: list[str] = []
    sitemap_updates: dict[str, str] = {}

    for fund in profiles:
        code = fund["code"]
        page_path = os.path.join(fund_dir, f"{code}.html")
        new_html = render_fund_profile(updated_home_html, fund, args.site_url, snapshot_funds.get(code), profiles)
        old_html = None
        if os.path.exists(page_path):
            with open(page_path, encoding="utf-8") as fh:
                old_html = fh.read()
        if args.force or old_html != new_html:
            rendered_pages[page_path] = new_html
            changed_codes.append(code)
        sitemap_updates[f"{args.site_url}/zh/fund/{code}.html"] = fund["navDate"]

    latest_date = max(p["navDate"] for p in profiles)
    sitemap_updates[f"{args.site_url}/zh/"] = latest_date
    sitemap_updates[f"{args.site_url}/sitemap-zh.xml"] = latest_date

    sitemap_writes: dict[str, str] = {}
    for sm_name in ("sitemap-zh.xml", "sitemap.xml", "sitemap-pages.xml"):
        sm_path = os.path.join(args.web_root, sm_name)
        if not os.path.exists(sm_path):
            continue
        with open(sm_path, encoding="utf-8") as fh:
            old_sm = fh.read()
        new_sm = update_sitemap_lastmods(old_sm, sitemap_updates)
        if args.force or new_sm != old_sm:
            sitemap_writes[sm_path] = new_sm

    snapshot_payload = json.dumps({
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "latestNavDate": latest_date,
        "count": len(snapshot_funds),
        "funds": snapshot_funds,
    }, ensure_ascii=False, separators=(",", ":")) + "\n"

    old_snapshot = None
    if os.path.exists(snapshot_path):
        with open(snapshot_path, encoding="utf-8") as fh:
            old_snapshot = fh.read()
    snapshot_changed = args.force or (old_snapshot != snapshot_payload)

    if not home_changed and not rendered_pages and not sitemap_writes and not snapshot_changed:
        log(f"No changes across {len(profiles)} funds (latest navDate={latest_date}).")
        return 0

    if args.dry_run:
        log(
            f"DRY RUN: would update {len(changed_codes)} fund pages ({','.join(changed_codes)}), "
            f"home_changed={home_changed}, sitemaps={len(sitemap_writes)}, snapshot_changed={snapshot_changed}."
        )
        return 0

    if home_changed or args.force:
        atomic_write(zh_home_path, updated_home_html, gzip_twin=True)
        if os.path.exists(guzhi_path):
            atomic_write(guzhi_path, updated_home_html, gzip_twin=True)

    for page_path, page_html in rendered_pages.items():
        atomic_write(page_path, page_html, gzip_twin=True)

    for sm_path, sm_xml in sitemap_writes.items():
        atomic_write(sm_path, sm_xml, gzip_twin=True)

    atomic_write(snapshot_path, snapshot_payload, gzip_twin=True)
    atomic_write(args.state_file, json.dumps(profiles, ensure_ascii=False, indent=2) + "\n")
    refresh_fund_name_index(args.web_root, force=args.force)

    log(
        f"Updated {len(changed_codes)}/{len(profiles)} fund pages (latest navDate={latest_date}), "
        f"sitemaps={len(sitemap_writes)}, home_changed={home_changed}, snapshot_bytes={len(snapshot_payload)}."
    )

    if not args.no_indexnow and (changed_codes or home_changed):
        urls = [f"{args.site_url}/zh/fund/{c}.html" for c in changed_codes]
        if home_changed:
            urls.insert(0, f"{args.site_url}/zh/")
        try:
            status = submit_indexnow(urls, args.site_url, args.indexnow_key)
            log(f"IndexNow submitted {len(urls)} URLs -> HTTP {status}")
        except Exception as err:
            log(f"WARN IndexNow submission failed: {err}")

    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        log(f"ERROR: {exc}")
        sys.exit(1)
