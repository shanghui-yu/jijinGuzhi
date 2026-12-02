const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const inline = fs.readFileSync(path.join(__dirname, '..', 'zh/zh-app.js'), 'utf8');
const features = fs.readFileSync(path.join(__dirname, '..', 'fund-features.js'), 'utf8');
function harness() {
    const storage = new Map();
    const c = { Date, console, setTimeout, clearTimeout, URLSearchParams, AbortController, TextDecoder,
        localStorage: { getItem: k => storage.has(k) ? storage.get(k) : null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) } };
    vm.runInNewContext(features + '\n' + inline.slice(0, inline.indexOf('// ===== Vue App =====')), c);
    return { c, storage };
}
const holding = (code = '000001') => ({ code, name: '测试基金', shares: 100, costPrice: 1, costAmount: 100, group: '' });
const backup = overrides => ({ format: 'fund-portfolio', version: 1, groups: [], holdings: [holding()], archive: {}, history: [], ...overrides });
const observation = (time = '2026-09-29 14:59:00', nav = 1.1) => ({ source: 'sina', valueDate: time.slice(0, 10), gztime: time, gsz: nav, gszzl: 10, receivedAt: 123 });

test('日期和分组输入校验不会把无效日期或空名称当作可用记录', () => {
    const { c } = harness();
    for (const value of ['2026-02-30', '2026-99-99', '', null]) assert.equal(c.validFundDate(value), false);
    assert.equal(c.validFundDate('2024-02-29'), true);
    for (const value of ['', ' ', '全部', '*', 'a'.repeat(21)]) assert.throws(() => c.validateGroupName(value));
    assert.equal(c.validateGroupName(' 长期持有 '), '长期持有');
});

test('估值和正式净值分别留存，按同一天配对计算偏差', () => {
    const { c } = harness(), archive = {};
    c.recordFundObservation(archive, '000001', observation());
    c.recordFundObservation(archive, '000001', { source: 'official', valueDate: '2026-09-29', gsz: 1, gszzl: null });
    const [row] = c.fundReviewRows(archive['000001']);
    assert.equal(row.estimate.nav, 1.1);
    assert.equal(row.official.nav, 1);
    assert.ok(Math.abs(row.deviation - 10) < 1e-9);
    assert.equal(row.official.percent, null);
    c.recordFundObservation(archive, '000001', observation('2026-09-30 10:00:00', 1.2));
    const [unmatched] = c.fundReviewRows(archive['000001']);
    assert.equal(unmatched.deviation, null);
    assert.equal(unmatched.official, null);
});

test('乱序和重复采样不覆盖新数据，同分钟去重，跨日不混合分时', () => {
    const { c } = harness(), archive = {};
    assert.equal(c.recordFundObservation(archive, '000001', observation()), true);
    assert.equal(c.recordFundObservation(archive, '000001', observation()), false);
    assert.equal(c.recordFundObservation(archive, '000001', observation('2026-09-29 14:58:00', 2)), false);
    c.recordFundObservation(archive, '000001', observation('2026-09-29 14:59:30', 1.2));
    assert.equal(archive['000001'].intraday.length, 1);
    assert.equal(archive['000001'].intraday[0].nav, 1.2);
    c.recordFundObservation(archive, '000001', observation('2026-09-30 10:00:00', 1.3));
    assert.equal(archive['000001'].intraday.length, 1);
    assert.equal(archive['000001'].days.length, 2);
});

test('每日档案保留最近90个记录日，未知涨跌保留为null', () => {
    const { c } = harness(), archive = {};
    for (let i = 0; i < 100; i++) {
        const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
        c.recordFundObservation(archive, '000001', { ...observation(date + ' 15:00:00'), gszzl: '--' });
    }
    assert.equal(archive['000001'].days.length, 90);
    assert.equal(archive['000001'].days[0].date, '2026-01-11');
    assert.equal(archive['000001'].days[0].estimate.percent, null);
    assert.doesNotThrow(() => c.validateFundArchive(archive));
});

test('备份往返不重算份额、成本和基准收益', () => {
    const { c } = harness(), archive = {};
    c.recordFundObservation(archive, '000001', observation());
    const input = backup({ archive, groups: ['科技'], holdings: [{ ...holding(), shares: 123.456789, costPrice: 2.5, costAmount: 308.6419725, group: '科技', baselineNAV: 2.6, baselineProfit: 12.345 }] });
    const output = c.parseFundBackup(JSON.stringify(input));
    assert.equal(JSON.stringify(output.holdings), JSON.stringify(input.holdings));
    assert.deepEqual(JSON.parse(JSON.stringify(output.archive)), JSON.parse(JSON.stringify(input.archive)));
});

