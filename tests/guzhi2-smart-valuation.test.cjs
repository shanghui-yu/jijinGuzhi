const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const inlineScript = fs.readFileSync(path.join(__dirname, '..', 'zh/zh-app.js'), 'utf8');
const featureSource = fs.readFileSync(path.join(__dirname, '..', 'fund-features.js'), 'utf8');

function createCoreContext() {
    const context = {
        AbortController,
        Date,
        Map,
        Math,
        Number,
        Set,
        TextDecoder,
        URLSearchParams,
        clearTimeout,
        console,
        setTimeout
    };
    const coreCode = featureSource + '\n' + inlineScript.slice(0, inlineScript.indexOf('// ===== Vue App ====='));
    vm.runInNewContext(`${coreCode}
globalThis.__api = {
    normalizeFundHoldings,
    resolveStockQuoteMeta,
    resolveIndexQuoteTarget,
    parseTencentSecurityQuotes,
    calculateHoldingContributions,
    calibrateFundRegression,
    calibrateStyleRegression,
    needsStyleModel,
    computeSmartFundEstimate,
    reconcileFundEstimateCandidates,
    calculateFundMetrics,
    formatDate
};`, context);
    return context.__api;
}

function createAppHarness() {
    const now = Date.parse('2026-11-24T10:30:00+08:00');
    const storage = new Map();
    let app;
    const context = {
        AbortController, TextDecoder, URLSearchParams, Blob, Map, Set,
        URL: { createObjectURL: b => b, revokeObjectURL() {} },
        Date: class extends Date {
            constructor(...args) { super(...(args.length ? args : [now])); }
            static now() { return now; }
        },
        performance: { now: () => 0 },
        fetch: async url => {
            if (url === '/api/server-time') return { ok: true, text: async () => (now / 1000).toFixed(3) };
            throw new Error(`Unexpected fetch: ${url}`);
        },
        console: { warn() {}, error() {} },
        setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
        localStorage: {
            getItem: k => storage.has(k) ? storage.get(k) : null,
            setItem: (k, v) => storage.set(k, v),
            removeItem: k => storage.delete(k)
        },
        window: { addEventListener() {}, removeEventListener() {}, history: { pushState() {} } },
        document: {
            hidden: false, title: '',
            addEventListener() {}, removeEventListener() {},
            querySelector: () => null,
            getElementById: () => null,
            createElement: () => ({ remove() {} }),
            head: { appendChild() {} },
            body: { appendChild() {} }
        },
        Vue: {
            ref: value => ({ value }),
            reactive: value => value,
            computed: fn => ({ get value() { return fn(); } }),
            watch() {},
            nextTick: fn => Promise.resolve().then(() => fn && fn()),
            onMounted() {},
            onBeforeUnmount() {},
            createApp: options => ({ mount: () => { app = options.setup(); } })
        }
    };
    vm.runInNewContext(featureSource + '\n' + inlineScript, context);
    return { app, context, now };
}

test('多市场重仓符号映射：支持 A/港/美股且不误匹配韩国等未接入市场', () => {
    const api = createCoreContext();
    const disclosure = api.normalizeFundHoldings({
        Expansion: '2026-09-30',
        Datas: {
            ETFCODE: '562420',
            ETFSHORTNAME: '卫星ETF平安',
            fundStocks: [
                { GPDM: '601698', GPJC: '中国卫通', JZBL: '8.58', NEWTEXCH: '1' },
                { GPDM: '00700', GPJC: '腾讯控股', JZBL: '6.06', NEWTEXCH: '116' },
                { GPDM: 'NVDA.OQ', GPJC: '英伟达', JZBL: '9.50', NEWTEXCH: '105' },
                { GPDM: '005930', GPJC: '三星电子', JZBL: '8.40', NEWTEXCH: '--' }
            ]
        }
    });
    assert.equal(disclosure.etfCode, '562420');
    assert.equal(disclosure.etfSymbol, 'sh562420');

    assert.equal(disclosure.rows[0].symbol, 'sh601698');
    assert.equal(disclosure.rows[0].txSymbol, 'sh601698');
    assert.equal(disclosure.rows[0].market, 'CN');

    assert.equal(disclosure.rows[1].symbol, null);
    assert.equal(disclosure.rows[1].txSymbol, 'r_hk00700');
    assert.equal(disclosure.rows[1].klineSymbol, 'hk00700');
    assert.equal(disclosure.rows[1].market, 'HK');

    assert.equal(disclosure.rows[2].symbol, null);
    assert.equal(disclosure.rows[2].txSymbol, 'usNVDA');
    assert.equal(disclosure.rows[2].market, 'US');

    assert.equal(disclosure.rows[3].symbol, null);
    assert.equal(disclosure.rows[3].txSymbol, null);
    assert.equal(disclosure.rows[3].market, null);
});

