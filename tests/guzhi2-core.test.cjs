const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const appJsPath = path.join(__dirname, '..', 'zh/zh-app.js');
const appJsSource = fs.readFileSync(appJsPath, 'utf8');
assert.ok(appJsSource.length > 0, '应能读取 zh/zh-app.js 主脚本');

const appMarker = '// ===== Vue App =====';
const featureSource = fs.readFileSync(path.join(__dirname, '..', 'fund-features.js'), 'utf8');
const coreSource = featureSource + '\n' + appJsSource.slice(0, appJsSource.indexOf(appMarker));
const context = {
    AbortController,
    Date,
    Math,
    Number,
    TextDecoder,
    URLSearchParams,
    clearTimeout,
    console,
    setTimeout
};

vm.runInNewContext(`${coreSource}
globalThis.__core = {
    buildAmountBasedHolding,
    resolveBaselineProfit,
    buildHotFundBoard,
    parseTencentIndexQuotes,
    calculateFundMetrics,
    computeMaxDrawdown,
    formatAgeLabel,
    formatDate,
    fetchRealtimeEstimate,
    normalizeFundData,
    normalizeOfficialFundData,
    calculatePortfolioSummary,
    formatSignedPercent,
    normalizeSinaIntradayData,
    parseEstimateTimestamp,
    safeNum,
    selectPreferredFundEstimate,
    shouldRefreshOfficial
};`, context);

const core = context.__core;

const valuationRow = overrides => ({
    FCODE: '161725', SHORTNAME: '测试基金', NAV: 0.5337,
    GSZ: 0.5331, GSZZL: -0.11, GZTIME: `${core.formatDate(new Date())} 10:14`,
    PDATE: '2026-09-11', ...overrides
});

test('新备用接口字段映射保留上游时间，零涨跌幅仍为有效估值', () => {
    const raw = valuationRow({ GSZZL: 0 });
    const result = core.normalizeFundData(raw);
    assert.equal(result.code, raw.FCODE);
    assert.equal(result.name, raw.SHORTNAME);
    assert.equal(result.gsz, raw.GSZ);
    assert.equal(result.dwjz, raw.NAV);
    assert.equal(result.gszzl, 0);
    assert.equal(result.gztime, raw.GZTIME);
    assert.equal(result.source, 'realtime');
    assert.equal(core.calculateFundMetrics({ code: raw.FCODE }, result).sourceName, '天天基金');
});

test('备用估值为空、无效或过期时不生成零估值', () => {
    for (const overrides of [
        { GSZ: null, GSZZL: null, GZTIME: null },
        { GSZ: 0 }, { NAV: null }, { GSZZL: null }, { GSZZL: ' ' },
        { GSZZL: 'NaN' }, { GSZZL: Infinity },
        { GZTIME: `${core.formatDate(new Date())} 无效时间` },
        { GZTIME: '2000-01-01 10:14' }
    ]) {
        assert.equal(core.normalizeFundData(valuationRow(overrides)), null, JSON.stringify(overrides));
    }
});

test('新浪分时按实际时间选最新记录，并使用同组净值和涨跌幅', () => {
    const row = { symbol: '161725', pre_date: core.formatDate(new Date()), min_time: '10:30:00',
        pre_nav: '1.02', nav_pct: '2', pre_nav2: '1.08', nav2_pct: '8' };
    const result = core.normalizeSinaIntradayData({ result: { status: { code: 0 }, data: {
        worth: '1', time_range: [['09:30', '11:30'], ['13:00', '15:00']],
        networth: [row, { ...row, min_time: '10:28:00', pre_nav: '1.01' },
            { ...row, min_time: '15:01:00', pre_nav: '1.20' },
            { ...row, symbol: '000001', min_time: '11:00:00' }]
    } } }, '161725');
    assert.equal(result.gztime, `${core.formatDate(new Date())} 10:30:00`);
    assert.equal(result.gsz, 1.02);
    assert.equal(result.gszzl, 2);
    assert.equal(result.source, 'sina-intraday');
});