test('导入拒绝错误版本、重复代码、非有限数、孤立分组和错误采样日期', () => {
    const { c } = harness();
    const cases = [backup({ version: 2 }), backup({ holdings: [holding(), holding()] }),
        backup({ holdings: [{ ...holding(), shares: null }] }), backup({ holdings: [{ ...holding(), code: '__proto__' }] }),
        backup({ holdings: [{ ...holding(), group: '不存在' }] }), backup({ archive: { '000001': { days: [{ date: '2026-09-29', estimate: { nav: 1, percent: 0, quoteTime: '2026-09-28 15:00:00' } }], intraday: [] } } })];
    cases.forEach(data => assert.throws(() => c.parseFundBackup(JSON.stringify(data))));
    assert.throws(() => c.parseFundBackup('x'.repeat(5 * 1024 * 1024 + 1)), /5 MB/);
});

test('合并默认保留已有持仓，显式覆盖只改重复代码，已有组合历史不混入其他组合', () => {
    const { c } = harness();
    const current = { ...backup(), history: [{ date: '2026-09-29', value: 100 }] };
    const incoming = backup({ holdings: [{ ...holding(), costAmount: 999 }, holding('000002')], history: [{ date: '2026-09-28', value: 200 }] });
    assert.equal(c.mergeFundBackup(current, incoming).holdings[0].costAmount, 100);
    const result = c.mergeFundBackup(current, incoming, true);
    assert.equal(result.holdings[0].costAmount, 999);
    assert.equal(result.holdings.length, 2);
    assert.equal(result.history, current.history);
    assert.equal(c.mergeFundBackup({ ...current, holdings: [] }, incoming).history, incoming.history);
});

test('持仓合并保存中途失败时恢复原有三项数据', () => {
    const { c, storage } = harness();
    storage.set('fund_estimate_holdings_v1', 'old-holdings');
    storage.set('fund_workspace_v1', 'old-workspace');
    storage.set('portfolio_history_v1', 'old-history');
    let writes = 0;
    c.localStorage.setItem = (k, v) => { if (++writes === 2) throw new Error('quota'); storage.set(k, v); };
    assert.throws(() => c.commitFundBackup(backup()), /导入未完成/);
    assert.equal(storage.get('fund_estimate_holdings_v1'), 'old-holdings');
    assert.equal(storage.get('fund_workspace_v1'), 'old-workspace');
    assert.equal(storage.get('portfolio_history_v1'), 'old-history');
});

test('历史净值去重排序，缺失净值不转零，官方涨跌不从净值倒推', () => {
    const { c } = harness();
    const result = c.normalizeFundHistory({ Datas: [
        { FSRQ: '2026-09-29', DWJZ: '1.1', JZZZL: '--' },
        { FSRQ: '2026-09-28', DWJZ: '1', JZZZL: '0' },
        { FSRQ: '2026-09-27', DWJZ: '--', JZZZL: '1' }
    ] });
    assert.equal(result.length, 2);
    assert.equal(result[0].percent, 0);
    assert.equal(result[1].percent, null);
});

test('披露权重不放大，港股不误匹配A股，联接基金保留目标ETF', () => {
    const { c } = harness();
    const disclosure = c.normalizeFundHoldings({ Expansion: '2026-06-30', Datas: { ETFSHORTNAME: '目标ETF', fundStocks: [
        { GPDM: '603986', GPJC: 'A股', JZBL: '0.34' }, { GPDM: '00700', GPJC: '港股', JZBL: '10' }, { GPDM: '000001', JZBL: '--' }
    ] } });
    assert.equal(disclosure.date, '2026-06-30');
    assert.equal(disclosure.linkedETF, '目标ETF');
    assert.equal(disclosure.rows[0].symbol, 'sh603986');
    assert.equal(disclosure.rows[1].symbol, null);
    assert.equal(disclosure.rows[2].weight, null);
    const result = c.calculateHoldingContributions(disclosure, { sh603986: { percent: 10, time: '2026-09-29 15:00:00' } }, '2026-09-29');
    assert.ok(Math.abs(result.contribution - 0.034) < 1e-9);
    assert.equal(result.coveredWeight, 0.34);
    assert.equal(result.rows[1].contribution, null);
});

