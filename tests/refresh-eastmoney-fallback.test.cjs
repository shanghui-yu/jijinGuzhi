const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const SCRIPT_PATH = path.join(__dirname, '..', 'deployment', 'refresh-fund-pages.py');

function runPy(code) {
  const res = spawnSync('python3', ['-c', code], {
    encoding: 'utf8',
    env: { ...process.env, REFRESH_SCRIPT_PATH: SCRIPT_PATH },
  });
  assert.equal(res.status, 0, `python3 exited ${res.status}: ${res.stderr}\n${res.stdout}`);
  return JSON.parse(res.stdout.trim().split('\n').at(-1));
}

test('fetch_sina_official_navs parses GB18030 Sina f_ quotes and computes daily change', () => {
  const out = runPy(`
import importlib.util, json, os, urllib.error
spec = importlib.util.spec_from_file_location("rfp", os.environ["REFRESH_SCRIPT_PATH"])
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

def fake_fetch_text(url, **kwargs):
    assert url.startswith("https://hq.sinajs.cn/list=f_005827,f_161725")
    assert kwargs.get("encoding") == "gb18030"
    assert "finance.sina.com.cn" in (kwargs.get("headers") or {}).get("Referer", "")
    return (
        'var hq_str_f_005827="易方达蓝筹精选混合A,1.4000,1.4000,1.3742,2026-12-28,129.9";\\n'
        'var hq_str_f_161725="招商中证白酒指数A,0.6120,2.3200,0.6189,2026-12-28,390.1";\\n'
    )

mod.fetch_text = fake_fetch_text
print(json.dumps(mod.fetch_sina_official_navs(["005827", "161725"]), ensure_ascii=False))
`);

  assert.equal(out['005827'].NAV, '1.4000');
  assert.equal(out['005827'].PDATE, '2026-12-28');
  assert.equal(out['005827'].NAVCHGRT, 1.88);
  assert.equal(out['161725'].NAVCHGRT, -1.11);
});

test('fetch_latest_profiles_and_snapshot falls back to Sina when Eastmoney FundMNFInfo returns 403', () => {
  const out = runPy(`
import importlib.util, json, os
spec = importlib.util.spec_from_file_location("rfp", os.environ["REFRESH_SCRIPT_PATH"])
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

mod.time.sleep = lambda *_: None
seen_headers = []

def fake_fetch_json(url, **kwargs):
    seen_headers.append(kwargs.get("headers") or {})
    if "FundMNFInfo" in url:
        raise RuntimeError("HTTP Error 403: Forbidden")
    raise RuntimeError("skip auxiliary endpoint")

def fake_fetch_text(url, **kwargs):
    if "hq.sinajs.cn/list=f_" in url:
        return 'var hq_str_f_005827="易方达蓝筹精选混合A,1.3800,1.3800,1.3742,2026-12-28,129.9";'
    raise RuntimeError("unexpected")

mod.fetch_json = fake_fetch_json
mod.fetch_text = fake_fetch_text
mod.fetch_fund_nav_history = lambda code, limit=45: {"2026-12-28": {"nav": 1.38, "pct": 0.42}}
mod.compute_calibration_and_backtest = lambda *a, **kw: (None, None)
mod.compute_drawdown_recovery = lambda *a, **kw: None

profiles, snap = mod.fetch_latest_profiles_and_snapshot(["005827"], {}, {}, {})
print(json.dumps({
    "profile": profiles[0],
    "snap_nav": snap["005827"]["nav"],
    "used_okhttp": any("okhttp/" in (h.get("User-Agent") or "") for h in seen_headers),
}, ensure_ascii=False))
`);

  assert.equal(out.used_okhttp, true);
  assert.equal(out.profile.nav, '1.3800');
  assert.equal(out.profile.navDate, '2026-12-28');
  assert.equal(out.profile.navChange, '+0.42%');
  assert.equal(out.snap_nav, '1.3800');
});

test('fetch_fund_nav_history falls back to Eastmoney F10 lsjz when FundMNHisNetList fails', () => {
  const out = runPy(`
import importlib.util, json, os
spec = importlib.util.spec_from_file_location("rfp", os.environ["REFRESH_SCRIPT_PATH"])
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

def fake_mobile(*args, **kwargs):
    raise RuntimeError("HTTP Error 403: Forbidden")

def fake_fetch_json(url, **kwargs):
    assert "api.fund.eastmoney.com/f10/lsjz" in url
    assert "fundf10.eastmoney.com" in (kwargs.get("headers") or {}).get("Referer", "")
    return {"Data": {"LSJZList": [
        {"FSRQ": "2026-12-28", "DWJZ": "1.3812", "JZZZL": "0.51"},
        {"FSRQ": "2026-12-25", "DWJZ": "1.3742", "JZZZL": "-0.23"},
    ]}}

mod.fetch_fund_mobile = fake_mobile
mod.fetch_json = fake_fetch_json
print(json.dumps(mod.fetch_fund_nav_history("005827", limit=10), ensure_ascii=False))
`);

  assert.deepEqual(out['2026-12-28'], { nav: 1.3812, pct: 0.51 });
  assert.deepEqual(out['2026-12-25'], { nav: 1.3742, pct: -0.23 });
});
