// 分组、备份与真实采样档案；继续使用浏览器本地存储，不改变持仓计算口径。
const FUND_WORKSPACE_KEY = 'fund_workspace_v1';
const CLEARED_POSITIONS_KEY = 'fund_cleared_positions_v1';
const FUND_ARCHIVE_DAYS = 90;
const TX_DIRECT_QUOTE_BASE = 'https://qt.gtimg.cn/q=';
const TX_KLINE_API_BASE = 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get';
const FUND_STRUCTURAL_CACHE_KEY = 'fund_structural_profiles_v1';
const FUND_CALIBRATION_CACHE_KEY = 'fund_calibration_cache_v1';
const FUND_STRUCTURAL_TTL = 12 * 60 * 60 * 1000;
const FUND_CALIBRATION_TTL = 6 * 60 * 60 * 1000;
const HK_DELAY_THRESHOLD = 180 * 1000;
const US_QUOTE_MAX_AGE = 36 * 60 * 60 * 1000;
const KLINE_CACHE_TTL = 6 * 60 * 60 * 1000;
const STYLE_FACTOR_ETFS = [
    { code: '510300', symbol: 'sh510300', name: '沪深300ETF' },
    { code: '563300', symbol: 'sh563300', name: '中证2000ETF' },
    { code: '511380', symbol: 'sh511380', name: '可转债ETF' },
    { code: '511260', symbol: 'sh511260', name: '十年国债ETF' }
];

const structuralProfileCache = new Map();
const structuralProfileInFlight = new Map();
const calibrationCache = new Map();
const calibrationInFlight = new Map();
const serverReviewCache = new Map();
const serverDrawdownCache = new Map();
const klineReturnCache = new Map();
const klineInFlight = new Map();

function seedFromCatalogSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || !snapshot.funds || typeof snapshot.funds !== 'object') return 0;
    const now = fundNow();
    let count = 0;
    for (const [code, item] of Object.entries(snapshot.funds)) {
        if (!/^\d{6}$/.test(code) || !item || typeof item !== 'object') continue;
        const existingMem = structuralProfileCache.get(code);
        if (!existingMem || now - Number(existingMem.fetchedAt || 0) >= FUND_STRUCTURAL_TTL) {
            structuralProfileCache.set(code, {
                code,
                fundName: item.name || '',
                disclosure: item.disclosure || null,
                stockRatio: nullableNum(item.stockRatio),
                fundRatio: nullableNum(item.fundRatio),
                cashRatio: nullableNum(item.cashRatio),
                allocDate: item.allocDate || null,
                ftype: item.ftype || '',
                indexCode: item.indexCode || '',
                indexName: item.indexName || '',
                fetchedAt: now
            });
        }
        if (item.calibration && typeof item.calibration === 'object') {
            const existingCal = calibrationCache.get(code);
            if (!existingCal || now - Number(existingCal.calibratedAt || 0) >= FUND_CALIBRATION_TTL) {
                calibrationCache.set(code, {
                    ...item.calibration,
                    calibratedAt: item.calibration.calibratedAt || now
                });
            }
        }
        if (item.backtestReview || (Array.isArray(item.liveReview) && item.liveReview.length)) {
            serverReviewCache.set(code, {
                backtestReview: item.backtestReview || null,
                liveReview: Array.isArray(item.liveReview) ? item.liveReview : []
            });
        }
        if (item.drawdownRecovery && typeof item.drawdownRecovery === 'object') {
            serverDrawdownCache.set(code, item.drawdownRecovery);
        }
        count++;
    }
    return count;
}

function getServerFundReview(code) {
    return serverReviewCache.get(code) || null;
}

function getServerFundDrawdown(code) {
    return serverDrawdownCache.get(code) || null;
}

function readLocalJsonCache(key) {
    if (typeof localStorage === 'undefined') return {};
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
}

function writeLocalJsonCache(key, mapObj, maxEntries = 120) {
    if (typeof localStorage === 'undefined') return;
    try {
        const entries = Object.entries(mapObj)
            .filter(([, v]) => v && typeof v === 'object')
            .sort((a, b) => Number(b[1].fetchedAt || b[1].calibratedAt || 0) - Number(a[1].fetchedAt || a[1].calibratedAt || 0))
            .slice(0, maxEntries);
        localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
    } catch {}
}

function txQuoteTimeoutMs() {
    return typeof FETCH_TIMEOUT === 'number' ? Math.min(3000, FETCH_TIMEOUT) : 3000;
}

function cnDelayThresholdMs() {
    return typeof ESTIMATE_DELAY_THRESHOLD === 'number' ? ESTIMATE_DELAY_THRESHOLD : 90 * 1000;
}

function validFundDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateGroupName(value) {
    const name = String(value || '').trim();
    if (!name || name.length > 20 || ['全部', '未分组', '*'].includes(name)) {
        throw new Error('分组名称需为 1–20 个字，且不能使用“全部”或“未分组”');
    }
    return name;
}

function readFundWorkspace() {
    const raw = localStorage.getItem(FUND_WORKSPACE_KEY);
    if (!raw) return { groups: [], archive: {} };
    const data = JSON.parse(raw);
    return { groups: validateFundGroups(data.groups), archive: validateFundArchive(data.archive) };
}

function validateFundGroups(groups) {
    if (!Array.isArray(groups) || groups.length > 50) throw new Error('分组数据无效，最多支持 50 个分组');
    return [...new Set(groups.map(validateGroupName))];
}

function validateFundArchive(archive) {
    if (!archive || typeof archive !== 'object' || Array.isArray(archive)
        || Object.keys(archive).length > 200) throw new Error('行情档案格式无效');
    const result = {};
    function point(p, date, official) {
        if (!p || !Number.isFinite(p.nav) || p.nav <= 0
            || !(p.percent === null || Number.isFinite(p.percent))) throw new Error('行情档案包含无效净值或涨跌');
        if (!official && (!parseEstimateTimestamp(p.quoteTime) || p.quoteTime.slice(0, 10) !== date)) {
            throw new Error('估值时间与档案日期不一致');
        }
        return { nav: p.nav, percent: p.percent, quoteTime: official ? date : p.quoteTime,
            source: String(p.source || '').slice(0, 40), receivedAt: Number.isFinite(p.receivedAt) ? p.receivedAt : null };
    }
    for (const [code, entry] of Object.entries(archive)) {
        if (!/^\d{6}$/.test(code) || !entry || !Array.isArray(entry.days)
            || entry.days.length > FUND_ARCHIVE_DAYS || !Array.isArray(entry.intraday)
            || entry.intraday.length > 300) throw new Error('行情档案代码或数量无效');
        const dates = new Set();
        const days = entry.days.map(day => {
            if (!validFundDate(day.date) || dates.has(day.date)) throw new Error('行情档案日期无效或重复');
            dates.add(day.date);
            return { date: day.date, estimate: day.estimate ? point(day.estimate, day.date, false) : null,
                official: day.official ? point(day.official, day.date, true) : null };
        }).sort((a, b) => a.date.localeCompare(b.date));
        const intraday = entry.intraday.map(p => point(p, String(p.quoteTime).slice(0, 10), false))
            .sort((a, b) => a.quoteTime.localeCompare(b.quoteTime));
        result[code] = { days, intraday };
    }
    return result;
}

// 每分钟保留一个实际收到的估值，另存每日末次估值和正式净值；正式净值不能覆盖估值。
function recordFundObservation(archive, code, data) {
    if (!/^\d{6}$/.test(code) || !data || !(data.gsz > 0) || !Number.isFinite(data.gsz)
        || !validFundDate(data.valueDate)) return false;
    const official = data.source === 'official';
    if (!official && (!parseEstimateTimestamp(data.gztime) || data.gztime.slice(0, 10) !== data.valueDate)) return false;
    const entry = archive[code] || (archive[code] = { days: [], intraday: [] });
    let day = entry.days.find(item => item.date === data.valueDate);
    if (!day) {
        day = { date: data.valueDate, estimate: null, official: null };
        entry.days.push(day);
        entry.days.sort((a, b) => a.date.localeCompare(b.date));
        entry.days = entry.days.slice(-FUND_ARCHIVE_DAYS);
    }
    const kind = official ? 'official' : 'estimate';
    const p = { nav: data.gsz, percent: nullableNum(data.gszzl), source: data.source,
        quoteTime: official ? data.valueDate : data.gztime, receivedAt: data.receivedAt || data.fetchedAt || fundNow() };
    const previous = day[kind];
    if (previous && ((!official && previous.quoteTime > p.quoteTime)
        || (previous.nav === p.nav && previous.percent === p.percent && previous.quoteTime === p.quoteTime && previous.source === p.source))) return false;
    day[kind] = p;
    if (!official) {
        const latestDate = entry.intraday.length ? entry.intraday[entry.intraday.length - 1].quoteTime.slice(0, 10) : '';
        if (data.valueDate >= latestDate) {
            entry.intraday = entry.intraday.filter(item => item.quoteTime.slice(0, 10) === data.valueDate
                && item.quoteTime.slice(0, 16) !== p.quoteTime.slice(0, 16));
            entry.intraday.push(p);
            entry.intraday.sort((a, b) => a.quoteTime.localeCompare(b.quoteTime));
            entry.intraday = entry.intraday.slice(-300);
        }
    }
    return true;
}

function fundReviewRows(entry) {
    return (entry ? entry.days : []).filter(day => day.estimate).slice().reverse().map(day => ({
        ...day,
        deviation: day.official ? (day.estimate.nav / day.official.nav - 1) * 100 : null
    }));
}

function mergeFundReviewRows(localEntry, serverLiveRows = []) {
    const byDate = new Map();
    for (const row of fundReviewRows(localEntry)) {
        byDate.set(row.date, { ...row, origin: 'local' });
    }
    if (Array.isArray(serverLiveRows)) {
        for (const r of serverLiveRows) {
            if (!r || !validFundDate(r.date) || byDate.has(r.date)) continue;
            const estNav = nullableNum(r.estNav);
            if (!(estNav > 0)) continue;
            const officialNav = nullableNum(r.officialNav);
            const dev = nullableNum(r.deviation) !== null
                ? Number(r.deviation)
                : (officialNav > 0 ? (estNav / officialNav - 1) * 100 : null);
            byDate.set(r.date, {
                date: r.date,
                estimate: {
                    nav: estNav,
                    percent: nullableNum(r.estPct),
                    quoteTime: r.estTime || `${r.date} 15:00:00`,
                    source: r.estSource || 'server-close'
                },
                official: officialNav > 0 ? {
                    nav: officialNav,
                    percent: nullableNum(r.officialPct),
                    quoteTime: r.date,
                    source: 'official'
                } : null,
                deviation: dev,
                origin: 'server'
            });
        }
    }
    return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

function validateClearedPositions(list) {
    if (list === undefined || list === null) return [];
    if (!Array.isArray(list) || list.length > 200) throw new Error('已清仓记录格式无效，最多支持 200 条');
    return list.map((item, idx) => {
        if (!item || !/^\d{6}$/.test(String(item.code || ''))) throw new Error('已清仓记录包含无效基金代码');
        const costAmount = Number(item.costAmount);
        const realizedProfit = Number(item.realizedProfit);
        if (!Number.isFinite(costAmount) || costAmount < 0 || !Number.isFinite(realizedProfit)) {
            throw new Error(`${item.code} 的已清仓金额无效`);
        }
        const redeemAmount = Number.isFinite(Number(item.redeemAmount))
            ? Number(item.redeemAmount)
            : Math.round((costAmount + realizedProfit) * 100) / 100;
        const rec = {
            id: String(item.id || `clr-${idx}-${item.code}`).slice(0, 80),
            code: String(item.code),
            name: String(item.name || '').slice(0, 120),
            costAmount,
            realizedProfit,
            redeemAmount,
            clearedDate: validFundDate(item.clearedDate) ? item.clearedDate : '',
            clearedAt: typeof item.clearedAt === 'string' ? item.clearedAt.slice(0, 40) : '',
            group: typeof item.group === 'string' ? item.group.slice(0, 40) : ''
        };
        if (item.snapshot && typeof item.snapshot === 'object' && /^\d{6}$/.test(String(item.snapshot.code || ''))) {
            rec.snapshot = { ...item.snapshot, code: String(item.snapshot.code) };
        }
        return rec;
    });
}

function parseFundBackup(text) {
    if (text.length > 5 * 1024 * 1024) throw new Error('备份文件超过 5 MB');
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('文件不是有效的 JSON 备份'); }
    if (!data || data.format !== 'fund-portfolio' || data.version !== 1) throw new Error('请选择本页面导出的 v1 备份文件');
    const groups = validateFundGroups(data.groups);
    if (!Array.isArray(data.holdings) || data.holdings.length > 200) throw new Error('持仓列表无效，最多支持 200 只');
    const seen = new Set();
    const holdings = data.holdings.map(item => {
        if (!item || !/^\d{6}$/.test(item.code) || seen.has(item.code)) throw new Error('基金代码无效或重复');
        seen.add(item.code);
        for (const key of ['shares', 'costPrice', 'costAmount']) {
            if (!Number.isFinite(item[key]) || item[key] < 0) throw new Error(`${item.code} 的份额或成本无效`);
        }
        if (item.group && !groups.includes(item.group)) throw new Error(`${item.code} 的分组不存在`);
        const holding = { code: item.code, name: String(item.name || '').slice(0, 120),
            shares: item.shares, costPrice: item.costPrice, costAmount: item.costAmount, group: item.group || '' };
        for (const key of ['baselineNAV', 'baselineProfit']) {
            if (item[key] !== undefined) {
                if (!Number.isFinite(item[key])) throw new Error(`${item.code} 的基准数据无效`);
                holding[key] = item[key];
            }
        }
        if (item.inputMode === 'amount') holding.inputMode = 'amount';
        for (const key of ['createdAt', 'updatedAt', 'baselineAt']) {
            if (typeof item[key] === 'string') holding[key] = item[key].slice(0, 40);
        }
        if (typeof item.baselineUsesYesterdayNAV === 'boolean') holding.baselineUsesYesterdayNAV = item.baselineUsesYesterdayNAV;
        return holding;
    });
    const archive = validateFundArchive(data.archive);
    if (!Array.isArray(data.history) || data.history.length > 180) throw new Error('组合历史格式无效');
    const history = data.history.map(p => {
        if (!p || !validFundDate(p.date) || !['value', 'cost', 'cumProfit', 'cumReturn'].every(key => Number.isFinite(p[key]))) {
            throw new Error('组合历史包含无效数值');
        }
        return { date: p.date, value: p.value, cost: p.cost, cumProfit: p.cumProfit, cumReturn: p.cumReturn };
    });
    if (data.clearedPositions !== undefined) {
        const clearedPositions = validateClearedPositions(data.clearedPositions);
        return { groups, holdings, archive, history, clearedPositions };
    }
    return { groups, holdings, archive, history };
}