test('盘前零成交价、无效行情不进入贡献；真零涨跌有效', () => {
    const { c } = harness();
    function raw(current, previous = '100') {
        const f = Array(33).fill(''); f[2] = previous; f[3] = current; f[30] = '2026-09-29'; f[31] = '10:00:00';
        return 'var hq_str_sh600519="' + f.join(',') + '";';
    }
    assert.equal(Object.keys(c.parseHoldingQuotes(raw('0'))).length, 0);
    const quotes = c.parseHoldingQuotes(raw('100'));
    const disclosure = { rows: [{ code: '600519', symbol: 'sh600519', weight: 5 }] };
    assert.equal(c.calculateHoldingContributions(disclosure, quotes, '2026-09-29').contribution, 0);
    assert.equal(c.calculateHoldingContributions(disclosure, quotes, '2026-09-30').contribution, null);
    assert.equal(c.calculateHoldingContributions(disclosure, quotes, '2026-09-29', Date.parse('2026-09-29T10:02:00+08:00'), true).contribution, null);
    const unknownWeight = c.calculateHoldingContributions({ rows: [{ ...disclosure.rows[0], weight: null }] }, quotes, '2026-09-29');
    assert.equal(unknownWeight.disclosedWeight, null);
    assert.equal(unknownWeight.unknownWeightCount, 1);
    assert.equal(unknownWeight.contribution, null);
});

test('图表空序列和单点可用，长时间未采样断线，不补零', () => {
    const { c } = harness();
    assert.equal(c.buildFundChart([]), null);
    const single = c.buildFundChart([{ value: 1, time: 1 }]);
    assert.ok(Number.isFinite(single.dots[0].x));
    const result = c.buildFundChart([{ value: 1, time: 0 }, { value: 1.1, time: 60000 }, { value: 1.2, time: 3600000 }], true);
    assert.equal((result.path.match(/M/g) || []).length, 2);
    assert.equal(result.dots.length, 3);
});

