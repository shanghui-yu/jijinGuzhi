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
    formatTurnoverAmount,
    formatSignedTurnoverDiff,
    formatSignedTurnoverPct,
    parseTencentMarketTurnoverDays,
    shouldRefreshMarketTurnoverHistory,
    computeMarketTurnoverSummary,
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
    assert.equal(quotes[0].turnoverYuan, 67939899 * 10000);
    assert.equal(quotes[1].hasData, false, '深证成指缺失');
    assert.equal(quotes[1].turnoverYuan, null);
    assert.equal(quotes[2].changePercent, -0.23);
    assert.equal(quotes[2].turnoverYuan, 36623872 * 10000);
    assert.equal(quotes[3].hasData, false, '价格为 0 视为无效');
    assert.equal(quotes[3].turnoverYuan, null);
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

test('两市成交量能格式化函数边界覆盖正确', () => {
    assert.equal(core.formatTurnoverAmount(1.6087e12), '1.61万亿');
    assert.equal(core.formatTurnoverAmount(856.4e8), '856亿');
    assert.equal(core.formatTurnoverAmount(8.54e8), '8.5亿');
    assert.equal(core.formatTurnoverAmount(0), '--');
    assert.equal(core.formatTurnoverAmount(null), '--');

    assert.equal(core.formatSignedTurnoverDiff(5.4e10), '+540亿');
    assert.equal(core.formatSignedTurnoverDiff(-1.982e11), '-1,982亿');
    assert.equal(core.formatSignedTurnoverDiff(1.05e12), '+1.05万亿');
    assert.equal(core.formatSignedTurnoverDiff(4e7), '持平');
    assert.equal(core.formatSignedTurnoverDiff(null), '');

    assert.equal(core.formatSignedTurnoverPct(9.04), '+9.0%');
    assert.equal(core.formatSignedTurnoverPct(-10.86), '-10.9%');
    assert.equal(core.formatSignedTurnoverPct(0.02), '0.0%');
    assert.equal(core.formatSignedTurnoverPct(null), '');
});

test('解析腾讯 5 日分时累计成交额：合并沪深、单边缺失前向沿用并按日期降序', () => {
    const shPayload = {
        data: {
            sh000001: {
                data: [
                    { date: '20261202', data: ['0930 3655 100 10000000000', '1030 3660 200 250000000000', '1031 3661 210 260000000000', '1130 3665 300 400000000000', '1500 3667 500 835400000000'] },
                    { date: '20261203', data: ['0930 3657 100 6200000000', '1030 3662 200 270000000000'] }
                ]
            }
        }
    };
    const szPayload = {
        data: {
            sz399001: {
                data: [
                    { date: '20261203', data: ['0930 11010 100 10600000000', '1030 11020 200 330000000000'] },
                    { date: '20261202', data: ['0930 11046 100 12000000000', '1030 11050 200 350000000000', '1130 11060 300 500000000000', '1500 11062 500 982800000000'] }
                ]
            }
        }
    };
    const hist = core.parseTencentMarketTurnoverDays(shPayload, szPayload, 123456);
    assert.ok(hist);
    assert.equal(hist.latestDate, '20261203');
    assert.equal(hist.prevDate, '20261202');
    assert.equal(hist.prevFullDayYuan, 835400000000 + 982800000000);
    assert.equal(hist.prevByMinute['1030'], 600000000000);
    // 1031 仅上证有记录，深成指沿用 1030 的 3500亿
    assert.equal(hist.prevByMinute['1031'], 260000000000 + 350000000000);
    assert.equal(hist.prevByMinute['1130'], 900000000000);

    // 仅一天数据时返回 null
    const oneDaySh = { data: { sh000001: { data: [shPayload.data.sh000001.data[1]] } } };
    assert.equal(core.parseTencentMarketTurnoverDays(oneDaySh, szPayload), null);
});