function mergeFundBackup(current, incoming, overwrite = false) {
    const holdings = current.holdings.map(item => ({ ...item }));
    incoming.holdings.forEach(item => {
        const index = holdings.findIndex(h => h.code === item.code);
        if (index < 0) holdings.push(item);
        else if (overwrite) holdings[index] = item;
    });
    if (holdings.length > 200) throw new Error('合并后超过 200 只基金');
    const groups = validateFundGroups([...new Set([...current.groups, ...incoming.groups])]);
    const archive = JSON.parse(JSON.stringify(current.archive));
    for (const [code, entry] of Object.entries(incoming.archive)) {
        if (archive[code] && !overwrite) continue;
        archive[code] = entry;
    }
    if (Object.keys(archive).length > 200) throw new Error('合并后的行情档案超过 200 只');
    // 组合不同不能拼接收益曲线；仅在空组合恢复时恢复备份中的组合快照。
    const merged = { holdings, groups, archive, history: current.holdings.length ? current.history : incoming.history };
    if (Array.isArray(current.clearedPositions) || Array.isArray(incoming.clearedPositions)) {
        const byId = new Map();
        (Array.isArray(current.clearedPositions) ? current.clearedPositions : []).forEach(r => { if (r && r.id) byId.set(r.id, { ...r }); });
        (Array.isArray(incoming.clearedPositions) ? incoming.clearedPositions : []).forEach(r => {
            if (r && r.id && (!byId.has(r.id) || overwrite)) byId.set(r.id, { ...r });
        });
        merged.clearedPositions = [...byId.values()]
            .sort((a, b) => String(b.clearedAt || b.clearedDate || '').localeCompare(String(a.clearedAt || a.clearedDate || '')))
            .slice(0, 200);
    }
    return merged;
}

// 导入多项本地数据时失败回滚，不能显示“成功”却只保存了一半。
function commitFundBackup(state) {
    const writes = [[STORAGE_KEY, JSON.stringify(state.holdings)],
        [FUND_WORKSPACE_KEY, JSON.stringify({ groups: state.groups, archive: state.archive })],
        [HISTORY_KEY, JSON.stringify(state.history)]];
    if (Array.isArray(state.clearedPositions)) {
        writes.push([CLEARED_POSITIONS_KEY, JSON.stringify(state.clearedPositions)]);
    }
    const previous = writes.map(([key]) => [key, localStorage.getItem(key)]);
    try { writes.forEach(([key, value]) => localStorage.setItem(key, value)); }
    catch (error) {
        previous.forEach(([key, value]) => {
            try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch {}
        });
        throw new Error('本地空间不足或不可写，导入未完成，请先导出备份');
    }
}

async function fetchFundMobileData(endpoint, code, extra = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
        const params = new URLSearchParams({ FCODE: code, plat: 'Android', appType: 'ttjj', product: 'EFund', Version: '1', deviceid: 'local', ...extra });
        const response = await fetch(`https://fundmobapi.eastmoney.com/FundMNewApi/${endpoint}?${params}`, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`接口返回 ${response.status}`);
        const data = await response.json();
        if (data.Success !== true || data.ErrCode !== 0) throw new Error('接口暂未提供有效数据');
        return data;
    } finally { clearTimeout(timeout); }
}

function normalizeFundHistory(payload) {
    if (!payload || !Array.isArray(payload.Datas)) throw new Error('历史净值格式异常');
    const dates = new Map();
    payload.Datas.forEach(row => {
        const nav = nullableNum(row.DWJZ);
        if (validFundDate(row.FSRQ) && nav > 0) dates.set(row.FSRQ, {
            date: row.FSRQ, nav, percent: nullableNum(row.JZZZL)
        });
    });
    return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const INDEX_QUOTE_EXACT_MAP = {
    '000300': { txSymbol: 'sh000300', klineSymbol: 'sh000300', market: 'CN', isProxyETF: false },
    '000905': { txSymbol: 'sh000905', klineSymbol: 'sh000905', market: 'CN', isProxyETF: false },
    '000852': { txSymbol: 'sh000852', klineSymbol: 'sh000852', market: 'CN', isProxyETF: false },
    '000016': { txSymbol: 'sh000016', klineSymbol: 'sh000016', market: 'CN', isProxyETF: false },
    '000688': { txSymbol: 'sh000688', klineSymbol: 'sh000688', market: 'CN', isProxyETF: false },
    '000991': { txSymbol: 'sh000991', klineSymbol: 'sh000991', market: 'CN', isProxyETF: false },
    '000932': { txSymbol: 'sh000932', klineSymbol: 'sh000932', market: 'CN', isProxyETF: false },
    '000922': { txSymbol: 'sh000922', klineSymbol: 'sh000922', market: 'CN', isProxyETF: false },
    HSTECH: { txSymbol: 'r_hkHSTECH', klineSymbol: 'hkHSTECH', market: 'HK', isProxyETF: false },
    HSI: { txSymbol: 'r_hkHSI', klineSymbol: 'hkHSI', market: 'HK', isProxyETF: false },
    HSCEI: { txSymbol: 'r_hkHSCEI', klineSymbol: 'hkHSCEI', market: 'HK', isProxyETF: false },
    H30007: { txSymbol: 'sh516920', klineSymbol: 'sh516920', market: 'CN', isProxyETF: true },
    '930652': { txSymbol: 'sz159997', klineSymbol: 'sz159997', market: 'CN', isProxyETF: true },
    '930651': { txSymbol: 'sz159998', klineSymbol: 'sz159998', market: 'CN', isProxyETF: true },
    '931594': { txSymbol: 'sh562420', klineSymbol: 'sh562420', market: 'CN', isProxyETF: true },
    AU9999: { txSymbol: 'sz159937', klineSymbol: 'sz159937', market: 'CN', isProxyETF: true }
};

function resolveStockQuoteMeta(rawCode, rawExch) {
    const code = String(rawCode || '').trim();
    const exch = rawExch === undefined || rawExch === null ? '' : String(rawExch).trim();
    if (!code || exch === '--') return { symbol: null, txSymbol: null, klineSymbol: null, market: null };
    if (exch === '116' || (!exch && /^\d{5}$/.test(code))) {
        const hkCode = code.padStart(5, '0');
        return { symbol: null, txSymbol: 'r_hk' + hkCode, klineSymbol: 'hk' + hkCode, market: 'HK' };
    }
    if (exch === '105' || exch === '106' || exch === '107') {
        const ticker = code.split('.')[0].trim().toUpperCase();
        if (/^[A-Z]{1,8}$/.test(ticker)) {
            return { symbol: null, txSymbol: 'us' + ticker, klineSymbol: null, market: 'US' };
        }
        return { symbol: null, txSymbol: null, klineSymbol: null, market: null };
    }
    let symbol = null;
    if (/^6\d{5}$/.test(code)) symbol = 'sh' + code;
    else if (/^[03]\d{5}$/.test(code)) symbol = 'sz' + code;
    else if (/^(?:[48]\d{5}|92\d{4})$/.test(code)) symbol = 'bj' + code;
    const klineSymbol = symbol && !symbol.startsWith('bj') ? symbol : null;
    return { symbol, txSymbol: symbol, klineSymbol, market: symbol ? 'CN' : null };
}

function resolveIndexQuoteTarget(indexCode, indexName = '') {
    const code = String(indexCode || '').trim().toUpperCase();
    if (!code || code === '--') return null;
    if (INDEX_QUOTE_EXACT_MAP[code]) return { ...INDEX_QUOTE_EXACT_MAP[code], indexCode: code, indexName };
    if (/^(?:399\d{3}|98\d{4})$/.test(code)) {
        return { txSymbol: 'sz' + code, klineSymbol: 'sz' + code, market: 'CN', isProxyETF: false, indexCode: code, indexName };
    }
    if (/^899\d{3}$/.test(code)) {
        return { txSymbol: 'bj' + code, klineSymbol: null, market: 'CN', isProxyETF: false, indexCode: code, indexName };
    }
    if (/^000\d{3}$/.test(code)) {
        return { txSymbol: 'sh' + code, klineSymbol: 'sh' + code, market: 'CN', isProxyETF: false, indexCode: code, indexName };
    }
    return null;
}

function normalizeFundHoldings(payload) {
    if (!payload || !payload.Datas || !Array.isArray(payload.Datas.fundStocks)) throw new Error('披露持仓格式异常');
    const rawEtfCode = String(payload.Datas.ETFCODE || '').trim();
    const etfCode = /^\d{6}$/.test(rawEtfCode) ? rawEtfCode : '';
    const etfSymbol = etfCode ? (etfCode.startsWith('5') ? 'sh' + etfCode : (etfCode.startsWith('1') ? 'sz' + etfCode : null)) : null;
    const rows = payload.Datas.fundStocks.slice(0, 10).map(row => {
        const code = String(row.GPDM || '').trim();
        const meta = resolveStockQuoteMeta(code, row.NEWTEXCH);
        const weight = nullableNum(row.JZBL);
        return { code, name: String(row.GPJC || code), weight: weight !== null && weight >= 0 && weight <= 100 ? weight : null, ...meta };
    });
    return { date: validFundDate(payload.Expansion) ? payload.Expansion : null, rows,
        linkedETF: payload.Datas.ETFSHORTNAME || '', etfCode, etfSymbol, receivedAt: fundNow() };
}

function parseTencentQuoteTimestamp(rawTime, symbol) {
    const str = String(rawTime || '').trim();
    let normalized = '';
    if (/^\d{14}$/.test(str)) {
        normalized = `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)} ${str.slice(8, 10)}:${str.slice(10, 12)}:${str.slice(12, 14)}`;
        return { time: normalized, timestamp: parseEstimateTimestamp(normalized), market: 'CN' };
    }
    const slashMatch = str.match(/^(\d{4})\/(\d{2})\/(\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
    if (slashMatch) {
        normalized = `${slashMatch[1]}-${slashMatch[2]}-${slashMatch[3]} ${slashMatch[4]}`;
        return { time: normalized, timestamp: parseEstimateTimestamp(normalized), market: 'HK' };
    }
    const dashMatch = str.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
    if (dashMatch) {
        normalized = `${dashMatch[1]} ${dashMatch[2]}`;
        const isUS = String(symbol || '').startsWith('us');
        const ts = isUS ? Date.parse(`${dashMatch[1]}T${dashMatch[2]}-05:00`) : parseEstimateTimestamp(normalized);
        return { time: normalized, timestamp: Number.isFinite(ts) ? ts : null, market: isUS ? 'US' : 'CN' };
    }
    return null;
}

function parseTencentSecurityQuotes(text, receivedAt = fundNow()) {
    const quotes = {};
    for (const match of String(text || '').matchAll(/v_([A-Za-z0-9_]+)="([^"]*)";/g)) {
        const key = match[1];
        if (key.startsWith('s_') || key === 'pv_none_match') continue;
        const fields = match[2].split('~');
        if (fields.length < 32) continue;
        const price = nullableNum(fields[3]);
        const prevClose = nullableNum(fields[4]);
        const parsedTime = parseTencentQuoteTimestamp(fields[30], key);
        if (!(price > 0) || !(prevClose > 0) || !parsedTime || parsedTime.timestamp === null) continue;
        const percent = (price / prevClose - 1) * 100;
        let iopv = null;
        let prevNav = null;
        let iopvPercent = null;
        if (String(fields[61] || '').trim() === 'ETF') {
            const rawIopv = nullableNum(fields[78]);
            const rawPrevNav = nullableNum(fields[81]);
            if (rawIopv > 0 && rawPrevNav > 0) {
                const pct = (rawIopv / rawPrevNav - 1) * 100;
                if (Math.abs(pct - percent) <= 6) {
                    iopv = rawIopv;
                    prevNav = rawPrevNav;
                    iopvPercent = pct;
                }
            }
        }
        quotes[key] = {
            symbol: key,
            name: String(fields[1] || '').trim(),
            price,
            prevClose,
            percent,
            iopv,
            prevNav,
            iopvPercent,
            market: parsedTime.market,
            time: parsedTime.time,
            timestamp: parsedTime.timestamp,
            receivedAt
        };
    }
    return quotes;
}

async function fetchTencentQuoteChunk(chunkSymbols) {
    if (!chunkSymbols.length || typeof fetch !== 'function') return {};
    const joined = chunkSymbols.join(',');
    const proxyBase = typeof TX_QUOTE_PROXY_BASE === 'string' ? TX_QUOTE_PROXY_BASE : '/api/tx-quote';
    const urls = [`${proxyBase}/${joined}`, `${TX_DIRECT_QUOTE_BASE}${joined}`];
    let lastError;
    for (let i = 0; i < urls.length; i++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), i === 0 ? txQuoteTimeoutMs() : (typeof FETCH_TIMEOUT === 'number' ? FETCH_TIMEOUT : 8000));
        try {
            const response = await fetch(urls[i], { cache: 'no-store', signal: controller.signal });
            if (!response.ok) throw new Error(`腾讯行情接口返回 ${response.status}`);
            const text = new TextDecoder('gb18030').decode(await response.arrayBuffer());
            const parsed = parseTencentSecurityQuotes(text);
            if (!Object.keys(parsed).length) throw new Error('腾讯行情暂无有效记录');
            return parsed;
        } catch (err) {
            lastError = err;
        } finally {
            clearTimeout(timeout);
        }
    }
    throw lastError || new Error('腾讯行情请求失败');
}