test('基金份额识别与场外基金筛选排序不修改原数组，支持多维过滤和四种排序', () => {
    const { c } = harness();
    assert.equal(c.inferFundShareClass('招商中证白酒指数(LOF)A'), 'A');
    assert.equal(c.inferFundShareClass('博时黄金ETF联接C'), 'C');
    assert.equal(c.inferFundShareClass('华泰柏瑞质量成长C类'), 'C');
    assert.equal(c.inferFundShareClass('易方达优质精选混合(QDII)'), '');

    const rows = [
        { code: '005827', name: '易方达蓝筹精选混合', category: '主动偏股', categories: ['主动偏股'], themes: ['消费白酒'], shareClass: '', percent: -0.8, isOfficial: true, hasData: true },
        { code: '012348', name: '天弘恒生科技ETF联接A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'A', percent: 1.5, isOfficial: false, hasData: true },
        { code: '008888', name: '华夏国证半导体芯片ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C', percent: -2.1, isOfficial: false, hasData: true },
        { code: '017519', name: '汇添富北证50成份指数A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A', percent: null, isOfficial: false, hasData: false }
    ];
    const snapshot = JSON.stringify(rows);

    const byCatAndTheme = c.filterAndSortFundBoard(rows, { category: '港股/跨境', theme: '科技芯片' });
    assert.deepEqual(byCatAndTheme.map(r => r.code), ['012348']);

    const cShares = c.filterAndSortFundBoard(rows, { shareClass: 'C' });
    assert.deepEqual(cShares.map(r => r.code), ['008888']);

    const byKeyword = c.filterAndSortFundBoard(rows, { keyword: '半导体' });
    assert.deepEqual(byKeyword.map(r => r.code), ['008888']);

    assert.deepEqual(c.filterAndSortFundBoard(rows, { sortBy: 'gainDesc' }).map(r => r.code), ['012348', '005827', '008888', '017519']);
    assert.deepEqual(c.filterAndSortFundBoard(rows, { sortBy: 'lossDesc' }).map(r => r.code), ['008888', '005827', '012348', '017519']);
    assert.deepEqual(c.filterAndSortFundBoard(rows, { sortBy: 'liveFirst' }).map(r => r.code), ['008888', '012348', '005827', '017519']);
    assert.deepEqual(c.filterAndSortFundBoard(rows, { sortBy: 'codeAsc' }).map(r => r.code), ['005827', '008888', '012348', '017519']);
    assert.equal(JSON.stringify(rows), snapshot);
});

test('多基金重仓穿透支持等权与金额加权计算，准确计算重合股、隐形仓位与两两重合度', () => {
    const { c } = harness();
    const fundA = {
        code: '005827', name: '易方达蓝筹精选混合', amount: 30000,
        disclosure: {
            date: '2026-09-30', linkedETF: '',
            rows: [
                { code: '600519', name: '贵州茅台', weight: 8.0, symbol: 'sh600519' },
                { code: '00700', name: '腾讯控股', weight: 6.0, symbol: null },
                { code: '000568', name: '泸州老窖', weight: 4.0, symbol: 'sz000568' }
            ]
        }
    };
    const fundB = {
        code: '161725', name: '招商中证白酒指数(LOF)A', amount: 10000,
        disclosure: {
            date: '2026-09-30', linkedETF: '',
            rows: [
                { code: '600519', name: '贵州茅台', weight: 14.0, symbol: 'sh600519' },
                { code: '000568', name: '泸州老窖', weight: 12.0, symbol: 'sz000568' },
                { code: '000858', name: '五粮液', weight: 12.0, symbol: 'sz000858' },
                { code: '600809', name: '山西汾酒', weight: 10.0, symbol: 'sh600809' },
                { code: '002304', name: '洋河股份', weight: null, symbol: 'sz002304' }
            ]
        }
    };

    // 金额加权：30000 vs 10000 => 75% vs 25%
    const weighted = c.analyzeFundOverlap([fundA, fundB]);
    assert.equal(weighted.summary.isEqualWeighted, false);
    assert.equal(weighted.summary.overlappedStockCount, 2);
    assert.equal(weighted.mergedStocks[0].code, '600519');
    // 茅台穿透仓位 = 0.75 * 8.0 + 0.25 * 14.0 = 6.0 + 3.5 = 9.5%
    assert.ok(Math.abs(weighted.mergedStocks[0].totalPortfolioWeight - 9.5) < 1e-6);
    // 泸州老窖穿透仓位 = 0.75 * 4.0 + 0.25 * 12.0 = 3.0 + 3.0 = 6.0%
    const lz = weighted.mergedStocks.find(s => s.code === '000568');
    assert.ok(Math.abs(lz.totalPortfolioWeight - 6.0) < 1e-6);
    // 两两仓位重合度 = min(8,14) + min(4,12) = 12%，minDisclosed = 18%，relative = 12/18*100 = 66.67%
    assert.equal(weighted.pairs.length, 1);
    assert.equal(weighted.pairs[0].sharedCount, 2);
    assert.ok(Math.abs(weighted.pairs[0].weightOverlapPct - 12.0) < 1e-6);
    assert.ok(Math.abs(weighted.pairs[0].relativeOverlapPct - (12 / 18) * 100) < 1e-6);
    assert.equal(weighted.pairs[0].level, 'high');
    assert.equal(weighted.summary.concentrationLevel, '高集中');

    // 未填全金额时回退等权（50% vs 50%）
    const equal = c.analyzeFundOverlap([{ ...fundA, amount: '' }, { ...fundB, amount: 10000 }]);
    assert.equal(equal.summary.isEqualWeighted, true);
    // 等权茅台 = 0.5*8 + 0.5*14 = 11.0%
    assert.ok(Math.abs(equal.mergedStocks[0].totalPortfolioWeight - 11.0) < 1e-6);
});

test('ETF 联接基金穿透受限识别与空披露/单只基金边界保护', () => {
    const { c } = harness();
    const feeder = {
        code: '012348', name: '天弘恒生科技ETF联接A', amount: '',
        disclosure: { date: '2026-09-30', linkedETF: '天弘恒生科技ETF', rows: [{ code: '00700', name: '腾讯控股', weight: 0.25, symbol: null }] }
    };
    const active = {
        code: '005827', name: '易方达蓝筹精选混合', amount: '',
        disclosure: { date: '2026-09-30', linkedETF: '', rows: [{ code: '00700', name: '腾讯控股', weight: 6.0, symbol: null }] }
    };
    const res = c.analyzeFundOverlap([feeder, active]);
    assert.equal(res.funds[0].isFeederLimited, true);
    assert.equal(res.funds[1].isFeederLimited, false);
    assert.equal(res.summary.feederCount, 1);
    assert.equal(res.pairs[0].limited, true);
    assert.equal(res.pairs[0].level, 'limited');
    assert.equal(res.pairs[0].relativeOverlapPct, null);

    // 单只基金与空列表不崩溃
    const single = c.analyzeFundOverlap([active]);
    assert.equal(single.summary.fundCount, 1);
    assert.equal(single.pairs.length, 0);
    const empty = c.analyzeFundOverlap([]);
    assert.equal(empty.summary.fundCount, 0);
    assert.equal(empty.mergedStocks.length, 0);
});