test('腾讯行情解析：正确提取 ETF 实时 IOPV、过滤脏 IOPV 并兼容 A/港/美股时间', () => {
    const api = createCoreContext();
    const etfFields = Array(85).fill('');
    etfFields[1] = '黄金ETF博时'; etfFields[3] = '7.438'; etfFields[4] = '7.379';
    etfFields[30] = '20261124102815'; etfFields[61] = 'ETF'; etfFields[78] = '7.4428'; etfFields[81] = '7.4068';

    const dirtyEtf = Array(85).fill('');
    dirtyEtf[1] = '异常ETF'; dirtyEtf[3] = '1.000'; dirtyEtf[4] = '1.000';
    dirtyEtf[30] = '20261124102815'; dirtyEtf[61] = 'ETF'; dirtyEtf[78] = '1.200'; dirtyEtf[81] = '1.000';

    const hkFields = Array(40).fill('');
    hkFields[1] = '腾讯控股'; hkFields[3] = '342.600'; hkFields[4] = '344.000'; hkFields[30] = '2026/11/24 10:28:14';

    const usFields = Array(40).fill('');
    usFields[1] = '英伟达'; usFields[3] = '165.05'; usFields[4] = '150.00'; usFields[30] = '2026-11-23 16:00:01';

    const raw = [
        `v_sz159937="${etfFields.join('~')}";`,
        `v_sh510300="${dirtyEtf.join('~')}";`,
        `v_r_hk00700="${hkFields.join('~')}";`,
        `v_usNVDA="${usFields.join('~')}";`,
        `v_s_sh000001="1~上证指数~000001~3842~11~0.31";`
    ].join('\n');

    const parsed = api.parseTencentSecurityQuotes(raw, 1000);
    assert.ok(Math.abs(parsed.sz159937.iopvPercent - ((7.4428 / 7.4068 - 1) * 100)) < 1e-6);
    assert.equal(parsed.sh510300.iopvPercent, null, '异常偏离 >6% 的 IOPV 应被过滤');
    assert.equal(parsed.r_hk00700.market, 'HK');
    assert.equal(parsed.r_hk00700.time, '2026-11-24 10:28:14');
    assert.equal(parsed.usNVDA.market, 'US');
    assert.ok(Math.abs(parsed.usNVDA.percent - 10.033333) < 1e-3);
    assert.equal(parsed.s_sh000001, undefined, '简版指数行不应进入全字段解析');
});

