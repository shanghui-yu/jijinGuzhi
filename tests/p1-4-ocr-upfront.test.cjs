const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

test('P1-4: 首访 Hero 前置「截图导入持仓」入口，OCR 入账完成后弹出 JSON 备份 + 加密同步码提示条', async () => {
    const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
    const idxSearch = zhHtml.indexOf('id="fund-search"');
    const idxDemo = zhHtml.indexOf('id="hero-demo-cta"');
    const idxOcr = zhHtml.indexOf('id="hero-ocr-cta"');
    assert.ok(idxSearch > 0 && idxSearch < idxDemo && idxDemo < idxOcr);
    assert.ok(zhHtml.includes('id="ocr-post-import-banner"'));
    assert.ok(zhHtml.includes('id="post-ocr-export-json"'));
    assert.ok(zhHtml.includes('id="post-ocr-sync-code"'));

    // 模拟用户通过 OCR 确认入账 1 只基金，验证 ocrPostImportBanner 自动出现且可联动打开同步码弹窗
    const storage = new Map();
    let app = null;
    const nowMs = Date.parse('2026-11-26T14:20:00+08:00');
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
            if (u.includes('/api/server-time')) return { ok: true, text: async () => String(nowMs / 1000) };
            if (u.includes('FundMNFInfo')) {
                return { ok: true, json: async () => ({ Datas: [{ FCODE: '005827', SHORTNAME: '易方达蓝筹精选混合', NAV: '1.3289', PDATE: '2026-11-25', NAVCHGRT: '-0.51' }] }) };
            }
            return { ok: true, status: 200, json: async () => ({ ok: true }), arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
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

    app.ocrImportOpen.value = true;
    app.ocrRows.value = [{
        id: 'r1', code: '005827', name: '易方达蓝筹精选混合', amount: 5000, profit: 200, selected: true
    }];
    await app.confirmOcrImport();
    assert.equal(app.holdings.value.length, 1);
    assert.equal(app.ocrImportOpen.value, false);
    assert.deepEqual({ ...app.ocrPostImportBanner.value }, { added: 1, updated: 0, skipped: 0 });
    app.openSyncModal();
    assert.equal(app.syncModalOpen.value, true);
});
