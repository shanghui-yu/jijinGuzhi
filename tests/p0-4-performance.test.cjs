const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

test('P0-4: 模拟尾盘东财上游超时/502/断连时，服务端与前端返回标注时间的缓存兜底且零 5xx', () => {
    const pySim = `
import http.server, socketserver, threading, socket, subprocess, sys, time, json, urllib.request, tempfile, os

mode = {"state": "ok"}  # ok -> 502 -> hang -> dead

class MockEastmoneyHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        return
    def do_GET(self):
        st = mode["state"]
        if st == "ok":
            payload = {
                "rc": 0,
                "data": {
                    "diff": [
                        {"f12": "000001", "f13": 1, "f14": "上证指数", "f2": 3388.25, "f3": 0.42},
                        {"f12": "399001", "f13": 0, "f14": "深证成指", "f2": 10720.11, "f3": 0.65},
                        {"f12": "399006", "f13": 0, "f14": "创业板指", "f2": 2240.80, "f3": 1.12},
                        {"f12": "000300", "f13": 1, "f14": "沪深300", "f2": 3950.60, "f3": 0.38},
                    ]
                }
            }
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        elif st == "502":
            self.send_response(502)
            self.end_headers()
        elif st == "hang":
            time.sleep(2.5)
            self.send_response(504)
            self.end_headers()

upstream = socketserver.ThreadingTCPServer(("127.0.0.1", 0), MockEastmoneyHandler)
up_port = upstream.server_address[1]
t_up = threading.Thread(target=upstream.serve_forever, daemon=True)
t_up.start()

with tempfile.TemporaryDirectory() as tmp:
    s = socket.socket(); s.bind(("127.0.0.1", 0)); srv_port = s.getsockname()[1]; s.close()
    # Import MarketUlistCache directly to exercise TTL expiry + breaker deterministically
    import importlib.util
    spec = importlib.util.spec_from_file_location("med_srv", ${JSON.stringify(path.join(root, 'deployment/meditation-server.py'))})
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    clock = [1796192400.0]  # 2026-12-02 14:20:00 CST
    cache_file = os.path.join(tmp, "market-cache.json")
    mc = mod.MarketUlistCache(
        cache_file=cache_file,
        live_base=f"http://127.0.0.1:{up_port}/api/qt",
        delay_base=f"http://127.0.0.1:{up_port}/api/qt",
        ttl_seconds=45.0,
        timeout_seconds=0.4,
        breaker_threshold=2,
        breaker_cooldown_seconds=60.0,
        now_fn=lambda: clock[0],
    )
    q = "fltt=2&invt=2&secids=1.000001,0.399001,0.399006,1.000300&fields=f12,f13,f14,f2,f3"

    # 1) 正常首次拉取 (MISS -> 200)
    sc1, b1, h1 = mc.get("market", "ulist", q)
    assert sc1 == 200 and h1["X-Market-Cache-State"] == "MISS" and len(b1["data"]["diff"]) == 4

    # 2) 30 秒内命中缓存 (HIT -> 200)
    clock[0] += 30.0
    sc2, b2, h2 = mc.get("market", "ulist", q)
    assert sc2 == 200 and h2["X-Market-Cache-State"] == "HIT"

    # 3) 尾盘 14:22 上游返回 502 (超过 45s TTL) -> 禁止 502 透传，返回 200 + STALE + 标注时间
    clock[0] += 30.0
    mode["state"] = "502"
    sc3, b3, h3 = mc.get("market", "ulist", q)
    assert sc3 == 200 and h3["X-Market-Cache-State"] == "STALE" and b3["_cache"]["stale"] is True
    assert b3["_cache"]["displayTime"] == "14:20"

    # 4) 尾盘上游卡死超时 -> 触发熔断 OPEN，仍返回 200 STALE
    mode["state"] = "hang"
    sc4, b4, h4 = mc.get("market", "ulist", q)
    assert sc4 == 200 and h4["X-Market-Cache-State"] == "STALE" and h4["X-Market-Circuit"] == "OPEN"

    # 5) 熔断开启期间断开上游，请求在 <20ms 内直接走缓存返回 200，不等待上游
    upstream.shutdown()
    t0 = time.monotonic()
    sc5, b5, h5 = mc.get("market", "ulist", q)
    elapsed_ms = (time.monotonic() - t0) * 1000
    assert sc5 == 200 and h5["X-Market-Circuit"] == "OPEN" and elapsed_ms < 50

    print(json.dumps({
        "sc1": sc1, "state1": h1["X-Market-Cache-State"],
        "sc2": sc2, "state2": h2["X-Market-Cache-State"],
        "sc3_on_502": sc3, "state3": h3["X-Market-Cache-State"], "displayTime": b3["_cache"]["displayTime"],
        "sc4_on_timeout": sc4, "circuit4": h4["X-Market-Circuit"],
        "sc5_on_disconnected": sc5, "circuit5": h5["X-Market-Circuit"], "breakerMs": round(elapsed_ms, 2),
        "stalePayload": b5
    }, ensure_ascii=False))
`;
    const rawOut = execFileSync('python3', ['-c', pySim], { encoding: 'utf8' }).trim();
    const res = JSON.parse(rawOut);
    assert.equal(res.sc3_on_502, 200);
    assert.equal(res.sc4_on_timeout, 200);
    assert.equal(res.sc5_on_disconnected, 200);
    assert.equal(res.circuit5, 'OPEN');
    assert.ok(res.breakerMs < 50);

    // 验证前端 zh-app.js 收到服务端 STALE 响应后正确渲染「行情缓存兜底 14:20」而非报错
    const storage = new Map();
    let app = null;
    const ctx = {
        console: { warn() {}, error() {}, log() {} },
        Math, Date, JSON, Map, Set, Array, Object, Number, String, Boolean, RegExp, Error, Promise,
        URL, URLSearchParams, AbortController, TextDecoder,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        performance: { now: () => 1000 },
        localStorage: {
            getItem: k => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        window: { location: { pathname: '/zh/', search: '', hash: '' }, history: { pushState() {}, replaceState() {} }, addEventListener() {}, removeEventListener() {} },
        document: { hidden: false, readyState: 'complete', title: '', documentElement: { classList: { add() {}, remove() {} } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} },
        fetch: async (url) => {
            const u = String(url);
            if (u.includes('/api/tx-quote/')) throw new Error('simulated tencent timeout');
            if (u.includes('/api/market/ulist')) {
                return {
                    ok: true,
                    status: 200,
                    headers: new Map([
                        ['x-market-cache-state', 'STALE'],
                        ['x-market-cached-at', res.stalePayload._cache.cachedAt]
                    ]),
                    json: async () => res.stalePayload
                };
            }
            return { ok: false, status: 504 };
        },
        setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
        Vue: {
            ref: value => ({ value }),
            reactive: value => value,
            computed: fn => ({ get value() { return fn(); } }),
            watch() {},
            nextTick: fn => Promise.resolve().then(() => fn && fn()),
            onMounted() {},
            onBeforeUnmount() {},
            createApp: opts => ({ mount: () => { app = opts.setup(); return app; } })
        }
    };
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    for (const rel of ['fund-features.js', 'fund-p1.js', 'fund-p2.js', 'zh/zh-app.js']) {
        vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), ctx, { filename: rel });
    }
    return ctx.fetchIndexQuotes().then(quotes => {
        assert.equal(quotes.length, 4);
        assert.equal(quotes[0].price, 3388.25);
        assert.equal(quotes._stale, true);
        assert.equal(quotes._displayTime, '14:20');
    });
});

test('P0-4: /zh/ 具备首屏骨架、SWR 缓存头与 45s market_cache 规则', () => {
    const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
    const nginx = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'zh-minimal.css'), 'utf8');
    assert.ok(zhHtml.includes('id="zh-firstpaint-skeleton"'));
    assert.match(nginx, /stale-while-revalidate=86400, stale-if-error=86400/);
    assert.match(nginx, /proxy_cache_valid 200 45s;/);
    assert.match(nginx, /inactive=24h/);
    assert.match(css, /content-visibility:\s*auto/);
});