test('分类型实时穿透：ETF联接IOPV（含JJ=--回退GP）、指数映射与高现金主动仓位缩放', () => {
    const api = createCoreContext();
    const today = '2026-11-24';
    const now = Date.parse('2026-11-24T10:30:00+08:00');
    const quotes = {
        sh562420: { symbol: 'sh562420', market: 'CN', time: `${today} 10:29:45`, percent: 3.12, iopvPercent: 3.505, receivedAt: now },
        sz399997: { symbol: 'sz399997', market: 'CN', time: `${today} 10:29:40`, percent: -0.50, iopvPercent: null, receivedAt: now },
        sh600519: { symbol: 'sh600519', market: 'CN', time: `${today} 10:29:40`, percent: 1.00, receivedAt: now },
        r_hk00700: { symbol: 'r_hk00700', market: 'HK', time: `${today} 10:29:30`, percent: 3.00, receivedAt: now },
        sh000300: { symbol: 'sh000300', market: 'CN', time: `${today} 10:29:40`, percent: 0.80, receivedAt: now }
    };

    // 1. 025491 转型期联接：fundRatio 为 null，回退到 stockRatio=94.23%，且优先使用 IOPV 3.505%
    const etfEst = api.computeSmartFundEstimate('025491', {
        profile: {
            code: '025491', ftype: '指数型-股票', stockRatio: 94.23, fundRatio: null,
            disclosure: { etfCode: '562420', etfSymbol: 'sh562420', linkedETF: '卫星ETF平安', rows: [] }
        },
        quotes, baseNav: 0.6902, today, now, marketOpen: { cn: true, hk: true }
    });
    assert.equal(etfEst.source, 'smart-etf');
    assert.equal(etfEst.iopvUsed, true);
    assert.ok(Math.abs(etfEst.gszzl - 0.9423 * 3.505) < 0.01);

    // 2. 161725 普通指数基金：按中证白酒指数 -0.50% × 股票仓位 94.49%
    const idxEst = api.computeSmartFundEstimate('161725', {
        profile: {
            code: '161725', ftype: '指数型-股票', indexCode: '399997', indexName: '中证白酒指数',
            stockRatio: 94.49, fundRatio: null, disclosure: { etfSymbol: null, rows: [] }
        },
        quotes, baseNav: 0.569, today, now, marketOpen: { cn: true, hk: true }
    });
    assert.equal(idxEst.source, 'smart-index');
    assert.ok(Math.abs(idxEst.gszzl - (-0.50 * 0.9449)) < 0.01);

    // 3. 高现金主动基金（如 320007 股票仓位仅 61.54%）+ A+H 混合持仓：绝不放大到 100%
    const activeEst = api.computeSmartFundEstimate('320007', {
        profile: {
            code: '320007', ftype: '混合型-偏股', stockRatio: 61.54, fundRatio: null,
            disclosure: {
                etfSymbol: null,
                rows: [
                    { code: '600519', symbol: 'sh600519', txSymbol: 'sh600519', market: 'CN', weight: 20 },
                    { code: '00700', symbol: null, txSymbol: 'r_hk00700', market: 'HK', weight: 20 }
                ]
            }
        },
        quotes, baseNav: 1.5, today, now, marketOpen: { cn: true, hk: true }
    });
    assert.equal(activeEst.source, 'smart-holdings');
    assert.equal(activeEst.market, 'A+H');
    assert.equal(activeEst.coveredWeight, 40);
    // 加权平均涨跌 2.0%，总股票仓位 61.54%，不会按 2.0% 满仓算，而是约 1.23%
    assert.ok(activeEst.gszzl > 1.0 && activeEst.gszzl < 1.35);
    assert.equal(api.calculateFundMetrics({ code: '320007' }, activeEst, now, true).sourceName, '重仓穿透');
});

test('30日历史岭回归校准与调仓漂移检测', () => {
    const api = createCoreContext();
    const today = '2026-11-24';

    // 场景 A：高度吻合的历史序列（真实收益 = 0.92 * 重仓 + 0.08 * 基准）
    const fundReturns = {}, primarySeries = {}, benchmarkSeries = {};
    for (let i = 1; i <= 30; i++) {
        const d = `2026-10-${String(i).padStart(2, '0')}`;
        const p = Math.sin(i) * 1.5;
        const b = Math.cos(i) * 1.0;
        primarySeries[d] = p;
        benchmarkSeries[d] = b;
        fundReturns[d] = 0.92 * p + 0.08 * b;
    }
    const cleanCal = api.calibrateFundRegression({ mode: 'holdings', fundReturns, primarySeries, benchmarkSeries, today });
    assert.equal(cleanCal.sampleDays, 30);
    assert.equal(cleanCal.driftSuspected, false);
    assert.equal(cleanCal.confidence, 'high');
    assert.ok(cleanCal.r2 > 0.95);

    // 场景 B：近10天基金经理大幅调仓导致残差飙升
    const driftedFundReturns = { ...fundReturns };
    for (let i = 21; i <= 30; i++) {
        const d = `2026-10-${String(i).padStart(2, '0')}`;
        driftedFundReturns[d] = -primarySeries[d] + (i % 2 === 0 ? 1.8 : -1.8);
    }
    const driftCal = api.calibrateFundRegression({ mode: 'holdings', fundReturns: driftedFundReturns, primarySeries, benchmarkSeries, today });
    assert.equal(driftCal.driftSuspected, true);
    assert.equal(driftCal.confidence, 'low');
    assert.ok(driftCal.mae10 > driftCal.maePrior * 1.6);
});

