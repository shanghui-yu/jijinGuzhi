/* =========================================================
 * 持仓视界 P2 核心模块
 * 1. 山寺式身份随机化（无账号、无聊天）
 * 2. 基金近 2 年历史大跌回本周期统计 & 三行清醒事实
 * 3. 定投 108 念珠打卡状态机 & SVG 圆环坐标
 * 4. 轻量合成禅音（零外链音频文件）
 * 5. 1080×1440 静坐留念卡 & 定投 108 念珠卡 Canvas 生成
 * ========================================================= */

const ZEN_PROFILE_KEY = 'jijin_zen_profile_v1';
const DCA108_STORAGE_KEY = 'jijin_dca108_v1';

const MEDITATION_ALIASES = [
    '慢慢的脚步', '山间青松', '不急的竹子', '听雨定投', '稳步溪行', '静水微澜',
    '山谷晨雾', '守拙小舟', '清风徐来', '石上清泉', '晚风看云', '慢慢变富',
    '竹影清茶', '远山归鸟', '静待花开', '缓行青禾', '云卷云舒', '松下问风',
    '一叶知秋', '溪畔白石', '林间小鹿', '淡定拿住', '微风拂岸', '静夜观星',
    '青苔古道', '素心长持', '山寺听钟', '春风不急', '竹露清响', '雪落无声',
    '孤舟蓑笠', '晴耕雨读', '细水长流', '古木春深', '闲看落花', '守云待月'
];

const ZEN_AVATARS = [
    { symbol: '松', color: '#5ee6b5', bg: 'rgba(40, 199, 144, 0.16)' },
    { symbol: '山', color: '#93c5fd', bg: 'rgba(96, 165, 250, 0.16)' },
    { symbol: '竹', color: '#86efac', bg: 'rgba(74, 222, 128, 0.15)' },
    { symbol: '云', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.16)' },
    { symbol: '月', color: '#fde68a', bg: 'rgba(231, 178, 76, 0.18)' },
    { symbol: '泉', color: '#67e8f9', bg: 'rgba(34, 211, 238, 0.15)' },
    { symbol: '舟', color: '#a5b4fc', bg: 'rgba(129, 140, 248, 0.16)' },
    { symbol: '茶', color: '#d9f99d', bg: 'rgba(163, 230, 53, 0.14)' },
    { symbol: '石', color: '#d6d3d1', bg: 'rgba(168, 162, 158, 0.16)' },
    { symbol: '灯', color: '#f4cc77', bg: 'rgba(231, 178, 76, 0.18)' },
    { symbol: '风', color: '#7dd3fc', bg: 'rgba(56, 189, 248, 0.15)' },
    { symbol: '谷', color: '#6ee7b7', bg: 'rgba(16, 185, 129, 0.16)' }
];

const DCA108_MOODS = ['按计划执行', '大跌敢买', '有点慌但忍住了', '机械定投中'];

function p2SafeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

function p2NullableNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