test('computeMarketTurnoverSummary 覆盖盘中同期、午休钳制、收盘、非交易日与集合竞价保护', () => {
    const mkQuotes = (shYuan, szYuan) => ([
        { secid: '1.000001', tx: 's_sh000001', hasData: shYuan !== null, turnoverYuan: shYuan },
        { secid: '0.399001', tx: 's_sz399001', hasData: szYuan !== null, turnoverYuan: szYuan }
    ]);
    const hist = {
        latestDate: '20261203',
        latestFullDayYuan: 1.6087e12,
        prevDate: '20261202',
        prevFullDayYuan: 1.80e12,
        prevByMinute: { '0930': 2e10, '1030': 6.00e11, '1130': 9.00e11, '1500': 1.80e12 }
    };

    // 1. 盘中同期 10:30（放量 +540亿 / +9.0%）
    const intraday = core.computeMarketTurnoverSummary(
        mkQuotes(2.94e11, 3.60e11),
        hist,
        Date.parse('2026-12-03T10:30:00+08:00')
    );
    assert.equal(intraday.totalText, '6,540亿');
    assert.equal(intraday.hasComparison, true);
    assert.equal(intraday.isIntraday, true);
    assert.equal(intraday.compareLabel, '较昨同期');
    assert.equal(intraday.compareMinute, '1030');
    assert.equal(intraday.diffText, '+540亿');
    assert.equal(intraday.diffPctText, '+9.0%');
    assert.ok(Math.abs(intraday.estimatedFullDayYuan - 1.962e12) < 1e8);
    assert.match(intraday.tooltip, /预计全天约 1\.96万亿/);

    // 2. 午休 12:15 钳制到 11:30
    const lunch = core.computeMarketTurnoverSummary(
        mkQuotes(4.00e11, 4.10e11),
        hist,
        Date.parse('2026-12-03T12:15:00+08:00')
    );
    assert.equal(lunch.compareMinute, '1130');
    assert.equal(lunch.diffText, '-900亿');
    assert.equal(lunch.diffPctText, '-10.0%');

    // 3. 当日收盘后 15:05
    const postClose = core.computeMarketTurnoverSummary(
        mkQuotes(7.186e11, 8.901e11),
        hist,
        Date.parse('2026-12-03T15:05:00+08:00')
    );
    assert.equal(postClose.totalText, '1.61万亿');
    assert.equal(postClose.isIntraday, false);
    assert.equal(postClose.compareLabel, '较昨');
    assert.equal(postClose.diffText, '-1,913亿');
    assert.equal(postClose.diffPctText, '-10.6%');

    // 4. 周末非交易日（2026-12-05 周六）对比最新交易日与上日
    const weekend = core.computeMarketTurnoverSummary(
        mkQuotes(7.186e11, 8.901e11),
        hist,
        Date.parse('2026-12-05T14:00:00+08:00')
    );
    assert.equal(weekend.hasComparison, true);
    assert.equal(weekend.compareLabel, '较上日');

    // 5. 次日 09:26 集合竞价保护（实时刚清零为 180亿 < 25% 昨日全天，且 day/query 尚为昨日）
    const auction = core.computeMarketTurnoverSummary(
        mkQuotes(8.0e9, 1.0e10),
        hist,
        Date.parse('2026-12-04T09:26:00+08:00')
    );
    assert.equal(auction.totalText, '180亿');
    assert.equal(auction.hasComparison, false);
    assert.match(auction.tooltip, /集合竞价/);

    // 6. 无历史数据时降级仅显示实时总额
    const noHist = core.computeMarketTurnoverSummary(
        mkQuotes(7.186e11, 8.901e11),
        null,
        Date.parse('2026-12-03T15:05:00+08:00')
    );
    assert.equal(noHist.totalText, '1.61万亿');
    assert.equal(noHist.hasComparison, false);

    // 7. 缺失沪或深时返回 null
    assert.equal(core.computeMarketTurnoverSummary(mkQuotes(7e11, null), hist), null);
});

test('shouldRefreshMarketTurnoverHistory 遵循当日锁定、开盘重试与冷却规则', () => {
    const tIntraday = Date.parse('2026-12-03T10:00:00+08:00');
    assert.equal(core.shouldRefreshMarketTurnoverHistory(null, tIntraday, 0), true);
    assert.equal(core.shouldRefreshMarketTurnoverHistory(null, tIntraday, tIntraday - 60 * 1000), false);
    assert.equal(core.shouldRefreshMarketTurnoverHistory(null, tIntraday, tIntraday - 6 * 60 * 1000), true);

    // 已拿到今日 latestDate=20261203 后当日不再请求
    assert.equal(
        core.shouldRefreshMarketTurnoverHistory({ latestDate: '20261203', fetchedAtMs: tIntraday - 3600 * 1000 }, tIntraday, 0),
        false
    );

    // 工作日 09:30 后若缓存仍为昨日，超过冷却应刷新
    assert.equal(
        core.shouldRefreshMarketTurnoverHistory({ latestDate: '20261202', fetchedAtMs: tIntraday - 3600 * 1000 }, tIntraday, 0),
        true
    );

    // 周末 6 小时内不重复刷新，超过 6 小时刷新
    const tWeekend = Date.parse('2026-12-05T14:00:00+08:00');
    assert.equal(
        core.shouldRefreshMarketTurnoverHistory({ latestDate: '20261204', fetchedAtMs: tWeekend - 2 * 3600 * 1000 }, tWeekend, 0),
        false
    );
    assert.equal(
        core.shouldRefreshMarketTurnoverHistory({ latestDate: '20261204', fetchedAtMs: tWeekend - 7 * 3600 * 1000 }, tWeekend, 0),
        true
    );
});