test('多源交叉校验与异常熔断器（精准拦截 025491/008989 级偏差）', () => {
    const api = createCoreContext();
    const today = '2026-11-24';
    const now = Date.parse('2026-11-24T10:25:00+08:00');

    // 025491：新浪给出 -0.0006%，即使时间戳比 IOPV 晚 5 秒，也应被 IOPV 穿透熔断丢弃
    const fused025491 = api.reconcileFundEstimateCandidates([
        { code: '025491', source: 'sina', valueDate: today, gztime: `${today} 10:24:55`, gsz: 0.6902, gszzl: -0.0006 },
        { code: '025491', source: 'smart-etf', valueDate: today, gztime: `${today} 10:24:50`, gsz: 0.7145, gszzl: 3.52, iopvUsed: true }
    ], today, now);
    assert.equal(fused025491.source, 'smart-etf');
    assert.equal(fused025491.anomalyFiltered, true);

    // 008989：新浪给出 +0.89%，重仓穿透(覆盖68.3%)给出 +3.37%，自动熔断新浪
    const fused008989 = api.reconcileFundEstimateCandidates([
        { code: '008989', source: 'sina', valueDate: today, gztime: `${today} 10:24:55`, gsz: 3.1862, gszzl: 0.89 },
        { code: '008989', source: 'smart-holdings', valueDate: today, gztime: `${today} 10:24:45`, gsz: 3.2646, gszzl: 3.37, coveredWeight: 68.31 }
    ], today, now);
    assert.equal(fused008989.source, 'smart-holdings');
    assert.equal(fused008989.anomalyFiltered, true);

    // 疑似调仓时与合理外部源做 0.6 / 0.4 平滑
    const smoothed = api.reconcileFundEstimateCandidates([
        { code: '005827', source: 'smart-holdings', valueDate: today, gztime: `${today} 10:24:45`, dwjz: 1.0, gsz: 1.01, gszzl: 1.0, coveredWeight: 42, driftSuspected: true },
        { code: '005827', source: 'sina', valueDate: today, gztime: `${today} 10:24:50`, dwjz: 1.0, gsz: 1.00, gszzl: 0.0 }
    ], today, now);
    assert.ok(Math.abs(smoothed.gszzl - 0.6) < 1e-6);
    assert.match(smoothed.modelLabel, /漂移平滑/);
});

test('详情页查询任意非持仓 6 位基金代码时自动触发实时估值采样', async () => {
    const { app, context, now } = createAppHarness();
    let fetchedCode = null;
    context.fetchFundEstimate = async (code, onData) => {
        fetchedCode = code;
        const est = {
            code, name: '测试基金', source: 'smart-etf', valueDate: '2026-11-24',
            gztime: '2026-11-24 10:29:45', dwjz: 1.0, gsz: 1.035, gszzl: 3.5,
            modelLabel: '目标ETF IOPV穿透', confidence: 'high', iopvUsed: true, receivedAt: now
        };
        onData(est);
        return est;
    };
    context.fetchFundMobileData = async endpoint => {
        if (endpoint === 'FundMNHisNetList') return { Datas: [{ FSRQ: '2026-11-23', DWJZ: '1.0000', JZZZL: '0.10' }] };
        return { Datas: { fundStocks: [] } };
    };
    app.openFundByCode('025491', false);
    await new Promise(r => setTimeout(r, 20));
    assert.equal(fetchedCode, '025491');
    assert.equal(app.detailEstimate.value.estimate.source, 'smart-etf');
    assert.equal(app.detailModelSummary.value.modelLabel, '目标ETF IOPV穿透');
});