async function fetchTencentSecurityQuotes(symbols) {
    const unique = [...new Set((Array.isArray(symbols) ? symbols : []).filter(Boolean))];
    if (!unique.length) return {};
    const chunks = [];
    for (let i = 0; i < unique.length; i += 50) {
        chunks.push(unique.slice(i, i + 50));
    }
    const results = await Promise.allSettled(chunks.map(chunk => fetchTencentQuoteChunk(chunk)));
    const merged = {};
    let hasSuccess = false;
    let firstError = null;
    for (const res of results) {
        if (res.status === 'fulfilled') {
            hasSuccess = true;
            Object.assign(merged, res.value);
        } else if (!firstError) {
            firstError = res.reason;
        }
    }
    if (!hasSuccess && firstError) throw firstError;
    return merged;
}

function parseHoldingQuotes(text, receivedAt = fundNow()) {
    const quotes = {};
    for (const match of text.matchAll(/var hq_str_((?:sh|sz|bj)\d{6})="([^"]*)"/g)) {
        const fields = match[2].split(',');
        const previous = nullableNum(fields[2]), current = nullableNum(fields[3]);
        const time = `${fields[30]} ${fields[31]}`;
        if (!(previous > 0) || !(current > 0) || !parseEstimateTimestamp(time)) continue;
        quotes[match[1]] = { percent: (current / previous - 1) * 100, time, market: 'CN', receivedAt };
    }
    return quotes;
}