test('新浪分时缺失、错误状态、过期或空字段不能覆盖有效估值', () => {
    for (const payload of [null, { result: { status: { code: 1 }, data: {} } },
        { result: { status: { code: 0 }, data: { worth: '1', networth: [] } } },
        { result: { status: { code: 0 }, data: { worth: '1', networth: [
            { symbol: '161725', pre_date: '2000-01-01', min_time: '10:30:00', pre_nav: '1.02', nav_pct: '2' },
            { symbol: '161725', pre_date: core.formatDate(new Date()), min_time: '10:30:00', pre_nav: '1.02', nav_pct: null }
        ] } } }
    ]) assert.equal(core.normalizeSinaIntradayData(payload, '161725'), null);
});

test('备用请求切换失败域名，并校验业务成功状态及基金代码', async () => {
    const urls = [];
    context.fetch = async url => {
        urls.push(new URL(url));
        if (urls.length === 1) return { ok: true, json: async () => ({ success: false, data: [valuationRow()] }) };
        return { ok: true, json: async () => ({ success: true, data: [valuationRow({ FCODE: '001632' }), valuationRow()] }) };
    };
    const result = await core.fetchRealtimeEstimate('161725');
    assert.equal(result.code, '161725');
    assert.equal(urls.length, 2);
    assert.equal(urls[0].hostname, 'fundcomapi.tiantianfunds.com');
    assert.equal(urls[1].hostname, 'fundcomapi.eastmoney.com');
    assert.equal(urls[0].searchParams.get('FCODES'), '161725');
});

test('备用源正常返回空估值时不重试另一域名，错误正文仍会失败', async () => {
    let calls = 0;
    context.fetch = async () => {
        calls++;
        return { ok: true, json: async () => ({ success: true, data: [valuationRow({ GSZ: null })] }) };
    };
    assert.equal(await core.fetchRealtimeEstimate('161725'), null);
    assert.equal(calls, 1);
    context.fetch = async () => ({ ok: true, json: async () => { throw new SyntaxError('HTML 错误页'); } });
    await assert.rejects(core.fetchRealtimeEstimate('161725'), /HTML 错误页/);
});

test('safeNum 只接受有限数字', () => {
    assert.equal(core.safeNum('12.5'), 12.5);
    assert.equal(core.safeNum(Infinity), 0);
    assert.equal(core.safeNum(-Infinity), 0);
    assert.equal(core.safeNum('not-a-number'), 0);
});

test('行情时间可解析并按延迟时长显示', () => {
    const timestamp = core.parseEstimateTimestamp('2026-08-31 11:17:00');
    const expected = Date.parse('2026-08-31T11:17:00+08:00');

    assert.equal(timestamp, expected);
    assert.equal(core.parseEstimateTimestamp('2026-08-31 官方净值'), null);
    assert.equal(core.formatAgeLabel(5_000), '刚刚');
    assert.equal(core.formatAgeLabel(95_000), '1分前');
});

test('官方净值五分钟节流，手动刷新可强制查询', () => {
    const now = 1_000_000;
    assert.equal(core.shouldRefreshOfficial(0, now), true);
    assert.equal(core.shouldRefreshOfficial(now - 4 * 60 * 1000, now), false);
    assert.equal(core.shouldRefreshOfficial(now - 5 * 60 * 1000, now), true);
    assert.equal(core.shouldRefreshOfficial(now - 1_000, now, true), true);
});

test('最大回撤按净值峰谷比例计算', () => {
    const drawdown = core.computeMaxDrawdown([
        { cumReturn: 0 },
        { cumReturn: 50 },
        { cumReturn: 20 }
    ]);
    assert.ok(Math.abs(drawdown - 20) < 1e-9);
    assert.equal(core.computeMaxDrawdown([{ cumReturn: 0 }, { cumReturn: 10 }]), 0);
});

test('当日官方净值优先于盘中估算', () => {
    const today = '2026-07-29';
    const realtime = { source: 'realtime', valueDate: today };
    const oldOfficial = { source: 'official', valueDate: '2026-07-28' };
    const todayOfficial = { source: 'official', valueDate: today };

    assert.equal(core.selectPreferredFundEstimate(realtime, oldOfficial, today), realtime);
    assert.equal(core.selectPreferredFundEstimate(realtime, todayOfficial, today), todayOfficial);
    assert.equal(core.selectPreferredFundEstimate(null, oldOfficial, today), oldOfficial);
});