test('4因子风格岭回归拟合：准确还原微盘/固收+暴露并拒绝低R²噪声', () => {
    const api = createCoreContext();
    const today = '2026-11-24';
    const factorSeriesMap = { '510300': {}, '563300': {}, '511380': {}, '511260': {} };
    const fundReturns = {};
    const noiseReturns = {};
    for (let i = 1; i <= 30; i++) {
        const d = `2026-10-${String(i).padStart(2, '0')}`;
        const f1 = Math.sin(i * 1.1) * 1.4;
        const f2 = Math.cos(i * 0.7) * 2.1;
        const f3 = Math.sin(i * 2.3) * 0.8;
        const f4 = Math.cos(i * 1.9) * 0.3;
        factorSeriesMap['510300'][d] = f1;
        factorSeriesMap['563300'][d] = f2;
        factorSeriesMap['511380'][d] = f3;
        factorSeriesMap['511260'][d] = f4;
        fundReturns[d] = 0.05 * f1 + 0.90 * f2 + 0.05 * f3 + 0.10 * f4;
        noiseReturns[d] = (i % 2 === 0 ? 1.5 : -1.5);
    }
    const fit = api.calibrateStyleRegression({ fundReturns, factorSeriesMap, today });
    assert.equal(fit.mode, 'style');
    assert.equal(fit.sampleDays, 30);
    assert.ok(fit.r2 > 0.95);
    const b2000 = fit.factors.find(f => f.code === '563300').beta;
    assert.ok(b2000 > 0.80 && b2000 < 0.95);

    const rejected = api.calibrateStyleRegression({ fundReturns: noiseReturns, factorSeriesMap, today });
    assert.equal(rejected, null);
});

test('前十重仓极度分散或偏债基金自动走风格回归穿透并优先采用IOPV', () => {
    const api = createCoreContext();
    const today = '2026-11-24';
    const now = Date.parse('2026-11-24T11:02:00+08:00');
    const profile = {
        code: '018561',
        ftype: '混合型-灵活',
        stockRatio: 79.61,
        fundRatio: null,
        disclosure: {
            etfSymbol: null,
            rows: [{ code: '301098', symbol: 'sz301098', txSymbol: 'sz301098', market: 'CN', weight: 0.67 }]
        }
    };
    assert.equal(api.needsStyleModel(profile), true);

    const calibration = {
        mode: 'style',
        r2: 0.864,
        mae10: 0.622,
        driftSuspected: false,
        confidence: 'medium',
        factors: [
            { code: '510300', symbol: 'sh510300', name: '沪深300ETF', beta: -0.20 },
            { code: '563300', symbol: 'sh563300', name: '中证2000ETF', beta: 0.92 },
            { code: '511380', symbol: 'sh511380', name: '可转债ETF', beta: -0.20 },
            { code: '511260', symbol: 'sh511260', name: '十年国债ETF', beta: -0.03 }
        ]
    };
    const quotes = {
        sh510300: { symbol: 'sh510300', market: 'CN', time: `${today} 11:01:50`, percent: 0.70, iopvPercent: 0.72, receivedAt: now },
        sh563300: { symbol: 'sh563300', market: 'CN', time: `${today} 11:01:55`, percent: 2.13, iopvPercent: 2.10, receivedAt: now },
        sh511380: { symbol: 'sh511380', market: 'CN', time: `${today} 11:01:50`, percent: 1.01, iopvPercent: 1.00, receivedAt: now },
        sh511260: { symbol: 'sh511260', market: 'CN', time: `${today} 11:01:50`, percent: 0.01, iopvPercent: 0.01, receivedAt: now }
    };
    const est = api.computeSmartFundEstimate('018561', {
        profile, quotes, calibration, baseNav: 1.8842, today, now, marketOpen: { cn: true, hk: true }
    });
    assert.equal(est.source, 'smart-style');
    assert.equal(est.iopvUsed, true);
    assert.equal(est.modelLabel, '风格回归穿透');
    const expected = -0.20 * 0.72 + 0.92 * 2.10 - 0.20 * 1.00 - 0.03 * 0.01;
    assert.ok(Math.abs(est.gszzl - expected) < 0.001);
    assert.equal(api.calculateFundMetrics({ code: '018561' }, est, now, true).sourceName, '风格穿透');
});

test('新浪源 3 分钟正常帧距不再误报过期，超过 4 分钟仍标记估值过期', () => {
    const api = createCoreContext();
    const today = '2026-11-24';
    const now = Date.parse('2026-11-24T10:59:00+08:00');
    const holding = { code: '018561', shares: 100, costPrice: 1, costAmount: 100 };

    const sina3min = {
        code: '018561', source: 'sina', valueDate: today,
        gztime: `${today} 10:56:00`, dwjz: 1.8842, gsz: 1.915, gszzl: 1.63
    };
    assert.equal(api.calculateFundMetrics(holding, sina3min, now, true).isStale, false);

    const sina5min = { ...sina3min, gztime: `${today} 10:54:00` };
    assert.equal(api.calculateFundMetrics(holding, sina5min, now, true).isStale, true);
});