function p2Round2(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function p2SignedPct(v, digits = 2) {
    const n = p2NullableNum(v);
    if (n === null) return '—';
    return (n > 0 ? '+' : (n < 0 ? '-' : '')) + Math.abs(n).toFixed(digits) + '%';
}

function p2Money(v) {
    const n = p2NullableNum(v);
    if (n === null) return '—';
    return '¥' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function createMeditationSessionId() {
    const rand = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    return ('zen_' + rand).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
}

function loadZenProfile() {
    const fallback = {
        sid: createMeditationSessionId(),
        alias: MEDITATION_ALIASES[Math.floor(Math.random() * MEDITATION_ALIASES.length)],
        avatar: Math.floor(Math.random() * ZEN_AVATARS.length),
        resistedCount: 0,
        totalSessions: 0
    };
    if (typeof localStorage === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(ZEN_PROFILE_KEY);
        if (!raw) {
            saveZenProfile(fallback);
            return fallback;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') {
            saveZenProfile(fallback);
            return fallback;
        }
        const prof = {
            sid: /^[A-Za-z0-9_-]{8,64}$/.test(String(parsed.sid || '')) ? String(parsed.sid) : fallback.sid,
            alias: String(parsed.alias || '').trim().slice(0, 14) || fallback.alias,
            avatar: Number.isInteger(parsed.avatar) && parsed.avatar >= 0 && parsed.avatar < ZEN_AVATARS.length ? parsed.avatar : fallback.avatar,
            resistedCount: Math.max(0, Math.floor(p2SafeNum(parsed.resistedCount))),
            totalSessions: Math.max(0, Math.floor(p2SafeNum(parsed.totalSessions)))
        };
        if (parsed.sid !== prof.sid || parsed.alias !== prof.alias || parsed.avatar !== prof.avatar) {
            saveZenProfile(prof);
        }
        return prof;
    } catch {
        saveZenProfile(fallback);
        return fallback;
    }
}

function saveZenProfile(profile) {
    if (typeof localStorage === 'undefined' || !profile) return;
    try {
        localStorage.setItem(ZEN_PROFILE_KEY, JSON.stringify(profile));
    } catch {}
}

function rerollZenAlias(profile) {
    const pool = MEDITATION_ALIASES.filter(a => a !== profile?.alias);
    const nextAlias = pool[Math.floor(Math.random() * pool.length)] || MEDITATION_ALIASES[0];
    const nextAvatar = Math.floor(Math.random() * ZEN_AVATARS.length);
    const next = {
        ...(profile || loadZenProfile()),
        alias: nextAlias,
        avatar: nextAvatar
    };
    saveZenProfile(next);
    return next;
}

function computeDrawdownRecoveryStats(historyRows) {
    const rows = (Array.isArray(historyRows) ? historyRows : [])
        .filter(r => r && r.date && p2NullableNum(r.nav) > 0)
        .slice()
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (rows.length < 20) return null;

    const wealth = [1.0];
    for (let i = 1; i < rows.length; i++) {
        const pct = p2NullableNum(rows[i].percent ?? rows[i].pct);
        if (pct !== null && pct > -95) {
            wealth.push(wealth[i - 1] * (1 + pct / 100));
        } else {
            wealth.push(wealth[i - 1] * (Number(rows[i].nav) / Number(rows[i - 1].nav)));
        }
    }

    let peakVal = wealth[0];
    let troughVal = wealth[0];
    let troughIdx = 0;
    let inDip = false;
    let maxDd = 0;
    let dipCount5 = 0;
    const recoveredDays = [];

    for (let i = 0; i < wealth.length; i++) {
        const w = wealth[i];
        if (w >= peakVal) {
            if (inDip) {
                dipCount5++;
                recoveredDays.push(Math.max(1, i - troughIdx));
            }
            peakVal = w;
            troughVal = w;
            troughIdx = i;
            inDip = false;
        } else {
            const dd = (w / peakVal - 1) * 100;
            if (dd < maxDd) maxDd = dd;
            if (w < troughVal) {
                troughVal = w;
                troughIdx = i;
            }
            if (dd <= -5.0) inDip = true;
        }
    }
    if (inDip) dipCount5++;
    const currentDd = (wealth[wealth.length - 1] / peakVal - 1) * 100;

    const medianInt = vals => {
        if (!vals.length) return null;
        const s = vals.slice().sort((a, b) => a - b);
        return s[Math.floor(s.length / 2)];
    };

    let sharpThreshold = -2.0;
    let sharpIndices = [];
    for (let i = 1; i < rows.length; i++) {
        const pct = p2NullableNum(rows[i].percent ?? rows[i].pct);
        if (pct !== null && pct <= -2.0) sharpIndices.push(i);
    }
    if (!sharpIndices.length) {
        sharpThreshold = -1.5;
        for (let i = 1; i < rows.length; i++) {
            const pct = p2NullableNum(rows[i].percent ?? rows[i].pct);
            if (pct !== null && pct <= -1.5) sharpIndices.push(i);
        }
    }

    const sharpRecDays = [];
    for (const idx of sharpIndices) {
        const preLevel = wealth[idx - 1];
        for (let j = idx + 1; j < wealth.length; j++) {
            if (wealth[j] >= preLevel) {
                sharpRecDays.push(j - idx);
                break;
            }
        }
    }

    return {
        sampleDays: rows.length,
        maxDrawdownPct: p2Round2(maxDd),
        currentDrawdownPct: p2Round2(currentDd),
        dipCount5,
        recoveredCount5: recoveredDays.length,
        medianRecoveryDays5: medianInt(recoveredDays),
        sharpThreshold,
        sharpDropCount: sharpIndices.length,
        sharpDropRecovered: sharpRecDays.length,
        sharpDropMedianDays: medianInt(sharpRecDays)
    };
}

function formatDrawdownRecoveryLine(stats, fundName = '该基金') {
    if (!stats || !stats.sampleDays) {
        return `正在统计「${fundName}」近 2 年历史回撤与回本天数…`;
    }
    const curNote = stats.currentDrawdownPct <= -3
        ? `（当前距近 ${stats.sampleDays} 日高点回撤 ${Math.abs(stats.currentDrawdownPct).toFixed(1)}%）`
        : '';

    if (stats.dipCount5 > 0 && stats.recoveredCount5 > 0) {
        const med5 = stats.medianRecoveryDays5 ?? 1;
        const weeks = Math.max(1, Math.round(med5 / 5));
        const sharpPart = (stats.sharpDropCount > 0 && stats.sharpDropMedianDays !== null)
            ? `；单日跌超 ${Math.abs(stats.sharpThreshold).toFixed(1)}% 后中位 ${stats.sharpDropMedianDays} 个交易日修复。`
            : '。';
        return `近 ${stats.sampleDays} 个交易日经历 ${stats.dipCount5} 次 ≥5% 回撤，已收复 ${stats.recoveredCount5} 次，低点到回本中位 ${med5} 个交易日（约 ${weeks} 周）${curNote}${sharpPart}`;
    }
    if (stats.sharpDropCount > 0 && stats.sharpDropRecovered > 0) {
        return `近 ${stats.sampleDays} 个交易日最大回撤 ${Math.abs(stats.maxDrawdownPct).toFixed(1)}%，共 ${stats.sharpDropCount} 次单日急跌（≤${stats.sharpThreshold.toFixed(1)}%），已修复 ${stats.sharpDropRecovered} 次、中位 ${stats.sharpDropMedianDays} 个交易日回本${curNote}。`;
    }
    if (stats.dipCount5 > 0) {
        return `近 ${stats.sampleDays} 个交易日最大回撤 ${Math.abs(stats.maxDrawdownPct).toFixed(1)}%，${stats.dipCount5} 次 ≥5% 回撤尚在修复途中${curNote}，跌势中割肉往往卖在底部左侧。`;
    }
    return `近 ${stats.sampleDays} 个交易日最大回撤仅 ${Math.abs(stats.maxDrawdownPct).toFixed(1)}%，历史波动相对温和${curNote}。`;
}

function shouldHighlightCalmBanner({
    summary = {},
    benchmark = null,
    hotBoardStats = null,
    metrics = [],
    thresholdPct = -1.5,
    hotBoardIsSnapshotFallback = false
} = {}) {
    const tVal = Number(thresholdPct);
    const threshold = (Number.isFinite(tVal) && tVal <= -0.5 && tVal >= -10) ? tVal : -1.5;
    const singleDropThreshold = Math.min(-2.5, threshold - 1.0);
    const priced = (metrics || []).filter(m => m && m.hasValuation);
    const portRet = priced.length > 0 && p2SafeNum(summary.dailyPricedCount) > 0
        ? p2NullableNum(summary.totalDailyReturn)
        : null;
    const hs300Ret = benchmark && Number.isFinite(Number(benchmark.changePercent))
        ? Number(benchmark.changePercent)
        : null;
    const boardAvg = (!hotBoardIsSnapshotFallback && hotBoardStats && Number.isFinite(Number(hotBoardStats.avg)))
        ? Number(hotBoardStats.avg)
        : null;

    let worstHolding = null;
    for (const m of priced) {
        const pct = p2NullableNum(m.estChangePercent);
        if (pct === null) continue;
        if (!worstHolding || pct < p2SafeNum(worstHolding.estChangePercent)) {
            worstHolding = m;
        }
    }
    let heaviestHolding = null;
    for (const m of (metrics || [])) {
        if (!heaviestHolding || p2SafeNum(m.currentValue || m.costAmount) > p2SafeNum(heaviestHolding.currentValue || heaviestHolding.costAmount)) {
            heaviestHolding = m;
        }
    }

    const worstPct = p2NullableNum(worstHolding?.estChangePercent);
    const reasons = [];
    if (portRet !== null && portRet <= threshold) reasons.push(`你的组合今日 ${p2SignedPct(portRet)}`);
    if (hs300Ret !== null && hs300Ret <= threshold) reasons.push(`沪深300 ${p2SignedPct(hs300Ret)}`);
    if (boardAvg !== null && boardAvg <= threshold && portRet === null) reasons.push(`热门基金均值 ${p2SignedPct(boardAvg)}`);
    if (worstHolding && worstPct !== null && worstPct <= singleDropThreshold) {
        reasons.push(`${worstHolding.name} ${p2SignedPct(worstPct)}`);
    }

    const focusFund = (worstHolding && worstPct !== null && worstPct < 0)
        ? worstHolding
        : (heaviestHolding || null);

    return {
        active: reasons.length > 0,
        reason: reasons.slice(0, 2).join(' · '),
        dropPct: portRet ?? hs300Ret ?? worstPct,
        focusCode: focusFund ? focusFund.code : 'all',
        thresholdPct: threshold
    };
}

function buildCalmThreeLines({
    roomCode = 'all',
    fundName = '',
    fundPercent = null,
    metrics = [],
    holding = null,
    holdingWeightPct = 0,
    disclosure = null,
    stockQuotes = {},
    portfolioOverlap = null,
    drawdownStats = null,
    today = ''
} = {}) {
    const isSingleFund = Boolean(roomCode && roomCode !== 'all');
    const cleanName = fundName || (holding && holding.name) || (isSingleFund ? `基金 ${roomCode}` : '当前组合');

    // 1. 你的穿透仓位
    let line1Text = '';
    const ovTop1 = portfolioOverlap?.summary?.top1Stock || null;
    const disclosedRows = Array.isArray(disclosure?.rows) ? disclosure.rows : [];
    const disclosedSum = disclosedRows.reduce((s, r) => s + p2SafeNum(r?.weight), 0);
    if (isSingleFund) {
        const wPart = holding && holdingWeightPct > 0
            ? `「${cleanName}」占你总组合 ${holdingWeightPct.toFixed(1)}%`
            : `正在查看「${cleanName}」（尚未计入本地持仓市值）`;
        const discPart = disclosure?.linkedETF
            ? `，主要跟踪 ${disclosure.linkedETF}`
            : (disclosedSum > 0 ? `，季报前十大重仓合计 ${disclosedSum.toFixed(1)}%` : '');
        const ovPart = ovTop1
            ? `；全组合第一大隐形重仓为 ${ovTop1.name}（穿透占组合 ${ovTop1.totalPortfolioWeight.toFixed(2)}%）。`
            : '。';
        line1Text = `${wPart}${discPart}${ovPart}`;
    } else if (ovTop1) {
        line1Text = `组合穿透第一隐形重仓「${ovTop1.name}」占总仓位 ${ovTop1.totalPortfolioWeight.toFixed(2)}%（${ovTop1.fundCount} 只基金共持），前十大交叉个股共 ${portfolioOverlap.summary.overlappedStockCount || 0} 只。`;
    } else if (metrics.length) {
        const sorted = metrics.slice().sort((a, b) => p2SafeNum(b.currentValue || b.costAmount) - p2SafeNum(a.currentValue || a.costAmount));
        const totalVal = metrics.reduce((s, m) => s + p2SafeNum(m.currentValue || m.costAmount), 0);
        const top = sorted[0];
        const topW = totalVal > 0 ? (p2SafeNum(top.currentValue || top.costAmount) / totalVal) * 100 : 0;
        line1Text = `当前共持有 ${metrics.length} 只基金，头号持仓「${top.name || top.code}」占组合 ${topW.toFixed(1)}%。`;
    } else {
        line1Text = '你当前尚未录入本地持仓，可先在此静坐 60 秒稳住节奏，或随时截图一键建账。';
    }

    // 2. 历史大跌后多久回本
    const line2Text = formatDrawdownRecoveryLine(drawdownStats, cleanName);

    // 3. 今天拖累最大的重仓股
    let line3Text = '';
    if (isSingleFund && disclosedRows.length) {
        let worstDrag = null;
        for (const r of disclosedRows) {
            const sym = r.txSymbol || r.symbol;
            const q = sym ? stockQuotes?.[sym] : null;
            const pct = q && Number.isFinite(Number(q.percent)) ? Number(q.percent) : null;
            const w = p2NullableNum(r.weight);
            if (pct === null || w === null || w <= 0) continue;
            const contrib = (w * pct) / 100;
            if (!worstDrag || contrib < worstDrag.contrib) {
                worstDrag = { name: r.name, code: r.code, weight: w, pct, contrib };
            }
        }
        if (worstDrag && worstDrag.pct < 0) {
            line3Text = `「${worstDrag.name} (${worstDrag.code})」今日 ${p2SignedPct(worstDrag.pct)}（占基金 ${worstDrag.weight.toFixed(2)}%），单只拖累基金 ${worstDrag.contrib.toFixed(3)} 个百分点。`;
        } else if (Object.keys(stockQuotes || {}).length > 0) {
            line3Text = `前十大重仓股今日整体未见明显急跌，当前估值波动（${p2SignedPct(fundPercent)}）多来自非前十隐形持仓或汇率折算。`;
        } else {
            line3Text = `前十大重仓中权重最大为「${disclosedRows[0].name}」（占 ${p2SafeNum(disclosedRows[0].weight).toFixed(2)}%），正在同步个股实时涨跌。`;
        }
    } else if (metrics.length) {
        const losers = metrics
            .filter(m => p2NullableNum(m.estChangePercent) !== null && Number(m.estChangePercent) < 0)
            .sort((a, b) => p2SafeNum(a.dailyProfit ?? a.estChangePercent) - p2SafeNum(b.dailyProfit ?? b.estChangePercent));
        if (losers.length) {
            const w = losers[0];
            line3Text = `组合今日最大拖累来自「${w.name || w.code}」（${p2SignedPct(w.estChangePercent)}），点击可切入单只基金穿透看是哪只重仓股在回调。`;
        } else {
            line3Text = '你的持仓今日暂无明显下跌拖累，保持节奏比频繁操作更重要。';
        }
    } else {
        line3Text = '选择任意一只热点基金进入静坐室，即可实时拆解它今天拖累最大的重仓股。';
    }

    return [
        { label: '1. 你的穿透仓位', text: line1Text },
        { label: '2. 这只基金大跌后多久回本', text: line2Text },
        { label: '3. 今天拖累最大的重仓股', text: line3Text }
    ];
}

/* =========================================================
 * 定投 108 挑战状态机与念珠环坐标
 * ========================================================= */

function normalizeDca108State(raw) {
    const base = { defaultAmount: 500, defaultFundCode: '', defaultFundName: '', soundEnabled: true, records: [] };
    if (!raw || typeof raw !== 'object') return base;
    const records = Array.isArray(raw.records)
        ? raw.records
            .filter(r => r && typeof r === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')))
            .map((r, i) => ({
                id: String(r.id || `dca-${i + 1}`),
                beadIndex: i + 1,
                date: String(r.date),
                amount: Math.max(0, p2Round2(p2SafeNum(r.amount))),
                fundCode: /^\d{6}$/.test(String(r.fundCode || '')) ? String(r.fundCode) : '',
                fundName: String(r.fundName || '').slice(0, 60),
                mood: String(r.mood || DCA108_MOODS[0]).slice(0, 20),
                marketPct: p2NullableNum(r.marketPct),
                backfill: Boolean(r.backfill)
            }))
        : [];
    return {
        defaultAmount: Math.max(10, p2Round2(p2SafeNum(raw.defaultAmount) || 500)),
        defaultFundCode: /^\d{6}$/.test(String(raw.defaultFundCode || '')) ? String(raw.defaultFundCode) : '',
        defaultFundName: String(raw.defaultFundName || '').slice(0, 60),
        soundEnabled: raw.soundEnabled !== false,
        records
    };
}

function loadDca108State() {
    if (typeof localStorage === 'undefined') return normalizeDca108State(null);
    try {
        const raw = localStorage.getItem(DCA108_STORAGE_KEY);
        return normalizeDca108State(raw ? JSON.parse(raw) : null);
    } catch {
        return normalizeDca108State(null);
    }
}

function saveDca108State(state) {
    const clean = normalizeDca108State(state);
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(DCA108_STORAGE_KEY, JSON.stringify(clean));
        } catch {}
    }
    return clean;
}

function reindexDcaRecords(records) {
    return (records || []).map((r, idx) => ({ ...r, beadIndex: idx + 1 }));
}

function addDca108Checkin(state, input = {}) {
    const base = normalizeDca108State(state);
    const amount = Math.max(0, p2Round2(p2SafeNum(input.amount ?? base.defaultAmount)));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || ''))
        ? String(input.date)
        : new Date().toISOString().slice(0, 10);
    const fundCode = /^\d{6}$/.test(String(input.fundCode || '')) ? String(input.fundCode) : '';
    const fundName = String(input.fundName || '').trim().slice(0, 60);
    const mood = String(input.mood || DCA108_MOODS[0]).slice(0, 20);
    const nextIdx = base.records.length + 1;
    const rec = {
        id: `dca-${Date.now()}-${nextIdx}`,
        beadIndex: nextIdx,
        date,
        amount,
        fundCode,
        fundName,
        mood,
        marketPct: p2NullableNum(input.marketPct),
        backfill: false
    };
    const nextState = {
        ...base,
        defaultAmount: amount > 0 ? amount : base.defaultAmount,
        defaultFundCode: fundCode || base.defaultFundCode,
        defaultFundName: fundName || base.defaultFundName,
        records: [...base.records, rec]
    };
    return {
        state: nextState,
        record: rec,
        justCompletedCycle: nextIdx % 108 === 0
    };
}

