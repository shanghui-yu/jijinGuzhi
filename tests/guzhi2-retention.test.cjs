const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');

function createFullAppHarness(options = {}) {
    const storage = new Map(Object.entries(options.storage || {}));
    const nowMs = options.nowMs ?? Date.parse('2026-12-09T14:20:00+08:00');
    let app = null;
    const watchCallbacks = [];
    const doc = {
        hidden: false,
        readyState: 'complete',
        title: '',
        documentElement: { classList: { add() {}, remove() {}, toggle() {} } },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {}
    };
    const ctx = {
        console: { warn() {}, error() {}, log() {} },
        Math, Date, JSON, Map, Set, Array, Object, Number, String, Boolean, RegExp, Error, Promise,
        URL, URLSearchParams, AbortController, TextDecoder,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        performance: { now: () => 1000 },
        confirm: () => true,
        navigator: { platform: options.platform || 'Win32', userAgent: options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        localStorage: {
            getItem: k => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        window: {
            location: { pathname: '/zh/', search: '', hash: '' },
            history: { pushState() {}, replaceState() {} },
            addEventListener() {},
            removeEventListener() {}
        },
        document: doc,
        fetch: options.fetch || (async (url) => {
            const u = String(url);
            if (u.includes('/api/server-time')) return { ok: true, text: async () => String(nowMs / 1000) };
            if (u.includes('FundMNFInfo')) {
                return {
                    ok: true,
                    json: async () => ({
                        Datas: [
                            { FCODE: '005827', SHORTNAME: '易方达蓝筹精选混合', NAV: '1.3289', PDATE: '2026-12-09', NAVCHGRT: '1.25' },
                            { FCODE: '012414', SHORTNAME: '招商中证白酒指数(LOF)C', NAV: '0.8210', PDATE: '2026-12-09', NAVCHGRT: '-0.45' },
                            { FCODE: '000216', SHORTNAME: '华安黄金ETF联接A', NAV: '2.3100', PDATE: '2026-12-09', NAVCHGRT: '0.70' }
                        ]
                    })
                };
            }
            return { ok: true, status: 200, json: async () => ({ ok: true }), arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
        }),
        setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
        Vue: {
            ref: value => ({ value }),
            reactive: value => value,
            computed: fn => ({ get value() { return fn(); } }),
            watch(source, cb, opts) {
                watchCallbacks.push({ source, cb });
                if (opts && opts.immediate) {
                    const val = typeof source === 'function' ? source() : source?.value;
                    cb(val, undefined);
                }
            },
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
    return { app, ctx, storage, doc, watchCallbacks };
}

test('Deploy safety guard: deploy.sh 与 deploy-verify.mjs 均排除 .env*、scripts 与 GEMINI.md', async () => {
    const deploySh = fs.readFileSync(path.join(root, '_src/deploy.sh'), 'utf8');
    assert.match(deploySh, /--exclude '\.env'/);
    assert.match(deploySh, /--exclude '\.env\.\*'/);
    assert.match(deploySh, /--exclude 'scripts\/'/);
    assert.match(deploySh, /--exclude 'GEMINI\.md'/);

    const mod = await import(pathToFileURL(path.join(root, '_src/lib/deploy-verify.mjs')).href);
    assert.equal(mod.excludedDirectories.has('scripts'), true);
    assert.equal(mod.excludeFile('.env'), true);
    assert.equal(mod.excludeFile('.env.metrics.local'), true);
    assert.equal(mod.excludeFile('GEMINI.md'), true);
    assert.equal(mod.excludeFile('index.html'), false);
});

test('批量纯代码粘贴解析：支持单行多代码拆分为自选，同时不误伤「代码 100000」金额行', async () => {
    const { app, ctx } = createFullAppHarness();
    const p1 = ctx.FundP1;
    const matcher = p1.buildFundNameMatcher([
        ['005827', '易方达蓝筹精选混合'],
        ['012414', '招商中证白酒指数(LOF)C'],
        ['000216', '华安黄金ETF联接A'],
        ['161725', '招商中证白酒指数(LOF)A']
    ], ['005827', '012414', '000216', '161725']);

    // 1. 单行多代码（空格/逗号混排）
    const rows = p1.parseTextHoldings('005827 012414, 000216', matcher);
    assert.equal(rows.length, 3);
    assert.deepEqual(Array.from(rows, r => r.code), ['005827', '012414', '000216']);
    assert.equal(rows.every(r => r.selected === true && r.watchlistOnly === true), true);

    // 2. 两只已知代码（含非 0 开头如 161725）
    const twoCodes = p1.parseTextHoldings('005827 161725', matcher);
    assert.equal(twoCodes.length, 2);
    assert.deepEqual(Array.from(twoCodes, r => r.code), ['005827', '161725']);

    // 3. 基金代码 + 100000 元金额（非已知代码、非 0 开头）仍按金额解析
    const codeWithSixDigitAmount = p1.parseTextHoldings('005827 100000', matcher);
    assert.equal(codeWithSixDigitAmount.length, 1);
    assert.equal(codeWithSixDigitAmount[0].code, '005827');
    assert.equal(codeWithSixDigitAmount[0].amount, 100000);

    // 4. deriveHoldingAmounts 默认严格校验，allowWatchlist 时允许 0 金额自选
    assert.equal(p1.deriveHoldingAmounts(rows[0], 'value').valid, false);
    const wlDerived = p1.deriveHoldingAmounts(rows[0], 'value', { allowWatchlist: true });
    assert.equal(wlDerived.valid, true);
    assert.equal(wlDerived.isWatchlistOnly, true);
    assert.equal(wlDerived.costAmount, 0);

    // 5. confirmOcrImport 支持混合 0 金额自选行 + 带金额持仓行
    app.ocrImportOpen.value = true;
    app.ocrRows.value = [
        { id: 'w1', code: '012414', name: '招商中证白酒指数(LOF)C', amount: '', profit: '', selected: true },
        { id: 'p1', code: '005827', name: '易方达蓝筹精选混合', amount: 5000, profit: 200, selected: true }
    ];
    assert.equal(app.ocrSelectedValidCount.value, 2);
    assert.equal(app.previewOcrRowStatus(app.ocrRows.value[0]).text, '仅自选（0 金额）');
    await app.confirmOcrImport();
    assert.equal(app.holdings.value.length, 2);
    const wl = app.holdings.value.find(h => h.code === '012414');
    const pos = app.holdings.value.find(h => h.code === '005827');
    assert.equal(wl.costAmount, 0);
    assert.equal(pos.costAmount, 4800);
});

test('零金额一键自选 toggleWatchlistFund：支持关注/取消关注，保护真实持仓且汇总指标不卡死', () => {
    const { app } = createFullAppHarness();

    // 1. 0 金额自选关注
    assert.equal(app.toggleWatchlistFund('005827', '易方达蓝筹精选混合'), true);
    assert.equal(app.toggleWatchlistFund('012414', '招商中证白酒指数(LOF)C'), true);
    assert.equal(app.isInWatchlist('005827'), true);
    assert.equal(app.holdings.value.length, 2);

    // 注入行情估值，校验纯自选组合覆盖度与等权日涨跌
    app.fundEstimates['005827'] = { code: '005827', name: '易方达蓝筹精选混合', gsz: 1.35, dwjz: 1.32, gszzl: 2.0, valueDate: '2026-12-09', source: 'sina' };
    app.fundEstimates['012414'] = { code: '012414', name: '招商中证白酒指数(LOF)C', gsz: 0.81, dwjz: 0.82, gszzl: -1.0, valueDate: '2026-12-09', source: 'sina' };

    assert.equal(app.summary.value.isWatchlistOnly, true);
    assert.equal(app.summary.value.valuedCount, 2);
    assert.equal(app.summary.value.missingCount, 0);
    assert.equal(app.summary.value.displayDailyReturn, 0.5);
    assert.equal(app.isPortfolioCoverageComplete.value, true);
    assert.equal(app.insights.value.isWatchlistOnly, true);
    assert.equal(app.insights.value.gainers, 1);
    assert.equal(app.insights.value.losers, 1);
    assert.equal(app.insights.value.best.code, '005827');
    assert.equal(app.insights.value.worst.code, '012414');

    // 2. 再次点击 0 金额自选可取消关注
    assert.equal(app.toggleWatchlistFund('012414'), false);
    assert.equal(app.holdings.value.length, 1);
    assert.equal(app.isInWatchlist('012414'), false);

    // 3. 已有真实持仓（costAmount > 0）不会被快捷按钮误删
    app.holdings.value[0].costAmount = 10000;
    app.holdings.value[0].shares = 8000;
    app.holdings.value[0].costPrice = 1.25;
    assert.equal(app.toggleWatchlistFund('005827'), false);
    assert.equal(app.holdings.value.length, 1);
});

test('动态浏览器标签页标题 formatLiveTabTitle：盘中/自选/官方揭晓/空持仓/详情页 SEO 保护', () => {
    const { ctx } = createFullAppHarness();
    const fmt = ctx.formatLiveTabTitle;

    assert.equal(fmt({ hasHoldings: true, isDetailOpen: true, isCoverageComplete: true, dailyReturn: 1.24 }), null);
    assert.equal(
        fmt({ hasHoldings: false, isDetailOpen: false, isCoverageComplete: false, dailyReturn: null }),
        '基金实时估值查询（免费免登录）- 盘中估值、重仓穿透与净值对账 | 持仓视界'
    );
    assert.equal(
        fmt({ hasHoldings: true, isDemo: true, isDetailOpen: false, isCoverageComplete: true, dailyReturn: 1.24 }),
        '基金实时估值查询（免费免登录）- 盘中估值、重仓穿透与净值对账 | 持仓视界'
    );
    assert.equal(
        fmt({ hasHoldings: true, isDemo: false, isDetailOpen: false, isWatchlistOnly: false, isCoverageComplete: true, dailyReturn: 1.24, isOfficialAll: false }),
        '+1.24% · 持仓视界'
    );
    assert.equal(
        fmt({ hasHoldings: true, isDemo: false, isDetailOpen: false, isWatchlistOnly: true, isCoverageComplete: true, dailyReturn: -0.85, isOfficialAll: false }),
        '自选 -0.85% · 持仓视界'
    );
    assert.equal(
        fmt({ hasHoldings: true, isDemo: false, isDetailOpen: false, isWatchlistOnly: false, isCoverageComplete: true, dailyReturn: 0.86, isOfficialAll: true }),
        '已揭晓 +0.86% · 持仓视界'
    );
});

test('情境化留存提示 activeRetentionNudge：0-1 只不打扰，2 只推收藏，3+ 只推同步/备份且可完成/关闭', () => {
    const { app } = createFullAppHarness({ platform: 'MacIntel' });
    assert.equal(app.bookmarkShortcutLabel, '⌘ + D');
    assert.equal(app.activeRetentionNudge.value, null);

    // 1 只不打扰
    app.holdings.value.push({ code: '005827', name: 'A', shares: 0, costPrice: 0, costAmount: 0 });
    assert.equal(app.activeRetentionNudge.value, null);

    // 2 只展示收藏提示
    app.holdings.value.push({ code: '012414', name: 'B', shares: 0, costPrice: 0, costAmount: 0 });
    assert.equal(app.activeRetentionNudge.value, 'bookmark');

    // 3 只升级为防丢备份/同步码提示
    app.holdings.value.push({ code: '000216', name: 'C', shares: 0, costPrice: 0, costAmount: 0 });
    assert.equal(app.activeRetentionNudge.value, 'backup');

    // 完成备份后降级为收藏提示，再点已收藏后彻底消失
    app.markBackupOrSyncDone();
    assert.equal(app.activeRetentionNudge.value, 'bookmark');
    app.dismissBookmarkHint();
    assert.equal(app.activeRetentionNudge.value, null);
});

test('收益月历 buildMonthlyCalendarData：正确处理显式日收益与历史净值推算，统计月度涨跌天数', () => {
    const { ctx } = createFullAppHarness();
    const cal = ctx.buildMonthlyCalendarData([
        { date: '2026-12-01', value: 10000, cost: 10000, cumProfit: 0, cumReturn: 0 },
        { date: '2026-12-02', value: 10150, cost: 10000, cumProfit: 150, cumReturn: 1.5 }, // 推算 +1.50%, +150
        { date: '2026-12-03', value: 10050, cost: 10000, cumProfit: 50, cumReturn: 0.5, dailyReturn: -0.99, dailyProfit: -100 },
        { date: '2026-12-04', value: 0, cost: 0, cumProfit: 0, cumReturn: 0, dailyReturn: 0.65, dailyProfit: null, watchlistOnly: true }
    ], '2026-12', '2026-12-09');

    assert.equal(cal.yearMonth, '2026-12');
    assert.equal(cal.label, '2026年12月');
    assert.equal(cal.recordedDays, 3);
    assert.equal(cal.upDays, 2);
    assert.equal(cal.downDays, 1);
    assert.equal(cal.monthProfitSum, 50);
    assert.equal(cal.bestDay.date, '2026-12-02');
    assert.equal(cal.worstDay.date, '2026-12-03');
    const dec09 = cal.cells.find(c => c.date === '2026-12-09');
    assert.equal(dec09.isToday, true);
    assert.equal(cal.cells.length % 7, 0);
});

test('模板与零 Emoji 约束回归：zh/index.html 含留存入口且无任何 Emoji 残留', () => {
    const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
    assert.ok(zhHtml.includes('id="hero-batch-paste-cta"'));
    assert.ok(zhHtml.includes('id="pnl-calendar"'));
    assert.ok(zhHtml.includes('id="retention-nudge-bar"'));
    assert.ok(zhHtml.includes('id="yesterday-recap-strip"'));
    assert.ok(zhHtml.includes('class="hb-watch-btn"'));
    assert.ok(zhHtml.includes('持有收益'));
    assert.ok(zhHtml.includes('id="remove-holding-modal"'));
    assert.ok(zhHtml.includes('id="cleared-ledger-modal"'));
    const bodyIdx = zhHtml.indexOf('<body>');
    assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(zhHtml.slice(bodyIdx)), false, 'zh/index.html 不得包含 emoji');
});

test('方案 A：删除带金额持仓弹出清仓/删除二选一；清仓落袋保留总收益、彻底删除抹除误录、支持撤销恢复', () => {
    const { app, storage } = createFullAppHarness();
    app.holdings.value = [
        { code: '005827', name: '易方达蓝筹精选混合', shares: 10000, costPrice: 1.0, costAmount: 10000, group: '' },
        { code: '012414', name: '招商中证白酒指数(LOF)C', shares: 5000, costPrice: 1.0, costAmount: 5000, group: '' },
        { code: '000216', name: '华安黄金ETF联接A', shares: 0, costPrice: 0, costAmount: 0, group: '' }
    ];
    app.fundEstimates['005827'] = { code: '005827', name: '易方达蓝筹精选混合', gsz: 1.2, dwjz: 1.18, gszzl: 1.69, valueDate: '2026-12-09', source: 'sina' };
    app.fundEstimates['012414'] = { code: '012414', name: '招商中证白酒指数(LOF)C', gsz: 0.9, dwjz: 0.92, gszzl: -2.17, valueDate: '2026-12-09', source: 'sina' };
    app.fundEstimates['000216'] = { code: '000216', name: '华安黄金ETF联接A', gsz: 2.3, dwjz: 2.28, gszzl: 0.88, valueDate: '2026-12-09', source: 'sina' };

    // 初始：总投入 15000，持有收益 = +2000 + (-500) = +1500，总计 = +1500
    assert.equal(app.summary.value.totalCost, 15000);
    assert.equal(app.summary.value.totalCumProfit, 1500);
    assert.equal(app.totalCumulativeAllProfit.value, 1500);

    // 1. 删除 0 金额自选直接移出，不弹清仓弹窗
    app.deleteFund(2);
    assert.equal(app.removeModalOpen.value, false);
    assert.equal(app.holdings.value.length, 2);

    // 2. 删除真实持仓 005827：打开清仓/删除弹窗并默认带出当前收益 +2000
    app.deleteFund(0);
    assert.equal(app.removeModalOpen.value, true);
    assert.equal(app.removeTarget.code, '005827');
    assert.equal(app.removeTarget.estimatedProfit, 2000);
    assert.equal(app.removePreviewRedeemAmount.value, 12000);

    // 用户按实际扣除赎回费后微调为 1980 并选择「清仓落袋」
    app.removeTarget.realizedProfitInput = '1980';
    assert.equal(app.confirmClearPosition(), true);
    assert.equal(app.removeModalOpen.value, false);
    assert.equal(app.holdings.value.length, 1);
    assert.equal(app.summary.value.totalCost, 5000);       // 本金收回，当前总投入减少
    assert.equal(app.summary.value.totalCumProfit, -500);  // 当前持有收益仅含在持的 012414
    assert.equal(app.realizedSummary.value.count, 1);
    assert.equal(app.realizedSummary.value.totalRealizedProfit, 1980);
    assert.equal(app.totalCumulativeAllProfit.value, 1480); // 1980 + (-500) = 1480，未因清仓而蒸发！
    assert.ok(storage.get('fund_cleared_positions_v1'));

    // 3. 撤销清仓并恢复至持仓
    const recId = app.clearedPositions.value[0].id;
    assert.equal(app.restoreClearedPosition(recId), true);
    assert.equal(app.holdings.value.length, 2);
    assert.equal(app.clearedPositions.value.length, 0);

    // 4. 彻底删除误录的 012414：不计入已清仓账本
    const idx012414 = app.holdings.value.findIndex(h => h.code === '012414');
    app.deleteFund(idx012414);
    assert.equal(app.removeModalOpen.value, true);
    assert.equal(app.confirmHardDeletePosition(), true);
    assert.equal(app.holdings.value.length, 1);
    assert.equal(app.clearedPositions.value.length, 0);
});

test('方案 A：JSON 备份往返完整保留 clearedPositions，且向下兼容不含 clearedPositions 的旧版备份', () => {
    const { ctx } = createFullAppHarness();
    const oldBackup = JSON.stringify({
        format: 'fund-portfolio',
        version: 1,
        groups: [],
        holdings: [{ code: '005827', name: '易方达蓝筹', shares: 100, costPrice: 1, costAmount: 100, group: '' }],
        archive: {},
        history: []
    });
    const parsedOld = ctx.parseFundBackup(oldBackup);
    assert.equal('clearedPositions' in parsedOld, false);

    const newBackup = JSON.stringify({
        format: 'fund-portfolio',
        version: 1,
        groups: [],
        holdings: [{ code: '005827', name: '易方达蓝筹', shares: 100, costPrice: 1, costAmount: 100, group: '' }],
        archive: {},
        history: [],
        clearedPositions: [{
            id: 'clr-1',
            code: '012414',
            name: '招商白酒C',
            costAmount: 5000,
            realizedProfit: 860.5,
            redeemAmount: 5860.5,
            clearedDate: '2026-12-09',
            clearedAt: '2026-12-09T06:00:00.000Z',
            group: ''
        }]
    });
    const parsedNew = ctx.parseFundBackup(newBackup);
    assert.equal(parsedNew.clearedPositions.length, 1);
    assert.equal(parsedNew.clearedPositions[0].realizedProfit, 860.5);

    const merged = ctx.mergeFundBackup({ holdings: [], groups: [], archive: {}, history: [], clearedPositions: [] }, parsedNew, false);
    assert.equal(merged.clearedPositions.length, 1);
    assert.equal(merged.clearedPositions[0].code, '012414');
});
