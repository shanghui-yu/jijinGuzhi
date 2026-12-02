const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'zh/fund-catalog-snapshot.json'), 'utf8'));

function createP03Harness(initialLocalHoldings = null) {
    const store = new Map();
    if (initialLocalHoldings) {
        store.set('fund_estimate_holdings_v1', JSON.stringify(initialLocalHoldings));
    }
    const localStorage = {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: k => { store.delete(k); }
    };
    const nowMs = Date.parse('2026-11-26T14:15:00+08:00');
    const fakeDoc = {
        hidden: false,
        readyState: 'complete',
        title: '',
        documentElement: { classList: { add() {}, remove() {} } },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    let appInstance = null;
    const wrappedVue = {
        ref: value => ({ value }),
        reactive: value => value,
        computed: fn => ({ get value() { return fn(); } }),
        watch() {},
        nextTick: fn => Promise.resolve().then(() => fn && fn()),
        onMounted() {},
        onBeforeUnmount() {},
        createApp(rootComp) {
            return {
                mount() {
                    appInstance = rootComp.setup();
                    return appInstance;
                }
            };
        }
    };
    const context = {
        console, Math, Date, JSON, Map, Set, Array, Object, Number, String, Boolean, RegExp, Error, Promise,
        URL, URLSearchParams,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        performance: { now: () => 1000 },
        localStorage,
        document: fakeDoc,
        window: {
            location: { pathname: '/zh/', search: '', hash: '', href: 'https://113688.xyz/zh/' },
            history: { pushState() {}, replaceState() {} },
            addEventListener() {},
            removeEventListener() {}
        },
        navigator: { clipboard: { writeText: async () => {} } },
        fetch: async (url) => {
            if (String(url).includes('/api/server-time')) {
                return { ok: true, text: async () => String(nowMs / 1000) };
            }
            return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => '' };
        },
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        confirm: () => true,
        Vue: wrappedVue
    };
    context.globalThis = context;
    vm.createContext(context);
    for (const rel of ['fund-features.js', 'fund-p1.js', 'fund-p2.js', 'zh/zh-app.js']) {
        vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), context, { filename: rel });
    }
    return { app: appInstance, store, localStorage };
}

test('P0-3: 首屏顺序为 标题卖点 -> 搜索框 -> 一键体验示例组合 -> 热门榜(下移且保留 SSR 60只大表)', () => {
    assert.ok(zhHtml.includes('每天公开对账、估错了摆出来'), 'missing required value prop copy');
    assert.ok(zhHtml.includes('估值仅供参考，以官方净值为准'), 'missing red-line disclaimer');

    const idxTitle = zhHtml.indexOf('id="toolsite-title"');
    const idxCopy = zhHtml.indexOf('每天公开对账、估错了摆出来');
    const idxSearch = zhHtml.indexOf('id="fund-search"');
    const idxDemoBtn = zhHtml.indexOf('id="hero-demo-cta"');
    const idxSsrBoard = zhHtml.indexOf('id="zh-ssr-snapshot"');
    assert.ok(idxTitle > 0 && idxTitle < idxCopy && idxCopy < idxSearch && idxSearch < idxDemoBtn && idxDemoBtn < idxSsrBoard);

    // SSR 60-fund table remains intact for crawlers
    const ssrMatch = zhHtml.match(/<!--build:ssr-snapshot-->([\s\S]*?)<!--\/build:ssr-snapshot-->/);
    assert.ok(ssrMatch, 'missing SSR snapshot region');
    assert.equal((ssrMatch[1].match(/href="\/zh\/fund\/\d{6}\.html"/g) || []).length >= 60, true);

    // Interactive workspace places #fund-screener BELOW .workspace-grid
    const tplStart = zhHtml.indexOf('id="zh-workspace-template"');
    const tpl = zhHtml.slice(tplStart);
    assert.ok(tpl.indexOf('class="workspace-grid"') < tpl.indexOf('id="fund-screener"'));
});

test('P0-3: 新用户空 localStorage 2 次点击看到穿透重合与对账，且不污染 localStorage；老用户数据无损', () => {
    // 1. 新用户空 localStorage
    const { app, store } = createP03Harness(null);
    app.applyCatalogSnapshot(snapshot);
    assert.equal(app.holdings.value.length, 0);
    assert.equal(app.demoMode.value, false);

    // Click 1: 一键体验示例组合（15 只各 ¥10）
    app.loadDemoHoldings();
    assert.equal(app.demoMode.value, true);
    assert.equal(app.holdings.value.length, 15);
    assert.ok(app.holdings.value.every(h => h.costAmount === 10));
    assert.equal(app.summary.value.totalCost, 150);
    assert.equal(store.get('fund_estimate_holdings_v1'), undefined, 'demo must NOT write localStorage');

    // Click 2: 查看重仓穿透（≤3 次点击验收）
    app.openDemoPenetration();
    assert.equal(app.activeWorkspaceTab.value, 'overlap');
    assert.equal(app.overlapExpanded.value, true);
    assert.equal(app.overlapItems.value.length, 6);
    assert.ok(app.overlapReport.value.summary.overlappedStockCount > 0, 'demo penetration should detect overlapped stocks immediately from snapshot');
    assert.ok(app.overlapReport.value.mergedStocks.length >= 10);

    // 晚间对账视图一键可达
    app.openDemoReconcile();
    assert.equal(app.summaryMode.value, 'reconcile');
    assert.equal(app.eveningRevealExpanded.value, true);

    // 2. 老用户已有 localStorage 数据完全无损
    const existing = [{ code: '005827', name: '易方达蓝筹精选混合', shares: 1000, costPrice: 1.2, costAmount: 1200, group: '核心' }];
    const returning = createP03Harness(existing);
    returning.app.applyCatalogSnapshot(snapshot);
    assert.equal(returning.app.demoMode.value, false);
    assert.equal(returning.app.holdings.value.length, 1);
    assert.equal(returning.app.holdings.value[0].code, '005827');
    assert.equal(returning.app.holdings.value[0].costAmount, 1200);

    // 即便老用户点进示例再退出，原 localStorage 数据依然完整恢复
    returning.app.loadDemoHoldings();
    assert.equal(returning.app.holdings.value.length, 15);
    returning.app.clearDemoHoldings();
    assert.equal(returning.app.demoMode.value, false);
    assert.equal(returning.app.holdings.value.length, 1);
    assert.equal(returning.app.holdings.value[0].costAmount, 1200);
});