function backfillDca108Beads(state, count, amount = 500, fundCode = '', fundName = '', date = '') {
    const n = Math.max(1, Math.min(108, Math.floor(p2SafeNum(count))));
    const base = normalizeDca108State(state);
    const cleanAmt = Math.max(0, p2Round2(p2SafeNum(amount)));
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))
        ? String(date)
        : new Date().toISOString().slice(0, 10);
    const cleanCode = /^\d{6}$/.test(String(fundCode || '')) ? String(fundCode) : '';
    const added = [];
    for (let i = 0; i < n; i++) {
        added.push({
            id: `dca-bf-${Date.now()}-${i}`,
            beadIndex: i + 1,
            date: cleanDate,
            amount: cleanAmt,
            fundCode: cleanCode,
            fundName: String(fundName || '').slice(0, 60),
            mood: '历史补录',
            marketPct: null,
            backfill: true
        });
    }
    const merged = reindexDcaRecords([...added, ...base.records]);
    return { ...base, records: merged };
}

function removeDca108Record(state, id) {
    const base = normalizeDca108State(state);
    return {
        ...base,
        records: reindexDcaRecords(base.records.filter(r => r.id !== id))
    };
}

function computeDca108Stats(state, currentDate = '') {
    const clean = normalizeDca108State(state);
    const totalBeads = clean.records.length;
    const completedCycles = Math.floor(totalBeads / 108);
    const isExactFullCycle = totalBeads > 0 && totalBeads % 108 === 0;
    const currentCycle = totalBeads === 0 ? 1 : (isExactFullCycle ? completedCycles : completedCycles + 1);
    const currentCycleBeads = totalBeads === 0 ? 0 : (isExactFullCycle ? 108 : totalBeads % 108);
    const remainingInCycle = 108 - currentCycleBeads;
    const nextBeadInCycle = isExactFullCycle ? 1 : currentCycleBeads + 1;
    const totalAmount = p2Round2(clean.records.reduce((s, r) => s + p2SafeNum(r.amount), 0));
    const ym = /^\d{4}-\d{2}/.test(String(currentDate || ''))
        ? String(currentDate).slice(0, 7)
        : new Date().toISOString().slice(0, 7);
    const thisMonthCount = clean.records.filter(r => !r.backfill && r.date.startsWith(ym)).length;

    let milestoneLabel = '点亮第一颗定投念珠';
    if (isExactFullCycle) milestoneLabel = `🎉 第 ${completedCycles} 圈 108 颗圆满！`;
    else if (currentCycleBeads >= 81) milestoneLabel = `最后 ${remainingInCycle} 颗 · 即将满圈`;
    else if (currentCycleBeads >= 54) milestoneLabel = '过半行程 · 钝感拿稳';
    else if (currentCycleBeads >= 27) milestoneLabel = '四分之一节点 · 渐成习惯';
    else if (totalBeads > 0) milestoneLabel = '定投习惯养成中';

    return {
        totalBeads,
        completedCycles,
        isExactFullCycle,
        currentCycle,
        currentCycleBeads,
        remainingInCycle,
        nextBeadInCycle,
        totalAmount,
        thisMonthCount,
        milestoneLabel,
        recentRecords: clean.records.slice(-15).reverse()
    };
}