test('金额录入按昨日净值建立份额并计算当日收益', () => {
    const estimate = {
        name: '测试基金',
        source: 'realtime',
        valueDate: core.formatDate(new Date()),
        dwjz: 2,
        gsz: 2.2,
        gszzl: 10,
        gztime: '测试时间'
    };
    const holding = core.buildAmountBasedHolding('000001', 1000, 100, estimate);
    const metrics = core.calculateFundMetrics(holding, estimate);

    assert.equal(holding.shares, 550);
    assert.equal(metrics.currentValue, 1210);
    assert.equal(metrics.cumulativeProfit, 210);
    assert.ok(Math.abs(metrics.dailyProfit - 110) < 1e-9);
});

test('旧数据状态进入持仓指标', () => {
    const estimate = {
        source: 'official',
        valueDate: '2026-07-28',
        dwjz: 1,
        gsz: 1,
        isStale: true
    };
    const metrics = core.calculateFundMetrics({
        code: '000001',
        shares: 100,
        costPrice: 1,
        costAmount: 100
    }, estimate);

    assert.equal(metrics.isStale, true);
});

test('下午估值刷新窗口延长至 16:00', () => {
    const match = appJsSource.match(
        /function checkTradingTime\(\)\s*\{[\s\S]*?isTradingTime\.value\s*=\s*(\(hhmm[^;]+);/
    );
    assert.ok(match, '应能找到刷新时段判断');
    const isRefreshTime = new Function('hhmm', `return ${match[1]};`);

    assert.equal(isRefreshTime(1559), true);
    assert.equal(isRefreshTime(1600), true);
    assert.equal(isRefreshTime(1601), false);
});

test('腾讯指数行情按定义顺序解析，缺失或无效行标记为无数据', () => {
    const text = [
        'v_s_sh000001="1~上证指数~000001~3842.19~11.74~0.31~414560247~67939899~~682245.82~ZS~";',
        'v_s_sz399006="51~创业板指~399006~3135.28~-7.28~-0.23~133666684~36623872~~176297.87~ZS~";',
        'v_s_sh000300="1~沪深300~000300~0.00~0.00~0.00~0~0~~0~ZS~";'
    ].join('\n');
    const quotes = core.parseTencentIndexQuotes(text);

    assert.deepEqual([...quotes.map(q => q.tx)], ['s_sh000001', 's_sz399001', 's_sz399006', 's_sh000300']);
    assert.equal(quotes[0].hasData, true);
    assert.equal(quotes[0].price, 3842.19);
    assert.equal(quotes[0].changePercent, 0.31);
    assert.equal(quotes[1].hasData, false, '深证成指缺失');
    assert.equal(quotes[2].changePercent, -0.23);
    assert.equal(quotes[3].hasData, false, '价格为 0 视为无效');
    assert.equal(quotes[3].benchmark, true);
});

test('热门基金估值榜：当日估值优先于旧净值，按涨跌幅降序，无数据排最后', () => {
    const today = '2026-09-30';
    const catalog = [
        { code: '000001', name: '甲' }, { code: '000002', name: '乙' },
        { code: '000003', name: '丙' }, { code: '000004', name: '丁' }
    ];
    const sina = {
        '000001': { source: 'sina', valueDate: today, gztime: `${today} 14:32`, gszzl: -1.2 },
        '000002': { source: 'sina', valueDate: today, gztime: `${today} 14:33`, gszzl: 2.5 }
    };
    const official = {
        '000001': { source: 'official', valueDate: '2026-09-29', gztime: '2026-09-29 官方净值', gszzl: 3 },
        '000003': { source: 'official', valueDate: '2026-09-29', gztime: '2026-09-29 官方净值', gszzl: 0.4 }
    };
    const board = core.buildHotFundBoard(catalog, sina, official, today);

    assert.deepEqual([...board.map(row => row.code)], ['000002', '000003', '000001', '000004']);
    assert.equal(board[0].isOfficial, false);
    assert.equal(board[0].time, '14:33');
    assert.equal(board[1].isOfficial, true);
    assert.equal(board[1].time, '09-29');
    assert.equal(board[2].percent, -1.2, '当日估值优先于昨日官方净值');
    assert.equal(board[3].hasData, false);
    assert.equal(board[3].name, '丁');
});

test('编辑回填的累计收益按份额反推，原样保存不改动持仓', () => {
    // 建仓时录入累计收益 0，之后净值上涨：回填的必须是真实累计收益而不是 0
    const opening = { gsz: 2.10, dwjz: 2.00, source: 'sina', gszzl: 5, name: '测试基金' };
    const holding = core.buildAmountBasedHolding('000001', 10000, 0, opening);
    assert.equal(holding.baselineProfit, 0);

    const later = { gsz: 2.45, dwjz: 2.40, source: 'sina', gszzl: 2.08, name: '测试基金' };
    const refilled = core.resolveBaselineProfit(holding, later);
    // 盘中口径以昨日净值 2.40 为基准：5000 * 2.40 - 10000
    assert.equal(refilled, 2000);

    const resaved = core.buildAmountBasedHolding('000001', 10000, refilled, later, holding);
    assert.ok(Math.abs(resaved.shares - holding.shares) < 1e-6);
});

test('当日官方净值已结算时，回填值等于列表里的累计收益', () => {
    const opening = { gsz: 2.10, dwjz: 2.00, source: 'sina', gszzl: 5, name: '测试基金' };
    const holding = core.buildAmountBasedHolding('000001', 10000, 0, opening);

    const settled = {
        gsz: 2.50, dwjz: 2.40, source: 'official',
        valueDate: core.formatDate(new Date()), gszzl: 4.17, name: '测试基金'
    };
    const refilled = core.resolveBaselineProfit(holding, settled);
    const metrics = core.calculateFundMetrics(holding, settled);

    assert.ok(Math.abs(refilled - metrics.cumulativeProfit) < 0.01);
    const resaved = core.buildAmountBasedHolding('000001', 10000, refilled, settled, holding);
    assert.ok(Math.abs(resaved.shares - holding.shares) < 1e-6);
});


test('昨日正式净值录入持仓使用当日公布的净值，不倒推到前一日', () => {
    const estimate = core.normalizeOfficialFundData({ FCODE: '000001', PDATE: '2026-01-01', NAV: '2.2', NAVCHGRT: '10' });
    const holding = core.buildAmountBasedHolding('000001', 1000, 100, estimate);
    assert.ok(Math.abs(holding.shares - 500) < 1e-9);
    assert.equal(core.calculateFundMetrics(holding, estimate).dailyProfit, null);
});

test('缺失涨跌显示未知，真实零涨跌有效，组合注明有效数量', () => {
    const holding = { shares: 100, costPrice: 1, costAmount: 100 };
    const raw = { FCODE: '000001', PDATE: core.formatDate(new Date()), NAV: '1' };
    for (const change of [null, undefined, '', ' ', '--']) {
        const estimate = core.normalizeOfficialFundData({ ...raw, NAVCHGRT: change });
        assert.equal(core.calculateFundMetrics(holding, estimate).dailyProfit, null);
    }
    const zero = core.calculateFundMetrics(holding, core.normalizeOfficialFundData({ ...raw, NAVCHGRT: '0' }));
    const missing = core.calculateFundMetrics(holding, core.normalizeOfficialFundData(raw));
    const summary = core.calculatePortfolioSummary([zero, missing]);
    assert.equal(summary.totalDailyProfit, 0);
    assert.equal(summary.dailyPricedCount, 1);
    assert.equal(core.calculatePortfolioSummary([missing]).totalDailyProfit, null);
    assert.equal(core.formatSignedPercent(null), '—');
});

test('正式净值即使尚未到今日也应按净值日期更新', () => {
    const older = { source: 'official', valueDate: '2026-09-03', fetchedAt: 200 };
    const newer = { source: 'official', valueDate: '2026-09-04', fetchedAt: 100 };
    assert.equal(core.selectPreferredFundEstimate(older, newer, '2026-09-07'), newer);
});