async function fetchHoldingQuotes(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const txSymbols = [...new Set(list.map(row => row.txSymbol || row.symbol).filter(Boolean))];
    const sinaSymbols = [...new Set(list.map(row => row.symbol).filter(Boolean))];
    if (!txSymbols.length && !sinaSymbols.length) return {};
    if (txSymbols.length) {
        try {
            const txQuotes = await fetchTencentSecurityQuotes(txSymbols);
            list.forEach(row => {
                if (row.symbol && row.txSymbol && txQuotes[row.txSymbol] && !txQuotes[row.symbol]) {
                    txQuotes[row.symbol] = txQuotes[row.txSymbol];
                }
            });
            if (Object.keys(txQuotes).length) return txQuotes;
        } catch {}
    }
    if (!sinaSymbols.length) return {};
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
        const response = await fetch(SINA_PROXY_BASE + '/' + sinaSymbols.join(','), { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('重仓股票行情请求失败');
        return parseHoldingQuotes(new TextDecoder('gb18030').decode(await response.arrayBuffer()));
    } finally { clearTimeout(timeout); }
}

function isSecurityQuoteUsable(quote, marketHint, today, now, marketOpen) {
    if (!quote || !Number.isFinite(quote.percent)) return false;
    const market = quote.market || marketHint || 'CN';
    const ts = Number.isFinite(quote.timestamp) ? quote.timestamp : parseEstimateTimestamp(quote.time);
    if (market === 'US') {
        return ts !== null && (now - ts) >= -12 * 3600 * 1000 && (now - ts) <= US_QUOTE_MAX_AGE;
    }
    if (!quote.time || quote.time.slice(0, 10) !== today) return false;
    if (typeof marketOpen === 'object' && marketOpen !== null) {
        const sessionActive = market === 'HK' ? Boolean(marketOpen.hk) : Boolean(marketOpen.cn);
        const threshold = market === 'HK' ? HK_DELAY_THRESHOLD : cnDelayThresholdMs();
        return !(sessionActive && ts && now - ts >= threshold);
    }
    const threshold = market === 'HK' ? HK_DELAY_THRESHOLD : cnDelayThresholdMs();
    return !(marketOpen && ts && now - ts >= threshold);
}

function calculateHoldingContributions(disclosure, quotes, today = formatDate(), now = fundNow(), marketOpen = false) {
    const rows = disclosure.rows.map(row => {
        const quote = (row.txSymbol && quotes[row.txSymbol]) || (row.symbol && quotes[row.symbol]);
        const usable = isSecurityQuoteUsable(quote, row.market, today, now, marketOpen);
        return { ...row, time: quote ? quote.time : '', percent: usable ? quote.percent : null,
            contribution: usable && row.weight !== null ? row.weight * quote.percent / 100 : null };
    });
    const available = rows.filter(row => row.contribution !== null);
    const knownWeights = rows.filter(row => row.weight !== null);
    return { rows, disclosedWeight: knownWeights.length ? knownWeights.reduce((sum, row) => sum + row.weight, 0) : null,
        unknownWeightCount: rows.length - knownWeights.length,
        coveredWeight: available.reduce((sum, row) => sum + row.weight, 0),
        contribution: available.length ? available.reduce((sum, row) => sum + row.contribution, 0) : null };
}

// 日期用真实时间刻度；盘中空档超过 20 分钟断线，不把缺失数据补成零或连续走势。
function buildFundChart(points, intraday = false) {
    const valid = points.filter(p => Number.isFinite(p.value) && Number.isFinite(p.time)).sort((a, b) => a.time - b.time);
    if (!valid.length) return null;
    const min = Math.min(...valid.map(p => p.value)), max = Math.max(...valid.map(p => p.value));
    const padding = Math.max((max - min) * 0.12, Math.abs(max) * 0.001, 0.0001);
    const low = min - padding, high = max + padding;
    const start = valid[0].time, span = valid[valid.length - 1].time - start;
    const dots = valid.map(p => ({ ...p, x: span ? 58 + (p.time - start) / span * 626 : 371,
        y: 20 + (high - p.value) / (high - low) * 164 }));
    const path = dots.map((p, i) => `${i === 0 || (intraday && p.time - dots[i - 1].time > 20 * 60000) ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
    return { dots, path, low, high, first: valid[0], last: valid[valid.length - 1] };
}

function fundObservationSource(source) {
    return ({
        realtime: '天天基金',
        sina: '新浪',
        'sina-intraday': '新浪分时',
        dayfund: '基金速查',
        'smart-etf': 'ETF穿透',
        'smart-index': '指数穿透',
        'smart-holdings': '重仓穿透',
        'smart-style': '风格穿透',
        'server-close': '服务端15:00定格',
        official: '东方财富正式净值'
    })[source] || '未知来源';
}

function getCachedStructuralProfile(code, now = fundNow()) {
    const mem = structuralProfileCache.get(code);
    if (mem && now - Number(mem.fetchedAt || 0) < FUND_STRUCTURAL_TTL) return mem;
    const stored = readLocalJsonCache(FUND_STRUCTURAL_CACHE_KEY);
    const entry = stored[code];
    if (entry && now - Number(entry.fetchedAt || 0) < FUND_STRUCTURAL_TTL) {
        structuralProfileCache.set(code, entry);
        return entry;
    }
    return mem || entry || null;
}

function saveStructuralProfile(code, profile) {
    structuralProfileCache.set(code, profile);
    const stored = readLocalJsonCache(FUND_STRUCTURAL_CACHE_KEY);
    stored[code] = profile;
    writeLocalJsonCache(FUND_STRUCTURAL_CACHE_KEY, stored, 120);
}

async function fetchFundStructuralProfile(code, force = false, overrides = {}) {
    if (!/^\d{6}$/.test(code)) return null;
    const now = fundNow();
    if (!force && !overrides.disclosure) {
        const cached = getCachedStructuralProfile(code, now);
        if (cached && now - Number(cached.fetchedAt || 0) < FUND_STRUCTURAL_TTL) return cached;
    }
    if (!force && !overrides.disclosure && structuralProfileInFlight.has(code)) {
        return structuralProfileInFlight.get(code);
    }
    const task = (async () => {
        const [posRes, allocRes, detailRes] = await Promise.allSettled([
            overrides.disclosure ? Promise.resolve({ __preNormalized: overrides.disclosure }) : fetchFundMobileData('FundMNInverstPosition', code),
            fetchFundMobileData('FundMNAssetAllocation', code),
            fetchFundMobileData('FundMNDetailInformation', code)
        ]);
        if (posRes.status === 'rejected' && allocRes.status === 'rejected' && detailRes.status === 'rejected') {
            return getCachedStructuralProfile(code, now);
        }
        let disclosure = null;
        if (posRes.status === 'fulfilled') {
            disclosure = posRes.value.__preNormalized || (() => {
                try { return normalizeFundHoldings(posRes.value); } catch { return null; }
            })();
        }
        let stockRatio = null, fundRatio = null, cashRatio = null, allocDate = null;
        if (allocRes.status === 'fulfilled' && Array.isArray(allocRes.value?.Datas) && allocRes.value.Datas.length) {
            const sorted = allocRes.value.Datas.slice().sort((a, b) => String(b.FSRQ || '').localeCompare(String(a.FSRQ || '')));
            const latest = sorted[0];
            stockRatio = nullableNum(latest?.GP);
            fundRatio = nullableNum(latest?.JJ);
            cashRatio = nullableNum(latest?.HB);
            allocDate = validFundDate(latest?.FSRQ) ? latest.FSRQ : null;
        }
        let ftype = '', indexCode = '', indexName = '', fundName = '';
        if (detailRes.status === 'fulfilled' && detailRes.value?.Datas) {
            const d = detailRes.value.Datas;
            ftype = String(d.FTYPE || '').trim();
            const rawIdx = String(d.INDEXCODE || '').trim();
            indexCode = rawIdx && rawIdx !== '--' ? rawIdx : '';
            const rawIdxName = String(d.INDEXNAME || '').trim();
            indexName = rawIdxName && rawIdxName !== '--' ? rawIdxName : '';
            fundName = String(d.SHORTNAME || '').trim();
        }
        const prev = getCachedStructuralProfile(code, now);
        const profile = {
            code,
            fundName: fundName || prev?.fundName || '',
            disclosure: disclosure || prev?.disclosure || null,
            stockRatio: stockRatio !== null ? stockRatio : (prev?.stockRatio ?? null),
            fundRatio: fundRatio !== null ? fundRatio : (prev?.fundRatio ?? null),
            cashRatio: cashRatio !== null ? cashRatio : (prev?.cashRatio ?? null),
            allocDate: allocDate || prev?.allocDate || null,
            ftype: ftype || prev?.ftype || '',
            indexCode: indexCode || prev?.indexCode || '',
            indexName: indexName || prev?.indexName || '',
            fetchedAt: fundNow()
        };
        if (profile.disclosure || profile.stockRatio !== null || profile.fundRatio !== null || profile.ftype || profile.indexCode) {
            saveStructuralProfile(code, profile);
            return profile;
        }
        return null;
    })();
    if (!overrides.disclosure) structuralProfileInFlight.set(code, task);
    try { return await task; }
    finally { structuralProfileInFlight.delete(code); }
}

function parseTencentDailyKlineReturns(payload, symbol) {
    const obj = payload?.data?.[symbol];
    const bars = Array.isArray(obj?.qfqday) && obj.qfqday.length ? obj.qfqday
        : (Array.isArray(obj?.day) ? obj.day : []);
    if (bars.length < 2) return {};
    const returns = {};
    let prevClose = null;
    for (const bar of bars) {
        if (!Array.isArray(bar) || bar.length < 3) continue;
        const date = String(bar[0] || '');
        const close = nullableNum(bar[2]);
        if (!validFundDate(date) || !(close > 0)) continue;
        if (prevClose !== null && prevClose > 0) {
            returns[date] = (close / prevClose - 1) * 100;
        }
        prevClose = close;
    }
    return returns;
}

async function fetchTencentDailyReturns(klineSymbol, limit = 45) {
    if (!klineSymbol || typeof fetch !== 'function') return {};
    const now = fundNow();
    const cached = klineReturnCache.get(klineSymbol);
    if (cached && now - cached.fetchedAt < KLINE_CACHE_TTL) return cached.returns;
    if (klineInFlight.has(klineSymbol)) return klineInFlight.get(klineSymbol);
    const task = (async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), typeof FETCH_TIMEOUT === 'number' ? FETCH_TIMEOUT : 8000);
        try {
            const url = `${TX_KLINE_API_BASE}?param=${encodeURIComponent(klineSymbol)},day,,,${limit},qfq`;
            const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
            if (!response.ok) return {};
            const payload = await response.json();
            const returns = parseTencentDailyKlineReturns(payload, klineSymbol);
            if (Object.keys(returns).length) {
                klineReturnCache.set(klineSymbol, { returns, fetchedAt: fundNow() });
            }
            return returns;
        } catch {
            return {};
        } finally {
            clearTimeout(timeout);
            klineInFlight.delete(klineSymbol);
        }
    })();
    klineInFlight.set(klineSymbol, task);
    return task;
}

function calibrateFundRegression({ mode, fundReturns, primarySeries, benchmarkSeries = null, today = formatDate() }) {
    if (!fundReturns || !primarySeries) return null;
    const dates = Object.keys(fundReturns)
        .filter(d => validFundDate(d) && d < today && Number.isFinite(fundReturns[d]) && Number.isFinite(primarySeries[d]))
        .sort();
    if (dates.length < 15) return null;
    const windowDates = dates.slice(-30);
    const n = windowDates.length;
    const y = windowDates.map(d => fundReturns[d]);
    const x1 = windowDates.map(d => primarySeries[d]);
    const hasBench = mode === 'holdings' && benchmarkSeries && windowDates.every(d => Number.isFinite(benchmarkSeries[d]));
    const x2 = hasBench ? windowDates.map(d => benchmarkSeries[d]) : null;

    let beta1 = 1;
    let beta2 = 0;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    if (mode === 'etf' || mode === 'index') {
        const lambda = 2.0;
        let sxx = 0, sxy = 0;
        for (let i = 0; i < n; i++) {
            sxx += x1[i] * x1[i];
            sxy += x1[i] * y[i];
        }
        beta1 = clamp((sxy + lambda * 1.0) / (sxx + lambda), 0.75, 1.08);
    } else if (hasBench) {
        const lambda = 3.0;
        let a11 = lambda, a12 = 0, a22 = lambda, b1 = lambda * 1.0, b2 = 0;
        for (let i = 0; i < n; i++) {
            a11 += x1[i] * x1[i];
            a12 += x1[i] * x2[i];
            a22 += x2[i] * x2[i];
            b1 += x1[i] * y[i];
            b2 += x2[i] * y[i];
        }
        const det = a11 * a22 - a12 * a12;
        if (Math.abs(det) > 1e-9) {
            beta1 = clamp((b1 * a22 - b2 * a12) / det, 0.25, 1.35);
            beta2 = clamp((a11 * b2 - a12 * b1) / det, -0.30, 0.85);
        }
    } else {
        const lambda = 3.0;
        let sxx = 0, sxy = 0;
        for (let i = 0; i < n; i++) {
            sxx += x1[i] * x1[i];
            sxy += x1[i] * y[i];
        }
        beta1 = clamp((sxy + lambda * 1.0) / (sxx + lambda), 0.25, 1.35);
    }

    const preds = [];
    const absErrs = [];
    const backtestDays = [];
    let hits05 = 0;
    for (let i = 0; i < n; i++) {
        const pred = beta1 * x1[i] + (hasBench ? beta2 * x2[i] : 0);
        const dev = pred - y[i];
        if (Math.abs(dev) <= 0.5) hits05++;
        preds.push(pred);
        absErrs.push(Math.abs(dev));
        backtestDays.push({
            date: windowDates[i],
            estPct: Number(pred.toFixed(3)),
            officialPct: Number(y[i].toFixed(3)),
            deviation: Number(dev.toFixed(3))
        });
    }
    backtestDays.reverse();
    const meanY = y.reduce((s, v) => s + v, 0) / n;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < n; i++) {
        ssRes += (y[i] - preds[i]) ** 2;
        ssTot += (y[i] - meanY) ** 2;
    }
    const r2 = ssTot > 1e-6 ? Math.max(-1, 1 - ssRes / ssTot) : 1;
    const mae30 = absErrs.reduce((s, v) => s + v, 0) / n;
    const split = Math.max(0, n - 10);
    const recentErrs = absErrs.slice(split);
    const priorErrs = absErrs.slice(0, split);
    const mae10 = recentErrs.reduce((s, v) => s + v, 0) / recentErrs.length;
    const maePrior = priorErrs.length ? priorErrs.reduce((s, v) => s + v, 0) / priorErrs.length : mae10;

    const driftSuspected = mode === 'holdings' && mae10 >= 0.65
        && (mae10 > 1.6 * Math.max(maePrior, 0.25) || r2 < 0.55 || beta1 < 0.55);

    let confidence = 'medium';
    if (mode === 'etf' || mode === 'index') {
        confidence = mae30 < 0.35 ? 'high' : 'medium';
    } else {
        confidence = (driftSuspected || mae10 >= 0.85) ? 'low'
            : (mae10 < 0.45 && r2 >= 0.78 ? 'high' : 'medium');
    }

    return {
        mode,
        sampleDays: n,
        beta1: Number(beta1.toFixed(4)),
        beta2: Number(beta2.toFixed(4)),
        r2: Number(r2.toFixed(3)),
        mae30: Number(mae30.toFixed(3)),
        mae10: Number(mae10.toFixed(3)),
        maePrior: Number(maePrior.toFixed(3)),
        hitRate05: Number(((hits05 / n) * 100).toFixed(1)),
        maxAbsDev: Number(Math.max(...absErrs).toFixed(3)),
        backtestDays,
        driftSuspected,
        confidence,
        calibratedAt: fundNow()
    };
}

function getCachedFundCalibration(code, now = fundNow()) {
    const mem = calibrationCache.get(code);
    if (mem && now - Number(mem.calibratedAt || 0) < FUND_CALIBRATION_TTL) return mem;
    const stored = readLocalJsonCache(FUND_CALIBRATION_CACHE_KEY);
    const entry = stored[code];
    if (entry && now - Number(entry.calibratedAt || 0) < FUND_CALIBRATION_TTL) {
        calibrationCache.set(code, entry);
        return entry;
    }
    return mem || entry || null;
}

function saveFundCalibration(code, cal) {
    calibrationCache.set(code, cal);
    const stored = readLocalJsonCache(FUND_CALIBRATION_CACHE_KEY);
    stored[code] = cal;
    writeLocalJsonCache(FUND_CALIBRATION_CACHE_KEY, stored, 80);
}

async function fetchFundNavDailyReturns(fundCode, limit = 45) {
    if (!/^\d{6}$/.test(String(fundCode || '')) || typeof fetch !== 'function') return {};
    const cacheKey = `nav:${fundCode}`;
    const now = fundNow();
    const cached = klineReturnCache.get(cacheKey);
    if (cached && now - cached.fetchedAt < KLINE_CACHE_TTL) return cached.returns;
    if (klineInFlight.has(cacheKey)) return klineInFlight.get(cacheKey);
    const task = (async () => {
        try {
            const payload = await fetchFundMobileData('FundMNHisNetList', fundCode, {
                pageIndex: '1', pageSize: String(limit)
            });
            const rows = normalizeFundHistory(payload);
            const returns = {};
            rows.forEach(r => {
                if (r.date && r.percent !== null && Number.isFinite(r.percent)) returns[r.date] = r.percent;
            });
            if (Object.keys(returns).length) {
                klineReturnCache.set(cacheKey, { returns, fetchedAt: fundNow() });
            }
            return returns;
        } catch {
            return {};
        } finally {
            klineInFlight.delete(cacheKey);
        }
    })();
    klineInFlight.set(cacheKey, task);
    return task;
}

function needsStyleModel(profile) {
    if (!profile || /货币|理财/.test(profile.ftype || '')) return false;
    if (profile.disclosure?.etfSymbol) return false;
    if ((/指数/.test(profile.ftype || '') || profile.indexCode)
        && profile.indexCode && resolveIndexQuoteTarget(profile.indexCode, profile.indexName)) {
        return false;
    }
    const rows = profile.disclosure?.rows || [];
    const validWeightSum = rows.reduce((s, r) => s + ((r.txSymbol || r.symbol) && Number.isFinite(r.weight) ? r.weight : 0), 0);
    const isBondOrMix = /债券|偏债/.test(profile.ftype || '') && !(Number.isFinite(profile.stockRatio) && profile.stockRatio >= 25);
    return validWeightSum < 25 || isBondOrMix;
}

function calibrateStyleRegression({ fundReturns, factorSeriesMap, factorDefs = STYLE_FACTOR_ETFS, today = formatDate() }) {
    if (!fundReturns || !factorSeriesMap || !Array.isArray(factorDefs) || !factorDefs.length) return null;
    const activeDefs = factorDefs.filter(def => factorSeriesMap[def.code] && Object.keys(factorSeriesMap[def.code]).length >= 15);
    if (!activeDefs.length) return null;

    const dates = Object.keys(fundReturns)
        .filter(d => validFundDate(d) && d < today && Number.isFinite(fundReturns[d])
            && activeDefs.every(def => Number.isFinite(factorSeriesMap[def.code][d])))
        .sort();
    if (dates.length < 15) return null;

    const windowDates = dates.slice(-30);
    const n = windowDates.length;
    const p = activeDefs.length;
    const y = windowDates.map(d => fundReturns[d]);
    const X = windowDates.map(d => activeDefs.map(def => factorSeriesMap[def.code][d]));

    const lambda = 2.0;
    const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? lambda : 0)));
    const b = Array(p).fill(0);
    for (let r = 0; r < n; r++) {
        for (let i = 0; i < p; i++) {
            b[i] += X[r][i] * y[r];
            for (let j = 0; j < p; j++) {
                A[i][j] += X[r][i] * X[r][j];
            }
        }
    }
    for (let i = 0; i < p; i++) {
        let maxRow = i;
        for (let r = i + 1; r < p; r++) {
            if (Math.abs(A[r][i]) > Math.abs(A[maxRow][i])) maxRow = r;
        }
        if (maxRow !== i) {
            [A[i], A[maxRow]] = [A[maxRow], A[i]];
            [b[i], b[maxRow]] = [b[maxRow], b[i]];
        }
        const piv = A[i][i];
        if (Math.abs(piv) < 1e-9) return null;
        for (let j = i; j < p; j++) A[i][j] /= piv;
        b[i] /= piv;
        for (let k = 0; k < p; k++) {
            if (k === i) continue;
            const f = A[k][i];
            for (let j = i; j < p; j++) A[k][j] -= f * A[i][j];
            b[k] -= f * b[i];
        }
    }

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const betas = b.map(v => Number(clamp(v, -0.45, 1.35).toFixed(4)));
    const preds = [];
    const absErrs = [];
    const backtestDays = [];
    let hits05 = 0;
    for (let r = 0; r < n; r++) {
        let pred = 0;
        for (let j = 0; j < p; j++) pred += betas[j] * X[r][j];
        const dev = pred - y[r];
        if (Math.abs(dev) <= 0.5) hits05++;
        preds.push(pred);
        absErrs.push(Math.abs(dev));
        backtestDays.push({
            date: windowDates[r],
            estPct: Number(pred.toFixed(3)),
            officialPct: Number(y[r].toFixed(3)),
            deviation: Number(dev.toFixed(3))
        });
    }
    backtestDays.reverse();

    const meanY = y.reduce((s, v) => s + v, 0) / n;
    let ssRes = 0, ssTot = 0;
    for (let r = 0; r < n; r++) {
        ssRes += (y[r] - preds[r]) ** 2;
        ssTot += (y[r] - meanY) ** 2;
    }
    const r2 = ssTot > 1e-6 ? Math.max(-1, 1 - ssRes / ssTot) : 1;
    if (r2 < 0.45) return null;

    const mae30 = absErrs.reduce((s, v) => s + v, 0) / n;
    const split = Math.max(0, n - 10);
    const recentErrs = absErrs.slice(split);
    const priorErrs = absErrs.slice(0, split);
    const mae10 = recentErrs.reduce((s, v) => s + v, 0) / recentErrs.length;
    const maePrior = priorErrs.length ? priorErrs.reduce((s, v) => s + v, 0) / priorErrs.length : mae10;

    const driftSuspected = mae10 >= 0.65 && mae10 > 1.6 * Math.max(maePrior, 0.25);
    const confidence = (!driftSuspected && r2 >= 0.80 && mae10 < 0.45) ? 'high'
        : ((r2 >= 0.65 && mae10 < 0.80) ? 'medium' : 'low');

    return {
        mode: 'style',
        sampleDays: n,
        factors: activeDefs.map((def, i) => ({
            code: def.code, symbol: def.symbol, name: def.name, beta: betas[i]
        })),
        beta1: betas[0] ?? 0,
        beta2: betas[1] ?? 0,
        r2: Number(r2.toFixed(3)),
        mae30: Number(mae30.toFixed(3)),
        mae10: Number(mae10.toFixed(3)),
        maePrior: Number(maePrior.toFixed(3)),
        hitRate05: Number(((hits05 / n) * 100).toFixed(1)),
        maxAbsDev: Number(Math.max(...absErrs).toFixed(3)),
        backtestDays,
        driftSuspected,
        confidence,
        calibratedAt: fundNow()
    };
}

async function ensureFundCalibration(code, profile, today = formatDate(), force = false, preloadedFundRows = null) {
    if (!/^\d{6}$/.test(code) || !profile) return null;
    const now = fundNow();
    if (!force) {
        const cached = getCachedFundCalibration(code, now);
        if (cached && now - Number(cached.calibratedAt || 0) < FUND_CALIBRATION_TTL) return cached;
    }
    if (!force && calibrationInFlight.has(code)) return calibrationInFlight.get(code);
    const task = (async () => {
        try {
            let fundRows = preloadedFundRows;
            if (!Array.isArray(fundRows) || fundRows.length < 16) {
                const payload = await fetchFundMobileData('FundMNHisNetList', code, { pageIndex: '1', pageSize: '45' });
                fundRows = normalizeFundHistory(payload);
            }
            const fundReturns = {};
            fundRows.forEach(r => {
                if (r.date && r.percent !== null && Number.isFinite(r.percent)) fundReturns[r.date] = r.percent;
            });
            if (Object.keys(fundReturns).length < 15) return null;

            const etfCode = profile.disclosure?.etfCode;
            const etfKline = profile.disclosure?.etfSymbol && !profile.disclosure.etfSymbol.startsWith('bj')
                ? profile.disclosure.etfSymbol : null;
            const idxTarget = profile.indexCode ? resolveIndexQuoteTarget(profile.indexCode, profile.indexName) : null;

            let mode = null;
            let primarySeries = null;
            let benchmarkSeries = null;

            if (etfKline) {
                mode = 'etf';
                let rawEtf = etfCode ? await fetchFundNavDailyReturns(etfCode, 45) : {};
                if (Object.keys(rawEtf).length < 15) rawEtf = await fetchTencentDailyReturns(etfKline, 45);
                const wEtf = (Number.isFinite(profile.fundRatio) && profile.fundRatio > 50)
                    ? Math.min(0.99, (profile.fundRatio + Math.max(0, profile.stockRatio || 0)) / 100)
                    : (Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94);
                primarySeries = {};
                Object.entries(rawEtf).forEach(([d, v]) => { primarySeries[d] = wEtf * v; });
            } else if ((/指数/.test(profile.ftype || '') || profile.indexCode) && idxTarget) {
                mode = 'index';
                let rawIdx = {};
                if (idxTarget.isProxyETF) {
                    const proxyCode = idxTarget.txSymbol.replace(/^[a-z]+/, '');
                    rawIdx = await fetchFundNavDailyReturns(proxyCode, 45);
                }
                if (Object.keys(rawIdx).length < 15 && idxTarget.klineSymbol) {
                    rawIdx = await fetchTencentDailyReturns(idxTarget.klineSymbol, 45);
                }
                const wIdx = Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94;
                primarySeries = {};
                Object.entries(rawIdx).forEach(([d, v]) => { primarySeries[d] = wIdx * v; });
            } else if (needsStyleModel(profile)) {
                const factorEntries = await Promise.all(
                    STYLE_FACTOR_ETFS.map(async def => [def.code, await fetchFundNavDailyReturns(def.code, 45)])
                );
                const factorSeriesMap = Object.fromEntries(factorEntries);
                const styleCal = calibrateStyleRegression({ fundReturns, factorSeriesMap, factorDefs: STYLE_FACTOR_ETFS, today });
                if (styleCal) saveFundCalibration(code, styleCal);
                return styleCal;
            } else if (profile.disclosure?.rows?.length && !/债券|货币/.test(profile.ftype || '')) {
                const klineRows = profile.disclosure.rows.filter(r => r.klineSymbol && r.weight > 0);
                if (!klineRows.length) return null;
                const hasUS = profile.disclosure.rows.some(r => r.market === 'US');
                if (hasUS) return null;
                mode = 'holdings';
                const seriesPairs = await Promise.all([
                    ...klineRows.map(r => fetchTencentDailyReturns(r.klineSymbol, 45).then(ret => ({ row: r, ret }))),
                    fetchTencentDailyReturns('sh000300', 45).then(ret => ({ row: null, ret }))
                ]);
                benchmarkSeries = seriesPairs.pop().ret;
                const allDates = Object.keys(fundReturns).filter(d => d < today);
                const stockPctSum = klineRows.reduce((s, r) => s + r.weight, 0);
                const wStock = (Number.isFinite(profile.stockRatio) && profile.stockRatio > 15)
                    ? Math.min(0.98, profile.stockRatio / 100)
                    : Math.min(0.92, Math.max(stockPctSum / 100, 0.75));
                primarySeries = {};
                for (const d of allDates) {
                    let wSum = 0, weightedRet = 0;
                    for (const { row, ret } of seriesPairs) {
                        if (Number.isFinite(ret[d])) {
                            wSum += row.weight;
                            weightedRet += row.weight * ret[d];
                        }
                    }
                    if (wSum >= 25) {
                        primarySeries[d] = wStock * (weightedRet / wSum);
                    }
                }
            }
            if (!mode || !primarySeries) return null;
            const cal = calibrateFundRegression({ mode, fundReturns, primarySeries, benchmarkSeries, today });
            if (cal) saveFundCalibration(code, cal);
            return cal;
        } catch {
            return null;
        } finally {
            calibrationInFlight.delete(code);
        }
    })();
    calibrationInFlight.set(code, task);
    return task;
}

function formatBeijingTimestamp(ms) {
    const d = typeof beijingDate === 'function' ? beijingDate(ms) : new Date(Number(ms) + 8 * 3600 * 1000);
    return d.toISOString().slice(0, 19).replace('T', ' ');
}

function computeSmartFundEstimate(code, { profile, quotes = {}, calibration = null, baseNav = 0, name = '', today = formatDate(), now = fundNow(), marketOpen = false } = {}) {
    if (!/^\d{6}$/.test(code) || !profile || !(baseNav > 0)) return null;
    const fundName = name || profile.fundName || '';

    // 1. ETF 联接基金：直追目标 ETF IOPV / 实时价
    const etfSym = profile.disclosure?.etfSymbol;
    if (etfSym && quotes[etfSym] && isSecurityQuoteUsable(quotes[etfSym], 'CN', today, now, marketOpen)) {
        const q = quotes[etfSym];
        const wEtf = (Number.isFinite(profile.fundRatio) && profile.fundRatio > 50)
            ? Math.min(0.99, (profile.fundRatio + Math.max(0, profile.stockRatio || 0)) / 100)
            : (Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94);
        const iopvUsed = q.iopvPercent !== null && q.iopvPercent !== undefined && Number.isFinite(q.iopvPercent);
        const rawPct = iopvUsed ? q.iopvPercent : q.percent;
        const beta1 = calibration && calibration.mode === 'etf' && Number.isFinite(calibration.beta1) ? calibration.beta1 : 1;
        const gszzl = Number((beta1 * wEtf * rawPct).toFixed(4));
        const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));
        return {
            code,
            name: fundName,
            dwjz: baseNav,
            gsz,
            gszzl,
            gztime: q.time,
            valueDate: today,
            source: 'smart-etf',
            market: 'CN',
            iopvUsed,
            modelLabel: iopvUsed ? '目标ETF IOPV穿透' : '目标ETF行情穿透',
            confidence: calibration?.mode === 'etf' ? calibration.confidence : (iopvUsed ? 'high' : 'medium'),
            driftSuspected: false,
            coveredWeight: Number((wEtf * 100).toFixed(2)),
            stockRatio: Number((wEtf * 100).toFixed(2)),
            calibrationInfo: calibration?.mode === 'etf' ? calibration : null,
            fetchedAt: now,
            receivedAt: q.receivedAt || now
        };
    }

    // 2. 普通指数 / 指数增强基金：映射标的指数或代理 ETF
    const isIndexFund = /指数/.test(profile.ftype || '') || Boolean(profile.indexCode);
    const idxTarget = profile.indexCode ? resolveIndexQuoteTarget(profile.indexCode, profile.indexName) : null;
    if (isIndexFund && idxTarget && quotes[idxTarget.txSymbol] && isSecurityQuoteUsable(quotes[idxTarget.txSymbol], idxTarget.market, today, now, marketOpen)) {
        const idxQ = quotes[idxTarget.txSymbol];
        const wIdx = Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94;
        const useProxyIopv = idxTarget.isProxyETF && idxQ.iopvPercent !== null && idxQ.iopvPercent !== undefined;
        const rawIdxPct = useProxyIopv ? idxQ.iopvPercent : idxQ.percent;
        const idxBase = wIdx * rawIdxPct;
        const isEnhanced = /增强/.test(fundName + (profile.ftype || ''));
        let gszzl;
        let modelLabel = idxTarget.isProxyETF ? '代理ETF拟合穿透' : '标的指数仓位穿透';
        if (isEnhanced && profile.disclosure?.rows?.length) {
            const contrib = calculateHoldingContributions(profile.disclosure, quotes, today, now, marketOpen);
            if (contrib.coveredWeight >= 35 && contrib.contribution !== null) {
                const topAvg = (contrib.contribution / contrib.coveredWeight) * 100;
                gszzl = 0.75 * idxBase + 0.25 * (wIdx * topAvg);
                modelLabel = '指数+增强重仓穿透';
            } else {
                const beta1 = calibration && calibration.mode === 'index' && Number.isFinite(calibration.beta1) ? calibration.beta1 : 1;
                gszzl = beta1 * idxBase;
            }
        } else {
            const beta1 = calibration && calibration.mode === 'index' && Number.isFinite(calibration.beta1) ? calibration.beta1 : 1;
            gszzl = beta1 * idxBase;
        }
        gszzl = Number(gszzl.toFixed(4));
        const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));
        return {
            code,
            name: fundName,
            dwjz: baseNav,
            gsz,
            gszzl,
            gztime: idxQ.time,
            valueDate: today,
            source: 'smart-index',
            market: idxTarget.market,
            iopvUsed: useProxyIopv,
            modelLabel,
            confidence: calibration?.mode === 'index' ? calibration.confidence : (idxTarget.isProxyETF ? 'medium' : 'high'),
            driftSuspected: false,
            coveredWeight: Number((wIdx * 100).toFixed(2)),
            stockRatio: Number((wIdx * 100).toFixed(2)),
            calibrationInfo: calibration?.mode === 'index' ? calibration : null,
            fetchedAt: now,
            receivedAt: idxQ.receivedAt || now
        };
    }

    // 3. 主动偏股 / 沪港深 / QDII：A+港+美前十大重仓实时穿透 + 仓位缩放 + 30日回归校准
    const isBondOrMoney = /债券|货币/.test(profile.ftype || '') && !(Number.isFinite(profile.stockRatio) && profile.stockRatio >= 25);
    if (!isBondOrMoney && profile.disclosure?.rows?.length) {
        const contrib = calculateHoldingContributions(profile.disclosure, quotes, today, now, marketOpen);
        if (contrib.coveredWeight >= 25 && contrib.contribution !== null) {
            const topAvg = (contrib.contribution / contrib.coveredWeight) * 100;
            const wStock = (Number.isFinite(profile.stockRatio) && profile.stockRatio > 15)
                ? Math.min(0.98, profile.stockRatio / 100)
                : Math.min(0.92, Math.max(contrib.coveredWeight / 100, 0.75));
            const benchQ = quotes['sh000300'];
            const rBench = isSecurityQuoteUsable(benchQ, 'CN', today, now, marketOpen) ? benchQ.percent : null;
            const hasUS = contrib.rows.some(r => r.market === 'US' && r.contribution !== null);

            let gszzl;
            if (calibration && calibration.mode === 'holdings' && !hasUS) {
                gszzl = calibration.beta1 * (wStock * topAvg) + (rBench !== null ? calibration.beta2 * rBench : 0);
            } else if (rBench !== null && !hasUS && (wStock - contrib.coveredWeight / 100) > 0.25) {
                const uncovered = wStock - contrib.coveredWeight / 100;
                gszzl = (contrib.coveredWeight / 100) * topAvg + uncovered * (0.7 * topAvg + 0.3 * rBench);
            } else {
                gszzl = wStock * topAvg;
            }
            gszzl = Number(gszzl.toFixed(4));
            const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));

            let latestTime = '';
            let latestTs = 0;
            let hasCn = false, hasHk = false;
            for (const r of contrib.rows) {
                if (r.contribution === null) continue;
                const q = (r.txSymbol && quotes[r.txSymbol]) || (r.symbol && quotes[r.symbol]);
                if (!q) continue;
                if (q.market === 'CN') hasCn = true;
                else if (q.market === 'HK') hasHk = true;
                if (q.market !== 'US') {
                    const ts = Number.isFinite(q.timestamp) ? q.timestamp : (parseEstimateTimestamp(q.time) || 0);
                    if (ts >= latestTs) {
                        latestTs = ts;
                        latestTime = q.time;
                    }
                }
            }
            if (!latestTime) {
                // 纯美股 QDII：将其美东收盘时间戳折算为北京时间（若与今日不符但未超 26 小时，则落入今日开盘点）
                const usRow = contrib.rows.find(r => r.market === 'US' && r.contribution !== null);
                const usQ = usRow && quotes[usRow.txSymbol];
                const usTs = usQ ? usQ.timestamp : null;
                const bjtStr = usTs ? formatBeijingTimestamp(usTs) : '';
                if (bjtStr && bjtStr.slice(0, 10) === today) {
                    latestTime = bjtStr;
                } else if (usTs && now - usTs <= 26 * 3600 * 1000) {
                    latestTime = `${today} 09:30:00`;
                } else {
                    return null;
                }
            }

            const marketTag = hasCn && hasHk ? 'A+H' : (hasHk ? 'HK' : (hasUS ? 'US' : 'CN'));
            const driftSuspected = Boolean(calibration?.mode === 'holdings' && calibration.driftSuspected);
            const confidence = calibration?.mode === 'holdings'
                ? calibration.confidence
                : (contrib.coveredWeight >= 55 ? 'medium' : 'low');
            return {
                code,
                name: fundName,
                dwjz: baseNav,
                gsz,
                gszzl,
                gztime: latestTime,
                valueDate: today,
                source: 'smart-holdings',
                market: marketTag,
                iopvUsed: false,
                modelLabel: marketTag === 'A+H' ? 'A+港重仓穿透' : (marketTag === 'HK' ? '港股重仓穿透' : (marketTag === 'US' ? '美股重仓穿透' : '重仓实时穿透')),
                confidence,
                driftSuspected,
                coveredWeight: Number(contrib.coveredWeight.toFixed(2)),
                stockRatio: Number((wStock * 100).toFixed(2)),
                calibrationInfo: calibration?.mode === 'holdings' ? calibration : null,
                fetchedAt: now,
                receivedAt: now
            };
        }
    }

    // 4. 分散量化 / 固收+ 基金：30 日风格多因子 ETF 回归穿透
    if (calibration && calibration.mode === 'style' && Number(calibration.r2) >= 0.45
        && Array.isArray(calibration.factors) && calibration.factors.length) {
        let weightedPct = 0;
        let allIopv = true;
        let latestTime = '';
        let latestTs = 0;
        let allUsable = true;
        for (const f of calibration.factors) {
            const q = quotes[f.symbol];
            if (!isSecurityQuoteUsable(q, 'CN', today, now, marketOpen)) {
                allUsable = false;
                break;
            }
            const hasIopv = q.iopvPercent !== null && q.iopvPercent !== undefined && Number.isFinite(q.iopvPercent);
            if (!hasIopv) allIopv = false;
            weightedPct += Number(f.beta) * (hasIopv ? q.iopvPercent : q.percent);
            const ts = Number.isFinite(q.timestamp) ? q.timestamp : (parseEstimateTimestamp(q.time) || 0);
            if (ts >= latestTs) {
                latestTs = ts;
                latestTime = q.time;
            }
        }
        if (allUsable && latestTime) {
            const gszzl = Number(weightedPct.toFixed(4));
            const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));
            return {
                code,
                name: fundName,
                dwjz: baseNav,
                gsz,
                gszzl,
                gztime: latestTime,
                valueDate: today,
                source: 'smart-style',
                market: 'CN',
                iopvUsed: allIopv,
                modelLabel: '风格回归穿透',
                confidence: calibration.confidence || 'medium',
                driftSuspected: Boolean(calibration.driftSuspected),
                coveredWeight: Number.isFinite(profile.stockRatio) ? Number(profile.stockRatio.toFixed(2)) : null,
                stockRatio: Number.isFinite(profile.stockRatio) ? Number(profile.stockRatio.toFixed(2)) : null,
                calibrationInfo: calibration,
                fetchedAt: now,
                receivedAt: now
            };
        }
    }
    return null;
}

function reconcileFundEstimateCandidates(candidates, today = formatDate(), now = fundNow()) {
    const valid = (Array.isArray(candidates) ? candidates : []).filter(Boolean);
    if (!valid.length) return null;

    const todayOfficial = valid
        .filter(c => c.source === 'official' && c.valueDate === today)
        .reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
    if (todayOfficial) return todayOfficial;

    const todayIntraday = valid.filter(c => c.source !== 'official' && c.valueDate === today && Number.isFinite(Number(c.gszzl)));
    if (!todayIntraday.length) {
        return valid.reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
    }

    const smart = todayIntraday.find(c => String(c.source || '').startsWith('smart-')) || null;
    const externals = todayIntraday.filter(c => !String(c.source || '').startsWith('smart-'));

    if (smart) {
        if (smart.source === 'smart-etf' || smart.source === 'smart-index') {
            const normalExternals = [];
            let anomalyFiltered = false;
            for (const ext of externals) {
                if (Math.abs(Number(ext.gszzl) - Number(smart.gszzl)) >= 1.2) {
                    anomalyFiltered = true;
                } else {
                    normalExternals.push(ext);
                }
            }
            const smartTs = parseEstimateTimestamp(smart.gztime) || 0;
            const smartStale = now - smartTs >= cnDelayThresholdMs();
            const eastmoneyExt = normalExternals.find(c => c.source === 'realtime');
            if (!smartStale) {
                return anomalyFiltered ? { ...smart, anomalyFiltered: true } : smart;
            }
            const bestNormal = normalExternals.reduce((b, c) => selectPreferredFundEstimate(b, c, today), null);
            const chosen = selectPreferredFundEstimate(smart, eastmoneyExt || bestNormal, today);
            return anomalyFiltered && chosen ? { ...chosen, anomalyFiltered: true } : chosen;
        }

        if (smart.source === 'smart-holdings' || smart.source === 'smart-style') {
            let anomalyFiltered = false;
            const trustedExternals = [];
            const minCoverage = smart.source === 'smart-style' ? 40 : Number(smart.coveredWeight);
            for (const ext of externals) {
                const diff = Math.abs(Number(ext.gszzl) - Number(smart.gszzl));
                if (minCoverage >= 35 && diff >= 1.5) {
                    const hasConfirm = externals.some(other => other !== ext && Math.abs(Number(other.gszzl) - Number(smart.gszzl)) < 1.2);
                    if (hasConfirm || minCoverage >= 50 || smart.source === 'smart-style') {
                        anomalyFiltered = true;
                        continue;
                    }
                }
                trustedExternals.push(ext);
            }
            if (smart.driftSuspected && trustedExternals.length) {
                const bestExt = trustedExternals.reduce((b, c) => selectPreferredFundEstimate(b, c, today), null);
                if (bestExt && Math.abs(Number(bestExt.gszzl) - Number(smart.gszzl)) < 1.5) {
                    const blendedPct = Number((0.6 * Number(smart.gszzl) + 0.4 * Number(bestExt.gszzl)).toFixed(4));
                    const baseNav = smart.dwjz > 0 ? smart.dwjz : bestExt.dwjz;
                    return {
                        ...smart,
                        gszzl: blendedPct,
                        gsz: baseNav > 0 ? Number((baseNav * (1 + blendedPct / 100)).toFixed(4)) : smart.gsz,
                        anomalyFiltered,
                        modelLabel: `${smart.modelLabel} · 漂移平滑`
                    };
                }
            }
            return anomalyFiltered ? { ...smart, anomalyFiltered: true } : smart;
        }
    }

    if (externals.length >= 3) {
        const sortedPct = externals.map(c => Number(c.gszzl)).sort((a, b) => a - b);
        const median = sortedPct[Math.floor(sortedPct.length / 2)];
        const filtered = externals.filter(c => Math.abs(Number(c.gszzl) - median) < 1.8);
        if (filtered.length >= 2) {
            const chosen = filtered.reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
            return filtered.length < externals.length && chosen ? { ...chosen, anomalyFiltered: true } : chosen;
        }
    }

    return todayIntraday.reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
}

function inferFundShareClass(name) {
    const match = String(name || '').trim().match(/(?:[\u4e00-\u9fa5\d)）])([AC])(?:类|份额)?$/);
    return match ? match[1] : '';
}

function getFundShareBaseName(name) {
    return String(name || '')
        .trim()
        .replace(/([AC])(?:类|份额)?$/i, '')
        .replace(/人民币$/, '')
        .trim();
}

function groupFundBoardByShareClass(rows, selectedShareMap = {}, forcedShareClass = '全部') {
    const list = Array.isArray(rows) ? rows : [];
    const forced = String(forcedShareClass || '全部');
    if (forced === 'A' || forced === 'C') {
        return list.map(row => ({
            ...row,
            groupKey: row.code,
            baseName: row.name,
            variants: []
        }));
    }

    const groups = new Map();
    const order = [];
    for (const row of list) {
        if (!row) continue;
        const shareClass = row.shareClass || inferFundShareClass(row.name);
        const rawBase = getFundShareBaseName(row.name);
        // 仅当包含份额后缀且去掉后缀后仍有效时按基础名称合并（例：天弘恒生科技ETF联接 A/C、广发纳斯达克100ETF联接人民币(QDII) A/C）
        const normalizedBase = String(row.name || '').trim().replace(/(?:人民币)?([AC])(?:类|份额)?$/i, (m, c) => '').replace(/\(\s*\)/g, '');
        const groupKey = shareClass ? (normalizedBase || rawBase || row.code) : row.code;
        if (!groups.has(groupKey)) {
            groups.set(groupKey, { groupKey, baseName: groupKey, rows: [] });
            order.push(groupKey);
        }
        groups.get(groupKey).rows.push({ ...row, shareClass });
    }

    const classRank = cls => (cls === 'A' ? 0 : (cls === 'C' ? 1 : 2));
    return order.map(groupKey => {
        const g = groups.get(groupKey);
        if (g.rows.length === 1) {
            const single = g.rows[0];
            return {
                ...single,
                groupKey,
                baseName: single.name,
                variants: []
            };
        }
        const variants = g.rows
            .slice()
            .sort((a, b) => classRank(a.shareClass) - classRank(b.shareClass) || String(a.code).localeCompare(String(b.code)))
            .map(r => ({ shareClass: r.shareClass || 'A', code: r.code, row: r }));
        const preferredCls = selectedShareMap && selectedShareMap[groupKey];
        const chosen = (preferredCls && variants.find(v => v.shareClass === preferredCls))
            || variants.find(v => v.code === g.rows[0].code)
            || variants[0];
        return {
            ...chosen.row,
            groupKey,
            baseName: g.baseName,
            variants
        };
    });
}

function formatBoardQuoteTimeLabel(row) {
    if (!row || !row.hasData) return '';
    if (row.isSnapshotFallback) return `昨日收盘快照 ${row.time || ''}`.trim();
    if (row.isOfficial) return `官方净值 ${row.time || ''}`.trim();
    const t = String(row.time || '').trim();
    const isQdii = Boolean(
        row.isQdii
        || /QDII|纳斯达克|标普|海外|中韩/i.test(row.name || '')
        || (Array.isArray(row.themes) && row.themes.includes('美股海外'))
    );
    const hmMatch = t.match(/^(\d{2}):(\d{2})/);
    const hour = hmMatch ? Number(hmMatch[1]) : -1;
    if (isQdii) {
        if (hour >= 0 && hour < 9) return `美股隔夜 ${t} 北京时间`;
        return `跨境估值 ${t} 北京时间`.trim();
    }
    return `盘中估值 ${t}${row.sourceLabel ? ' · ' + row.sourceLabel : ''}`.trim();
}

function filterAndSortFundBoard(rows, options = {}) {
    const {
        category = '全部',
        theme = '全部',
        shareClass = '全部',
        keyword = '',
        sortBy = 'gainDesc'
    } = options || {};
    const q = String(keyword || '').trim().toLowerCase();

    const filtered = (Array.isArray(rows) ? rows : []).filter(row => {
        if (!row) return false;
        if (category !== '全部') {
            const cats = Array.isArray(row.categories) && row.categories.length ? row.categories : [row.category];
            if (!cats.includes(category)) return false;
        }
        if (theme !== '全部') {
            if (!Array.isArray(row.themes) || !row.themes.includes(theme)) return false;
        }
        if (shareClass !== '全部') {
            const cls = row.shareClass || inferFundShareClass(row.name);
            if (cls !== shareClass) return false;
        }
        if (q) {
            const haystack = [
                row.code,
                row.name,
                row.category,
                ...(Array.isArray(row.categories) ? row.categories : []),
                ...(Array.isArray(row.themes) ? row.themes : [])
            ].filter(Boolean).join(' ').toLowerCase();
            if (!haystack.includes(q)) return false;
        }
        return true;
    });

    const hasVal = row => Boolean(row.hasData && Number.isFinite(Number(row.percent)));
    return filtered.slice().sort((a, b) => {
        if (sortBy === 'codeAsc') {
            return String(a.code || '').localeCompare(String(b.code || ''));
        }
        if (sortBy === 'liveFirst') {
            const aLive = hasVal(a) && !a.isOfficial ? 2 : (hasVal(a) ? 1 : 0);
            const bLive = hasVal(b) && !b.isOfficial ? 2 : (hasVal(b) ? 1 : 0);
            if (bLive !== aLive) return bLive - aLive;
            if (aLive > 0) {
                const diff = Math.abs(Number(b.percent)) - Math.abs(Number(a.percent));
                if (diff !== 0) return diff;
            }
            return String(a.code || '').localeCompare(String(b.code || ''));
        }
        const aHas = hasVal(a) ? 1 : 0;
        const bHas = hasVal(b) ? 1 : 0;
        if (bHas !== aHas) return bHas - aHas;
        if (aHas) {
            const pa = Number(a.percent);
            const pb = Number(b.percent);
            if (sortBy === 'lossDesc') {
                if (pa !== pb) return pa - pb;
            } else if (pb !== pa) {
                return pb - pa;
            }
        }
        return String(a.code || '').localeCompare(String(b.code || ''));
    });
}

function analyzeFundOverlap(fundItems) {
    const list = (Array.isArray(fundItems) ? fundItems : []).filter(item => item && /^\d{6}$/.test(String(item.code || '')));
    const parsedAmounts = list.map(item => {
        const n = Number(item.amount);
        return Number.isFinite(n) && n > 0 ? n : 0;
    });
    const totalAmount = parsedAmounts.reduce((sum, v) => sum + v, 0);
    const isEqualWeighted = !(list.length > 0 && parsedAmounts.every(v => v > 0) && totalAmount > 0);

    const funds = list.map((item, idx) => {
        const portfolioWeight = list.length
            ? (isEqualWeighted ? 1 / list.length : parsedAmounts[idx] / totalAmount)
            : 0;
        const weightPct = portfolioWeight * 100;
        const disclosure = item.disclosure || null;
        const rawRows = Array.isArray(disclosure && disclosure.rows) ? disclosure.rows : [];
        const validRows = [];
        const seenKeys = new Set();
        for (const r of rawRows) {
            if (!r) continue;
            const w = Number(r.weight);
            if (!Number.isFinite(w) || w <= 0) continue;
            const stockCode = String(r.code || '').trim().toUpperCase();
            const stockName = String(r.name || stockCode || '').trim();
            const key = stockCode || stockName;
            if (!key || seenKeys.has(key)) continue;
            seenKeys.add(key);
            validRows.push({
                key,
                code: stockCode || key,
                name: stockName || key,
                weight: w,
                symbol: r.symbol || null,
                txSymbol: r.txSymbol || r.symbol || null,
                market: r.market || null
            });
        }
        const disclosedWeight = validRows.reduce((sum, r) => sum + r.weight, 0);
        const linkedETF = String((disclosure && disclosure.linkedETF) || '').trim();
        const isFeederLimited = Boolean(linkedETF && disclosedWeight < 10);
        return {
            code: String(item.code),
            name: item.name || `基金 ${item.code}`,
            amount: parsedAmounts[idx],
            portfolioWeight,
            weightPct,
            disclosureDate: (disclosure && disclosure.date) || '',
            linkedETF,
            disclosedWeight,
            stockCount: validRows.length,
            isFeederLimited,
            hasDisclosure: Boolean(disclosure),
            error: item.error || '',
            nav: item.nav !== null && item.nav !== undefined && Number.isFinite(Number(item.nav)) ? Number(item.nav) : null,
            percent: item.percent !== null && item.percent !== undefined && Number.isFinite(Number(item.percent)) ? Number(item.percent) : null,
            isEstimate: Boolean(item.isEstimate),
            time: item.time || '',
            rows: validRows
        };
    });

    const stockMap = new Map();
    for (const f of funds) {
        for (const r of f.rows) {
            let entry = stockMap.get(r.key);
            if (!entry) {
                entry = {
                    key: r.key,
                    code: r.code,
                    name: r.name,
                    symbol: r.symbol,
                    txSymbol: r.txSymbol || r.symbol || null,
                    market: r.market || null,
                    totalPortfolioWeight: 0,
                    holders: []
                };
                stockMap.set(r.key, entry);
            } else {
                if (!entry.symbol && r.symbol) entry.symbol = r.symbol;
                if (!entry.txSymbol && (r.txSymbol || r.symbol)) entry.txSymbol = r.txSymbol || r.symbol;
                if (!entry.market && r.market) entry.market = r.market;
            }
            const contributionPct = f.portfolioWeight * r.weight;
            entry.totalPortfolioWeight += contributionPct;
            entry.holders.push({
                code: f.code,
                fundName: f.name,
                fundWeightPct: f.weightPct,
                stockWeight: r.weight,
                contributionPct
            });
        }
    }

    const mergedStocks = [...stockMap.values()].map(s => {
        s.holders.sort((a, b) => b.contributionPct - a.contributionPct || a.code.localeCompare(b.code));
        return {
            ...s,
            fundCount: s.holders.length,
            isOverlapped: s.holders.length >= 2
        };
    }).sort((a, b) =>
        (b.totalPortfolioWeight - a.totalPortfolioWeight)
        || (b.fundCount - a.fundCount)
        || a.code.localeCompare(b.code)
    );

    const overlappedStocks = mergedStocks.filter(s => s.isOverlapped);
    const top10PenetrationTotal = mergedStocks.slice(0, 10).reduce((sum, s) => sum + s.totalPortfolioWeight, 0);
    const totalDisclosedCoverage = funds.reduce((sum, f) => sum + f.portfolioWeight * f.disclosedWeight, 0);

    const pairs = [];
    for (let i = 0; i < funds.length; i++) {
        for (let j = i + 1; j < funds.length; j++) {
            const fa = funds[i];
            const fb = funds[j];
            const mapB = new Map(fb.rows.map(r => [r.key, r]));
            const sharedStocks = [];
            for (const ra of fa.rows) {
                const rb = mapB.get(ra.key);
                if (!rb) continue;
                sharedStocks.push({
                    code: ra.code,
                    name: ra.name,
                    weightA: ra.weight,
                    weightB: rb.weight,
                    minWeight: Math.min(ra.weight, rb.weight)
                });
            }
            sharedStocks.sort((a, b) => b.minWeight - a.minWeight || a.code.localeCompare(b.code));
            const sharedCount = sharedStocks.length;
            const weightOverlapPct = sharedStocks.reduce((sum, s) => sum + s.minWeight, 0);
            const minDisclosed = Math.min(fa.disclosedWeight, fb.disclosedWeight);
            const limited = fa.isFeederLimited || fb.isFeederLimited || !fa.rows.length || !fb.rows.length;
            const relativeOverlapPct = (!limited && minDisclosed > 0)
                ? Math.min(100, (weightOverlapPct / minDisclosed) * 100)
                : null;
            let level = 'low';
            if (limited) level = 'limited';
            else if (sharedCount >= 4 || weightOverlapPct >= 20 || (relativeOverlapPct !== null && relativeOverlapPct >= 40)) level = 'high';
            else if (sharedCount >= 2 || weightOverlapPct >= 8 || (relativeOverlapPct !== null && relativeOverlapPct >= 15)) level = 'medium';
            pairs.push({
                codeA: fa.code,
                nameA: fa.name,
                codeB: fb.code,
                nameB: fb.name,
                sharedCount,
                sharedStocks,
                weightOverlapPct,
                relativeOverlapPct,
                level,
                limited
            });
        }
    }
    pairs.sort((a, b) =>
        (Number(a.limited) - Number(b.limited))
        || (b.weightOverlapPct - a.weightOverlapPct)
        || (b.sharedCount - a.sharedCount)
    );

    const analyzedCount = funds.filter(f => f.hasDisclosure && !f.error).length;
    const feederCount = funds.filter(f => f.isFeederLimited).length;
    const top1Stock = mergedStocks[0] || null;
    const measurablePairs = pairs.filter(p => !p.limited);
    const maxPair = measurablePairs[0] || pairs[0] || null;
    const hasHighPair = measurablePairs.some(p => p.level === 'high');

    let concentrationLevel = '相对分散';
    if (funds.length < 2 || analyzedCount === 0) {
        concentrationLevel = '待选择对比';
    } else if ((top1Stock && top1Stock.totalPortfolioWeight >= 10) || hasHighPair) {
        concentrationLevel = '高集中';
    } else if (overlappedStocks.length >= 2 || (top1Stock && top1Stock.totalPortfolioWeight >= 6)) {
        concentrationLevel = '中度集中';
    }

    let headline = '';
    if (funds.length < 2) {
        headline = '请选择至少 2 只基金（最多 6 只）开始重仓股穿透分析。';
    } else if (!mergedStocks.length && feederCount > 0) {
        headline = `所选 ${funds.length} 只基金中有 ${feederCount} 只为 ETF 联接基金，季报仅披露目标 ETF，未直接公布底层前十大个股。`;
    } else if (!mergedStocks.length) {
        headline = '暂未获取到有效的前十大股票披露数据，请点击刷新或更换基金重试。';
    } else {
        const parts = [];
        if (overlappedStocks.length > 0) {
            parts.push(`共发现 ${overlappedStocks.length} 只交叉重复重仓股`);
        } else {
            parts.push('已披露前十大重仓股暂未发现交叉重合');
        }
        if (top1Stock) {
            parts.push(`第一大隐形重仓为 ${top1Stock.name}（穿透占组合 ${top1Stock.totalPortfolioWeight.toFixed(2)}%）`);
        }
        if (maxPair && !maxPair.limited && maxPair.sharedCount > 0) {
            parts.push(`「${maxPair.nameA}」与「${maxPair.nameB}」重合 ${maxPair.sharedCount} 只（仓位重合 ${maxPair.weightOverlapPct.toFixed(2)}%）`);
        }
        if (feederCount > 0) {
            parts.push(`另有 ${feederCount} 只为 ETF 联接基金（直接持股很少，未穿透目标 ETF）`);
        }
        headline = parts.join('；') + '。';
    }

    return {
        funds,
        mergedStocks,
        overlappedStocks,
        pairs,
        summary: {
            fundCount: funds.length,
            analyzedCount,
            feederCount,
            isEqualWeighted,
            totalAmount,
            uniqueStockCount: mergedStocks.length,
            overlappedStockCount: overlappedStocks.length,
            top1Stock,
            top10PenetrationTotal,
            totalDisclosedCoverage,
            maxPair,
            concentrationLevel,
            headline
        }
    };
}

function createFundWorkspace(holdings, history, showToast, currentTime, isTradingTime, initialDetailCode = '', clearedPositions = null) {
    let initial = { groups: [], archive: {} }, storageReadable = true;
    const workspaceError = ref('');
    try { initial = readFundWorkspace(); }
    catch { storageReadable = false; workspaceError.value = '本地分组或行情档案读取失败，原始记录未改写。请先保留浏览器数据，再检查备份。'; }
    const groups = ref(initial.groups), fundArchive = ref(initial.archive), activeGroup = ref('*');
    const groupEditorOpen = ref(false), groupName = ref(''), renameGroupFrom = ref(null);
    const backupOpen = ref(false), backupText = ref(''), importPreview = ref(null), importOverwrite = ref(false), importError = ref('');
    const normalizedInitialDetailCode = /^\d{6}$/.test(String(initialDetailCode || '').trim()) ? String(initialDetailCode).trim() : '';
    const detailCode = ref(normalizedInitialDetailCode), detailTab = ref('trend'), chartMode = ref('history');
    const snapshotRevision = ref(0);
    const detailCache = reactive({});
    let saveTimer = null, returnFocus = null;
    function notifySnapshotLoaded() {
        snapshotRevision.value++;
    }

    function saveWorkspace() {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = null;
        if (!storageReadable) return;
        try {
            localStorage.setItem(FUND_WORKSPACE_KEY, JSON.stringify({ groups: groups.value, archive: fundArchive.value }));
            workspaceError.value = '';
        } catch { workspaceError.value = '本地存储空间不足，新增行情尚未保存，请导出备份。'; }
    }
    function recordObservation(code, data) {
        if (!storageReadable || !recordFundObservation(fundArchive.value, code, data)) return;
        if (!saveTimer) saveTimer = setTimeout(saveWorkspace, 500);
    }
    function commitHoldings(nextHoldings, nextGroups = groups.value) {
        if (!storageReadable) throw new Error(workspaceError.value);
        commitFundBackup({ holdings: nextHoldings, groups: nextGroups, archive: fundArchive.value, history: history.value });
        holdings.value = nextHoldings;
        groups.value = nextGroups;
    }
    function saveGroup() {
        try {
            const name = validateGroupName(groupName.value), previous = renameGroupFrom.value;
            if (groups.value.includes(name) && name !== previous) throw new Error('该分组已存在');
            const nextGroups = previous === null ? [...groups.value, name] : groups.value.map(g => g === previous ? name : g);
            validateFundGroups(nextGroups);
            commitHoldings(holdings.value.map(h => previous !== null && h.group === previous ? { ...h, group: name } : h), nextGroups);
            if (activeGroup.value === previous) activeGroup.value = name;
            groupName.value = ''; renameGroupFrom.value = null;
            showToast('分组已保存', 'success');
        } catch (error) { showToast(error.message, 'error'); }
    }
    function removeGroup(name) {
        try {
            commitHoldings(holdings.value.map(h => h.group === name ? { ...h, group: '' } : h), groups.value.filter(g => g !== name));
            if (activeGroup.value === name) activeGroup.value = '';
            if (renameGroupFrom.value === name) { renameGroupFrom.value = null; groupName.value = ''; }
            showToast('分组已移除，基金保留在未分组', 'info');
        } catch (error) { showToast(error.message, 'error'); }
    }
    function assignGroup(code, name) {
        if (name && !groups.value.includes(name)) return;
        try { commitHoldings(holdings.value.map(h => h.code === code ? { ...h, group: name } : h)); }
        catch (error) { showToast(error.message, 'error'); }
    }
    function exportBackup() {
        const data = { format: 'fund-portfolio', version: 1, exportedAt: new Date(fundNow()).toISOString(),
            holdings: holdings.value, groups: groups.value, archive: fundArchive.value, history: history.value,
            clearedPositions: clearedPositions ? clearedPositions.value : [] };
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url; link.download = `持仓视界备份-${formatDate()}.json`;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    function previewBackup() {
        importPreview.value = null; importError.value = '';
        try { importPreview.value = parseFundBackup(backupText.value); }
        catch (error) { importError.value = error.message; }
    }
    async function readBackupFile(event) {
        const file = event.target.files[0];
        if (!file) return;
        importPreview.value = null; importError.value = '';
        try {
            if (file.size > 5 * 1024 * 1024) throw new Error('备份文件超过 5 MB');
            backupText.value = await file.text(); previewBackup();
        } catch (error) { importError.value = error.message; }
        event.target.value = '';
    }
    const importCounts = computed(() => {
        const incoming = importPreview.value ? importPreview.value.holdings : [];
        const duplicates = incoming.filter(item => holdings.value.some(h => h.code === item.code)).length;
        return { added: incoming.length - duplicates, duplicates };
    });
    function applyBackup() {
        if (!importPreview.value) return false;
        try {
            if (!storageReadable) throw new Error(workspaceError.value);
            const currentState = { holdings: holdings.value, groups: groups.value, archive: fundArchive.value, history: history.value };
            if (clearedPositions) currentState.clearedPositions = clearedPositions.value;
            const merged = mergeFundBackup(currentState, importPreview.value, importOverwrite.value);
            commitFundBackup(merged);
            holdings.value = merged.holdings; groups.value = merged.groups; fundArchive.value = merged.archive; history.value = merged.history;
            if (clearedPositions && Array.isArray(merged.clearedPositions)) clearedPositions.value = merged.clearedPositions;
            importPreview.value = null; backupText.value = ''; backupOpen.value = false;
            showToast('备份已合并，已有基金按预览设置处理', 'success');
            return true;
        } catch (error) { importError.value = error.message; return false; }
    }

    const selectedHolding = computed(() => holdings.value.find(h => h.code === detailCode.value) || null);
    const detailState = computed(() => detailCache[detailCode.value] || {});
    const detailEntry = computed(() => fundArchive.value[detailCode.value] || { days: [], intraday: [] });
    const detailOfficial = computed(() => detailEntry.value.days.filter(day => day.official).slice(-1)[0] || null);
    const detailEstimate = computed(() => detailEntry.value.days.filter(day => day.estimate).slice(-1)[0] || null);
    const reviewRows = computed(() => fundReviewRows(detailEntry.value));
    const reviewStats = computed(() => {
        const pairs = reviewRows.value.filter(row => row.deviation !== null);
        return { count: pairs.length, mae: pairs.length ? pairs.reduce((sum, row) => sum + Math.abs(row.deviation), 0) / pairs.length : null };
    });
    const combinedReviewRows = computed(() => {
        snapshotRevision.value;
        const serverLive = getServerFundReview(detailCode.value)?.liveReview || [];
        return mergeFundReviewRows(detailEntry.value, serverLive);
    });
    const combinedReviewStats = computed(() => {
        const pairs = combinedReviewRows.value.filter(row => row.deviation !== null);
        return { count: pairs.length, mae: pairs.length ? pairs.reduce((sum, row) => sum + Math.abs(row.deviation), 0) / pairs.length : null };
    });
    const detailBacktestReview = computed(() => {
        snapshotRevision.value;
        const code = detailCode.value;
        if (!code) return null;
        const serverBt = getServerFundReview(code)?.backtestReview;
        if (serverBt && Array.isArray(serverBt.days) && serverBt.days.length) return serverBt;
        const cal = detailState.value.calibration || getCachedFundCalibration(code);
        if (cal && Array.isArray(cal.backtestDays) && cal.backtestDays.length) {
            return {
                mode: cal.mode,
                sampleDays: cal.sampleDays || cal.backtestDays.length,
                r2: cal.r2,
                mae: cal.mae30,
                hitRate05: cal.hitRate05,
                maxAbsDev: cal.maxAbsDev,
                days: cal.backtestDays
            };
        }
        return null;
    });
    const detailChart = computed(() => {
        const intraday = chartMode.value === 'intraday';
        const points = intraday ? detailEntry.value.intraday.filter(p => p.quoteTime.slice(0, 10) === formatDate(currentTime.value))
            .map(p => ({ time: parseEstimateTimestamp(p.quoteTime), label: p.quoteTime, value: p.nav }))
            : detailEntry.value.days.filter(day => day.official).map(day => ({ time: Date.parse(day.date + 'T12:00:00+08:00'), label: day.date, value: day.official.nav }));
        return buildFundChart(points, intraday);
    });
    const detailContributions = computed(() => {
        const state = detailState.value;
        const now = beijingDate(currentTime.value);
        const time = now.getUTCHours() * 100 + now.getUTCMinutes();
        const stockSession = isTradingTime.value && ((time >= 930 && time <= 1130) || (time >= 1300 && time <= 1500));
        const hkSession = isTradingTime.value && ((time >= 930 && time <= 1200) || (time >= 1300 && time <= 1600));
        return state.disclosure ? calculateHoldingContributions(state.disclosure, state.quotes || {}, formatDate(currentTime.value), currentTime.value.getTime(), { cn: stockSession, hk: hkSession }) : null;
    });
    async function refreshDetailQuotes() {
        const state = detailCache[detailCode.value];
        if (!state || !state.disclosure || state.quotesLoading) return;
        state.quotesLoading = true; state.quotesError = '';
        try { state.quotes = await fetchHoldingQuotes(state.disclosure.rows); state.quotesAt = fundNow(); }
        catch { state.quotes = {}; state.quotesError = '股票行情暂不可用，贡献不按零计算。'; }
        finally { state.quotesLoading = false; }
    }
    async function loadFundDetails(force = false) {
        const code = detailCode.value;
        if (!code) return;
        if (!detailCache[code]) detailCache[code] = {};
        const state = detailCache[code];
        if (state.loading) return;
        if (!force && state.loadedAt && fundNow() - state.loadedAt < 5 * 60000) {
            if (!state.profile) state.profile = getCachedStructuralProfile(code);
            if (!state.calibration) state.calibration = getCachedFundCalibration(code);
            await refreshDetailQuotes();
            return;
        }
        state.loading = true; state.historyError = ''; state.holdingsError = '';
        let historyRows = null;
        const cachedProfile = !force ? getCachedStructuralProfile(code) : null;
        if (cachedProfile) {
            state.profile = cachedProfile;
            if (!state.calibration) state.calibration = getCachedFundCalibration(code);
            if (cachedProfile.disclosure) {
                state.disclosure = cachedProfile.disclosure;
                if (detailCode.value === code) refreshDetailQuotes();
            }
        }
        const holdingsTask = (cachedProfile && cachedProfile.disclosure)
            ? Promise.resolve()
            : fetchFundMobileData('FundMNInverstPosition', code).then(async payload => {
                state.disclosure = normalizeFundHoldings(payload);
                if (detailCode.value === code) await refreshDetailQuotes();
            }).catch(() => { state.holdingsError = '披露持仓获取失败，请稍后重试。'; });
        await Promise.allSettled([
            fetchFundMobileData('FundMNHisNetList', code, { pageIndex: '1', pageSize: '90' }).then(payload => {
                const rows = normalizeFundHistory(payload);
                if (!rows.length) throw new Error('暂无正式净值历史');
                historyRows = rows;
                rows.forEach(row => recordObservation(code, { source: 'official', valueDate: row.date, gsz: row.nav, gszzl: row.percent, receivedAt: fundNow() }));
            }).catch(() => { state.historyError = '历史净值获取失败；已有本地记录仍可查看。'; }),
            holdingsTask
        ]);
        state.loadedAt = fundNow(); state.loading = false;
        if (!state.historyError || !state.holdingsError) {
            fetchFundStructuralProfile(code, force, state.disclosure ? { disclosure: state.disclosure } : {})
                .then(profile => {
                    if (!profile) return null;
                    state.profile = profile;
                    return ensureFundCalibration(code, profile, formatDate(currentTime.value), force, historyRows);
                })
                .then(cal => { if (cal) state.calibration = cal; })
                .catch(() => {});
        }
    }
    function openFundDetails(code) {
        returnFocus = document.activeElement;
        detailCode.value = code; detailTab.value = 'trend';
        nextTick(() => document.getElementById('fund-detail-close')?.focus());
        loadFundDetails();
    }
    function closeFundDetails() {
        detailCode.value = '';
        if (returnFocus && returnFocus.isConnected) returnFocus.focus();
    }
    function openWorkspaceDialog(type) {
        returnFocus = document.activeElement;
        if (type === 'groups') groupEditorOpen.value = true;
        else backupOpen.value = true;
        nextTick(() => document.getElementById(type === 'groups' ? 'group-name' : 'backup-text')?.focus());
    }
    function closeWorkspaceDialog() {
        groupEditorOpen.value = false; backupOpen.value = false;
        if (returnFocus && returnFocus.isConnected) returnFocus.focus();
    }
    function trapFundDialog(event) {
        if (event.key !== 'Tab') return;
        const nodes = [...event.currentTarget.querySelectorAll('button, input, select, textarea, summary, [tabindex="0"]')]
            .filter(node => !node.disabled && node.getClientRects().length);
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (!first) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    onMounted(() => { window.addEventListener('pagehide', saveWorkspace); });
    onBeforeUnmount(() => { saveWorkspace(); window.removeEventListener('pagehide', saveWorkspace); });
    return { groups, activeGroup, groupEditorOpen, groupName, renameGroupFrom, workspaceError, fundArchive, detailCache,
        saveGroup, removeGroup, assignGroup, recordObservation, exportBackup, backupOpen, backupText, importPreview, importOverwrite, importError,
        previewBackup, readBackupFile, importCounts, applyBackup, detailCode, detailTab, chartMode, selectedHolding, detailState, detailEntry,
        detailOfficial, detailEstimate, reviewRows, reviewStats, combinedReviewRows, combinedReviewStats, detailBacktestReview,
        notifySnapshotLoaded, detailChart, detailContributions, openFundDetails, closeFundDetails,
        loadFundDetails, refreshDetailQuotes, trapFundDialog, openWorkspaceDialog, closeWorkspaceDialog, fundObservationSource };
}