function buildDca108BeadCoords(cx = 160, cy = 160, r = 132) {
    const coords = [];
    for (let i = 0; i < 108; i++) {
        const angle = -Math.PI / 2 + (i / 108) * Math.PI * 2;
        const x = Number((cx + r * Math.cos(angle)).toFixed(2));
        const y = Number((cy + r * Math.sin(angle)).toFixed(2));
        const index = i + 1;
        coords.push({
            index,
            x,
            y,
            isQuarter: index % 27 === 0
        });
    }
    return coords;
}

/* =========================================================
 * 轻量 Web Audio 禅音（零外部资源文件）
 * ========================================================= */

let p2AudioCtx = null;
function getP2AudioContext() {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!p2AudioCtx) p2AudioCtx = new Ctor();
    if (p2AudioCtx.state === 'suspended' && typeof p2AudioCtx.resume === 'function') {
        p2AudioCtx.resume().catch(() => {});
    }
    return p2AudioCtx;
}

function playWoodenBeadClick() {
    try {
        const ctx = getP2AudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.085);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
    } catch {}
}

function playCalmChime() {
    try {
        const ctx = getP2AudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [432, 648].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.05, now + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 2.0);
        });
    } catch {}
}

/* =========================================================
 * Canvas 1080×1440 留念卡绘制（复用 FundP1 统一票根模板）与文本摘要
 * ========================================================= */

function getP2TicketApi() {
    const p1 = typeof FundP1 !== 'undefined' ? FundP1 : null;
    if (p1 && typeof p1.drawTicketShell === 'function') return p1;
    throw new Error('FundP1.drawTicketShell is required to render ticket cards');
}

function formatMeditationShareText({
    date = '',
    alias = '静坐行者',
    roomName = '全站静室',
    liveCount = 1,
    todayCompleted = 1,
    resistedCount = 1,
    threeLines = []
} = {}) {
    const otherCount = Math.max(0, Number(liveCount || 0) - 1);
    const presenceLine = otherCount > 0
        ? `此刻除我外还有 ${otherCount} 位基民也在安静拿着（今日累计 ${todayCompleted} 人次静坐 · 已忍住冲动赎回 ${resistedCount} 次）`
        : `今日全站累计已完成 ${todayCompleted} 人次 60 秒静坐 · 我已累计忍住冲动赎回 ${resistedCount} 次`;
    const lines = (threeLines || []).map(x => `${x.label}：${x.text}`);
    return [
        `【持仓视界 · 回撤静坐室 (${date || new Date().toISOString().slice(0, 10)})】`,
        `静室名「${alias}」· 在「${roomName}」安静坐满了 60 秒`,
        presenceLine,
        ...lines,
        '大跌的时候，先来这里坐一会儿，再决定卖不卖 · https://113688.xyz/zh/'
    ].join('\n');
}

function renderMeditationCardCanvas(canvas, payload = {}, { theme = 'dark' } = {}) {
    if (!canvas) return;
    const ticket = getP2TicketApi();
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSerif, fontSans } = ticket.drawTicketShell(ctx, {
        theme,
        badgeChar: '静',
        title: '持仓视界 · 回撤静坐室',
        subtitle: `${payload.date || ''} · CALM BREATH ROOM`,
        pillText: '60秒静坐',
        serialDate: payload.date,
        serialTag: 'CALM60S',
        stubFootnote: '大跌的时候，先来这里坐一会儿，再决定卖不卖 · 禁言无喊单'
    });

    // 静室名与同坐卡片
    ticket.drawRoundedRect(ctx, 72, 174, W - 144, 314, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.accent;
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`静室代号：${payload.alias || '静坐行者'}   ·   ${payload.roomName || '全站静室'}`, 112, 228);

    ctx.fillStyle = p.text;
    ctx.font = `700 50px ${fontSerif}`;
    ctx.fillText('我在这里安静坐满了 60 秒', 112, 304);

    const otherCount = Math.max(0, p2SafeNum(payload.liveCount) - 1);
    ctx.fillStyle = p.calm;
    ctx.font = `600 27px ${fontSans}`;
    ctx.fillText(
        otherCount > 0
            ? `此刻除我外还有 ${otherCount} 位同室不说话 · 今日 ${Math.max(1, p2SafeNum(payload.todayCompleted))} 人次完成`
            : `今日全站累计 ${Math.max(1, p2SafeNum(payload.todayCompleted))} 人次坐满 60 秒 · 本刻独坐修行`,
        112,
        368
    );

    ticket.drawRoundedRect(ctx, 112, 400, 420, 54, 14);
    ctx.fillStyle = p.accentSoft;
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText(`已忍住冲动赎回 ${Math.max(0, p2SafeNum(payload.resistedCount))} 次 · 今天先拿着`, 132, 435);

    // 三行冷静数字
    const three = Array.isArray(payload.threeLines) ? payload.threeLines : [];
    three.slice(0, 3).forEach((item, idx) => {
        const y = 516 + idx * 222;
        ticket.drawRoundedRect(ctx, 72, y, W - 144, 198, 20);
        ctx.fillStyle = p.card;
        ctx.fill();
        ctx.strokeStyle = p.borderSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = p.accent;
        ctx.font = `600 23px ${fontSans}`;
        ctx.fillText(item.label || '', 108, y + 48);

        ctx.fillStyle = p.text;
        ctx.font = `500 25px ${fontSans}`;
        const lines = ticket.wrapCanvasText(ctx, item.text || '', W - 216, 3);
        lines.forEach((ln, li) => ctx.fillText(ln, 108, y + 98 + li * 38));
    });
}

function formatDca108ShareText({ date = '', alias = '静坐行者', stats = {}, hideAmounts = false } = {}) {
    const amtPart = hideAmounts ? '定投金额已隐藏' : `累计已定投 ${p2Money(stats.totalAmount || 0)}`;
    return [
        `【持仓视界 · 定投 108 挑战 (${date || new Date().toISOString().slice(0, 10)})】`,
        `「${alias}」已点亮第 ${stats.currentCycleBeads || 0} / 108 颗定投念珠（第 ${stats.currentCycle || 1} 圈）`,
        `累计坚持 ${stats.totalBeads || 0} 期 · ${amtPart} · ${stats.milestoneLabel || ''}`,
        '市场波动时，我仍在场 · https://113688.xyz/zh/#dca-108'
    ].join('\n');
}

function renderDca108CardCanvas(canvas, payload = {}, { theme = 'dark', hideAmounts = false } = {}) {
    if (!canvas) return;
    const ticket = getP2TicketApi();
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const stats = payload.stats || {};
    const litCount = p2SafeNum(stats.currentCycleBeads);
    const { W, p, fontSans, fontMono } = ticket.drawTicketShell(ctx, {
        theme,
        badgeChar: '投',
        title: '持仓视界 · 定投 108 挑战',
        subtitle: `${payload.date || ''} · 108 BEADS RITUAL`,
        pillText: `第 ${stats.currentCycle || 1} 圈`,
        serialDate: payload.date,
        serialTag: 'DCA108',
        stubFootnote: '定投记录仅保存在你的本机浏览器 · 市场波动时，我仍在场'
    });

    // 108 念珠大圆环主区域
    ticket.drawRoundedRect(ctx, 72, 174, W - 144, 724, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const cx = W / 2;
    const cy = 505;
    const coords = buildDca108BeadCoords(cx, cy, 264);
    for (const c of coords) {
        const lit = c.index <= litCount;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.isQuarter ? 9 : 6, 0, Math.PI * 2);
        if (lit) {
            ctx.fillStyle = c.isQuarter ? p.calm : p.accent;
            ctx.fill();
        } else {
            ctx.fillStyle = p.cardSoft;
            ctx.fill();
            ctx.strokeStyle = p.borderSoft;
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = p.muted;
    ctx.font = `600 25px ${fontSans}`;
    ctx.fillText(`第 ${stats.currentCycle || 1} 圈进度`, cx, cy - 56);

    ctx.fillStyle = p.accent;
    ctx.font = `800 92px ${fontMono}`;
    ctx.fillText(`${litCount}/108`, cx, cy + 36);

    ctx.fillStyle = p.text;
    ctx.font = `600 25px ${fontSans}`;
    ctx.fillText(stats.milestoneLabel || '拨完 108 颗，成定投一圈', cx, cy + 92);

    ctx.fillStyle = p.muted;
    ctx.font = `500 23px ${fontSans}`;
    ctx.fillText(`持灯人：${payload.alias || '静坐行者'}`, cx, 858);

    // 下方统计双卡
    ctx.textAlign = 'left';
    const colW = (W - 144 - 24) / 2;
    ticket.drawRoundedRect(ctx, 72, 926, colW, 232, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText('累计打卡定投期数', 106, 984);
    ctx.fillStyle = p.text;
    ctx.font = `800 56px ${fontMono}`;
    ctx.fillText(`${stats.totalBeads || 0} 期`, 106, 1064);
    ctx.fillStyle = p.calm;
    ctx.font = `600 21px ${fontSans}`;
    ctx.fillText(`已圆满 ${stats.completedCycles || 0} 圈 · 本月已投 ${stats.thisMonthCount || 0} 期`, 106, 1118);

    const rx = 72 + colW + 24;
    ticket.drawRoundedRect(ctx, rx, 926, colW, 232, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText('累计定投投入', rx + 34, 984);
    ctx.fillStyle = hideAmounts ? p.muted : p.accent;
    ctx.font = `800 44px ${fontMono}`;
    ctx.fillText(hideAmounts ? '金额已隐藏' : p2Money(stats.totalAmount || 0), rx + 34, 1064);
    ctx.fillStyle = p.muted;
    ctx.font = `500 21px ${fontSans}`;
    ctx.fillText('市场波动时，我仍在场', rx + 34, 1118);
}

const FundP2 = {
    MEDITATION_ALIASES,
    ZEN_AVATARS,
    DCA108_MOODS,
    createMeditationSessionId,
    loadZenProfile,
    saveZenProfile,
    rerollZenAlias,
    computeDrawdownRecoveryStats,
    formatDrawdownRecoveryLine,
    shouldHighlightCalmBanner,
    buildCalmThreeLines,
    normalizeDca108State,
    loadDca108State,
    saveDca108State,
    addDca108Checkin,
    backfillDca108Beads,
    removeDca108Record,
    computeDca108Stats,
    buildDca108BeadCoords,
    playWoodenBeadClick,
    playCalmChime,
    formatMeditationShareText,
    renderMeditationCardCanvas,
    formatDca108ShareText,
    renderDca108CardCanvas
};
if (typeof globalThis !== 'undefined') globalThis.FundP2 = FundP2;
