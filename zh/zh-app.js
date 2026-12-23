const STORAGE_KEY = 'fund_estimate_holdings_v1';
const OFFICIAL_REFRESH_INTERVAL = 5 * 60 * 1000;
const ESTIMATE_DELAY_THRESHOLD = 90 * 1000;
const SINA_DISPLAY_DELAY_THRESHOLD = 4 * 60 * 1000;
const DAYFUND_FUND_CODE = '008989';
const DAYFUND_ESTIMATE_DELAY_THRESHOLD = 5 * 60 * 1000;
const DAYFUND_FETCH_TIMEOUT = 4500;
const DAYFUND_CLIENT_CACHE_MS = 50 * 1000;
const DAYFUND_FAILURE_BASE_COOLDOWN_MS = 2 * 60 * 1000;
const DAYFUND_FAILURE_MAX_COOLDOWN_MS = 10 * 60 * 1000;
const dayfundCircuitState = new Map();
const MARKET_PROXY_FAILURE_COOLDOWN_MS = 60 * 1000;
const marketProxyCooldownUntil = new Map();
const SINA_PROXY_BASE = '/api/sina-fund';
const SINA_INTRADAY_API_BASE = 'https://stock.finance.sina.com.cn/fundInfo/api/openapi.php/FdFundService.getEstimateNetworthPic';
const REALTIME_API_BASES = [
    'https://fundcomapi.tiantianfunds.com/mm/newCore/FundValuationLast',
    'https://fundcomapi.eastmoney.com/mm/newCore/FundValuationLast'
];
const OFFICIAL_API_BASE = 'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNFInfo';
// 大盘指数：腾讯行情为主（同域代理），东方财富 ulist 为备用
const TX_QUOTE_PROXY_BASE = '/api/tx-quote';
const EASTMONEY_ULIST_BASES = [
    '/api/market/ulist', '/api/market-delay/ulist',
    'https://push2.eastmoney.com/api/qt/ulist.np/get',
    'https://push2delay.eastmoney.com/api/qt/ulist.np/get'
];
const INDEX_DEFINITIONS = [
    { secid: '1.000001', tx: 's_sh000001', name: '上证指数' },
    { secid: '0.399001', tx: 's_sz399001', name: '深证成指' },
    { secid: '0.399006', tx: 's_sz399006', name: '创业板指' },
    { secid: '1.000300', tx: 's_sh000300', name: '沪深300', benchmark: true }
];
const INDEX_CACHE_KEY = 'jijin_index_quotes_cache_v1';
const TX_INDEX_DAY_QUERY_BASE = 'https://web.ifzq.gtimg.cn/appstock/app/day/query';
const MARKET_TURNOVER_HIST_CACHE_KEY = 'jijin_market_turnover_hist_v1';
const MARKET_TURNOVER_RETRY_COOLDOWN_MS = 5 * 60 * 1000;
const PWA_VISIT_COUNT_KEY = 'jijin_pwa_visit_count_v1';
const PWA_DISMISSED_UNTIL_KEY = 'jijin_pwa_dismissed_until_v1';
const PWA_INSTALLED_KEY = 'jijin_pwa_installed_v1';
const PWA_DISMISS_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const SYNC_LAST_CODE_KEY = 'jijin_last_sync_code_v1';
const RETENTION_BOOKMARK_DISMISSED_KEY = 'jijin_bookmark_hint_dismissed_v1';
const RETENTION_BACKUP_DONE_KEY = 'jijin_backup_done_at_v1';
const RETENTION_BACKUP_DISMISSED_KEY = 'jijin_backup_hint_dismissed_v1';
const DEFAULT_ZH_DOC_TITLE = '基金实时估值与净值查询（免登录）- 重仓穿透与持仓对账 | 持仓视界';

// ===== P1-3 纯前端端到端加密（Web Crypto AES-128-GCM）与零依赖 QR SVG =====
function syncBytesToB64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function syncB64UrlToBytes(str) {
    const pad = '='.repeat((4 - (str.length % 4)) % 4);
    const bin = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

function syncBytesToHex(bytes) {
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function parseSyncCodeString(raw) {
    const txt = String(raw || '').trim();
    const m = txt.match(/HV1-([0-9a-f]{16})-([A-Za-z0-9_-]{20,32})/i);
    if (!m) return null;
    return { id: m[1].toLowerCase(), keyB64: m[2], code: `HV1-${m[1].toLowerCase()}-${m[2]}` };
}

async function computeSyncDeleteTokenHash(keyBytes) {
    const prefix = new TextEncoder().encode(':delete:v1');
    const buf = new Uint8Array(keyBytes.length + prefix.length);
    buf.set(keyBytes, 0);
    buf.set(prefix, keyBytes.length);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return syncBytesToHex(new Uint8Array(digest));
}

async function encryptSyncPayload(plainObj) {
    const idBytes = new Uint8Array(8);
    const keyBytes = new Uint8Array(16);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(idBytes);
    crypto.getRandomValues(keyBytes);
    crypto.getRandomValues(iv);
    const id = syncBytesToHex(idBytes);
    const keyB64 = syncBytesToB64Url(keyBytes);
    const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt']);
    const encoded = new TextEncoder().encode(JSON.stringify(plainObj));
    const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, encoded);
    const deleteTokenHash = await computeSyncDeleteTokenHash(keyBytes);
    return {
        code: `HV1-${id}-${keyB64}`,
        id,
        iv: syncBytesToB64Url(iv),
        ciphertext: syncBytesToB64Url(new Uint8Array(ctBuf)),
        deleteTokenHash
    };
}

async function decryptSyncPayload(keyB64, ivB64, ciphertextB64) {
    const keyBytes = syncB64UrlToBytes(keyB64);
    const iv = syncB64UrlToBytes(ivB64);
    const ct = syncB64UrlToBytes(ciphertextB64);
    const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, ct);
    return JSON.parse(new TextDecoder().decode(plainBuf));
}

// 极简标准 QR Code Version 5-L Byte-Mode 编码器（支持最长 106 字节 URL，零外部依赖，输出 SVG）
function renderQrCodeSvg(text, sizePx = 148) {
    const data = Array.from(new TextEncoder().encode(String(text || '')));
    if (data.length > 106) return '';
    // QR Version 5-L: 37x37, 108 data codewords, 26 EC codewords (1 block of 134 total)
    const V = 5, N = 37, DATA_CW = 108, EC_CW = 26;
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4); // Byte mode
    pushBits(data.length, 8);
    for (const b of data) pushBits(b, 8);
    pushBits(0, Math.min(4, DATA_CW * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
        let v = 0;
        for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
        codewords.push(v);
    }
    const pads = [0xec, 0x11];
    let pi = 0;
    while (codewords.length < DATA_CW) codewords.push(pads[pi++ % 2]);

    // GF(256) Reed-Solomon (poly 0x11d)
    const exp = new Uint8Array(512), log = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
    const gfMul = (a, b) => (a && b ? exp[log[a] + log[b]] : 0);
    let gen = [1];
    for (let i = 0; i < EC_CW; i++) {
        const next = new Array(gen.length + 1).fill(0);
        for (let j = 0; j < gen.length; j++) {
            next[j] ^= gen[j];
            next[j + 1] ^= gfMul(gen[j], exp[i]);
        }
        gen = next;
    }
    const rem = new Array(EC_CW).fill(0);
    for (const cw of codewords) {
        const factor = cw ^ rem.shift();
        rem.push(0);
        for (let i = 0; i < EC_CW; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
    const full = codewords.concat(rem);

    const mod = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
    const isFn = Array.from({ length: N }, () => new Uint8Array(N));
    const setFn = (r, c, v) => { if (r >= 0 && r < N && c >= 0 && c < N) { mod[r][c] = v ? 1 : 0; isFn[r][c] = 1; } };

    // Finder patterns + separators
    for (const [fr, fc] of [[0, 0], [0, N - 7], [N - 7, 0]]) {
        for (let r = -1; r <= 7; r++) {
            for (let c = -1; c <= 7; c++) {
                const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
                const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
                setFn(fr + r, fc + c, dark ? 1 : 0);
            }
        }
    }
    // Alignment pattern for V=5 at (30, 30)
    for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
            setFn(30 + r, 30 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1 ? 1 : 0);
        }
    }
    // Timing patterns
    for (let i = 8; i < N - 8; i++) { setFn(6, i, i % 2 === 0 ? 1 : 0); setFn(i, 6, i % 2 === 0 ? 1 : 0); }
    // Dark module + reserve format info
    setFn(4 * V + 9, 8, 1);
    for (let i = 0; i < 9; i++) { if (!isFn[8][i]) setFn(8, i, 0); if (!isFn[i][8]) setFn(i, 8, 0); }
    for (let i = N - 8; i < N; i++) { setFn(8, i, 0); setFn(i, 8, 0); }

    // Place data bits with mask 0 ((r + c) % 2 === 0)
    let bitIdx = 0;
    const totalBits = full.length * 8;
    for (let right = N - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const upward = (((right + 1) >> 1) & 1) === 1;
        for (let step = 0; step < N; step++) {
            const r = upward ? (N - 1 - step) : step;
            for (let dx = 0; dx < 2; dx++) {
                const c = right - dx;
                if (isFn[r][c]) continue;
                let b = 0;
                if (bitIdx < totalBits) {
                    b = (full[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
                    bitIdx++;
                }
                if (((r + c) & 1) === 0) b ^= 1;
                mod[r][c] = b;
            }
        }
    }
    // Format info for EC Level L (01) + Mask 0 (000) -> 15-bit BCH(15,5) ^ 0x5412 = 0x77c4
    const fmt = 0x77c4;
    for (let i = 0; i < 15; i++) {
        const bit = (fmt >> i) & 1;
        if (i < 6) mod[i][8] = bit;
        else if (i < 8) mod[i + 1][8] = bit;
        else mod[N - 15 + i][8] = bit;
        if (i < 8) mod[8][N - 1 - i] = bit;
        else if (i < 9) mod[8][15 - i] = bit;
        else mod[8][14 - i] = bit;
    }

    const q = 2;
    const vb = N + q * 2;
    let rects = '';
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (mod[r][c] === 1) rects += `<rect x="${c + q}" y="${r + q}" width="1" height="1"/>`;
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="#FFFFFF"/><g fill="#14532D">${rects}</g></svg>`;
}

function evaluatePwaPromptEligibility({ visitCount, trigger, nowMs, dismissedUntilMs, isInstalled, canPrompt }) {
    if (isInstalled || !canPrompt) return false;
    if (Number.isFinite(dismissedUntilMs) && nowMs < dismissedUntilMs) return false;
    if (trigger === 'holding_added') return true;
    return Number(visitCount) === 2;
}
const HISTORY_KEY = 'portfolio_history_v1';
const HISTORY_MAX_DAYS = 180;
const FETCH_TIMEOUT = 8000;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
let jsonpSequence = 0;
let serverTimeAnchor = null;
let serverTimeRequest = null;
let lastServerTimeAttemptAt = -Infinity;
let lastServerTimeAttemptWallAt = -Infinity;

function fundNow() {
    return serverTimeAnchor
        ? serverTimeAnchor.timestamp + Math.round(performance.now() - serverTimeAnchor.sampledAt)
        : Date.now();
}

function isServerTimeSynced() {
    return Boolean(serverTimeAnchor);
}

function needsServerTimeResync() {
    if (!serverTimeAnchor) return true;
    const wallElapsed = Date.now() - serverTimeAnchor.wallAtSample;
    const monoElapsed = performance.now() - serverTimeAnchor.sampledAt;
    return Math.abs(wallElapsed - monoElapsed) >= 5000;
}

function canAttemptServerTimeResync() {
    return (performance.now() - lastServerTimeAttemptAt) >= 5000
        || Math.abs(Date.now() - lastServerTimeAttemptWallAt) >= 5000;
}

function syncServerTime() {
    if (serverTimeRequest) return serverTimeRequest;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const startedAt = performance.now();
    lastServerTimeAttemptAt = startedAt;
    lastServerTimeAttemptWallAt = Date.now();
    serverTimeRequest = fetch('/api/server-time', { cache: 'no-store', signal: controller.signal })
        .then(async response => {
            if (!response.ok) return false;
            const body = (await response.text()).trim();
            if (!/^\d{10}(?:\.\d{1,3})?$/.test(body)) return false;
            const finishedAt = performance.now();
            // 用单调时钟推进服务器时间，同时记录采样时壁钟以检测休眠唤醒后的时钟停顿。
            serverTimeAnchor = {
                timestamp: Math.round(Number(body) * 1000),
                sampledAt: (startedAt + finishedAt) / 2,
                wallAtSample: Date.now()
            };
            return true;
        })
        .catch(() => false)
        .finally(() => {
            clearTimeout(timeout);
            serverTimeRequest = null;
        });
    return serverTimeRequest;
}

// ===== Data Layer =====
function loadHoldings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed.map(normalizeHoldingRecord);
        }
    } catch (e) { console.error('读取持仓数据失败:', e); }
    // 旧数据格式不兼容（holdAmount ≠ shares），直接清除，让用户重新录入
    if (localStorage.getItem('funds')) {
        localStorage.removeItem('funds');
    }
    return [];
}

function saveHoldings(holdings) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(holdings)); }
    catch (e) { console.error('保存持仓数据失败:', e); }
}

// ===== 组合历史快照（用于收益曲线 + 最大回撤）=====
function loadHistory() {
    try {
        const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
        if (Array.isArray(raw)) return raw.filter(p => p && p.date && Number.isFinite(p.value));
    } catch (e) { console.warn('读取历史快照失败:', e); }
    return [];
}
function saveHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(-HISTORY_MAX_DAYS))); }
    catch (e) { console.warn('保存历史快照失败:', e); }
}

// ===== 已清仓 / 已落袋收益账本 =====
function clearedPositionsStorageKey() {
    return typeof CLEARED_POSITIONS_KEY === 'string' ? CLEARED_POSITIONS_KEY : 'fund_cleared_positions_v1';
}
function roundMoney2(n) {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}
function normalizeClearedPositionRecord(raw, fallbackIdx = 0) {
    if (!raw || !/^\d{6}$/.test(String(raw.code || '').trim())) return null;
    const costAmount = Number(raw.costAmount);
    const realizedProfit = Number(raw.realizedProfit);
    if (!Number.isFinite(costAmount) || costAmount < 0 || !Number.isFinite(realizedProfit)) return null;
    const code = String(raw.code).trim();
    const rec = {
        id: String(raw.id || `clr-${fallbackIdx}-${code}`).slice(0, 80),
        code,
        name: String(raw.name || `基金${code}`).slice(0, 120),
        costAmount: roundMoney2(costAmount),
        realizedProfit: roundMoney2(realizedProfit),
        redeemAmount: Number.isFinite(Number(raw.redeemAmount))
            ? roundMoney2(raw.redeemAmount)
            : roundMoney2(costAmount + realizedProfit),
        clearedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.clearedDate || '')) ? String(raw.clearedDate) : '',
        clearedAt: typeof raw.clearedAt === 'string' ? raw.clearedAt.slice(0, 40) : '',
        group: typeof raw.group === 'string' ? raw.group.slice(0, 40) : ''
    };
    if (raw.snapshot && typeof raw.snapshot === 'object' && /^\d{6}$/.test(String(raw.snapshot.code || ''))) {
        rec.snapshot = { ...raw.snapshot, code: String(raw.snapshot.code) };
    }
    return rec;
}
function loadClearedPositions() {
    try {
        const raw = JSON.parse(localStorage.getItem(clearedPositionsStorageKey()) || '[]');
        if (Array.isArray(raw)) {
            return raw.map((item, idx) => normalizeClearedPositionRecord(item, idx)).filter(Boolean).slice(0, 200);
        }
    } catch (e) { console.warn('读取已清仓记录失败:', e); }
    return [];
}
function saveClearedPositions(list) {
    try { localStorage.setItem(clearedPositionsStorageKey(), JSON.stringify((Array.isArray(list) ? list : []).slice(0, 200))); }
    catch (e) { console.warn('保存已清仓记录失败:', e); }
}
function summarizeClearedPositions(list) {
    const items = Array.isArray(list) ? list.filter(Boolean) : [];
    let totalRealizedProfit = 0;
    let totalClearedCost = 0;
    for (const item of items) {
        totalRealizedProfit += safeNum(item.realizedProfit);
        totalClearedCost += safeNum(item.costAmount);
    }
    return {
        count: items.length,
        totalRealizedProfit: roundMoney2(totalRealizedProfit),
        totalClearedCost: roundMoney2(totalClearedCost)
    };
}
function createClearedPositionRecord(holding, metric, realizedProfitInput, now = fundNow()) {
    const { costAmount } = normalizeHoldingNumbers(holding || {});
    const cleanCost = roundMoney2(costAmount);
    const realizedProfit = roundMoney2(realizedProfitInput);
    const code = String(holding?.code || '').trim();
    const name = String((metric && metric.name) || holding?.name || `基金${code}`).slice(0, 120);
    return {
        id: `clr-${now}-${code}-${Math.random().toString(36).slice(2, 6)}`,
        code,
        name,
        costAmount: cleanCost,
        realizedProfit,
        redeemAmount: roundMoney2(cleanCost + realizedProfit),
        clearedDate: formatDate(now),
        clearedAt: new Date(now).toISOString(),
        group: holding?.group || '',
        snapshot: { ...holding }
    };
}
// 每日一份快照：同日覆盖，跨日追加
function upsertHistorySnapshot(list, snapshot) {
    const next = Array.isArray(list) ? list.slice() : [];
    const idx = next.findIndex(p => p.date === snapshot.date);
    if (idx >= 0) next[idx] = snapshot;
    else next.push(snapshot);
    next.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    return next.slice(-HISTORY_MAX_DAYS);
}
// 将累计收益率折算为净值序列，计算峰值到谷值的标准回撤比例
function computeMaxDrawdown(points) {
    if (!points || points.length < 2) return 0;
    let peak = 0, maxDD = 0;
    for (const p of points) {
        const wealth = 1 + safeNum(p.cumReturn) / 100;
        if (!(wealth > 0)) continue;
        if (wealth > peak) peak = wealth;
        const dd = peak > 0 ? ((peak - wealth) / peak) * 100 : 0;
        if (dd > maxDD) maxDD = dd;
    }
    return maxDD;
}

// ===== API Layer =====
function waitForPageLoad(maxWaitMs = 1200) {
    if (typeof document === 'undefined' || typeof window === 'undefined'
        || !window.addEventListener
        || (document.readyState !== 'loading' && document.readyState !== 'interactive')) {
        return Promise.resolve();
    }
    return new Promise(resolve => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve();
        };
        const timer = setTimeout(finish, maxWaitMs);
        window.addEventListener('load', finish, { once: true });
    });
}

function fetchJsonp(url, params, errorLabel, timeoutMs = FETCH_TIMEOUT, callbackParam = 'cb') {
    return waitForPageLoad().then(() => new Promise((resolve, reject) => {
        const callbackName = `__eastmoney_jsonp_${Date.now()}_${jsonpSequence++}`;
        const script = document.createElement('script');
        script.async = true;
        let settled = false;
        const timeout = setTimeout(() => finish(new Error(`${errorLabel}请求超时`)), timeoutMs);

        function finish(error, data) {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            script.remove();
            if (error) {
                window[callbackName] = () => {};
                setTimeout(() => { try { delete window[callbackName]; } catch {} }, 30000);
                reject(error);
            } else {
                delete window[callbackName];
                resolve(data);
            }
        }

        window[callbackName] = data => finish(null, data);
        params.set(callbackParam, callbackName);
        script.src = url + '?' + params;
        script.onerror = () => finish(new Error(`${errorLabel}网络请求失败`));
        document.head.appendChild(script);
    }));
}

async function fetchEastmoneyList(params, apiBases) {
    let lastError;
    for (let i = 0; i < apiBases.length; i++) {
        try {
            if (apiBases[i].startsWith('/')) {
                const now = fundNow();
                if ((marketProxyCooldownUntil.get(apiBases[i]) || 0) > now) {
                    continue;
                }
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), i === 0 ? 3000 : FETCH_TIMEOUT);
                try {
                    const response = await fetch(apiBases[i] + '?' + new URLSearchParams(params), {
                        cache: 'no-store', signal: controller.signal
                    });
                    const upstreamFlag = response.headers && typeof response.headers.get === 'function'
                        ? response.headers.get('x-market-upstream')
                        : '';
                    if (response.status === 204 || upstreamFlag === 'error') {
                        marketProxyCooldownUntil.set(apiBases[i], fundNow() + MARKET_PROXY_FAILURE_COOLDOWN_MS);
                        throw new Error('东方财富行情代理上游暂不可用');
                    }
                    if (!response.ok) {
                        if (response.status >= 500 || response.status === 429) {
                            marketProxyCooldownUntil.set(apiBases[i], fundNow() + MARKET_PROXY_FAILURE_COOLDOWN_MS);
                        }
                        throw new Error(`东方财富行情接口返回 ${response.status}`);
                    }
                    const payload = await response.json();
                    if (!Array.isArray(payload?.data?.diff)) throw new Error('东方财富行情接口数据格式异常');
                    const cacheState = (response.headers && typeof response.headers.get === 'function'
                        ? (response.headers.get('x-market-cache-state') || response.headers.get('x-market-cache') || '')
                        : '').toUpperCase();
                    const cachedAtHeader = response.headers && typeof response.headers.get === 'function'
                        ? (response.headers.get('x-market-cached-at') || '')
                        : '';
                    if (cacheState === 'STALE' || payload?._cache?.stale) {
                        payload._cacheMeta = {
                            stale: true,
                            cachedAt: payload?._cache?.cachedAt || cachedAtHeader || '',
                            displayTime: payload?._cache?.displayTime || (cachedAtHeader.length >= 16 ? cachedAtHeader.slice(11, 16) : '')
                        };
                    }
                    marketProxyCooldownUntil.delete(apiBases[i]);
                    return payload;
                } finally {
                    clearTimeout(timeout);
                }
            }
            return await fetchJsonp(
                apiBases[i], new URLSearchParams(params),
                '东方财富行情', i === 0 ? 3000 : FETCH_TIMEOUT
            );
        } catch (err) {
            lastError = err;
        }
    }
    throw lastError || new Error('东方财富行情请求失败');
}

let backgroundCalibrationRunning = false;
function scheduleBackgroundCalibrations(tasks, today = formatDate()) {
    if (backgroundCalibrationRunning || !Array.isArray(tasks) || !tasks.length) return;
    backgroundCalibrationRunning = true;
    (async () => {
        try {
            const queue = tasks.slice(0, 24);
            const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
                while (queue.length) {
                    const item = queue.shift();
                    if (!item || !item.code || !item.profile) continue;
                    await ensureFundCalibration(item.code, item.profile, today).catch(() => null);
                }
            });
            await Promise.allSettled(workers);
        } finally {
            backgroundCalibrationRunning = false;
        }
    })();
}

function resolveSmartBaseNav(baseEst, today = formatDate()) {
    if (!baseEst) return 0;
    if (baseEst.source === 'official') {
        if (baseEst.valueDate === today) return safeNum(baseEst.dwjz) || safeNum(baseEst.gsz);
        return safeNum(baseEst.gsz) || safeNum(baseEst.dwjz);
    }
    return safeNum(baseEst.dwjz) || safeNum(baseEst.gsz);
}

async function fetchBatchRealtimeEstimates(codes) {
    const uniqueCodes = [...new Set((Array.isArray(codes) ? codes : []).filter(code => /^\d{6}$/.test(code)))];
    if (!uniqueCodes.length) return {};
    const chunks = [];
    for (let i = 0; i < uniqueCodes.length; i += 25) {
        chunks.push(uniqueCodes.slice(i, i + 25));
    }
    const results = {};
    for (const chunk of chunks) {
        const params = new URLSearchParams({
            FCODES: chunk.join(','), FIELDS: 'FCODE,SHORTNAME,GSZZL,GZTIME,GSZ,NAV,PDATE'
        });
        let lastError;
        let chunkData = null;
        for (let i = 0; i < REALTIME_API_BASES.length; i++) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), i === 0 ? 3000 : FETCH_TIMEOUT);
            try {
                const requestStartedAt = fundNow();
                const response = await fetch(REALTIME_API_BASES[i] + '?' + params, {
                    cache: 'no-store', signal: controller.signal
                });
                if (!response.ok) throw new Error(`天天基金估值接口返回 ${response.status}`);
                const payload = await response.json();
                if (!payload || payload.success !== true || !Array.isArray(payload.data)) {
                    throw new Error('天天基金估值接口数据异常');
                }
                const now = fundNow();
                chunkData = {};
                payload.data.forEach(raw => {
                    if (!raw || !raw.FCODE) return;
                    const estimate = normalizeFundData(raw);
                    if (estimate) chunkData[raw.FCODE] = { ...estimate, requestStartedAt, receivedAt: now };
                });
                break;
            } catch (err) {
                lastError = err && err.name === 'AbortError' ? new Error('天天基金估值请求超时') : err;
            } finally {
                clearTimeout(timeout);
            }
        }
        if (chunkData === null) throw lastError;
        Object.assign(results, chunkData);
    }
    return results;
}

async function fetchRealtimeEstimate(code) {
    if (!/^\d{6}$/.test(code)) return null;
    const map = await fetchBatchRealtimeEstimates([code]);
    return map[code] || null;
}

function getDayfundCircuitEntry(code) {
    let entry = dayfundCircuitState.get(code);
    if (!entry) {
        entry = { failCount: 0, cooldownUntil: 0, cachedAt: 0, cachedEstimate: null, inFlight: null };
        dayfundCircuitState.set(code, entry);
    }
    return entry;
}

function recordDayfundFailure(entry, now) {
    entry.failCount = Math.min(entry.failCount + 1, 6);
    const backoff = Math.min(
        DAYFUND_FAILURE_MAX_COOLDOWN_MS,
        DAYFUND_FAILURE_BASE_COOLDOWN_MS * (2 ** (entry.failCount - 1))
    );
    entry.cooldownUntil = now + backoff;
}

async function fetchDayfundEstimate(code = DAYFUND_FUND_CODE) {
    if (!/^\d{6}$/.test(code)) return null;
    const requestStartedAt = fundNow();
    const entry = getDayfundCircuitEntry(code);
    if (entry.cooldownUntil > requestStartedAt) return null;
    if (entry.cachedEstimate && (requestStartedAt - entry.cachedAt) < DAYFUND_CLIENT_CACHE_MS) {
        return { ...entry.cachedEstimate };
    }
    if (entry.inFlight) return entry.inFlight;
    const minute = Math.floor(requestStartedAt / 60000);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DAYFUND_FETCH_TIMEOUT);
    const task = (async () => {
        try {
            const response = await fetch(`/api/fund-valuation/${code}?minute=${minute}`, {
                cache: 'no-store', signal: controller.signal
            });
            const upstreamFlag = response.headers && typeof response.headers.get === 'function'
                ? response.headers.get('x-dayfund-upstream')
                : '';
            if (response.status === 204 || upstreamFlag === 'error') {
                recordDayfundFailure(entry, fundNow());
                return null;
            }
            if (!response.ok) {
                const err = new Error(`基金速查估值接口返回 ${response.status}`);
                err.shouldTripCircuit = response.status >= 500 || response.status === 403 || response.status === 429;
                throw err;
            }
            const [navDate, nav, , , , percent, , estimatedNAV, , date, time] = (await response.text()).trim().split('|');
            if (!/^\d{4}-\d{2}-\d{2}$/.test(navDate) || navDate >= date
                || !/^[+-]?\d+(?:\.\d+)?%$/.test(percent)) {
                entry.failCount = 0;
                entry.cooldownUntil = 0;
                return null;
            }
            const estimate = normalizeFundData({
                FCODE: code, NAV: nav, GSZ: estimatedNAV,
                GSZZL: percent.slice(0, -1), GZTIME: `${date} ${time}`
            });
            if (!estimate || parseEstimateTimestamp(estimate.gztime) > fundNow()
                || Math.abs((estimate.gsz / estimate.dwjz - 1) * 100 - estimate.gszzl) > 0.03) {
                entry.failCount = 0;
                entry.cooldownUntil = 0;
                return null;
            }
            const receivedAt = fundNow();
            const result = { ...estimate, source: 'dayfund', requestStartedAt, receivedAt };
            entry.failCount = 0;
            entry.cooldownUntil = 0;
            entry.cachedAt = receivedAt;
            entry.cachedEstimate = result;
            return result;
        } catch (err) {
            if (err?.shouldTripCircuit !== false) {
                recordDayfundFailure(entry, fundNow());
            }
            throw err;
        } finally {
            clearTimeout(timeout);
            entry.inFlight = null;
        }
    })();
    entry.inFlight = task;
    return task;
}

async function fetchSmartFundEstimates(codes, { baseEstimates = {}, officialPromise = null, fetchMissingOfficial = true, marketOpen = false, triggerCalibration = true, onBatchProgress = null } = {}) {
    const uniqueCodes = [...new Set((Array.isArray(codes) ? codes : []).filter(code => /^\d{6}$/.test(code)))];
    if (!uniqueCodes.length) return {};
    const requestStartedAt = fundNow();
    const today = formatDate(requestStartedAt);

    const missingBaseCodes = uniqueCodes.filter(c => !(resolveSmartBaseNav(baseEstimates[c], today) > 0));
    const basePromise = missingBaseCodes.length
        ? (officialPromise
            ? Promise.resolve(officialPromise).catch(() => ({}))
            : (fetchMissingOfficial ? fetchOfficialEstimates(missingBaseCodes).catch(() => ({})) : Promise.resolve({})))
        : Promise.resolve({});

    let doneProfiles = 0;
    const totalProfiles = uniqueCodes.length;
    const profileResults = await Promise.allSettled(uniqueCodes.map(c => fetchFundStructuralProfile(c).finally(() => {
        doneProfiles++;
        if (typeof onBatchProgress === 'function' && (doneProfiles === totalProfiles || doneProfiles % 5 === 0)) {
            onBatchProgress(doneProfiles, totalProfiles);
        }
    })));

    const profiles = {};
    const txSymbols = new Set(['sh000300']);
    const calibrationQueue = [];
    const inlineStyleCalTasks = [];
    uniqueCodes.forEach((code, idx) => {
        const res = profileResults[idx];
        const profile = res && res.status === 'fulfilled' ? res.value : null;
        if (!profile) return;
        profiles[code] = profile;
        if (profile.disclosure?.etfSymbol) txSymbols.add(profile.disclosure.etfSymbol);
        if (profile.indexCode) {
            const idxTarget = resolveIndexQuoteTarget(profile.indexCode, profile.indexName);
            if (idxTarget?.txSymbol) txSymbols.add(idxTarget.txSymbol);
        }
        (profile.disclosure?.rows || []).forEach(r => {
            if (r.txSymbol || r.symbol) txSymbols.add(r.txSymbol || r.symbol);
        });
        const isStyle = needsStyleModel(profile);
        if (isStyle) {
            STYLE_FACTOR_ETFS.forEach(def => txSymbols.add(def.symbol));
        }
        if (triggerCalibration && !getCachedFundCalibration(code, requestStartedAt)) {
            if (isStyle) inlineStyleCalTasks.push(ensureFundCalibration(code, profile, today).catch(() => null));
            else calibrationQueue.push({ code, profile });
        }
    });

    if (!Object.keys(profiles).length) return {};
    const styleCalPromise = inlineStyleCalTasks.length
        ? Promise.race([
            Promise.allSettled(inlineStyleCalTasks),
            new Promise(resolve => setTimeout(resolve, 2500))
        ])
        : Promise.resolve();
    const [quotes, officialFallback] = await Promise.all([
        fetchTencentSecurityQuotes([...txSymbols]).catch(() => ({})),
        basePromise,
        styleCalPromise
    ]);
    if (!Object.keys(quotes).length) return {};

    const now = fundNow();
    const bj = beijingDate(now);
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
    const isWeekday = bj.getUTCDay() !== 0 && bj.getUTCDay() !== 6;
    const sessionOpen = marketOpen === false ? { cn: false, hk: false } : {
        cn: isWeekday && ((hhmm >= 930 && hhmm <= 1130) || (hhmm >= 1300 && hhmm <= 1500)),
        hk: isWeekday && ((hhmm >= 930 && hhmm <= 1200) || (hhmm >= 1300 && hhmm <= 1600))
    };

    const results = {};
    uniqueCodes.forEach(code => {
        const profile = profiles[code];
        if (!profile) return;
        const baseObj = baseEstimates[code] || (officialFallback && officialFallback[code]) || null;
        const baseNav = resolveSmartBaseNav(baseObj, today);
        if (!(baseNav > 0)) return;
        const est = computeSmartFundEstimate(code, {
            profile,
            quotes,
            calibration: getCachedFundCalibration(code, now),
            baseNav,
            name: baseObj?.name || profile.fundName || '',
            today,
            now,
            marketOpen: sessionOpen
        });
        if (est) results[code] = { ...est, requestStartedAt };
    });

    if (triggerCalibration && calibrationQueue.length) {
        scheduleBackgroundCalibrations(calibrationQueue, today);
    }
    return results;
}

async function fetchSinaIntradayEstimate(code) {
    if (!/^\d{6}$/.test(code)) return null;
    const requestStartedAt = fundNow();
    const payload = await fetchJsonp(SINA_INTRADAY_API_BASE,
        new URLSearchParams({ symbol: code }), '新浪分时估值', FETCH_TIMEOUT, 'callback');
    const estimate = normalizeSinaIntradayData(payload, code);
    return estimate ? { ...estimate, requestStartedAt, receivedAt: fundNow() } : null;
}

async function fetchSinaEstimates(codes) {
    const uniqueCodes = [...new Set(codes.filter(code => /^\d{6}$/.test(code)))];
    if (uniqueCodes.length === 0) return {};

    const chunks = [];
    for (let i = 0; i < uniqueCodes.length; i += 30) {
        chunks.push(uniqueCodes.slice(i, i + 30));
    }

    const fetchChunk = async (chunkCodes) => {
        const requestStartedAt = fundNow();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
        const symbols = chunkCodes.map(code => 'fu_' + code).join(',');
        try {
            const response = await fetch(`${SINA_PROXY_BASE}/${symbols}`, {
                cache: 'no-store', signal: controller.signal
            });
            if (!response.ok) throw new Error(`新浪估值接口返回 ${response.status}`);

            const bytes = await response.arrayBuffer();
            const text = new TextDecoder('gb18030').decode(bytes);
            const today = formatDate();
            const estimates = {};
            const linePattern = /var\s+hq_str_fu_(\d{6})="([^"]*)";/g;
            let match;

            while ((match = linePattern.exec(text)) !== null) {
                const fields = match[2].split(',');
                const code = match[1];
                const estimateDate = fields[7] || '';
                if (estimateDate !== today) continue;
                const changePercent = nullableNum(fields[6]);
                if (changePercent === null) continue;

                const data = {
                    code, name: fields[0] || '',
                    dwjz: safeNum(fields[3]), gsz: safeNum(fields[2]),
                    gszzl: changePercent,
                    gztime: `${estimateDate} ${fields[1] || ''}`.trim(),
                    valueDate: estimateDate,
                    source: 'sina', fetchedAt: fundNow(), requestStartedAt
                };
                if (data.gsz > 0 && data.dwjz > 0) estimates[code] = data;
            }
            return estimates;
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('新浪估值请求超时');
            throw err;
        } finally {
            clearTimeout(timeout);
        }
    };

    const settled = await Promise.allSettled(chunks.map(fetchChunk));
    const merged = {};
    let hasSuccess = false;
    let firstErr = null;
    for (const res of settled) {
        if (res.status === 'fulfilled') {
            hasSuccess = true;
            Object.assign(merged, res.value);
        } else if (!firstErr) {
            firstErr = res.reason;
        }
    }
    if (!hasSuccess && firstErr) throw firstErr;
    return merged;
}

async function fetchOfficialEstimates(codes) {
    const uniqueCodes = [...new Set(codes.filter(code => /^\d{6}$/.test(code)))];
    if (uniqueCodes.length === 0) return {};

    const chunks = [];
    for (let i = 0; i < uniqueCodes.length; i += 30) {
        chunks.push(uniqueCodes.slice(i, i + 30));
    }

    const fetchChunk = async (chunkCodes) => {
        const requestStartedAt = fundNow();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
        const params = new URLSearchParams({
            pageIndex: '1', pageSize: String(chunkCodes.length),
            plat: 'Android', appType: 'ttjj', product: 'EFund',
            Version: '1', deviceid: 'web', Fcodes: chunkCodes.join(',')
        });

        try {
            const response = await fetch(OFFICIAL_API_BASE + '?' + params, {
                cache: 'no-store', signal: controller.signal
            });
            if (!response.ok) throw new Error(`官方净值接口返回 ${response.status}`);

            const payload = await response.json();
            if (!payload || !Array.isArray(payload.Datas)) throw new Error('官方净值接口数据格式异常');

            return payload.Datas.reduce((result, raw) => {
                const data = normalizeOfficialFundData(raw);
                if (data && data.code) result[data.code] = { ...data, requestStartedAt, receivedAt: fundNow() };
                return result;
            }, {});
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('官方净值请求超时');
            throw err;
        } finally {
            clearTimeout(timeout);
        }
    };

    const settled = await Promise.allSettled(chunks.map(fetchChunk));
    const merged = {};
    let hasSuccess = false;
    let firstErr = null;
    for (const res of settled) {
        if (res.status === 'fulfilled') {
            hasSuccess = true;
            Object.assign(merged, res.value);
        } else if (!firstErr) {
            firstErr = res.reason;
        }
    }
    if (!hasSuccess && firstErr) throw firstErr;
    return merged;
}

async function fetchCatalogSnapshot(url) {
    if (!url || typeof fetch !== 'function') return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(url, { cache: 'default', signal: controller.signal });
        if (!response.ok) return null;
        const payload = await response.json();
        return payload && payload.funds ? payload : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

async function fetchFundEstimate(code, onData = () => {}) {
    const today = formatDate();
    const officialTask = fetchOfficialEstimates([code]);
    const [realtimeResult, officialResult, intradayResult, smartResult] = await Promise.allSettled([
        fetchSinaEstimates([code]),
        officialTask,
        fetchSinaIntradayEstimate(code),
        fetchSmartFundEstimates([code], { officialPromise: officialTask, marketOpen: true, triggerCalibration: true })
    ]);
    const realtime = realtimeResult.status === 'fulfilled' ? realtimeResult.value[code] : null;
    const official = officialResult.status === 'fulfilled' ? officialResult.value[code] : null;
    const intraday = intradayResult.status === 'fulfilled' ? intradayResult.value : null;
    const smart = smartResult.status === 'fulfilled' ? smartResult.value[code] : null;
    [realtime, intraday, smart, official].filter(Boolean).forEach(onData);

    const now = fundNow();
    const sinaTs = realtime ? parseEstimateTimestamp(realtime.gztime || realtime.estTime) : null;
    const sinaDelayed = !realtime || realtime.valueDate !== today || (sinaTs && now - sinaTs >= ESTIMATE_DELAY_THRESHOLD);
    let emRealtime = null;
    if ((!smart && sinaDelayed) || (smart && smart.driftSuspected)) {
        emRealtime = await fetchRealtimeEstimate(code).catch(() => null);
        if (emRealtime) onData(emRealtime);
    }
    let selected = reconcileFundEstimateCandidates([official, smart, emRealtime, intraday, realtime], today, now);
    if (selected?.valueDate !== today && !smart && !emRealtime && sinaDelayed) {
        const fallback = await fetchDayfundEstimate(code).catch(() => null);
        if (fallback) {
            onData(fallback);
            selected = reconcileFundEstimateCandidates([official, fallback, intraday, realtime], today, now);
        }
    }

    if (selected) return { ...selected, name: selected.name || (realtime && realtime.name) || (official && official.name) || (smart && smart.name) || '' };
    if (realtimeResult.status === 'rejected') console.warn(`基金 ${code} 新浪估值获取失败:`, realtimeResult.reason);
    if (officialResult.status === 'rejected') console.warn(`基金 ${code} 官方净值获取失败:`, officialResult.reason);
    throw new Error(`基金 ${code} 暂无净值数据`);
}

// 腾讯简版行情：v_s_sh000001="1~上证指数~000001~3842.19~11.74~0.31~414560247~67939899~...";
function parseTencentIndexQuotes(text) {
    const quotes = {};
    const pattern = /v_(s_(?:sh|sz)\d{6})="([^"]*)";/g;
    let match;
    while ((match = pattern.exec(text)) !== null) {
        const fields = match[2].split('~');
        const price = nullableNum(fields[3]);
        const changePercent = nullableNum(fields[5]);
        if (price === null || price <= 0 || changePercent === null) continue;
        const rawWan = nullableNum(fields[7]);
        const turnoverYuan = (rawWan !== null && rawWan > 0) ? rawWan * 10000 : null;
        quotes[match[1]] = { price, changePercent, turnoverYuan };
    }
    return INDEX_DEFINITIONS.map(def => quotes[def.tx]
        ? { ...def, ...quotes[def.tx], hasData: true }
        : { ...def, price: 0, changePercent: 0, turnoverYuan: null, hasData: false });
}

async function fetchTencentIndexQuotes() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
        const symbols = INDEX_DEFINITIONS.map(def => def.tx).join(',');
        const response = await fetch(`${TX_QUOTE_PROXY_BASE}/${symbols}`, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`腾讯行情接口返回 ${response.status}`);
        const quotes = parseTencentIndexQuotes(new TextDecoder('gb18030').decode(await response.arrayBuffer()));
        if (!quotes.some(quote => quote.hasData)) throw new Error('腾讯行情暂无指数数据');
        return quotes;
    } finally {
        clearTimeout(timeout);
    }
}

async function fetchEastmoneyIndexQuotes() {
    const params = new URLSearchParams({
        fltt: '2', invt: '2',
        secids: INDEX_DEFINITIONS.map(item => item.secid).join(','),
        fields: 'f12,f13,f14,f2,f3,f6'
    });
    const payload = await fetchEastmoneyList(params, EASTMONEY_ULIST_BASES);
    const rows = payload && payload.data && payload.data.diff;
    if (!Array.isArray(rows)) throw new Error('大盘指数接口数据格式异常');
    const rowMap = Object.fromEntries(rows.map(row => [`${row.f13}.${row.f12}`, row]));
    const quotes = INDEX_DEFINITIONS.map(def => {
        const row = rowMap[def.secid];
        if (!row) return { ...def, price: 0, changePercent: 0, turnoverYuan: null, hasData: false };
        const rawAmt = nullableNum(row.f6);
        const turnoverYuan = (rawAmt !== null && rawAmt > 0) ? rawAmt : null;
        return {
            ...def,
            name: row.f14 || def.name,
            price: safeNum(row.f2),
            changePercent: safeNum(row.f3),
            turnoverYuan,
            hasData: true
        };
    });
    if (payload._cacheMeta?.stale) {
        quotes._stale = true;
        quotes._cachedAt = payload._cacheMeta.cachedAt || '';
        quotes._displayTime = payload._cacheMeta.displayTime || '';
    }
    return quotes;
}

function saveIndexQuotesCache(quotes, nowMs = fundNow()) {
    try {
        if (!Array.isArray(quotes) || !quotes.some(q => q && q.hasData)) return;
        const clean = quotes.map(q => ({
            secid: q.secid, tx: q.tx, name: q.name, benchmark: Boolean(q.benchmark),
            price: q.price, changePercent: q.changePercent,
            turnoverYuan: (Number.isFinite(q.turnoverYuan) && q.turnoverYuan > 0) ? q.turnoverYuan : null,
            hasData: Boolean(q.hasData)
        }));
        localStorage.setItem(INDEX_CACHE_KEY, JSON.stringify({ quotes: clean, cachedAtMs: nowMs }));
    } catch {}
}

function loadIndexQuotesCache() {
    try {
        const raw = localStorage.getItem(INDEX_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.quotes) || !parsed.quotes.some(q => q && q.hasData)) return null;
        const arr = parsed.quotes.slice();
        arr._stale = true;
        arr._cachedAtMs = Number(parsed.cachedAtMs || 0);
        return arr;
    } catch { return null; }
}

async function fetchIndexQuotes() {
    try {
        const live = await fetchTencentIndexQuotes();
        saveIndexQuotesCache(live);
        return live;
    } catch (err) {
        console.warn('腾讯指数获取失败，改用东方财富:', err);
        try {
            const em = await fetchEastmoneyIndexQuotes();
            if (!em._stale) saveIndexQuotesCache(em);
            return em;
        } catch (emErr) {
            const cached = loadIndexQuotesCache();
            if (cached) return cached;
            throw emErr;
        }
    }
}

// 热门基金估值榜：当日估值与最新官方净值取较新者，按涨跌幅从高到低排序
function buildHotFundBoard(catalog, sinaEstimates, officialEstimates, today = formatDate()) {
    return catalog.map(item => {
        const selected = selectPreferredFundEstimate(
            sinaEstimates[item.code] || null, officialEstimates[item.code] || null, today
        );
        if (!selected || !Number.isFinite(selected.gszzl)) return { ...item, hasData: false };
        const isOfficial = selected.source === 'official';
        return {
            ...item,
            percent: selected.gszzl,
            isOfficial,
            sourceLabel: isOfficial ? '官方净值' : (selected.modelLabel || fundObservationSource(selected.source)),
            confidence: selected.confidence || '',
            driftSuspected: Boolean(selected.driftSuspected),
            time: isOfficial ? String(selected.valueDate || '').slice(5) : String(selected.gztime || '').slice(11, 16),
            hasData: true
        };
    }).sort((a, b) => (b.hasData - a.hasData) || (a.hasData ? b.percent - a.percent : 0));
}

async function fetchHotFundBoard(catalog, onProgress = null) {
    const codes = catalog.map(item => item.code);
    const today = formatDate();

    const [sinaRes, officialRes] = await Promise.allSettled([
        fetchSinaEstimates(codes),
        fetchOfficialEstimates(codes)
    ]);
    const officialMap = officialRes.status === 'fulfilled' ? officialRes.value : {};
    const sinaMap = sinaRes.status === 'fulfilled' ? sinaRes.value : {};

    const phase1Selected = {};
    codes.forEach(code => {
        const sel = selectPreferredFundEstimate(sinaMap[code] || null, officialMap[code] || null, today);
        if (sel) phase1Selected[code] = sel;
    });
    const phase1Board = buildHotFundBoard(catalog, sinaMap, officialMap, today);
    if (typeof onProgress === 'function' && phase1Board.some(row => row.hasData)) {
        onProgress({ board: phase1Board, estimates: phase1Selected, phase: 1 });
    }

    const [smartRes, emRes] = await Promise.allSettled([
        fetchSmartFundEstimates(codes, {
            baseEstimates: officialMap,
            marketOpen: true,
            triggerCalibration: false,
            onBatchProgress: (done, total) => {
                if (typeof onProgress === 'function') {
                    onProgress({ phase: 'progress', done, total });
                }
            }
        }).catch(() => ({})),
        Promise.race([
            fetchBatchRealtimeEstimates(codes).catch(() => ({})),
            new Promise(resolve => setTimeout(() => resolve({}), 2500))
        ])
    ]);
    const smartMap = smartRes.status === 'fulfilled' ? smartRes.value : {};
    const emMap = emRes.status === 'fulfilled' ? emRes.value : {};

    if (sinaRes.status === 'rejected' && officialRes.status === 'rejected' && !Object.keys(emMap).length && !Object.keys(smartMap).length) {
        throw sinaRes.reason;
    }

    const now = fundNow();
    const mergedIntraday = {};
    const finalSelected = {};
    codes.forEach(code => {
        const chosen = reconcileFundEstimateCandidates([smartMap[code], emMap[code], sinaMap[code]], today, now);
        if (chosen && chosen.source !== 'official') mergedIntraday[code] = chosen;
        const preferred = selectPreferredFundEstimate(mergedIntraday[code] || null, officialMap[code] || null, today);
        if (preferred) finalSelected[code] = preferred;
    });
    const finalBoard = buildHotFundBoard(catalog, mergedIntraday, officialMap, today);
    if (typeof onProgress === 'function') {
        onProgress({ board: finalBoard, estimates: finalSelected, phase: 2 });
    }
    return finalBoard;
}

function normalizeSinaIntradayData(payload, code) {
    const result = payload && payload.result;
    const data = result && result.data;
    if (!result || !result.status || result.status.code !== 0 || !data || !Array.isArray(data.networth)) return null;
    const closeTime = ((data.time_range && data.time_range[1] && data.time_range[1][1]) || '15:00') + ':00';
    let latest = null;
    for (const row of data.networth) {
        if (!row || row.symbol !== code || row.min_time > closeTime) continue;
        const estimate = normalizeFundData({
            FCODE: code, NAV: data.worth, GSZ: row.pre_nav, GSZZL: row.nav_pct,
            GZTIME: `${row.pre_date || ''} ${row.min_time || ''}`
        });
        if (estimate && (!latest || parseEstimateTimestamp(estimate.gztime) > parseEstimateTimestamp(latest.gztime))) {
            latest = { ...estimate, source: 'sina-intraday' };
        }
    }
    return latest;
}

function normalizeFundData(raw) {
    const valueDate = typeof raw.GZTIME === 'string' ? raw.GZTIME.slice(0, 10) : '';
    const gsz = safeNum(raw.GSZ), dwjz = safeNum(raw.NAV);
    // 空估值表示该基金暂不提供盘中数据，不能当作零涨跌幅。
    if (gsz <= 0 || dwjz <= 0 || raw.GSZZL == null || String(raw.GSZZL).trim() === ''
        || !Number.isFinite(Number(raw.GSZZL)) || !parseEstimateTimestamp(raw.GZTIME)
        || valueDate !== formatDate()) return null;
    return {
        code: raw.FCODE || '', name: raw.SHORTNAME || '',
        dwjz, gsz,
        gszzl: Number(raw.GSZZL), gztime: raw.GZTIME,
        valueDate,
        source: 'realtime', fetchedAt: fundNow()
    };
}

function normalizeOfficialFundData(raw) {
    if (!raw || !/^\d{6}$/.test(String(raw.FCODE || '')) || !raw.PDATE) return null;
    const nav = safeNum(raw.NAV);
    if (nav <= 0) return null;
    const changePercent = nullableNum(raw.NAVCHGRT);
    const previousNAV = nav > 0 && changePercent !== null && changePercent > -100
        ? nav / (1 + changePercent / 100) : nav;

    return {
        code: raw.FCODE || '', name: raw.SHORTNAME || '',
        dwjz: previousNAV, gsz: nav, gszzl: changePercent,
        gztime: raw.PDATE ? raw.PDATE + ' 官方净值' : '',
        valueDate: raw.PDATE || '',
        source: 'official', fetchedAt: fundNow()
    };
}

function selectPreferredFundEstimate(candidateA, candidateB, today = formatDate()) {
    if (!candidateA) return candidateB || null;
    if (!candidateB) return candidateA || null;

    // 当日官方净值具有最高优先级
    const aIsTodayOfficial = candidateA.source === 'official' && candidateA.valueDate === today;
    const bIsTodayOfficial = candidateB.source === 'official' && candidateB.valueDate === today;
    if (aIsTodayOfficial && !bIsTodayOfficial) return candidateA;
    if (bIsTodayOfficial && !aIsTodayOfficial) return candidateB;
    if (aIsTodayOfficial && bIsTodayOfficial) {
        return safeNum(candidateB.fetchedAt) > safeNum(candidateA.fetchedAt) ? candidateB : candidateA;
    }

    // 盘中估值：如果是今天的估值，比较时间戳，较新的优先
    const aIsToday = candidateA.valueDate === today;
    const bIsToday = candidateB.valueDate === today;
    if (aIsToday && !bIsToday) return candidateA;
    if (!aIsToday && bIsToday) return candidateB;

    if (aIsToday && bIsToday) {
        const timeA = parseEstimateTimestamp(candidateA.gztime || candidateA.estTime);
        const timeB = parseEstimateTimestamp(candidateB.gztime || candidateB.estTime);
        if (timeA && timeB) {
            return timeB !== timeA ? (timeB > timeA ? candidateB : candidateA)
                : (safeNum(candidateB.fetchedAt) >= safeNum(candidateA.fetchedAt) ? candidateB : candidateA);
        }
        if (timeA && !timeB) return candidateA;
        if (!timeA && timeB) return candidateB;
        return safeNum(candidateB.fetchedAt) > safeNum(candidateA.fetchedAt) ? candidateB : candidateA;
    }

    if (candidateA.source === 'official' && candidateB.source !== 'official') return candidateA;
    if (candidateB.source === 'official' && candidateA.source !== 'official') return candidateB;
    if (candidateA.valueDate !== candidateB.valueDate) {
        return candidateB.valueDate > candidateA.valueDate ? candidateB : candidateA;
    }
    return safeNum(candidateB.fetchedAt) >= safeNum(candidateA.fetchedAt) ? candidateB : candidateA;
}

// ===== Calculation Engine =====
function normalizeHoldingNumbers(holding) {
    let shares = safeNum(holding.shares);
    let costPrice = safeNum(holding.costPrice);
    let costAmount = holding.costAmount != null ? safeNum(holding.costAmount) : 0;

    if (costAmount <= 0 && shares > 0 && costPrice > 0) {
        costAmount = shares * costPrice;
    }
    if (shares <= 0 && costAmount > 0 && costPrice > 0) {
        shares = costAmount / costPrice;
    }

    if (shares > 0 && costPrice > 0 && costAmount > 0) {
        const costByShares = shares * costPrice;
        const mismatchRatio = Math.abs(costByShares - costAmount) / Math.max(costAmount, 1);
        const sharesLooksLikeAmount = Math.abs(shares - costAmount) / Math.max(costAmount, 1) <= 0.02;

        if (mismatchRatio > 0.05 && sharesLooksLikeAmount) {
            shares = costAmount / costPrice;
        }
        costPrice = costAmount / shares;
    }

    return { shares, costPrice, costAmount };
}

function normalizeHoldingRecord(holding) {
    const normalized = { ...holding, ...normalizeHoldingNumbers(holding) };
    if (normalized.inputMode === 'amount') return normalized;
    return normalized;
}

// 录入累计收益以最近公布的正式净值为基准；盘中估值使用其前一日净值，避免重复计入今日涨跌。
function resolveBasisNAV(estimate) {
    const currentNAV = (estimate && estimate.gsz > 0) ? estimate.gsz
                     : (estimate && estimate.dwjz > 0) ? estimate.dwjz : 0;
    const yesterdayNAV = estimate ? safeNum(estimate.dwjz) : 0;
    const isOfficial = !!(estimate && estimate.source === 'official');
    return (!isOfficial && estimate && estimate.gsz > 0 && yesterdayNAV > 0)
        ? yesterdayNAV : currentNAV;
}

// 按持仓份额反推“截至基准净值”的累计收益，用于编辑时回填；原样保存不会改变持仓
function resolveBaselineProfit(holding, estimate) {
    const { shares, costAmount } = normalizeHoldingNumbers(holding);
    const basisNAV = resolveBasisNAV(estimate);
    if (shares > 0 && costAmount > 0 && basisNAV > 0) {
        return Number((shares * basisNAV - costAmount).toFixed(2));
    }
    return null;
}

function buildAmountBasedHolding(code, costAmount, cumulativeProfit, estimate, previous = {}) {
    const currentNAV = (estimate && estimate.gsz > 0) ? estimate.gsz
                     : (estimate && estimate.dwjz > 0) ? estimate.dwjz : 0;
    const basisNAV = resolveBasisNAV(estimate);
    const basisValue = costAmount + cumulativeProfit;

    if (basisNAV <= 0) throw new Error('暂无可用净值，无法按总投入计算');
    if (costAmount <= 0) throw new Error('总投入必须大于 0');
    if (basisValue <= 0) throw new Error('总投入 + 录入累计收益必须大于 0');

    const shares = basisValue / basisNAV;
    return {
        ...previous,
        code,
        name: (estimate && estimate.name) || previous.name || '',
        shares,
        costPrice: costAmount / shares,
        costAmount,
        inputMode: 'amount',
        baselineNAV: basisNAV,
        baselineProfit: cumulativeProfit,
        baselineUsesYesterdayNAV: basisNAV !== currentNAV,
        baselineAt: new Date(fundNow()).toISOString()
    };
}

function isSuspiciousDefaultHolding(holding) {
    if (holding && holding.inputMode === 'amount') return false;
    const { shares, costPrice, costAmount } = normalizeHoldingNumbers(holding);
    const looksLikeSeedData = Math.abs(shares - 10) <= 0.001
        && Math.abs(costPrice - 1) <= 0.0001
        && Math.abs(costAmount - 10) <= 0.01;
    const looksLikeAmountEnteredAsCostPrice = shares > 0
        && shares <= 20
        && costPrice >= 5
        && Math.abs(costAmount - shares * costPrice) <= 0.01;
    return looksLikeSeedData || looksLikeAmountEnteredAsCostPrice;
}

function isSmartEstimateSessionActive(estimate, now = fundNow(), marketOpen = false) {
    if (!marketOpen || !estimate) return false;
    if (estimate.market === 'US') return false;
    const bj = beijingDate(now);
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
    if (estimate.market === 'HK' || estimate.market === 'A+H') {
        return (hhmm >= 930 && hhmm <= 1200) || (hhmm >= 1300 && hhmm <= 1600);
    }
    return (hhmm >= 930 && hhmm <= 1130) || (hhmm >= 1300 && hhmm <= 1500);
}

function calculateFundMetrics(holding, estimate, now = fundNow(), marketOpen = false) {
    const { shares, costPrice, costAmount } = normalizeHoldingNumbers(holding);
    const currentNAV = (estimate && estimate.gsz > 0) ? estimate.gsz
                     : (estimate && estimate.dwjz > 0) ? estimate.dwjz : 0;
    const apiYesterdayNAV = estimate ? safeNum(estimate.dwjz) : 0;
    // Use the baselineNAV stored at fund-creation time; fall back to API dwjz for legacy holdings
    const yesterdayNAV = (holding.baselineNAV > 0) ? holding.baselineNAV : apiYesterdayNAV;
    const isEstimate = !!(estimate && estimate.gsz > 0 && estimate.source !== 'official');
    const quoteTimestamp = estimate && estimate.source !== 'official'
        ? parseEstimateTimestamp(estimate.gztime || estimate.estTime) : null;
    const refreshFailed = !!(estimate && estimate.isStale);
    const isSmart = Boolean(estimate && String(estimate.source || '').startsWith('smart-'));
    const activeMarketOpen = isSmart ? isSmartEstimateSessionActive(estimate, now, marketOpen) : marketOpen;
    const delayThreshold = estimate?.source === 'dayfund'
        ? DAYFUND_ESTIMATE_DELAY_THRESHOLD
        : ((estimate?.source === 'sina' || estimate?.source === 'sina-intraday')
            ? SINA_DISPLAY_DELAY_THRESHOLD
            : ((estimate?.market === 'HK' || estimate?.market === 'A+H') ? 180 * 1000 : ESTIMATE_DELAY_THRESHOLD));
    const isStale = refreshFailed || !!(estimate && estimate.source !== 'official'
        && (estimate.valueDate !== formatDate(now)
            || (activeMarketOpen && quoteTimestamp && now - quoteTimestamp >= delayThreshold)));
    const hasValuation = currentNAV > 0;
    const hasPosition = shares > 0 && costPrice > 0 && costAmount > 0;
    const currentValue = (hasPosition && hasValuation) ? shares * currentNAV : 0;
    const cumulativeProfit = (hasPosition && hasValuation) ? currentValue - costAmount : 0;
    const cumulativeReturn = (hasPosition && hasValuation && costAmount > 0) ? (cumulativeProfit / costAmount) * 100 : 0;
    const dailyDataValid = hasPosition && hasValuation
        && estimate && estimate.valueDate === formatDate(now)
        && apiYesterdayNAV > 0 && nullableNum(estimate.gszzl) !== null;
    const displayDailyProfit = dailyDataValid ? shares * (currentNAV - apiYesterdayNAV) : null;
    // 当天延迟估算可在单只基金行查看，组合今日收益仍按有效行情汇总。
    const dailyProfit = estimate?.source === 'dayfund' && isStale ? null : displayDailyProfit;
    const dailyBasis = dailyProfit === null ? null : shares * apiYesterdayNAV;
    const dailyReturn = dailyProfit === null ? null : Number(estimate.gszzl);

    return {
        code: holding.code,
        name: (estimate && estimate.name) || holding.name || '',
        shares, costPrice, costAmount, currentNAV, currentValue,
        cumulativeProfit, cumulativeReturn, dailyProfit, dailyReturn, dailyBasis, displayDailyProfit,
        estNAV: estimate ? safeNum(estimate.gsz) : 0,
        yesterdayNAV,
        estChangePercent: estimate ? nullableNum(estimate.gszzl) : null,
        estTime: estimate ? estimate.gztime : '',
        receivedAt: estimate ? (estimate.receivedAt || estimate.fetchedAt) : null,
        displayedAt: estimate ? estimate.displayedAt : null,
        requestStartedAt: estimate ? estimate.requestStartedAt : null,
        sourceName: estimate ? ({
            sina: '新浪',
            'sina-intraday': '新浪分时',
            realtime: '天天基金',
            dayfund: '基金速查',
            'smart-etf': estimate.iopvUsed ? 'ETF IOPV穿透' : '目标ETF穿透',
            'smart-index': '指数穿透',
            'smart-holdings': '重仓穿透',
            'smart-style': '风格穿透',
            official: '正式净值·东方财富'
        }[estimate.source] || '') : '',
        confidence: estimate ? (estimate.confidence || '') : '',
        driftSuspected: Boolean(estimate && estimate.driftSuspected),
        modelLabel: estimate ? (estimate.modelLabel || '') : '',
        anomalyFiltered: Boolean(estimate && estimate.anomalyFiltered),
        isEstimate, isStale, refreshFailed, hasPosition, hasValuation, hasError: !hasValuation,
        errorMessage: hasValuation ? '' : '暂无估值数据'
    };
}

function calculatePortfolioSummary(metricsArray) {
    const s = v => isNaN(v) || v == null ? 0 : v;
    const totalCost = metricsArray.reduce((sum, m) => sum + s(m.costAmount), 0);
    const positionMetrics = metricsArray.filter(m => m && m.hasPosition);
    const watchlistMetrics = metricsArray.filter(m => m && !m.hasPosition);
    const valuedMetrics = metricsArray.filter(m => m && m.hasValuation);
    const pricedMetrics = positionMetrics.filter(m => m.hasValuation);
    const totalValuedCost = pricedMetrics.reduce((sum, m) => sum + s(m.costAmount), 0);
    const totalValue = pricedMetrics.reduce((sum, m) => sum + s(m.currentValue), 0);
    const totalCumProfit = pricedMetrics.reduce((sum, m) => sum + s(m.cumulativeProfit), 0);
    const dailyMetrics = pricedMetrics.filter(m => m.dailyProfit !== null);
    const totalDailyProfit = dailyMetrics.length
        ? dailyMetrics.reduce((sum, m) => sum + m.dailyProfit, 0) : null;
    const totalDailyBasis = dailyMetrics.length
        ? dailyMetrics.reduce((sum, m) => sum + m.dailyBasis, 0) : null;
    const totalCumReturn = totalValuedCost > 0 ? (totalCumProfit / totalValuedCost) * 100 : 0;
    const totalDailyReturn = totalDailyProfit !== null && totalDailyBasis > 0
        ? (totalDailyProfit / totalDailyBasis) * 100 : null;
    const pricedCount = pricedMetrics.length;
    const positionCount = positionMetrics.length;
    const watchlistCount = watchlistMetrics.length;
    const valuedCount = valuedMetrics.length;
    const missingCount = Math.max(metricsArray.length - valuedCount, 0);
    const isWatchlistOnly = metricsArray.length > 0 && positionCount === 0;
    const watchlistDailyMetrics = watchlistMetrics.filter(m => m.hasValuation && m.estChangePercent !== null && Number.isFinite(Number(m.estChangePercent)));
    const watchlistAvgDailyReturn = watchlistDailyMetrics.length > 0
        ? watchlistDailyMetrics.reduce((sum, m) => sum + Number(m.estChangePercent), 0) / watchlistDailyMetrics.length
        : null;
    const displayDailyReturn = totalDailyReturn !== null
        ? totalDailyReturn
        : (isWatchlistOnly ? watchlistAvgDailyReturn : null);
    return {
        totalCost, totalValue, totalCumProfit, totalCumReturn,
        totalDailyProfit, totalDailyReturn, totalValuedCost,
        pricedCount, dailyPricedCount: dailyMetrics.length, missingCount,
        positionCount, watchlistCount, valuedCount,
        isWatchlistOnly, watchlistAvgDailyReturn, displayDailyReturn
    };
}

function formatLiveTabTitle({
    hasHoldings = false,
    isDemo = false,
    isDetailOpen = false,
    isWatchlistOnly = false,
    isCoverageComplete = false,
    dailyReturn = null,
    isOfficialAll = false
} = {}) {
    if (isDetailOpen) return null;
    if (!hasHoldings || isDemo || !isCoverageComplete || dailyReturn === null || !Number.isFinite(Number(dailyReturn))) {
        return DEFAULT_ZH_DOC_TITLE;
    }
    const pctText = formatSignedPercent(Number(dailyReturn));
    if (isOfficialAll) return `已揭晓 ${pctText} · 持仓视界`;
    if (isWatchlistOnly) return `自选 ${pctText} · 持仓视界`;
    return `${pctText} · 持仓视界`;
}

function buildMonthlyCalendarData(historyPoints = [], yearMonth = '', todayStr = '') {
    const safeToday = /^\d{4}-\d{2}-\d{2}$/.test(String(todayStr || '')) ? String(todayStr) : formatDate();
    const targetMonth = /^\d{4}-\d{2}$/.test(String(yearMonth || '')) ? String(yearMonth) : safeToday.slice(0, 7);
    const [yearNum, monthNum] = targetMonth.split('-').map(Number);

    const sorted = (Array.isArray(historyPoints) ? historyPoints : [])
        .filter(p => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date)))
        .slice()
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    const byDate = new Map();
    const monthSet = new Set([safeToday.slice(0, 7)]);
    let prevPosSnap = null;
    for (const pt of sorted) {
        monthSet.add(pt.date.slice(0, 7));
        let dailyReturn = nullableNum(pt.dailyReturn);
        let dailyProfit = nullableNum(pt.dailyProfit);
        if (dailyReturn === null && !pt.watchlistOnly && prevPosSnap && Number.isFinite(pt.cumReturn) && Number.isFinite(prevPosSnap.cumReturn)) {
            const prevWealth = 1 + prevPosSnap.cumReturn / 100;
            const curWealth = 1 + pt.cumReturn / 100;
            if (prevWealth > 0 && curWealth > 0) {
                dailyReturn = Number((((curWealth / prevWealth) - 1) * 100).toFixed(2));
            }
        }
        if (dailyProfit === null && !pt.watchlistOnly && prevPosSnap && Number.isFinite(pt.cumProfit) && Number.isFinite(prevPosSnap.cumProfit)) {
            dailyProfit = Number((pt.cumProfit - prevPosSnap.cumProfit).toFixed(2));
        }
        byDate.set(pt.date, {
            date: pt.date,
            dailyReturn,
            dailyProfit,
            cumReturn: nullableNum(pt.cumReturn),
            cumProfit: nullableNum(pt.cumProfit),
            watchlistOnly: Boolean(pt.watchlistOnly)
        });
        if (!pt.watchlistOnly && pt.value > 0) {
            prevPosSnap = pt;
        }
    }

    const firstWeekday = (new Date(Date.UTC(yearNum, monthNum - 1, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
        cells.push({
            date: `pad-pre-${i}`, day: '', inMonth: false, isWeekend: i >= 5, isToday: false,
            hasData: false, dailyReturn: null, dailyProfit: null, trendClass: ''
        });
    }

    let recordedDays = 0;
    let upDays = 0;
    let downDays = 0;
    let flatDays = 0;
    let monthProfitSum = 0;
    let hasProfitSum = false;
    let bestDay = null;
    let worstDay = null;

    for (let d = 1; d <= daysInMonth; d++) {
        const dd = String(d).padStart(2, '0');
        const dateStr = `${targetMonth}-${dd}`;
        const wd = (firstWeekday + d - 1) % 7;
        const isWeekend = wd >= 5;
        const entry = byDate.get(dateStr) || null;
        const hasData = Boolean(entry && (entry.dailyReturn !== null || entry.dailyProfit !== null));
        const dailyReturn = entry ? entry.dailyReturn : null;
        const dailyProfit = entry ? entry.dailyProfit : null;
        const metricVal = dailyReturn !== null ? dailyReturn : (dailyProfit !== null ? dailyProfit : 0);
        let trendClass = '';
        if (hasData) {
            recordedDays++;
            if (metricVal > 0.0001) {
                upDays++;
                trendClass = 'gain';
            } else if (metricVal < -0.0001) {
                downDays++;
                trendClass = 'loss';
            } else {
                flatDays++;
                trendClass = 'neutral';
            }
            if (dailyProfit !== null) {
                monthProfitSum += dailyProfit;
                hasProfitSum = true;
            }
            if (dailyReturn !== null) {
                if (!bestDay || dailyReturn > bestDay.dailyReturn) bestDay = { date: dateStr, dailyReturn, dailyProfit };
                if (!worstDay || dailyReturn < worstDay.dailyReturn) worstDay = { date: dateStr, dailyReturn, dailyProfit };
            }
        }
        cells.push({
            date: dateStr,
            day: d,
            inMonth: true,
            isWeekend,
            isToday: dateStr === safeToday,
            hasData,
            dailyReturn,
            dailyProfit,
            trendClass
        });
    }

    while (cells.length % 7 !== 0) {
        const idx = cells.length;
        cells.push({
            date: `pad-post-${idx}`, day: '', inMonth: false, isWeekend: (idx % 7) >= 5, isToday: false,
            hasData: false, dailyReturn: null, dailyProfit: null, trendClass: ''
        });
    }

    const availableMonths = [...monthSet].sort();
    return {
        yearMonth: targetMonth,
        label: `${yearNum}年${String(monthNum).padStart(2, '0')}月`,
        cells,
        recordedDays,
        upDays,
        downDays,
        flatDays,
        monthProfitSum: hasProfitSum ? Number(monthProfitSum.toFixed(2)) : null,
        hasProfitSum,
        bestDay,
        worstDay,
        availableMonths,
        canNextMonth: targetMonth < safeToday.slice(0, 7)
    };
}

// ===== Utilities =====
function safeNum(val) {
    if (val === null || val === undefined || val === '') return 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
}
function nullableNum(val) {
    if (val === null || val === undefined || String(val).trim() === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
}
function formatMoney(v) {
    return '¥' + safeNum(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatSignedMoney(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = safeNum(v);
    if (n === 0) return '¥0.00';
    return (n > 0 ? '+' : '-') + '¥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
// 将时间平移到北京时间后，用 UTC 字段读取日历和时段。
function beijingDate(date = fundNow()) {
    return new Date(Number(date) + BEIJING_OFFSET_MS);
}
function formatDate(date) {
    return beijingDate(date).toISOString().slice(0, 10);
}
function formatNAV(v) { return safeNum(v).toFixed(4); }
function formatShares(v) { return safeNum(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function formatSignedPercent(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = safeNum(v);
    if (n === 0) return '0.00%';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
}
function formatIndexValue(v) {
    return safeNum(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function profitClass(v) {
    const n = safeNum(v);
    if (n > 0) return 'gain';
    if (n < 0) return 'loss';
    return 'neutral';
}

function parseEstimateTimestamp(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return null;
    const [, year, month, day, hour, minute, second = '00'] = match;
    const timestamp = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+08:00`);
    return Number.isFinite(timestamp) ? timestamp : null;
}

function formatAgeLabel(ageMs) {
    const seconds = Math.max(0, Math.floor(safeNum(ageMs) / 1000));
    if (seconds < 10) return '刚刚';
    if (seconds < 60) return `${seconds}秒前`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}分前`;
    return `${Math.floor(minutes / 60)}小时前`;
}

function shouldRefreshOfficial(lastAttemptAt, now = fundNow(), force = false) {
    return force || !lastAttemptAt || now - lastAttemptAt >= OFFICIAL_REFRESH_INTERVAL;
}

// ===== 沪深两市实时成交量能与较昨日同期/全天对比 =====
function formatTurnoverAmount(yuan) {
    if (yuan === null || yuan === undefined) return '--';
    const n = Number(yuan);
    if (!Number.isFinite(n) || n <= 0) return '--';
    if (n >= 1e12) return `${(n / 1e12).toFixed(2)}万亿`;
    if (n >= 1e9) return `${Math.round(n / 1e8).toLocaleString('zh-CN')}亿`;
    return `${(n / 1e8).toFixed(1)}亿`;
}

function formatSignedTurnoverDiff(diffYuan) {
    if (diffYuan === null || diffYuan === undefined) return '';
    const n = Number(diffYuan);
    if (!Number.isFinite(n)) return '';
    const abs = Math.abs(n);
    if (abs < 0.5e8) return '持平';
    const sign = n > 0 ? '+' : '-';
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}万亿`;
    if (abs >= 1e9) return `${sign}${Math.round(abs / 1e8).toLocaleString('zh-CN')}亿`;
    return `${sign}${(abs / 1e8).toFixed(1)}亿`;
}

function formatSignedTurnoverPct(pct) {
    if (pct === null || pct === undefined) return '';
    const n = Number(pct);
    if (!Number.isFinite(n)) return '';
    if (Math.abs(n) < 0.05) return '0.0%';
    return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function parseSingleIndexDayQuery(payload, code) {
    const days = payload && payload.data && payload.data[code] && payload.data[code].data;
    if (!Array.isArray(days)) return [];
    const parsed = [];
    for (const dayObj of days) {
        const date = String((dayObj && dayObj.date) || '').trim();
        if (!/^\d{8}$/.test(date) || !Array.isArray(dayObj.data)) continue;
        const points = {};
        for (const row of dayObj.data) {
            const parts = String(row || '').trim().split(/\s+/);
            if (parts.length < 4) continue;
            const hhmm = parts[0];
            if (!/^\d{4}$/.test(hhmm)) continue;
            const amt = Number(parts[3]);
            if (!Number.isFinite(amt) || amt <= 0) continue;
            points[hhmm] = amt;
        }
        const minutes = Object.keys(points).sort();
        if (!minutes.length) continue;
        const lastMinute = minutes[minutes.length - 1];
        parsed.push({ date, points, fullDayYuan: points[lastMinute], lastMinute });
    }
    parsed.sort((a, b) => b.date.localeCompare(a.date));
    return parsed;
}

function parseTencentMarketTurnoverDays(shPayload, szPayload, nowMs = fundNow()) {
    const shDays = parseSingleIndexDayQuery(shPayload, 'sh000001');
    const szDays = parseSingleIndexDayQuery(szPayload, 'sz399001');
    const szByDate = new Map(szDays.map(d => [d.date, d]));
    const common = shDays
        .filter(d => szByDate.has(d.date))
        .map(d => ({ date: d.date, sh: d, sz: szByDate.get(d.date) }));
    common.sort((a, b) => b.date.localeCompare(a.date));
    if (common.length < 2) return null;

    const latest = common[0];
    const prev = common[1];
    const minuteSet = new Set([...Object.keys(prev.sh.points), ...Object.keys(prev.sz.points)]);
    const minutes = Array.from(minuteSet).sort();
    const prevByMinute = {};
    let lastSh = 0;
    let lastSz = 0;
    for (const hhmm of minutes) {
        if (prev.sh.points[hhmm] > 0) lastSh = prev.sh.points[hhmm];
        if (prev.sz.points[hhmm] > 0) lastSz = prev.sz.points[hhmm];
        if (lastSh > 0 && lastSz > 0) {
            prevByMinute[hhmm] = Math.round(lastSh + lastSz);
        }
    }
    if (!Object.keys(prevByMinute).length) return null;

    const latestLastMinute = latest.sh.lastMinute >= latest.sz.lastMinute
        ? latest.sh.lastMinute
        : latest.sz.lastMinute;
    const nowEpoch = Number(nowMs instanceof Date ? nowMs.getTime() : nowMs);

    return {
        latestDate: latest.date,
        latestLastMinute,
        latestFullDayYuan: Math.round(latest.sh.fullDayYuan + latest.sz.fullDayYuan),
        latestShFullDayYuan: Math.round(latest.sh.fullDayYuan),
        latestSzFullDayYuan: Math.round(latest.sz.fullDayYuan),
        prevDate: prev.date,
        prevFullDayYuan: Math.round(prev.sh.fullDayYuan + prev.sz.fullDayYuan),
        prevShFullDayYuan: Math.round(prev.sh.fullDayYuan),
        prevSzFullDayYuan: Math.round(prev.sz.fullDayYuan),
        prevByMinute,
        fetchedAtMs: Number.isFinite(nowEpoch) ? nowEpoch : fundNow()
    };
}

function loadMarketTurnoverHistoryCache() {
    try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(MARKET_TURNOVER_HIST_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        if (typeof parsed.latestDate !== 'string' || !/^\d{8}$/.test(parsed.latestDate)) return null;
        if (typeof parsed.prevDate !== 'string' || !/^\d{8}$/.test(parsed.prevDate)) return null;
        if (!Number.isFinite(parsed.latestFullDayYuan) || parsed.latestFullDayYuan <= 0) return null;
        if (!Number.isFinite(parsed.prevFullDayYuan) || parsed.prevFullDayYuan <= 0) return null;
        if (!parsed.prevByMinute || typeof parsed.prevByMinute !== 'object' || Array.isArray(parsed.prevByMinute)) return null;
        if (!Object.keys(parsed.prevByMinute).length) return null;
        return parsed;
    } catch { return null; }
}

function saveMarketTurnoverHistoryCache(hist) {
    try {
        if (typeof localStorage === 'undefined' || !hist || typeof hist !== 'object') return;
        localStorage.setItem(MARKET_TURNOVER_HIST_CACHE_KEY, JSON.stringify(hist));
    } catch {}
}

function shouldRefreshMarketTurnoverHistory(cached, nowMs = fundNow(), lastAttemptMs = 0) {
    const nowEpoch = Number(nowMs instanceof Date ? nowMs.getTime() : nowMs);
    const ts = Number.isFinite(nowEpoch) ? nowEpoch : fundNow();
    const todayCompact = formatDate(ts).replace(/-/g, '');
    const bj = beijingDate(ts);
    const day = bj.getUTCDay();
    const isWeekday = day >= 1 && day <= 5;
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
    const cooldownPassed = !lastAttemptMs || (ts - lastAttemptMs) >= MARKET_TURNOVER_RETRY_COOLDOWN_MS;
    if (!cached) return cooldownPassed;
    if (cached.latestDate === todayCompact) return false;
    if (isWeekday && hhmm >= 930) return cooldownPassed;
    const cacheAgeMs = ts - Number(cached.fetchedAtMs || 0);
    return cacheAgeMs >= 6 * 60 * 60 * 1000 && cooldownPassed;
}

async function fetchMarketTurnoverHistory(nowMs = fundNow()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
        const [shRes, szRes] = await Promise.all([
            fetch(`${TX_INDEX_DAY_QUERY_BASE}?code=sh000001`, { cache: 'no-store', signal: controller.signal }),
            fetch(`${TX_INDEX_DAY_QUERY_BASE}?code=sz399001`, { cache: 'no-store', signal: controller.signal })
        ]);
        if (!shRes.ok || !szRes.ok) {
            throw new Error(`两市历史量能接口返回 ${shRes.status}/${szRes.status}`);
        }
        const [shPayload, szPayload] = await Promise.all([shRes.json(), szRes.json()]);
        const parsed = parseTencentMarketTurnoverDays(shPayload, szPayload, nowMs);
        if (!parsed) throw new Error('两市历史量能数据不足');
        saveMarketTurnoverHistoryCache(parsed);
        return parsed;
    } finally {
        clearTimeout(timeout);
    }
}

function clampTradingMinute(hhmm) {
    const n = Number(hhmm);
    if (!Number.isFinite(n) || n <= 930) return '0930';
    if (n >= 1500) return '1500';
    if (n > 1130 && n < 1300) return '1130';
    return String(Math.trunc(n)).padStart(4, '0');
}

function lookupCumulativeAtMinute(byMinute, targetHHMM) {
    if (!byMinute || typeof byMinute !== 'object') return null;
    const target = String(targetHHMM || '');
    if (!/^\d{4}$/.test(target)) return null;
    const direct = Number(byMinute[target]);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const candidates = Object.keys(byMinute)
        .filter(k => /^\d{4}$/.test(k) && k <= target && Number.isFinite(Number(byMinute[k])) && Number(byMinute[k]) > 0)
        .sort();
    if (!candidates.length) return null;
    return Number(byMinute[candidates[candidates.length - 1]]);
}

function computeMarketTurnoverSummary(quotes, history, nowMs = fundNow()) {
    if (!Array.isArray(quotes)) return null;
    const shQuote = quotes.find(q => q && (q.secid === '1.000001' || q.tx === 's_sh000001'));
    const szQuote = quotes.find(q => q && (q.secid === '0.399001' || q.tx === 's_sz399001'));
    if (!shQuote || !szQuote || !shQuote.hasData || !szQuote.hasData) return null;
    const shYuan = Number(shQuote.turnoverYuan);
    const szYuan = Number(szQuote.turnoverYuan);
    if (!Number.isFinite(shYuan) || shYuan <= 0 || !Number.isFinite(szYuan) || szYuan <= 0) return null;

    const totalYuan = shYuan + szYuan;
    const totalText = formatTurnoverAmount(totalYuan);
    const nowEpoch = Number(nowMs instanceof Date ? nowMs.getTime() : nowMs);
    const ts = Number.isFinite(nowEpoch) ? nowEpoch : fundNow();
    const todayCompact = formatDate(ts).replace(/-/g, '');
    const bj = beijingDate(ts);
    const day = bj.getUTCDay();
    const isWeekday = day >= 1 && day <= 5;
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();

    let hasComparison = false;
    let isIntraday = false;
    let compareLabel = '';
    let compareMinute = '';
    let prevRefYuan = null;
    let prevFullDayYuan = null;
    let diffYuan = null;
    let diffPct = null;
    let estimatedFullDayYuan = null;
    let isAuctionProtection = false;

    const hasValidHist = Boolean(
        history
        && typeof history.latestDate === 'string'
        && Number(history.prevFullDayYuan) > 0
    );

    if (hasValidHist) {
        if (history.latestDate === todayCompact) {
            if (hhmm >= 930 && hhmm < 1500) {
                compareMinute = clampTradingMinute(hhmm);
                const refVal = lookupCumulativeAtMinute(history.prevByMinute, compareMinute);
                if (refVal !== null && refVal > 0) {
                    hasComparison = true;
                    isIntraday = true;
                    compareLabel = '较昨同期';
                    prevRefYuan = refVal;
                    prevFullDayYuan = Number(history.prevFullDayYuan);
                    diffYuan = totalYuan - prevRefYuan;
                    diffPct = (diffYuan / prevRefYuan) * 100;
                    if (prevFullDayYuan > 0) {
                        estimatedFullDayYuan = (totalYuan / prevRefYuan) * prevFullDayYuan;
                    }
                }
            } else if (hhmm >= 1500) {
                hasComparison = true;
                isIntraday = false;
                compareLabel = '较昨';
                prevRefYuan = Number(history.prevFullDayYuan);
                prevFullDayYuan = prevRefYuan;
                diffYuan = totalYuan - prevRefYuan;
                diffPct = (diffYuan / prevRefYuan) * 100;
            }
        } else if (history.latestDate < todayCompact) {
            isAuctionProtection = Boolean(
                isWeekday && hhmm >= 915 && hhmm < 935
                && Number(history.latestFullDayYuan) > 0
                && totalYuan < Number(history.latestFullDayYuan) * 0.25
            );
            if (!isAuctionProtection) {
                hasComparison = true;
                isIntraday = false;
                compareLabel = '较上日';
                prevRefYuan = Number(history.prevFullDayYuan);
                prevFullDayYuan = prevRefYuan;
                diffYuan = totalYuan - prevRefYuan;
                diffPct = (diffYuan / prevRefYuan) * 100;
            }
        }
    }

    const diffText = hasComparison ? formatSignedTurnoverDiff(diffYuan) : '';
    const diffPctText = hasComparison ? formatSignedTurnoverPct(diffPct) : '';
    const formatCompactMD = d => (typeof d === 'string' && d.length === 8) ? `${d.slice(4, 6)}-${d.slice(6, 8)}` : '';
    const formatHHMM = m => (typeof m === 'string' && m.length === 4) ? `${m.slice(0, 2)}:${m.slice(2, 4)}` : '';

    const baseLine = `沪 ${formatTurnoverAmount(shYuan)} + 深 ${formatTurnoverAmount(szYuan)} = ${totalText}`;
    let tooltip = baseLine;
    if (hasComparison && isIntraday) {
        const prevDateLabel = formatCompactMD(history.prevDate);
        const minuteLabel = formatHHMM(compareMinute);
        tooltip = `${baseLine}\n昨日(${prevDateLabel})同期(${minuteLabel}): ${formatTurnoverAmount(prevRefYuan)} (${diffText} / ${diffPctText})\n昨日全天: ${formatTurnoverAmount(prevFullDayYuan)} · 预计全天约 ${formatTurnoverAmount(estimatedFullDayYuan)}`;
    } else if (hasComparison) {
        const prevDateLabel = formatCompactMD(history.prevDate);
        const refDayText = compareLabel === '较昨' ? '昨日' : '上日';
        tooltip = `${baseLine}\n${refDayText}(${prevDateLabel})全天: ${formatTurnoverAmount(prevRefYuan)} (${diffText} / ${diffPctText})`;
    } else if (isAuctionProtection) {
        tooltip = `${baseLine}\n开盘集合竞价阶段，连续竞价开盘后对比昨日同期`;
    }

    return {
        shYuan,
        szYuan,
        totalYuan,
        totalText,
        hasComparison,
        isIntraday,
        compareLabel,
        compareMinute,
        prevRefYuan,
        prevFullDayYuan,
        diffYuan,
        diffPct,
        estimatedFullDayYuan,
        diffText,
        diffPctText,
        tooltip
    };
}

// ===== Vue App =====
if (typeof document !== 'undefined' && document.getElementById) {
    const ssrSnapshotEl = document.getElementById('zh-ssr-snapshot');
    const workspaceTplEl = document.getElementById('zh-workspace-template');
    const tplHtml = workspaceTplEl
        ? workspaceTplEl.innerHTML
        : (typeof window !== 'undefined' && typeof window.__ZH_WORKSPACE_TEMPLATE__ === 'string'
            ? window.__ZH_WORKSPACE_TEMPLATE__
            : '');
    if (ssrSnapshotEl && tplHtml) {
        const isFundRoute = typeof window !== 'undefined' && /\/zh\/fund\/\d{6}\.html$/.test(String(window.location?.pathname || ''));
        if (isFundRoute && typeof ssrSnapshotEl.insertAdjacentHTML === 'function') {
            ssrSnapshotEl.insertAdjacentHTML('beforebegin', tplHtml);
            if (ssrSnapshotEl.classList) ssrSnapshotEl.classList.add('is-fund-dossier-live');
        } else {
            ssrSnapshotEl.outerHTML = tplHtml;
        }
    }
}
function resolveRouteFundCode() {
    try {
        if (typeof window === 'undefined' || !window.location) return '';
        const pm = String(window.location.pathname || '').match(/\/zh\/fund\/(\d{6})\.html$/);
        if (pm) return pm[1];
        const up = new URLSearchParams(window.location.search || '');
        const cp = up.get('code');
        return cp && /^\d{6}$/.test(cp) ? cp : '';
    } catch { return ''; }
}

const { createApp, ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } = Vue;

createApp({
    setup() {
        const initialRouteCode = resolveRouteFundCode();
        const initialHoldings = loadHoldings();
        const holdings = ref(initialHoldings);
        watch(() => holdings.value.length, (len) => {
            try {
                if (typeof document !== 'undefined' && document.documentElement?.classList) {
                    document.documentElement.classList.toggle('zh-has-holdings', len > 0);
                }
            } catch {}
        }, { immediate: true });
        const demoMode = ref(false);
        const fundEstimates = reactive({});
        const realtimeFundEstimates = reactive({});
        const officialFundNAVs = reactive({});
        const boardEstimates = reactive({});
        const realtimeCandidatePool = reactive({});
        const hotBoard = ref([]);
        const hotBoardUpdatedAt = ref(null);
        const hotBoardError = ref('');
        const hotBoardInitialLoading = ref(true);
        const hotBoardDataSource = ref('loading');
        const snapshotLatestDate = ref('');
        const isMarketUpdating = ref(false);
        const isMarketInitialFetching = ref(false);
        const hotBoardSyncProgress = reactive({ done: 0, total: 60, refining: false });
        const hotBoardExpanded = ref(false);
        const hotBoardStats = computed(() => {
            const rows = hotBoard.value.filter(row => row.hasData);
            if (!rows.length) return null;
            return {
                up: rows.filter(row => row.percent > 0).length,
                down: rows.filter(row => row.percent < 0).length,
                avg: rows.reduce((sum, row) => sum + row.percent, 0) / rows.length,
                max: Math.max(1, ...rows.map(row => Math.abs(row.percent)))
            };
        });
        const indexQuotes = ref(INDEX_DEFINITIONS.map(item => ({ ...item, price: 0, changePercent: 0, turnoverYuan: null, hasData: false })));
        const indexUpdatedAt = ref(null);
        const indexError = ref('');
        const indexCacheBanner = ref('');
        const marketTurnoverHistory = ref(loadMarketTurnoverHistoryCache());
        let marketTurnoverLastAttemptAt = 0;
        let marketTurnoverInFlight = null;
        const marketTurnover = computed(() =>
            computeMarketTurnoverSummary(indexQuotes.value, marketTurnoverHistory.value, currentTime.value)
        );
        async function ensureMarketTurnoverHistory(force = false) {
            const nowMs = fundNow();
            if (!force && !shouldRefreshMarketTurnoverHistory(marketTurnoverHistory.value, nowMs, marketTurnoverLastAttemptAt)) {
                return marketTurnoverHistory.value;
            }
            if (marketTurnoverInFlight) return marketTurnoverInFlight;
            marketTurnoverLastAttemptAt = nowMs;
            marketTurnoverInFlight = fetchMarketTurnoverHistory(nowMs)
                .then(hist => {
                    if (hist) marketTurnoverHistory.value = hist;
                    return hist;
                })
                .catch(err => {
                    console.warn('两市历史成交量能获取失败:', err);
                    return marketTurnoverHistory.value;
                })
                .finally(() => {
                    marketTurnoverInFlight = null;
                });
            return marketTurnoverInFlight;
        }
        const history = ref(loadHistory());
        const clearedPositions = ref(loadClearedPositions());
        const clearedModalOpen = ref(false);
        const removeModalOpen = ref(false);
        const removeTarget = reactive({
            index: -1,
            code: '',
            name: '',
            costAmount: 0,
            estimatedProfit: 0,
            realizedProfitInput: ''
        });
        const formOpen = ref(false);
        const editingIndex = ref(-1);
        const codeInput = ref(null);
        const costInput = ref(null);
        const isUpdating = ref(false);
        const lastUpdated = ref(null);
        const displayUpdatedAt = ref(null);
        const serverTimeSynced = ref(isServerTimeSynced());
        const dataStatus = ref('');
        const currentTime = ref(new Date(fundNow()));
        const isTradingTime = ref(false);
        let lastUpdatedFromServer = false;
        let displayUpdatedFromServer = false;
        const toasts = ref([]);
        const workspace = createFundWorkspace(holdings, history, showToast, currentTime, isTradingTime, initialRouteCode, clearedPositions);
        watch(() => workspace.detailCode.value, (code) => {
            try {
                if (typeof document !== 'undefined' && document.documentElement?.classList) {
                    document.documentElement.classList.toggle('zh-fund-route', Boolean(code));
                }
            } catch {}
        }, { immediate: true });

        // P1 状态：本机 OCR 导入 · 收盘日报卡 · 20:30 净值揭晓对账
        const p1 = typeof FundP1 !== 'undefined' ? FundP1 : null;
        const ocrImportOpen = ref(false);
        const ocrInputTab = ref('screenshot');
        const ocrDragOver = ref(false);
        const ocrBusy = ref(false);
        const ocrProgress = ref(0);
        const ocrProgressLabel = ref('');
        const ocrError = ref('');
        const ocrPasteText = ref('');
        const ocrAmountMode = ref('value');
        const ocrOverwriteExisting = ref(false);
        const ocrRows = ref([]);
        const ocrImporting = ref(false);
        const ocrFileInput = ref(null);
        const ocrPostImportBanner = ref(null);
        const fundNameIndexPairs = ref([]);
        let fundNameIndexPromise = null;

        const eveningRevealExpanded = ref(false);
        let autoExpandedEveningOnce = false;
        const summaryMode = ref('today');

        // ===== P0-2 轻量核心埋点（严格仅 6 个事件、5 个非敏感字段，绝不采集金额/份额/成本） =====
        const ALLOWED_TRACK_EVENTS = new Set([
            'fund_search',
            'holding_add',
            'penetration_run',
            'reconcile_view',
            'push_subscribe',
            'share_click'
        ]);
        const recentTrackedEvents = [];
        let lastPenetrationTrackAt = 0;

        function formatBeijingIso(ms) {
            const bj = new Date((Number.isFinite(ms) ? ms : Date.now()) + 8 * 3600 * 1000);
            const pad2 = n => String(n).padStart(2, '0');
            return `${bj.getUTCFullYear()}-${pad2(bj.getUTCMonth() + 1)}-${pad2(bj.getUTCDate())}T${pad2(bj.getUTCHours())}:${pad2(bj.getUTCMinutes())}:${pad2(bj.getUTCSeconds())}+08:00`;
        }

        function resolveCleanTrackPage(customPage) {
            const raw = String(customPage || (typeof window !== 'undefined' && window.location?.pathname) || '/zh/').trim();
            const noQuery = raw.split('?')[0].split('#')[0] || '/zh/';
            return noQuery.startsWith('/') ? noQuery.slice(0, 80) : `/${noQuery.slice(0, 79)}`;
        }

        function trackEvent(eventName, opts = {}) {
            const ev = String(eventName || '').trim();
            if (!ALLOWED_TRACK_EVENTS.has(ev)) return null;
            const rawCode = String(opts.code || '').trim();
            const payload = {
                event: ev,
                ts: formatBeijingIso(fundNow()),
                page: resolveCleanTrackPage(opts.page),
                code: /^\d{6}$/.test(rawCode) ? rawCode : '',
                isDemo: Boolean(opts.isDemo !== undefined ? opts.isDemo : demoMode.value)
            };
            recentTrackedEvents.push(payload);
            if (recentTrackedEvents.length > 50) recentTrackedEvents.shift();
            try {
                const body = JSON.stringify(payload);
                if (opts.beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && typeof Blob !== 'undefined') {
                    navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' }));
                } else if (typeof fetch === 'function') {
                    Promise.resolve(fetch('/api/event', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body,
                        keepalive: true
                    })).catch(() => {});
                }
            } catch {}
            return payload;
        }

        function trackPenetrationOnce(primaryCode = '') {
            const nowMs = Date.now();
            if (nowMs - lastPenetrationTrackAt < 600) return;
            lastPenetrationTrackAt = nowMs;
            trackEvent('penetration_run', { code: primaryCode || overlapItems.value[0]?.code || '' });
        }

        function recordPushSubscribe(code = '') {
            return trackEvent('push_subscribe', { code });
        }

        // ===== P1-3 可选端到端加密同步码（默认关闭，非账号系统） =====
        const syncModalOpen = ref(false);
        const syncBusy = ref(false);
        const syncError = ref('');
        const syncCodeValue = ref('');
        const syncExpiresAt = ref('');
        const syncRestoreInput = ref('');
        const syncQrSvg = computed(() => {
            if (!syncCodeValue.value) return '';
            return renderQrCodeSvg(`https://113688.xyz/zh/#sync=${syncCodeValue.value}`, 136);
        });

        function openSyncModal(prefillCode = '') {
            syncError.value = '';
            if (!syncCodeValue.value) {
                try {
                    const saved = JSON.parse(localStorage.getItem(SYNC_LAST_CODE_KEY) || 'null');
                    if (saved && saved.code) {
                        syncCodeValue.value = saved.code;
                        syncExpiresAt.value = saved.expiresAt || '';
                    }
                } catch {}
            }
            if (prefillCode) syncRestoreInput.value = prefillCode;
            syncModalOpen.value = true;
        }

        function closeSyncModal() {
            syncModalOpen.value = false;
            syncError.value = '';
        }

        async function generateEncryptedSyncCode() {
            if (syncBusy.value || demoMode.value || holdings.value.length === 0) return;
            syncBusy.value = true;
            syncError.value = '';
            try {
                if (typeof crypto === 'undefined' || !crypto.subtle) {
                    throw new Error('当前浏览器环境不支持 Web Crypto 端到端加密（需 HTTPS）');
                }
                const payload = {
                    v: 1,
                    exportedAt: new Date(fundNow()).toISOString(),
                    holdings: holdings.value.map(h => ({
                        code: h.code,
                        name: h.name || '',
                        shares: safeNum(h.shares),
                        costPrice: safeNum(h.costPrice),
                        costAmount: safeNum(h.costAmount),
                        group: h.group || '',
                        inputMode: h.inputMode || 'amount',
                        baselineNAV: h.baselineNAV || 0,
                        baselineProfit: h.baselineProfit ?? 0,
                        baselineAt: h.baselineAt || ''
                    })),
                    groups: Array.isArray(workspace.groups.value) ? workspace.groups.value.slice() : [],
                    clearedPositions: Array.isArray(clearedPositions.value) ? clearedPositions.value.slice() : []
                };
                const enc = await encryptSyncPayload(payload);
                const res = await fetch('/api/sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id: enc.id,
                        iv: enc.iv,
                        ciphertext: enc.ciphertext,
                        deleteTokenHash: enc.deleteTokenHash
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.ok) throw new Error(data.error || '同步密文保存失败，请重试');
                syncCodeValue.value = enc.code;
                syncExpiresAt.value = data.expiresAt || '';
                try {
                    localStorage.setItem(SYNC_LAST_CODE_KEY, JSON.stringify({ code: enc.code, expiresAt: syncExpiresAt.value }));
                } catch {}
                markBackupOrSyncDone();
                showToast('加密同步码已生成（仅本机持有密钥，30 天有效）', 'success');
            } catch (err) {
                syncError.value = err?.message || '生成同步码失败';
            } finally {
                syncBusy.value = false;
            }
        }

        async function restoreFromSyncCode() {
            if (syncBusy.value) return;
            const parsed = parseSyncCodeString(syncRestoreInput.value);
            if (!parsed) {
                syncError.value = '同步码格式无效，应类似 HV1-16位编号-密钥';
                return;
            }
            syncBusy.value = true;
            syncError.value = '';
            try {
                const res = await fetch(`/api/sync/${parsed.id}`, { cache: 'no-store' });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.ok) throw new Error('同步码不存在、已过期或已被删除');
                const plain = await decryptSyncPayload(parsed.keyB64, data.iv, data.ciphertext);
                if (!plain || !Array.isArray(plain.holdings) || plain.holdings.length === 0) {
                    throw new Error('解密后的持仓数据为空');
                }
                const restored = plain.holdings.map(normalizeHoldingRecord).filter(h => /^\d{6}$/.test(h.code));
                if (!restored.length) throw new Error('未识别到有效基金记录');
                demoMode.value = false;
                holdings.value = restored;
                saveHoldings(restored);
                if (Array.isArray(plain.groups) && plain.groups.length && workspace.groups) {
                    const mergedGroups = [...new Set([...(workspace.groups.value || []), ...plain.groups])];
                    workspace.groups.value = mergedGroups;
                }
                if (Array.isArray(plain.clearedPositions)) {
                    const restoredCleared = plain.clearedPositions
                        .map((item, idx) => normalizeClearedPositionRecord(item, idx))
                        .filter(Boolean)
                        .slice(0, 200);
                    clearedPositions.value = restoredCleared;
                    saveClearedPositions(restoredCleared);
                }
                syncRestoreInput.value = '';
                syncModalOpen.value = false;
                showToast(`已端到端解密并恢复 ${restored.length} 只持仓到本机`, 'success');
                refreshAll(true, true);
            } catch (err) {
                syncError.value = err?.message || '解密失败，请核对同步码是否完整';
            } finally {
                syncBusy.value = false;
            }
        }

        async function deleteEncryptedSyncCode(rawOverride = '') {
            if (syncBusy.value) return;
            const parsed = parseSyncCodeString(rawOverride || syncCodeValue.value);
            if (!parsed) {
                syncError.value = '请先提供有效的同步码再删除';
                return;
            }
            syncBusy.value = true;
            syncError.value = '';
            try {
                const delHash = await computeSyncDeleteTokenHash(syncB64UrlToBytes(parsed.keyB64));
                const res = await fetch(`/api/sync/${parsed.id}`, {
                    method: 'DELETE',
                    headers: { 'X-Sync-Delete-Token': delHash }
                });
                if (!res.ok && res.status !== 404) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.error || '删除失败');
                }
                if (!rawOverride || parsed.code === syncCodeValue.value) {
                    syncCodeValue.value = '';
                    syncExpiresAt.value = '';
                    try { localStorage.removeItem(SYNC_LAST_CODE_KEY); } catch {}
                }
                if (rawOverride) syncRestoreInput.value = '';
                showToast('已从服务器物理删除该同步码密文', 'success');
            } catch (err) {
                syncError.value = err?.message || '删除云端密文失败';
            } finally {
                syncBusy.value = false;
            }
        }

        async function copySyncCode() {
            if (!syncCodeValue.value) return;
            try {
                await navigator.clipboard.writeText(syncCodeValue.value);
                showToast('同步码已复制', 'success');
            } catch {
                showToast('请手动选中同步码复制', 'info');
            }
        }

        async function copySyncLink() {
            if (!syncCodeValue.value) return;
            try {
                await navigator.clipboard.writeText(`https://113688.xyz/zh/#sync=${syncCodeValue.value}`);
                showToast('加密换机链接已复制（密钥位于 # 片段，不经过服务器日志）', 'success');
            } catch {
                showToast('复制失败，请手动复制同步码', 'info');
            }
        }

        // ===== P1-2 PWA 桌面安装引导（仅第 2 次访问或刚录完持仓出现一次，被拒后 30 天内不弹） =====
        const pwaPromptVisible = ref(false);
        const pwaPromptMode = ref('native'); // 'native' | 'ios'
        let pwaDeferredPrompt = null;
        let pwaShownThisSession = false;
        let pwaVisitCount = 0;

        function isPwaStandalone() {
            try {
                if (typeof window === 'undefined') return false;
                if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
                if (typeof navigator !== 'undefined' && navigator.standalone === true) return true;
                return localStorage.getItem(PWA_INSTALLED_KEY) === '1';
            } catch { return false; }
        }

        function isIosSafariBrowser() {
            try {
                if (typeof navigator === 'undefined') return false;
                const ua = navigator.userAgent || '';
                return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
            } catch { return false; }
        }

        function readPwaDismissedUntil() {
            try { return Number(localStorage.getItem(PWA_DISMISSED_UNTIL_KEY) || '0') || 0; } catch { return 0; }
        }

        function maybeShowPwaPrompt(trigger = 'visit') {
            if (pwaShownThisSession) return false;
            const hasNative = Boolean(pwaDeferredPrompt);
            const hasIos = !hasNative && isIosSafariBrowser();
            const eligible = evaluatePwaPromptEligibility({
                visitCount: pwaVisitCount,
                trigger,
                nowMs: fundNow(),
                dismissedUntilMs: readPwaDismissedUntil(),
                isInstalled: isPwaStandalone(),
                canPrompt: hasNative || hasIos
            });
            if (!eligible) return false;
            pwaPromptMode.value = hasNative ? 'native' : 'ios';
            pwaPromptVisible.value = true;
            pwaShownThisSession = true;
            return true;
        }

        function dismissPwaPrompt() {
            pwaPromptVisible.value = false;
            try {
                localStorage.setItem(PWA_DISMISSED_UNTIL_KEY, String(fundNow() + PWA_DISMISS_COOLDOWN_MS));
            } catch {}
        }

        async function triggerPwaInstall() {
            if (!pwaDeferredPrompt) {
                dismissPwaPrompt();
                return;
            }
            const promptEvent = pwaDeferredPrompt;
            pwaDeferredPrompt = null;
            try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    pwaPromptVisible.value = false;
                    try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch {}
                    showToast('已添加到桌面，可随时全屏打开持仓视界', 'success');
                } else {
                    dismissPwaPrompt();
                }
            } catch {
                dismissPwaPrompt();
            }
        }

        function handleBeforeInstallPrompt(e) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            pwaDeferredPrompt = e;
            maybeShowPwaPrompt('visit');
        }

        function handleAppInstalled() {
            pwaPromptVisible.value = false;
            pwaDeferredPrompt = null;
            try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch {}
        }

        // ===== P1-1 Web Push 双触点订阅（交易日 14:30 / 20:45 · 仅传代码不传金额） =====
        const pushSupported = ref(typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window);
        const pushSubscribed = ref(false);
        const pushBusy = ref(false);
        let swRegistrationPromise = null;

        function urlBase64ToUint8Array(base64String) {
            const pad = '='.repeat((4 - (base64String.length % 4)) % 4);
            const b64 = (base64String + pad).replace(/-/g, '+').replace(/_/g, '/');
            const raw = atob(b64);
            const out = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
            return out;
        }

        async function ensureServiceWorkerRegistered() {
            if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
            if (!swRegistrationPromise) {
                swRegistrationPromise = navigator.serviceWorker.register('/zh/sw.js', { scope: '/zh/' }).catch(() => null);
            }
            return swRegistrationPromise;
        }

        async function syncPushSubscriptionCodes() {
            if (!pushSubscribed.value || demoMode.value) return;
            try {
                const reg = await ensureServiceWorkerRegistered();
                const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
                if (!sub) { pushSubscribed.value = false; return; }
                const codes = holdings.value.map(h => h.code).filter(c => /^\d{6}$/.test(c));
                await fetch('/api/push/subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subscription: sub.toJSON(), hasHoldings: codes.length > 0, codes })
                }).catch(() => {});
            } catch {}
        }

        async function togglePushSubscription() {
            if (pushBusy.value) return;
            if (!pushSupported.value) {
                showToast('当前浏览器暂不支持 Web Push，可先添加到桌面主屏幕后再试', 'info');
                return;
            }
            if (demoMode.value || holdings.value.length === 0) {
                showToast('请先录入真实持仓后再开启交易日提醒', 'info');
                return;
            }
            pushBusy.value = true;
            try {
                const reg = await ensureServiceWorkerRegistered();
                if (!reg || !reg.pushManager) throw new Error('Service Worker 未就绪');
                const existing = await reg.pushManager.getSubscription();
                if (pushSubscribed.value && existing) {
                    const ep = existing.endpoint;
                    await existing.unsubscribe();
                    await fetch('/api/push/unsubscribe', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ endpoint: ep })
                    }).catch(() => {});
                    pushSubscribed.value = false;
                    showToast('已关闭交易日 14:30 / 20:45 提醒', 'info');
                    return;
                }
                if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
                    showToast('浏览器已拦截通知权限，请在地址栏站点设置中允许通知', 'error');
                    return;
                }
                const perm = typeof Notification !== 'undefined' ? await Notification.requestPermission() : 'granted';
                if (perm !== 'granted') {
                    showToast('未授予通知权限，已取消开启', 'info');
                    return;
                }
                const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
                const keyData = await keyRes.json();
                if (!keyRes.ok || !keyData?.publicKey) throw new Error('暂无法获取推送公钥');
                const sub = existing || await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(keyData.publicKey)
                });
                const codes = holdings.value.map(h => h.code).filter(c => /^\d{6}$/.test(c));
                const subRes = await fetch('/api/push/subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subscription: sub.toJSON(), hasHoldings: codes.length > 0, codes })
                });
                if (!subRes.ok) throw new Error('订阅保存失败');
                pushSubscribed.value = true;
                recordPushSubscribe(codes[0] || '');
                showToast('已开启交易日 14:30 与 20:45 提醒（仅含涨跌/偏差%，不含金额）', 'success');
            } catch (err) {
                showToast(err?.message || '开启提醒失败，请稍后重试', 'error');
            } finally {
                pushBusy.value = false;
            }
        }
        const TABLE_DENSITY_KEY = 'jijin_table_density_v1';
        let initTableDensity = 'compact';
        try {
            const savedDensity = localStorage.getItem(TABLE_DENSITY_KEY);
            if (savedDensity === 'compact' || savedDensity === 'comfortable') initTableDensity = savedDensity;
        } catch {}
        const tableDensity = ref(initTableDensity);
        function setTableDensity(mode) {
            if (mode !== 'compact' && mode !== 'comfortable') return;
            tableDensity.value = mode;
            try { localStorage.setItem(TABLE_DENSITY_KEY, mode); } catch {}
        }
        function shortFundName(name) {
            const raw = String(name || '').trim();
            if (!raw) return '未知基金';
            let s = raw
                .replace(/\(QDII(?:-FOF)?\)/gi, '')
                .replace(/（QDII(?:-[A-Z]+)?）/gi, '')
                .replace(/\(LOF\)/gi, '')
                .replace(/（LOF）/gi, '')
                .replace(/人民币/g, '');
            const shareMatch = s.match(/([A-HXYI])$/i);
            const share = shareMatch ? shareMatch[1].toUpperCase() : '';
            if (share) s = s.slice(0, -1);
            s = s
                .replace(/发起式?/g, '')
                .replace(/灵活配置/g, '')
                .replace(/(?:混合型|股票型|债券型|指数型|混合|股票|型)$/g, '')
                .replace(/发起式?$/g, '')
                .trim();
            if (s.length >= 8) {
                s = s
                    .replace(/主题/g, '')
                    .replace(/智选/g, '')
                    .replace(/勘探及生产/g, '')
                    .replace(/行业/g, '');
            }
            if (s.length > 10) {
                s = s
                    .replace(/精选|优选|优势/g, '')
                    .replace(/纳斯达克/g, '纳指')
                    .replace(/指数增强/g, '指增')
                    .replace(/成份/g, '')
                    .replace(/指数/g, '')
                    .replace(/联接/g, '')
                    .replace(/中证|国证|上证/g, '');
            }
            return (s || raw) + share;
        }
        const reportCardOpen = ref(false);
        const reportCardTab = ref('closing');
        const reportCardTheme = ref('dark');
        const reportCardHideAmounts = ref(true);
        const singleFundCardCode = ref('');
        const reportCanvas = ref(null);
        const reportOverlapLoading = ref(false);

        // P2 状态：回撤静坐室 & 定投 108 挑战
        const p2 = typeof FundP2 !== 'undefined' ? FundP2 : null;
        const zenProfile = ref(p2 ? p2.loadZenProfile() : { sid: 'zen_local', alias: '静坐行者', avatar: 0, resistedCount: 0, totalSessions: 0 });
        const meditationOpen = ref(false);
        const meditationRoomCode = ref('all');
        const meditationSecondsLeft = ref(60);
        const meditationRunning = ref(false);
        const meditationCompleted = ref(false);
        const meditationSoundEnabled = ref(true);
        const meditationPresence = reactive({ roomLiveCount: 1, totalLiveCount: 1, todayCompleted: 0, totalCompleted: 0, sitters: [] });
        const meditationDrawdownMap = reactive({});
        const meditationQuotes = reactive({});
        let meditationBreathTimer = null;
        let meditationHeartbeatTimer = null;

        const dca108State = ref(p2 ? p2.loadDca108State() : { defaultAmount: 500, defaultFundCode: '', defaultFundName: '', soundEnabled: true, records: [] });
        const dca108Form = reactive({
            amount: dca108State.value.defaultAmount || 500,
            fundCode: dca108State.value.defaultFundCode || '',
            mood: p2 ? p2.DCA108_MOODS[0] : '按计划执行'
        });
        const dca108BackfillCount = ref('12');
        const dca108BackfillAmount = ref('500');

        // 公开工具站扩展状态
        const quickSearchInput = ref('');
        const publicFundNames = reactive({});

        const HOT_FUNDS_CATALOG = [
            { code: '005827', name: '易方达蓝筹精选混合', category: '主动偏股', categories: ['主动偏股'], themes: ['消费白酒', '港股互联网'], shareClass: '' },
            { code: '012348', name: '天弘恒生科技ETF联接A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'A' },
            { code: '000961', name: '天弘沪深300ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '002611', name: '博时黄金ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'C' },
            { code: '018125', name: '永赢先进制造智选混合发起C', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造'], shareClass: 'C' },
            { code: '161725', name: '招商中证白酒指数(LOF)A', category: '指数基金', categories: ['指数基金'], themes: ['消费白酒'], shareClass: 'A' },
            { code: '001875', name: '前海开源沪港深优势精选混合A', category: '港股/跨境', categories: ['港股/跨境', '主动偏股'], themes: ['港股互联网', '黄金贵金属'], shareClass: 'A' },
            { code: '320007', name: '诺安成长混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['科技芯片'], shareClass: 'A' },
            { code: '001594', name: '天弘中证银行ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['金融红利'], shareClass: 'A' },
            { code: '011452', name: '华泰柏瑞质量成长C', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造', '科技芯片'], shareClass: 'C' },
            { code: '003095', name: '中欧医疗健康混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['医药医疗'], shareClass: 'A' },
            { code: '008888', name: '华夏国证半导体芯片ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '012414', name: '招商中证白酒指数(LOF)C', category: '指数基金', categories: ['指数基金'], themes: ['消费白酒'], shareClass: 'C' },
            { code: '017519', name: '汇添富北证50成份指数A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '000248', name: '汇添富中证主要消费ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['消费白酒'], shareClass: 'A' },
            { code: '001618', name: '天弘中证电子ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '110011', name: '易方达优质精选混合(QDII)', category: '港股/跨境', categories: ['港股/跨境', '主动偏股'], themes: ['消费白酒', '港股互联网'], shareClass: '' },
            { code: '001630', name: '天弘中证计算机ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '025491', name: '平安中证卫星产业ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['高端制造', '科技芯片'], shareClass: 'C' },
            { code: '001180', name: '广发医药卫生联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['医药医疗'], shareClass: 'A' },
            { code: '001156', name: '申万菱信新能源汽车主题灵活配置混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造'], shareClass: 'A' },
            { code: '014193', name: '汇添富中证芯片产业指数增强发起式A', category: '指数基金', categories: ['指数基金'], themes: ['科技芯片'], shareClass: 'A' },
            { code: '013841', name: '银华集成电路混合C', category: '主动偏股', categories: ['主动偏股'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '161121', name: '易方达中证银行ETF联接(LOF)A', category: 'ETF联接', categories: ['ETF联接', '指数基金'], themes: ['金融红利'], shareClass: 'A' },
            { code: '018853', name: '博时标普石油天然气勘探及生产精选行业指数发起(QDII)C人民币', category: '港股/跨境', categories: ['港股/跨境', '指数基金'], themes: ['美股海外'], shareClass: 'C' },
            { code: '029389', name: '中银添利债券发起Y', category: '债券固收', categories: ['债券固收'], themes: ['债券固收'], shareClass: '' },
            { code: '110020', name: '易方达沪深300ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '005918', name: '天弘沪深300ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'C' },
            { code: '160706', name: '嘉实沪深300ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '000311', name: '景顺长城沪深300指数增强A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '161017', name: '富国中证500指数增强(LOF)A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '110026', name: '易方达创业板ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '高端制造'], shareClass: 'A' },
            { code: '004744', name: '易方达创业板ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '高端制造'], shareClass: 'C' },
            { code: '011608', name: '易方达上证科创50联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '科技芯片'], shareClass: 'A' },
            { code: '011609', name: '易方达上证科创50联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '科技芯片'], shareClass: 'C' },
            { code: '022430', name: '华夏中证A500ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '007467', name: '华泰柏瑞中证红利低波ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['金融红利'], shareClass: 'C' },
            { code: '270042', name: '广发纳斯达克100ETF联接人民币(QDII)A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '科技芯片'], shareClass: 'A' },
            { code: '006479', name: '广发纳斯达克100ETF联接人民币(QDII)C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '科技芯片'], shareClass: 'C' },
            { code: '050025', name: '博时标普500ETF联接A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '宽基指数'], shareClass: 'A' },
            { code: '017436', name: '华宝纳斯达克精选股票发起式(QDII)A', category: '港股/跨境', categories: ['港股/跨境', '主动偏股'], themes: ['美股海外', '科技芯片'], shareClass: 'A' },
            { code: '017091', name: '景顺长城纳斯达克科技ETF联接(QDII)A人民币', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '科技芯片'], shareClass: 'A' },
            { code: '164906', name: '交银中证海外中国互联网指数(LOF)A', category: '指数基金', categories: ['指数基金', '港股/跨境'], themes: ['港股互联网'], shareClass: 'A' },
            { code: '006327', name: '易方达中证海外互联网50ETF联接(QDII)A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网'], shareClass: 'A' },
            { code: '012349', name: '天弘恒生科技ETF联接C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'C' },
            { code: '013403', name: '华夏恒生科技ETF发起式联接(QDII)C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'C' },
            { code: '000216', name: '华安黄金ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'A' },
            { code: '000217', name: '华安黄金ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'C' },
            { code: '004253', name: '国泰黄金ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'C' },
            { code: '001595', name: '天弘中证银行ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['金融红利'], shareClass: 'C' },
            { code: '007301', name: '国联安中证半导体ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '019455', name: '华泰柏瑞中韩半导体ETF发起式联接(QDII)C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '018124', name: '永赢先进制造智选混合发起A', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造'], shareClass: 'A' },
            { code: '014880', name: '天弘中证机器人ETF发起联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['高端制造', '科技芯片'], shareClass: 'A' },
            { code: '012769', name: '华夏中证动漫游戏ETF发起式联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '012831', name: '南方中证新能源ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['高端制造'], shareClass: 'A' },
            { code: '003096', name: '中欧医疗健康混合C', category: '主动偏股', categories: ['主动偏股'], themes: ['医药医疗'], shareClass: 'C' },
            { code: '161726', name: '招商国证生物医药指数(LOF)A', category: '指数基金', categories: ['指数基金'], themes: ['医药医疗'], shareClass: 'A' },
            { code: '012417', name: '招商国证生物医药指数(LOF)C', category: '指数基金', categories: ['指数基金'], themes: ['医药医疗'], shareClass: 'C' },
            { code: '163406', name: '兴全合润混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造', '消费白酒'], shareClass: 'A' }
        ];
        const hotFundsList = ref(HOT_FUNDS_CATALOG);

        const SCREENER_CATEGORIES = ['全部', 'ETF联接', '指数基金', '主动偏股', '港股/跨境', '债券固收'];
        const SCREENER_THEMES = ['全部', '科技芯片', '消费白酒', '医药医疗', '港股互联网', '美股海外', '宽基指数', '高端制造', '黄金贵金属', '金融红利', '债券固收'];
        const SCREENER_SHARES = [
            { value: '全部', label: '全部份额' },
            { value: 'A', label: 'A类' },
            { value: 'C', label: 'C类' }
        ];
        const screenerCategory = ref('全部');
        const screenerTheme = ref('全部');
        const screenerShareClass = ref('全部');
        const screenerKeyword = ref('');
        const screenerSort = ref('gainDesc');
        const screenerFiltersOpen = ref(false);
        const selectedBoardShareClass = reactive({});
        const overlapExpanded = ref(false);
        const activeWorkspaceTab = ref('portfolio');
        const HASH_TAB_MAP = {
            '#my-holdings': 'portfolio',
            '#calm-room': 'portfolio',
            '#dca-108': 'portfolio',
            '#fund-screener': 'board',
            '#fund-overlap': 'overlap'
        };
        function switchWorkspaceTab(tab, updateHash = false) {
            if (!['portfolio', 'board', 'overlap'].includes(tab)) return;
            const prevTab = activeWorkspaceTab.value;
            activeWorkspaceTab.value = tab;
            if (tab === 'overlap') {
                overlapExpanded.value = true;
                if (prevTab !== 'overlap' && overlapItems.value.length >= 2) {
                    trackPenetrationOnce(overlapItems.value[0]?.code || '');
                }
            }
            if (updateHash && typeof window !== 'undefined' && window.history?.replaceState) {
                const hash = tab === 'board' ? '#fund-screener' : (tab === 'overlap' ? '#fund-overlap' : '#my-holdings');
                try { window.history.replaceState(null, '', window.location.pathname + window.location.search + hash); } catch {}
            }
        }
        function syncTabFromHash() {
            try {
                const hash = typeof window !== 'undefined' ? window.location.hash : '';
                const mapped = HASH_TAB_MAP[hash];
                if (mapped) switchWorkspaceTab(mapped);
            } catch {}
        }
        function closeClosestDetails(event) {
            const details = event?.currentTarget?.closest?.('details');
            if (details) details.open = false;
        }
        function handleGlobalDetailsClick(event) {
            if (typeof document === 'undefined' || !document.querySelectorAll) return;
            const target = event?.target;
            document.querySelectorAll('details.more-actions-menu[open]').forEach((el) => {
                if (!target || !el.contains(target)) el.open = false;
            });
        }
        const dca108Expanded = ref(false);
        const CALM_THRESHOLD_KEY = 'jijin_calm_threshold_v1';
        let initCalmThreshold = -1.5;
        try {
            const savedTh = Number(localStorage.getItem(CALM_THRESHOLD_KEY));
            if (Number.isFinite(savedTh) && savedTh <= -0.5 && savedTh >= -10) initCalmThreshold = savedTh;
        } catch {}
        const calmThresholdPct = ref(initCalmThreshold);
        function setCalmThreshold(val) {
            const num = Number(val);
            if (!Number.isFinite(num) || num > -0.5 || num < -10) return;
            calmThresholdPct.value = num;
            try { localStorage.setItem(CALM_THRESHOLD_KEY, String(num)); } catch {}
        }
        const activeScreenerFilterCount = computed(() =>
            (screenerCategory.value !== '全部' ? 1 : 0)
            + (screenerTheme.value !== '全部' ? 1 : 0)
            + (screenerShareClass.value !== '全部' ? 1 : 0)
        );
        const hasActiveScreenerFilters = computed(() =>
            screenerCategory.value !== '全部'
            || screenerTheme.value !== '全部'
            || screenerShareClass.value !== '全部'
            || Boolean(screenerKeyword.value.trim())
            || screenerSort.value !== 'gainDesc'
        );
        function resetScreenerFilters() {
            screenerCategory.value = '全部';
            screenerTheme.value = '全部';
            screenerShareClass.value = '全部';
            screenerKeyword.value = '';
            screenerSort.value = 'gainDesc';
        }
        const screenerRows = computed(() => {
            const byCode = new Map(hotBoard.value.map(row => [row.code, row]));
            return HOT_FUNDS_CATALOG.map(item => {
                const live = byCode.get(item.code);
                return live ? { ...item, ...live } : { ...item, hasData: false, percent: null, isOfficial: false, time: '' };
            });
        });
        const filteredHotBoard = computed(() => filterAndSortFundBoard(screenerRows.value, {
            category: screenerCategory.value,
            theme: screenerTheme.value,
            shareClass: screenerShareClass.value,
            keyword: screenerKeyword.value,
            sortBy: screenerSort.value
        }));
        const groupedHotBoard = computed(() => (
            typeof groupFundBoardByShareClass === 'function'
                ? groupFundBoardByShareClass(filteredHotBoard.value, selectedBoardShareClass, screenerShareClass.value)
                : filteredHotBoard.value
        ));
        const displayedHotBoard = computed(() => (
            hotBoardExpanded.value ? groupedHotBoard.value : groupedHotBoard.value.slice(0, 10)
        ));
        function selectBoardShareVariant(groupKey, shareClass) {
            if (!groupKey || !shareClass) return;
            selectedBoardShareClass[groupKey] = shareClass;
        }
        function formatBoardTime(row) {
            if (typeof formatBoardQuoteTimeLabel === 'function') {
                return formatBoardQuoteTimeLabel(row);
            }
            if (!row || !row.hasData) return '';
            return (row.isOfficial ? '净值 ' : '估值 ') + (row.time || '');
        }

        const OVERLAP_PRESETS = [
            { id: 'liquor', label: '白酒消费重叠体检', codes: ['005827', '161725', '110011'] },
            { id: 'tech', label: '科技芯片赛道体检', codes: ['320007', '014193', '013841'] },
            { id: 'balanced', label: '宽基+黄金+蓝筹均衡对照', codes: ['000961', '002611', '005827'] }
        ];
        const overlapItems = ref([]);
        const overlapCodeInput = ref('');
        const overlapLoading = ref(false);
        const overlapErrors = reactive({});
        const overlapStockQuotes = reactive({});

        function resolveFundName(code) {
            if (publicFundNames[code]) return publicFundNames[code];
            const est = fundEstimates[code];
            if (est && est.name) return est.name;
            const held = holdings.value.find(h => h.code === code);
            if (held && held.name) return held.name;
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === code);
            return hot ? hot.name : `基金 ${code}`;
        }
        function isInOverlap(code) {
            return overlapItems.value.some(item => item.code === code);
        }
        const overlapReport = computed(() => {
            const enriched = overlapItems.value.map(item => {
                const est = fundEstimates[item.code] || boardEstimates[item.code] || null;
                const hb = hotBoard.value.find(row => row.code === item.code) || null;
                const disclosure = workspace.detailCache[item.code]?.disclosure || getCachedStructuralProfile(item.code)?.disclosure || null;
                const nav = est && est.gsz > 0 ? est.gsz : null;
                const percent = est && Number.isFinite(Number(est.gszzl))
                    ? Number(est.gszzl)
                    : (hb && hb.hasData ? hb.percent : null);
                return {
                    code: item.code,
                    name: (est && est.name) || item.name || resolveFundName(item.code),
                    amount: item.amount,
                    disclosure,
                    nav,
                    percent,
                    isEstimate: est ? est.source !== 'official' : (hb ? !hb.isOfficial : false),
                    time: est ? est.gztime : (hb ? hb.time : ''),
                    error: overlapErrors[item.code] || ''
                };
            });
            return analyzeFundOverlap(enriched);
        });
        const overlapVerdictClass = computed(() => {
            const lvl = overlapReport.value.summary.concentrationLevel;
            if (lvl === '高集中') return 'high';
            if (lvl === '中度集中') return 'medium';
            return 'low';
        });
        function formatOverlapLevel(level) {
            return ({ high: '高度重合', medium: '中度重合', low: '分散良好', limited: 'ETF联接待穿透' })[level] || '分散良好';
        }
        function overlapAmountValue(code) {
            const item = overlapItems.value.find(x => x.code === code);
            return item && item.amount !== '' && item.amount !== null && item.amount !== undefined ? item.amount : '';
        }
        function updateOverlapAmount(code, value) {
            const item = overlapItems.value.find(x => x.code === code);
            if (item) item.amount = value === '' ? '' : value;
        }
        function resetOverlapEqualWeights() {
            overlapItems.value = overlapItems.value.map(item => ({ ...item, amount: '' }));
        }
        function clearOverlapFunds() {
            overlapItems.value = [];
        }
        function removeOverlapFund(code) {
            overlapItems.value = overlapItems.value.filter(item => item.code !== code);
        }
        async function loadOverlapData(codes, force = false) {
            const targets = [...new Set((codes || []).filter(c => /^\d{6}$/.test(c)))];
            if (!targets.length) return;
            if (overlapItems.value.length >= 2) {
                trackPenetrationOnce(overlapItems.value[0]?.code || targets[0] || '');
            }
            overlapLoading.value = true;
            try {
                const posTasks = targets.map(async code => {
                    if (!workspace.detailCache[code]) workspace.detailCache[code] = {};
                    const state = workspace.detailCache[code];
                    if (!force && state.disclosure) {
                        overlapErrors[code] = '';
                        return;
                    }
                    if (!force) {
                        const cached = getCachedStructuralProfile(code);
                        if (cached && cached.disclosure) {
                            state.disclosure = cached.disclosure;
                            overlapErrors[code] = '';
                            return;
                        }
                    }
                    try {
                        const payload = await fetchFundMobileData('FundMNInverstPosition', code);
                        state.disclosure = normalizeFundHoldings(payload);
                        overlapErrors[code] = '';
                    } catch {
                        overlapErrors[code] = '季报重仓获取失败，可稍后刷新重试';
                    }
                });

                const needEstCodes = force
                    ? targets
                    : targets.filter(c => {
                        const cur = fundEstimates[c] || boardEstimates[c];
                        return !cur || !cur.gsz;
                    });
                const estTask = needEstCodes.length
                    ? Promise.allSettled([
                        fetchSinaEstimates(needEstCodes),
                        fetchOfficialEstimates(needEstCodes),
                        fetchSmartFundEstimates(needEstCodes, { baseEstimates: officialFundNAVs, marketOpen: isTradingTime.value, triggerCalibration: false })
                    ]).then(([sinaRes, offRes, smartRes]) => {
                        const sinaMap = sinaRes.status === 'fulfilled' ? sinaRes.value : {};
                        const offMap = offRes.status === 'fulfilled' ? offRes.value : {};
                        const smartMap = smartRes.status === 'fulfilled' ? smartRes.value : {};
                        needEstCodes.forEach(code => {
                            if (offMap[code]) cacheFundEstimate(code, offMap[code]);
                            if (sinaMap[code]) cacheFundEstimate(code, sinaMap[code]);
                            if (smartMap[code]) cacheFundEstimate(code, smartMap[code]);
                            const latest = fundEstimates[code];
                            if (latest && latest.name) {
                                publicFundNames[code] = latest.name;
                                const entry = overlapItems.value.find(x => x.code === code);
                                if (entry) entry.name = latest.name;
                            }
                        });
                    })
                    : Promise.resolve();

                // 先等重仓披露就绪并立刻拉重仓股实时涨跌，不阻塞在多路估值上
                await Promise.allSettled(posTasks);
                const stockRows = overlapReport.value.mergedStocks.slice(0, 20).filter(s => s.txSymbol || s.symbol);
                const quoteTask = stockRows.length
                    ? fetchHoldingQuotes(stockRows).then(quotes => {
                        Object.entries(quotes).forEach(([sym, quote]) => {
                            overlapStockQuotes[sym] = quote;
                        });
                    }).catch(() => {})
                    : Promise.resolve();

                await Promise.allSettled([quoteTask, estTask]);
            } finally {
                overlapLoading.value = false;
            }
        }
        function addOverlapFunds(entries, scrollToPanel = false) {
            const addedCodes = [];
            for (const raw of entries) {
                const code = typeof raw === 'string' ? raw : raw.code;
                if (!/^\d{6}$/.test(code) || isInOverlap(code)) continue;
                if (overlapItems.value.length >= 6) {
                    showToast('重仓对比台最多支持 6 只基金', 'info');
                    break;
                }
                const amount = typeof raw === 'object' && raw.amount > 0 ? Number(raw.amount.toFixed(2)) : '';
                overlapItems.value.push({ code, name: (typeof raw === 'object' && raw.name) || resolveFundName(code), amount });
                addedCodes.push(code);
            }
            if (addedCodes.length) {
                overlapExpanded.value = true;
                loadOverlapData(addedCodes);
            }
            if (scrollToPanel) {
                nextTick(() => document.getElementById('fund-overlap')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            }
        }
        function toggleOverlapFund(code) {
            if (isInOverlap(code)) {
                removeOverlapFund(code);
                showToast(`已从重仓对比台移除 ${code}`, 'info');
                return;
            }
            if (overlapItems.value.length >= 6) {
                showToast('对比台已满 6 只，请先移除一只后再添加', 'info');
                return;
            }
            addOverlapFunds([code]);
            showToast(`已将 ${resolveFundName(code)} 加入重仓对比`, 'success');
        }
        function addOverlapFromInput() {
            const q = overlapCodeInput.value.trim();
            if (!q) return;
            let code = '';
            if (/^\d{6}$/.test(q)) {
                code = q;
            } else {
                const match = HOT_FUNDS_CATALOG.find(h => h.name.includes(q) || h.code.includes(q));
                if (match) code = match.code;
            }
            if (!code) {
                showToast('请输入有效的 6 位基金代码，或榜单内基金简称', 'info');
                return;
            }
            if (isInOverlap(code)) {
                showToast(`${code} 已在重仓对比台中`, 'info');
                overlapCodeInput.value = '';
                return;
            }
            if (overlapItems.value.length >= 6) {
                showToast('对比台最多同时对比 6 只基金', 'info');
                return;
            }
            overlapCodeInput.value = '';
            addOverlapFunds([code]);
        }
        function applyOverlapPreset(preset) {
            overlapExpanded.value = true;
            overlapItems.value = preset.codes.map(code => ({ code, name: resolveFundName(code), amount: '' }));
            loadOverlapData(preset.codes);
        }
        function importHoldingsToOverlap() {
            const list = metrics.value.slice(0, 6).map(m => ({
                code: m.code,
                name: m.name || resolveFundName(m.code),
                amount: m.currentValue > 0 ? m.currentValue : m.costAmount
            }));
            if (list.length < 2) {
                showToast('需要至少 2 只本地持仓才能导入对比', 'info');
                return;
            }
            overlapExpanded.value = true;
            overlapItems.value = list;
            loadOverlapData(list.map(x => x.code));
            showToast(`已导入 ${list.length} 只持仓计算重仓穿透`, 'success');
        }
        function compareFilteredTop() {
            const top = groupedHotBoard.value.slice(0, 4).map(row => row.code);
            if (top.length < 2) {
                showToast('当前筛选结果不足 2 只，请放宽条件', 'info');
                return;
            }
            switchWorkspaceTab('overlap');
            overlapExpanded.value = true;
            overlapItems.value = top.map(code => ({ code, name: resolveFundName(code), amount: '' }));
            loadOverlapData(top);
            nextTick(() => document.getElementById('fund-overlap')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }
        function refreshOverlapData() {
            if (!overlapItems.value.length || overlapLoading.value) return;
            loadOverlapData(overlapItems.value.map(x => x.code), true);
        }

        const currentDetailTitle = computed(() => {
            const code = workspace.detailCode.value;
            if (!code) return '';
            if (workspace.selectedHolding.value && workspace.selectedHolding.value.name) {
                return `${workspace.selectedHolding.value.name} (${code})`;
            }
            if (publicFundNames[code]) {
                return `${publicFundNames[code]} (${code})`;
            }
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === code);
            if (hot) return `${hot.name} (${code})`;
            return `基金 ${code}`;
        });

        const detailModelSummary = computed(() => {
            const code = workspace.detailCode.value;
            if (!code) return null;
            const est = fundEstimates[code] || null;
            const dState = workspace.detailState.value || {};
            const profile = dState.profile || getCachedStructuralProfile(code) || null;
            const cal = est?.calibrationInfo || dState.calibration || getCachedFundCalibration(code) || null;
            if (!est && !profile && !cal) return null;

            const modelLabel = est?.modelLabel
                || (profile?.disclosure?.etfSymbol ? '目标ETF穿透'
                : (profile?.indexCode ? '标的指数映射'
                : (cal?.mode === 'style' ? '风格回归穿透'
                : (profile?.disclosure?.rows?.length ? '前十重仓穿透' : fundObservationSource(est?.source)))));
            const driftSuspected = Boolean(est?.driftSuspected || cal?.driftSuspected);
            const confidence = est?.confidence || cal?.confidence || (profile?.disclosure?.etfSymbol ? 'high' : 'medium');
            const confidenceClass = (driftSuspected || confidence === 'low') ? 'low' : (confidence === 'high' ? 'high' : 'medium');
            const confidenceText = driftSuspected ? '低置信 · 疑似调仓'
                : (confidence === 'high' ? '高置信' : (confidence === 'low' ? '低置信' : '中置信'));

            let positionText = '';
            if (profile?.disclosure?.etfSymbol) {
                const etfLabel = profile.disclosure.linkedETF || profile.disclosure.etfCode;
                const pct = Number.isFinite(profile.fundRatio) ? profile.fundRatio : profile.stockRatio;
                positionText = `跟踪 ${etfLabel}${Number.isFinite(pct) ? `（仓位 ${pct.toFixed(1)}%）` : ''}`;
            } else if (profile?.indexCode) {
                const idxLabel = profile.indexName || profile.indexCode;
                positionText = `标的 ${idxLabel}${Number.isFinite(profile.stockRatio) ? ` · 股票 ${profile.stockRatio.toFixed(1)}%` : ''}`;
            } else if (profile) {
                const parts = [];
                if (Number.isFinite(profile.stockRatio)) parts.push(`股票仓位 ${profile.stockRatio.toFixed(1)}%`);
                if (cal?.mode === 'style' && Array.isArray(cal.factors)) {
                    const topFac = cal.factors.slice().sort((a, b) => Math.abs(b.beta) - Math.abs(a.beta))[0];
                    if (topFac) parts.push(`主暴露 ${topFac.name} ${topFac.beta >= 0 ? '+' : ''}${topFac.beta.toFixed(2)}`);
                } else if (Number.isFinite(est?.coveredWeight)) {
                    parts.push(`前十实时覆盖 ${est.coveredWeight.toFixed(1)}%`);
                }
                positionText = parts.join(' · ');
            }

            const calibrationText = cal
                ? (cal.mode === 'style'
                    ? `${cal.sampleDays}日4因子拟合 · R² ${cal.r2.toFixed(2)} · 近10日MAE ${cal.mae10.toFixed(2)}%`
                    : `${cal.sampleDays}日样本 · R² ${cal.r2.toFixed(2)} · 近10日MAE ${cal.mae10.toFixed(2)}% · β ${cal.beta1.toFixed(2)}${cal.beta2 ? ` / ${cal.beta2.toFixed(2)}` : ''}`)
                : '';

            return {
                modelLabel: modelLabel || '盘中估算',
                confidenceClass,
                confidenceText,
                positionText,
                calibrationText,
                driftSuspected,
                anomalyFiltered: Boolean(est?.anomalyFiltered)
            };
        });

        function updatePageSeo(code, name) {
            const ssrRe = /^(005827|012348|000961|002611|018125|161725|001875|320007|001594|011452|003095|008888|012414|017519|000248|001618|110011|001630|025491|001180|001156|014193|013841|161121|018853|029389|110020|005918|160706|000311|161017|110026|004744|011608|011609|022430|007467|270042|006479|050025|017436|017091|164906|006327|012349|013403|000216|000217|004253|001595|007301|019455|018124|014880|012769|012831|003096|161726|012417|163406)$/;
            const relPath = ssrRe.test(code) ? `/zh/fund/${code}.html` : `/zh/?code=${code}`;
            const canonical = document.querySelector('link[rel="canonical"]');
            if (canonical) canonical.setAttribute('href', `https://113688.xyz${relPath}`);
            const fundLabel = name ? `${code} ${name}` : `${code} 基金`;
            document.title = `${fundLabel} 最新净值与盘中估值（免登录）| 持仓视界`;
            const descEl = document.querySelector('meta[name="description"]');
            if (descEl) {
                descEl.setAttribute('content', `${fundLabel} 最新正式净值、历史净值走势与盘中估值查询，免费免登录支持前十大重仓股贡献穿透与估值偏差复盘。盘中估值仅供参考，以基金公司公布净值为准。`);
            }
            return relPath;
        }

        function restoreDefaultSeo() {
            const canonical = document.querySelector('link[rel="canonical"]');
            if (canonical) canonical.setAttribute('href', 'https://113688.xyz/zh/');
            document.title = '基金实时估值与净值查询（免登录）- 重仓穿透与持仓对账 | 持仓视界';
            const descEl = document.querySelector('meta[name="description"]');
            if (descEl) {
                descEl.setAttribute('content', '免费免登录查场外基金盘中参考估值与最新净值：支持任意 6 位代码、截图本地导入持仓、前十大重仓穿透及晚间官方净值偏差对账，数据仅存本机，仅供参考。');
            }
        }

        function openFundByCode(code, pushUrl = true) {
            const cleanCode = String(code || '').trim();
            if (!/^\d{6}$/.test(cleanCode)) {
                showToast('请输入有效的 6 位基金代码', 'error');
                return;
            }
            const boardSeed = boardEstimates[cleanCode];
            if (boardSeed && !fundEstimates[cleanCode]) {
                cacheFundEstimate(cleanCode, boardSeed);
            }
            workspace.openFundDetails(cleanCode);
            if (!holdings.value.some(holding => holding.code === cleanCode)) {
                fetchSingle(cleanCode);
            }
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === cleanCode);
            const fundName = workspace.selectedHolding.value?.name || publicFundNames[cleanCode] || (hot ? hot.name : '');
            const targetPath = updatePageSeo(cleanCode, fundName);
            if (pushUrl) {
                try {
                    window.history.pushState({ code: cleanCode }, '', targetPath);
                } catch (e) {}
            }
            if (!fundName) {
                fetchOfficialEstimates([cleanCode]).then(res => {
                    if (res && res[cleanCode] && res[cleanCode].name) {
                        publicFundNames[cleanCode] = res[cleanCode].name;
                        updatePageSeo(cleanCode, res[cleanCode].name);
                    }
                }).catch(() => {});
            }
        }

        function onHotFundLinkClick(event) {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
            const link = event.target?.closest?.('a[href*="/zh/fund/"], a[href*="code="]');
            if (!link) return;
            const href = String(link.getAttribute('href') || '');
            const m = href.match(/\/zh\/fund\/(\d{6})\.html/) || href.match(/code=(\d{6})/);
            if (m) {
                event.preventDefault();
                openFundByCode(m[1]);
            }
        }

        function closeFundDetailsAndUrl() {
            workspace.closeFundDetails();
            restoreDefaultSeo();
            try {
                window.history.pushState(null, '', '/zh/');
            } catch (e) {}
        }

        function doQuickSearch() {
            const query = quickSearchInput.value.trim();
            if (!query) return;
            if (/^\d{6}$/.test(query)) {
                trackEvent('fund_search', { code: query });
                openFundByCode(query);
                quickSearchInput.value = '';
                return;
            }
            const match = HOT_FUNDS_CATALOG.find(h => h.name.includes(query) || h.code.includes(query));
            if (match) {
                trackEvent('fund_search', { code: match.code });
                openFundByCode(match.code);
                quickSearchInput.value = '';
                return;
            }
            trackEvent('fund_search', { code: '' });
            showToast('未找到匹配基金，请输入 6 位基金代码精确查询', 'info');
        }

        function readStorageFlag(key) {
            try { return Boolean(localStorage.getItem(key)); } catch { return false; }
        }
        const bookmarkHintDismissed = ref(readStorageFlag(RETENTION_BOOKMARK_DISMISSED_KEY));
        const backupHintDismissed = ref(readStorageFlag(RETENTION_BACKUP_DISMISSED_KEY));
        const hasBackupOrSync = ref(readStorageFlag(RETENTION_BACKUP_DONE_KEY) || readStorageFlag(SYNC_LAST_CODE_KEY));
        const yesterdayRecapDismissedDate = ref('');
        const isMacPlatform = /Mac|iPhone|iPad/i.test(
            (typeof navigator !== 'undefined' && (navigator.platform || navigator.userAgent)) || ''
        );
        const bookmarkShortcutLabel = isMacPlatform ? '⌘ + D' : 'Ctrl + D';

        function markBackupOrSyncDone() {
            hasBackupOrSync.value = true;
            try { localStorage.setItem(RETENTION_BACKUP_DONE_KEY, String(fundNow())); } catch {}
        }

        function dismissBookmarkHint() {
            bookmarkHintDismissed.value = true;
            try { localStorage.setItem(RETENTION_BOOKMARK_DISMISSED_KEY, '1'); } catch {}
        }

        function dismissBackupHint() {
            backupHintDismissed.value = true;
            try { localStorage.setItem(RETENTION_BACKUP_DISMISSED_KEY, '1'); } catch {}
        }

        function openYesterdayRecap() {
            summaryMode.value = 'reconcile';
            eveningRevealExpanded.value = true;
        }

        function dismissYesterdayRecap() {
            yesterdayRecapDismissedDate.value = formatDate(currentTime.value);
        }

        function exportBackupWithMark() {
            markBackupOrSyncDone();
            if (typeof workspace.exportBackup === 'function') workspace.exportBackup();
        }

        const pnlCalendarExpanded = ref(false);
        const pnlCalendarMonth = ref('');
        const monthlyCalendar = computed(() => buildMonthlyCalendarData(
            history.value,
            pnlCalendarMonth.value || formatDate(currentTime.value).slice(0, 7),
            formatDate(currentTime.value)
        ));
        function shiftPnlCalendarMonth(delta) {
            const curYm = pnlCalendarMonth.value || formatDate(currentTime.value).slice(0, 7);
            const [y, m] = curYm.split('-').map(Number);
            const dt = new Date(Date.UTC(y, m - 1 + Number(delta || 0), 1));
            const nextYm = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
            const maxYm = formatDate(currentTime.value).slice(0, 7);
            pnlCalendarMonth.value = nextYm > maxYm ? maxYm : nextYm;
        }

        function isInWatchlist(code) {
            const cleanCode = String(code || '').trim();
            if (!/^\d{6}$/.test(cleanCode) || demoMode.value) return false;
            return holdings.value.some(h => h.code === cleanCode);
        }

        function toggleWatchlistFund(code, explicitName = '') {
            const cleanCode = String(code || '').trim();
            if (!/^\d{6}$/.test(cleanCode)) {
                showToast('请输入有效的 6 位基金代码', 'error');
                return false;
            }
            if (demoMode.value) {
                demoMode.value = false;
                holdings.value = loadHoldings();
            }
            const existIdx = holdings.value.findIndex(h => h.code === cleanCode);
            if (existIdx >= 0) {
                const existing = holdings.value[existIdx];
                if (normalizeHoldingNumbers(existing).costAmount > 0) {
                    showToast('该基金已在您的持仓列表中', 'info');
                    return false;
                }
                holdings.value.splice(existIdx, 1);
                saveHoldings(holdings.value);
                showToast('已移出自选关注', 'info');
                return false;
            }
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === cleanCode);
            const boardSeed = boardEstimates[cleanCode];
            const name = String(explicitName || '').trim() || publicFundNames[cleanCode] || (hot ? hot.name : '') || (boardSeed && boardSeed.name) || `基金${cleanCode}`;
            if (boardSeed && !fundEstimates[cleanCode]) {
                cacheFundEstimate(cleanCode, boardSeed);
            }
            holdings.value.push({
                code: cleanCode,
                name,
                shares: 0,
                costPrice: 0,
                costAmount: 0,
                group: ''
            });
            saveHoldings(holdings.value);
            trackEvent('holding_add', { code: cleanCode, isDemo: false });
            maybeShowPwaPrompt('holding_added');
            showToast(`已关注 ${name}（0 金额自选）`, 'success');
            refreshAll();
            return true;
        }

        function addCurrentToWatchlist() {
            const code = workspace.detailCode.value;
            if (!code) return;
            toggleWatchlistFund(code);
        }

        function addFormCodeAsWatchlist() {
            const code = String(form.code || '').trim();
            if (!/^\d{6}$/.test(code)) {
                showToast('请先输入 6 位基金代码', 'error');
                return;
            }
            const added = toggleWatchlistFund(code);
            if (added) {
                if (form.group) {
                    const rec = holdings.value.find(h => h.code === code);
                    if (rec) {
                        rec.group = form.group;
                        saveHoldings(holdings.value);
                    }
                }
                resetForm();
            }
        }
        const form = reactive({ group: '', code: '', costAmount: '', cumulativeProfit: '', cumulativeRate: '' });

        let fundRefreshTimer = null;
        let marketRefreshTimer = null;
        let tradingCheckTimer = null;
        let clockTimer = null;
        let toastSeq = 0;
        let currentFundInterval = 0;
        let currentMarketInterval = 0;
        let fundRefreshInFlight = false;
        let lastOfficialAttemptAt = 0;

        const metrics = computed(() => {
            return holdings.value.map(h => {
                const est = fundEstimates[h.code] || null;
                return calculateFundMetrics(h, est, currentTime.value.getTime(), isTradingTime.value);
            });
        });

        const filteredMetrics = computed(() => metrics.value.filter(m => workspace.activeGroup.value === '*'
            || (holdings.value.find(h => h.code === m.code)?.group || '') === workspace.activeGroup.value));
        const holdingIndex = code => holdings.value.findIndex(h => h.code === code);
        const holdingGroup = code => holdings.value.find(h => h.code === code)?.group || '';
        function importPortfolio() {
            if (workspace.applyBackup()) refreshAll(true, true);
        }

        const summary = computed(() => calculatePortfolioSummary(metrics.value));
        const realizedSummary = computed(() => summarizeClearedPositions(clearedPositions.value));
        const totalCumulativeAllProfit = computed(() => roundMoney2((summary.value.totalCumProfit || 0) + (realizedSummary.value.totalRealizedProfit || 0)));
        const removePreviewRedeemAmount = computed(() => {
            const p = nullableNum(removeTarget.realizedProfitInput);
            return p === null ? null : roundMoney2(safeNum(removeTarget.costAmount) + p);
        });
        const isPortfolioCoverageComplete = computed(() => {
            if (holdings.value.length === 0) return false;
            if (summary.value.positionCount > 0) return summary.value.pricedCount === summary.value.positionCount;
            return summary.value.valuedCount === holdings.value.length;
        });
        const allMetricsOfficial = computed(() => metrics.value.length > 0 && metrics.value.every(m => m.hasValuation && !m.isEstimate));
        const liveTabTitle = computed(() => formatLiveTabTitle({
            hasHoldings: holdings.value.length > 0,
            isDemo: demoMode.value,
            isDetailOpen: Boolean(workspace.detailCode.value),
            isWatchlistOnly: summary.value.isWatchlistOnly,
            isCoverageComplete: isPortfolioCoverageComplete.value,
            dailyReturn: summary.value.displayDailyReturn,
            isOfficialAll: allMetricsOfficial.value
        }));
        const activeRetentionNudge = computed(() => {
            if (demoMode.value || holdings.value.length < 2) return null;
            if (holdings.value.length >= 3 && !hasBackupOrSync.value && !backupHintDismissed.value && !ocrPostImportBanner.value) {
                return 'backup';
            }
            if (!bookmarkHintDismissed.value && !pwaPromptVisible.value) {
                return 'bookmark';
            }
            return null;
        });
        const staleCount = computed(() => metrics.value.filter(m => m.isStale).length);
        const quoteFreshness = computed(() => {
            const targetMetrics = metrics.value.filter(m => m.isEstimate);
            const timestamps = targetMetrics
                .map(m => parseEstimateTimestamp(m.estTime))
                .filter(Number.isFinite);
            if (timestamps.length === 0) return null;
            const oldestTimestamp = Math.min(...timestamps);
            const newestTimestamp = Math.max(...timestamps);
            const ageMs = Math.max(0, currentTime.value.getTime() - oldestTimestamp);
            const oldestTime = formatTime(oldestTimestamp).slice(0, 5);
            const newestTime = formatTime(newestTimestamp).slice(0, 5);
            return {
                time: oldestTime === newestTime ? oldestTime : `${oldestTime}–${newestTime}`,
                ageLabel: (oldestTime === newestTime ? '' : '最旧') + formatAgeLabel(ageMs),
                delayed: targetMetrics.some(m => m.isStale),
                title: `组合盘中估值（北京时间）：最早 ${formatDate(oldestTimestamp)} ${formatTime(oldestTimestamp)}，最新 ${formatDate(newestTimestamp)} ${formatTime(newestTimestamp)}`
            };
        });

        const tradingStatusLabel = computed(() => isTradingTime.value ? '交易时段 · 估值更新中' : '非交易时段 · 最新净值');
        const marketFreshnessLabel = computed(() => {
            if (hotBoardUpdatedAt.value) return '榜单更新 ' + formatTime(hotBoardUpdatedAt.value);
            if (snapshotLatestDate.value) return '净值快照 ' + snapshotLatestDate.value;
            return '精选 60 只 · 实时同步';
        });

        function syncBoardRowEstimate(code, est) {
            if (!est || !Number.isFinite(Number(est.gszzl))) return;
            boardEstimates[code] = est;
            if (!hotBoard.value.length) return;
            const idx = hotBoard.value.findIndex(r => r.code === code);
            if (idx < 0) return;
            const isOfficial = est.source === 'official';
            const updated = {
                ...hotBoard.value[idx],
                percent: Number(est.gszzl),
                isOfficial,
                sourceLabel: isOfficial ? '官方净值' : (est.modelLabel || fundObservationSource(est.source)),
                confidence: est.confidence || hotBoard.value[idx].confidence || '',
                driftSuspected: Boolean(est.driftSuspected),
                time: isOfficial ? String(est.valueDate || '').slice(5) : String(est.gztime || '').slice(11, 16),
                hasData: true
            };
            hotBoard.value = hotBoard.value.map((r, i) => (i === idx ? updated : r));
        }

        function applyCatalogSnapshot(snapshot) {
            if (!snapshot || !snapshot.funds) return;
            seedFromCatalogSnapshot(snapshot);
            workspace.notifySnapshotLoaded();
            if (snapshot.latestNavDate) snapshotLatestDate.value = snapshot.latestNavDate;
            const today = formatDate();
            const bj = beijingDate(currentTime.value);
            const isTradingDay = bj.getUTCDay() !== 0 && bj.getUTCDay() !== 6;
            const isSnapshotDayStale = Boolean(isTradingDay && snapshot.latestNavDate && snapshot.latestNavDate !== today);
            const officialSeed = {};
            for (const item of HOT_FUNDS_CATALOG) {
                const sf = snapshot.funds[item.code];
                if (!sf || !sf.nav || !sf.navDate) continue;
                const nav = safeNum(sf.nav);
                const pct = nullableNum(sf.navChangeNum ?? String(sf.navChange || '').replace('%', ''));
                if (!(nav > 0)) continue;
                const prevNav = pct !== null && pct > -100 ? nav / (1 + pct / 100) : nav;
                const estObj = {
                    code: item.code,
                    name: sf.name || item.name,
                    dwjz: prevNav,
                    gsz: nav,
                    gszzl: pct,
                    gztime: `${sf.navDate} 官方净值`,
                    valueDate: sf.navDate,
                    source: 'official',
                    fetchedAt: fundNow()
                };
                officialSeed[item.code] = estObj;
                if (!officialFundNAVs[item.code]) officialFundNAVs[item.code] = estObj;
                if (!boardEstimates[item.code]) boardEstimates[item.code] = estObj;
            }
            if (!hotBoard.value.some(row => row.hasData) && Object.keys(officialSeed).length) {
                hotBoard.value = buildHotFundBoard(HOT_FUNDS_CATALOG, {}, officialSeed, today)
                    .map(row => isSnapshotDayStale && row.hasData ? { ...row, isSnapshotFallback: true } : row);
                hotBoardInitialLoading.value = false;
                hotBoardDataSource.value = isSnapshotDayStale ? 'snapshot' : 'live';
            }
        }

        const detailEstimate = computed(() => {
            const code = workspace.detailCode.value;
            const live = code ? fundEstimates[code] : null;
            if (live && live.source !== 'official' && live.gsz > 0 && live.gztime) {
                return {
                    date: live.valueDate || formatDate(),
                    estimate: {
                        nav: live.gsz,
                        percent: nullableNum(live.gszzl),
                        quoteTime: live.gztime,
                        source: live.source
                    }
                };
            }
            return workspace.detailEstimate.value;
        });

        const DEMO_PORTFOLIO_CODES = [
            '005827', '161725', '110011', '320007', '014193',
            '018125', '003095', '161726', '012348', '000961',
            '002611', '008888', '001594', '270042', '163406'
        ];
        const DEMO_OVERLAP_CODES = ['005827', '161725', '110011', '320007', '014193', '003095'];

        function loadDemoHoldings() {
            const now = fundNow();
            const today = formatDate(now);
            const demoDefs = DEMO_PORTFOLIO_CODES.map(code => ({ code, costAmount: 10, profit: 0 }));
            demoMode.value = true;
            holdings.value = demoDefs.map(d => {
                const seedEst = fundEstimates[d.code] || boardEstimates[d.code] || officialFundNAVs[d.code] || null;
                if (seedEst && !fundEstimates[d.code]) {
                    fundEstimates[d.code] = { ...seedEst, isStale: false };
                }
                const est = fundEstimates[d.code] || { name: resolveFundName(d.code), gsz: 1.5, dwjz: 1.5, source: 'official', valueDate: today };
                const baseNav = resolveBasisNAV(est) || 1.5;
                const shares = (d.costAmount + d.profit) / baseNav;
                return {
                    code: d.code,
                    name: est.name || resolveFundName(d.code),
                    shares,
                    costPrice: d.costAmount / shares,
                    costAmount: d.costAmount,
                    group: '',
                    inputMode: 'amount',
                    baselineNAV: baseNav,
                    baselineProfit: d.profit,
                    baselineAt: new Date(now).toISOString()
                };
            });
            overlapItems.value = DEMO_OVERLAP_CODES.map(code => ({
                code,
                name: resolveFundName(code),
                amount: 10
            }));
            overlapExpanded.value = true;
            activeWorkspaceTab.value = 'portfolio';
            showToast('已载入 15 只示例组合（各 ¥10 · 仅内存体验，不覆盖本地数据）', 'info');
            refreshAll(true);
            loadOverlapData(DEMO_OVERLAP_CODES);
        }

        function openDemoPenetration() {
            if (overlapItems.value.length < 2 && holdings.value.length >= 2) {
                const seedCodes = demoMode.value
                    ? DEMO_OVERLAP_CODES
                    : holdings.value.slice(0, 6).map(h => h.code);
                overlapItems.value = seedCodes.map(code => ({
                    code,
                    name: resolveFundName(code),
                    amount: demoMode.value ? 10 : ''
                }));
                loadOverlapData(seedCodes);
            }
            switchWorkspaceTab('overlap');
            overlapExpanded.value = true;
        }

        function openDemoReconcile() {
            switchWorkspaceTab('portfolio');
            summaryMode.value = 'reconcile';
            eveningRevealExpanded.value = true;
        }

        function clearDemoHoldings() {
            demoMode.value = false;
            holdings.value = loadHoldings();
            overlapItems.value = [];
            showToast('已退出示例组合，已恢复本机持仓', 'info');
        }

        function cacheFundEstimate(code, data, today = formatDate()) {
            if (!data) return null;
            const isOfficial = data.source === 'official';
            if (isOfficial) {
                const previous = officialFundNAVs[code] || null;
                const latest = selectPreferredFundEstimate(previous, data, today);
                if (latest) {
                    officialFundNAVs[code] = latest;
                    workspace.recordObservation(code, latest);
                }
            } else if (data.valueDate === today) {
                const pool = realtimeCandidatePool[code] || (realtimeCandidatePool[code] = {});
                Object.keys(pool).forEach(k => {
                    if (pool[k]?.valueDate !== today) delete pool[k];
                });
                const srcKey = data.source || 'realtime';
                pool[srcKey] = selectPreferredFundEstimate(pool[srcKey] || null, data, today) || data;
                const latest = reconcileFundEstimateCandidates(Object.values(pool), today, fundNow());
                if (latest) {
                    realtimeFundEstimates[code] = latest;
                    workspace.recordObservation(code, latest);
                }
            } else {
                const previous = realtimeFundEstimates[code] || null;
                const latest = selectPreferredFundEstimate(previous, data, today);
                if (latest) {
                    realtimeFundEstimates[code] = latest;
                    workspace.recordObservation(code, latest);
                }
            }

            const previousEst = fundEstimates[code] || null;
            const selected = selectPreferredFundEstimate(
                realtimeFundEstimates[code], officialFundNAVs[code], today
            );
            if (!selected) return null;
            fundEstimates[code] = {
                ...selected,
                name: selected.name || (previousEst && previousEst.name) || data.name || '',
                isStale: false
            };
            syncBoardRowEstimate(code, fundEstimates[code]);
            const isServerClock = isServerTimeSynced();
            const displayed = fundEstimates[code];
            nextTick(() => {
                if (fundEstimates[code] !== displayed) return;
                const displayedNow = fundNow();
                const displayedServerClock = isServerTimeSynced();
                displayed.displayedAt = displayedNow;
                if (!displayUpdatedAt.value
                    || (displayedServerClock && !displayUpdatedFromServer)
                    || (displayedServerClock === displayUpdatedFromServer && displayedNow >= displayUpdatedAt.value.getTime())) {
                    displayUpdatedAt.value = new Date(displayedNow);
                    displayUpdatedFromServer = displayedServerClock;
                }
            });
            const receivedAt = Number(data.receivedAt || data.fetchedAt) || fundNow();
            if (!lastUpdated.value
                || (isServerClock && !lastUpdatedFromServer)
                || (isServerClock === lastUpdatedFromServer && receivedAt > lastUpdated.value.getTime())) {
                lastUpdated.value = new Date(receivedAt);
                lastUpdatedFromServer = isServerClock;
            }
            return selected;
        }
        const suspiciousHoldings = computed(() => {
            return holdings.value
                .map((holding, index) => ({ holding, index }))
                .filter(item => isSuspiciousDefaultHolding(item.holding));
        });

        // 组合洞察：涨跌家数 / 当日金额贡献 / 头号持仓集中度（仅用现有数据，无需新接口）
        const insights = computed(() => {
            if (summary.value.isWatchlistOnly) {
                const valued = metrics.value.filter(m => m && m.hasValuation && m.estChangePercent !== null && Number.isFinite(Number(m.estChangePercent)));
                let gainers = 0, losers = 0, best = null, worst = null;
                valued.forEach(m => {
                    const pct = Number(m.estChangePercent);
                    if (pct > 0) {
                        gainers++;
                        if (!best || pct > Number(best.estChangePercent)) best = m;
                    } else if (pct < 0) {
                        losers++;
                        if (!worst || pct < Number(worst.estChangePercent)) worst = m;
                    }
                });
                return { count: valued.length, gainers, losers, best, worst, top: null, topWeight: 0, isWatchlistOnly: true };
            }
            const priced = metrics.value.filter(m => m && m.hasPosition && m.hasValuation && m.currentValue > 0);
            const totalValue = summary.value.totalValue;
            let gainers = 0, losers = 0, best = null, worst = null, top = null;
            priced.forEach(m => {
                if (m.dailyProfit !== null && m.dailyProfit > 0) {
                    gainers++;
                    if (!best || m.dailyProfit > best.dailyProfit) best = m;
                } else if (m.dailyProfit !== null && m.dailyProfit < 0) {
                    losers++;
                    if (!worst || m.dailyProfit < worst.dailyProfit) worst = m;
                }
                if (!top || m.currentValue > top.currentValue) top = m;
            });
            const topWeight = (top && totalValue > 0) ? (top.currentValue / totalValue) * 100 : 0;
            return { count: priced.length, gainers, losers, best, worst, top, topWeight, isWatchlistOnly: false };
        });
        // 单只持仓占组合市值的比重（集中度）
        function holdingWeight(m) {
            const tv = summary.value.totalValue;
            if (!m || !m.hasPosition || !m.hasValuation || !(m.currentValue > 0) || tv <= 0) return 0;
            return (m.currentValue / tv) * 100;
        }

        // 大盘基准对照（以沪深300为基准）
        const benchmark = computed(() => {
            const b = indexQuotes.value.find(i => i.benchmark && i.hasData);
            return b ? { name: b.name, changePercent: b.changePercent } : null;
        });
        const vsBenchmark = computed(() => {
            if (!benchmark.value || holdings.value.length === 0) return null;
            if (summary.value.positionCount > 0) {
                if (summary.value.dailyPricedCount !== summary.value.positionCount || summary.value.totalDailyReturn === null) return null;
                return summary.value.totalDailyReturn - benchmark.value.changePercent;
            }
            if (summary.value.isWatchlistOnly) {
                if (summary.value.valuedCount !== holdings.value.length || summary.value.watchlistAvgDailyReturn === null) return null;
                return summary.value.watchlistAvgDailyReturn - benchmark.value.changePercent;
            }
            return null;
        });

        // 持仓重仓穿透体检（用于 15:00 收盘日报卡警告）
        const portfolioOverlapReport = computed(() => {
            if (!holdings.value.length || typeof analyzeFundOverlap !== 'function') return null;
            const weighted = metrics.value
                .slice()
                .sort((a, b) => (b.currentValue || b.costAmount || 0) - (a.currentValue || a.costAmount || 0))
                .slice(0, 10)
                .map(m => ({
                    code: m.code,
                    name: m.name || resolveFundName(m.code),
                    amount: m.currentValue > 0 ? m.currentValue : (m.costAmount > 0 ? m.costAmount : 1000),
                    disclosure: workspace.detailCache[m.code]?.disclosure || getCachedStructuralProfile(m.code)?.disclosure || null
                }));
            return weighted.length >= 2 ? analyzeFundOverlap(weighted) : null;
        });

        const isPostCloseSession = computed(() => {
            const bj = beijingDate(currentTime.value);
            const day = bj.getUTCDay();
            const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
            return day === 0 || day === 6 || hhmm >= 1500;
        });

        const closingReportData = computed(() => {
            if (!p1 || !holdings.value.length) return null;
            const bj = beijingDate(currentTime.value);
            const day = bj.getUTCDay();
            const isTradingDay = day !== 0 && day !== 6;
            const today = formatDate(currentTime.value);
            const priced = metrics.value.filter(m => m && m.hasValuation);
            const estDates = priced.map(m => fundEstimates[m.code]?.valueDate).filter(Boolean).sort();
            const latestDate = estDates.length ? estDates[estDates.length - 1] : today;
            const hasTodayRealtime = priced.some(m => fundEstimates[m.code]?.valueDate === today && m.isEstimate);
            const reportDate = isTradingDay ? today : (hasTodayRealtime ? today : latestDate);
            const isOfficialAll = priced.length > 0 && priced.every(m => !m.isEstimate);
            return p1.buildClosingReportData({
                date: reportDate,
                metrics: metrics.value,
                summary: summary.value,
                insights: insights.value,
                benchmark: benchmark.value,
                vsBenchmark: vsBenchmark.value,
                portfolioOverlap: portfolioOverlapReport.value,
                hideAmounts: reportCardHideAmounts.value,
                isTradingTime: !isPostCloseSession.value,
                isOfficialAll: isOfficialAll && isPostCloseSession.value
            });
        });

        const eveningReveal = computed(() => {
            if (!p1 || !holdings.value.length) return null;
            workspace.snapshotRevision?.value;
            const bj = beijingDate(currentTime.value);
            const day = bj.getUTCDay();
            const today = formatDate(currentTime.value);
            return p1.buildEveningRevealReport({
                holdings: holdings.value,
                metrics: metrics.value,
                fundArchive: workspace.fundArchive.value,
                officialFundNAVs,
                realtimeFundEstimates,
                getServerReview: typeof getServerFundReview === 'function' ? getServerFundReview : null,
                today,
                beijingHour: bj.getUTCHours(),
                isTradingDay: day !== 0 && day !== 6
            });
        });

        const showYesterdayRecapStrip = computed(() => Boolean(
            !demoMode.value
            && summaryMode.value === 'today'
            && eveningReveal.value?.previousDay?.pairedCount > 0
            && yesterdayRecapDismissedDate.value !== formatDate(currentTime.value)
        ));

        const singleFundCardData = computed(() => {
            if (!p1 || !singleFundCardCode.value) return null;
            const code = singleFundCardCode.value;
            const est = fundEstimates[code] || boardEstimates[code] || officialFundNAVs[code] || null;
            const srv = typeof getServerFundReview === 'function' ? getServerFundReview(code) : null;
            const bt = srv?.backtestReview || null;
            const liveRows = Array.isArray(srv?.liveReview) ? srv.liveReview : [];
            const latestLive = liveRows.find(r => r && r.deviation !== null && r.deviation !== undefined) || null;
            const latestBt = bt && Array.isArray(bt.days) && bt.days.length ? bt.days[0] : null;
            const profile = workspace.detailCache[code]?.disclosure || getCachedStructuralProfile(code)?.disclosure || null;
            const estPct = est && est.source !== 'official' ? nullableNum(est.gszzl) : (latestBt ? nullableNum(latestBt.estPct) : null);
            const offPct = est && est.source === 'official' ? nullableNum(est.gszzl) : (officialFundNAVs[code] ? nullableNum(officialFundNAVs[code].gszzl) : null);
            const devPct = latestLive ? nullableNum(latestLive.deviation) : (latestBt ? nullableNum(latestBt.deviation) : null);
            return p1.buildSingleFundCardData({
                code,
                name: (est && est.name) || resolveFundName(code),
                date: formatDate(currentTime.value),
                estPct,
                officialPct: offPct,
                deviationPct: devPct,
                mae30d: bt ? bt.mae : null,
                hitRate05: bt ? bt.hitRate05 : null,
                modelLabel: est?.modelLabel || (est?.source === 'official' ? '官方最新净值' : '盘中穿透估值'),
                topHoldings: profile?.rows || [],
                isPostClose: isPostCloseSession.value
            });
        });

        const activeReportText = computed(() => {
            if (reportCardTab.value === 'fund') {
                return p1 && singleFundCardData.value ? p1.formatSingleFundCardText(singleFundCardData.value) : '';
            }
            if (reportCardTab.value === 'meditation') {
                return p2 ? p2.formatMeditationShareText({
                    date: formatDate(currentTime.value),
                    alias: zenProfile.value.alias,
                    roomName: meditationRoomName.value,
                    liveCount: meditationPresence.roomLiveCount,
                    todayCompleted: meditationPresence.todayCompleted,
                    resistedCount: zenProfile.value.resistedCount,
                    threeLines: calmThreeLines.value
                }) : '';
            }
            if (reportCardTab.value === 'dca108') {
                return p2 ? p2.formatDca108ShareText({
                    date: formatDate(currentTime.value),
                    alias: zenProfile.value.alias,
                    stats: dca108Stats.value,
                    hideAmounts: reportCardHideAmounts.value
                }) : '';
            }
            if (!p1) return '';
            return reportCardTab.value === 'evening'
                ? p1.formatEveningRevealText(eveningReveal.value, { hideAmounts: reportCardHideAmounts.value })
                : p1.formatClosingReportText(closingReportData.value);
        });

        const zenAvatarsList = p2 ? p2.ZEN_AVATARS : [{ symbol: '静', color: '#e7b24c', bg: 'rgba(231,178,76,0.16)' }];
        const zenSelfAvatar = computed(() => zenAvatarsList[zenProfile.value.avatar % zenAvatarsList.length] || zenAvatarsList[0]);

        const calmBanner = computed(() => {
            if (!p2) return { active: false, reason: '', dropPct: null, focusCode: 'all', thresholdPct: calmThresholdPct.value };
            return p2.shouldHighlightCalmBanner({
                summary: summary.value,
                benchmark: benchmark.value,
                hotBoardStats: hotBoardStats.value,
                metrics: metrics.value,
                thresholdPct: calmThresholdPct.value,
                hotBoardIsSnapshotFallback: hotBoardDataSource.value === 'snapshot'
            });
        });
        const calmBannerShortReason = computed(() => {
            const b = calmBanner.value;
            if (!b || !b.active) return '';
            if (b.focusCode && b.focusCode !== 'all') {
                const focusMetric = metrics.value.find(m => m && m.code === b.focusCode && m.hasValuation);
                if (focusMetric && nullableNum(focusMetric.estChangePercent) !== null && focusMetric.estChangePercent < 0) {
                    return `${shortFundName(focusMetric.name || focusMetric.code)} ${formatSignedPercent(focusMetric.estChangePercent)}`;
                }
            }
            return b.reason || '';
        });
        const meditationOtherLiveCount = computed(() => Math.max(0, Number(meditationPresence.roomLiveCount || 0) - 1));

        const meditationRoomOptions = computed(() => {
            const seen = new Set();
            const list = [];
            for (const m of metrics.value) {
                if (!m?.code || seen.has(m.code)) continue;
                seen.add(m.code);
                list.push({ code: m.code, name: m.name || resolveFundName(m.code), pct: nullableNum(m.estChangePercent) });
            }
            for (const item of HOT_FUNDS_CATALOG) {
                if (seen.has(item.code)) continue;
                seen.add(item.code);
                const est = fundEstimates[item.code] || boardEstimates[item.code];
                list.push({ code: item.code, name: item.name, pct: est ? nullableNum(est.gszzl) : null });
            }
            return list;
        });

        const meditationRoomName = computed(() => {
            if (!meditationRoomCode.value || meditationRoomCode.value === 'all') return '全站静室';
            return `${resolveFundName(meditationRoomCode.value)} (${meditationRoomCode.value})`;
        });

        const meditationDisplaySitters = computed(() => {
            const list = (meditationPresence.sitters || []).map(s => ({
                ...s,
                avatarObj: zenAvatarsList[Number(s.avatar || 0) % zenAvatarsList.length] || zenAvatarsList[0]
            }));
            if (!list.some(s => s.isSelf)) {
                list.unshift({ alias: zenProfile.value.alias, avatarObj: zenSelfAvatar.value, isSelf: true });
            }
            return list;
        });

        const breathPhase = computed(() => {
            if (meditationCompleted.value) return { label: '静坐圆满', cls: 'hold' };
            if (!meditationRunning.value) return { label: '准备开始', cls: '' };
            const elapsed = 60 - meditationSecondsLeft.value;
            const cycle = elapsed % 14;
            if (cycle < 4) return { label: '深吸气 4s', cls: 'inhale' };
            if (cycle < 8) return { label: '轻屏息 4s', cls: 'hold' };
            return { label: '慢呼气 6s', cls: 'exhale' };
        });

        const calmThreeLines = computed(() => {
            if (!p2) return [];
            workspace.snapshotRevision?.value;
            let code = meditationRoomCode.value;
            let focusName = '';
            if (code === 'all' && metrics.value.length) {
                const sorted = metrics.value.slice().sort((a, b) => safeNum(a.estChangePercent ?? 0) - safeNum(b.estChangePercent ?? 0));
                const pick = sorted[0] || metrics.value[0];
                focusName = pick?.name || resolveFundName(pick?.code);
            }
            const ddCode = code !== 'all'
                ? code
                : (metrics.value[0]?.code || '005827');
            const ddStats = meditationDrawdownMap[ddCode]
                || (typeof getServerFundDrawdown === 'function' ? getServerFundDrawdown(ddCode) : null)
                || null;
            const holding = code !== 'all' ? holdings.value.find(h => h.code === code) || null : null;
            const metric = code !== 'all' ? metrics.value.find(m => m.code === code) || null : null;
            const est = code !== 'all' ? (fundEstimates[code] || boardEstimates[code] || null) : null;
            const disclosure = code !== 'all'
                ? (workspace.detailCache[code]?.disclosure || getCachedStructuralProfile(code)?.disclosure || null)
                : null;
            return p2.buildCalmThreeLines({
                roomCode: code,
                fundName: code !== 'all' ? resolveFundName(code) : (focusName || resolveFundName(ddCode)),
                fundPercent: est ? nullableNum(est.gszzl) : null,
                metrics: metrics.value,
                holding,
                holdingWeightPct: metric ? holdingWeight(metric) : 0,
                disclosure,
                stockQuotes: meditationQuotes,
                portfolioOverlap: portfolioOverlapReport.value,
                drawdownStats: ddStats,
                today: formatDate(currentTime.value)
            });
        });

        const dca108MoodOptions = p2 ? p2.DCA108_MOODS : ['按计划执行'];
        const dca108BeadCoords = p2 ? p2.buildDca108BeadCoords(160, 160, 132) : [];
        const dca108Stats = computed(() => (p2 ? p2.computeDca108Stats(dca108State.value, formatDate(currentTime.value)) : {
            totalBeads: 0, completedCycles: 0, isExactFullCycle: false, currentCycle: 1, currentCycleBeads: 0,
            remainingInCycle: 108, nextBeadInCycle: 1, totalAmount: 0, thisMonthCount: 0, milestoneLabel: '点亮第一颗定投念珠', recentRecords: []
        }));
        const dca108FundOptions = computed(() => {
            const seen = new Set();
            const out = [];
            for (const h of holdings.value) {
                if (h?.code && !seen.has(h.code)) { seen.add(h.code); out.push({ code: h.code, name: h.name || resolveFundName(h.code) }); }
            }
            for (const h of HOT_FUNDS_CATALOG) {
                if (!seen.has(h.code)) { seen.add(h.code); out.push({ code: h.code, name: h.name }); }
            }
            return out;
        });

        // 收益曲线 + 最大回撤（基于每日累计收益率快照）
        const positionHistory = computed(() => history.value.filter(p => !p.watchlistOnly && p.value > 0 && Number.isFinite(p.cumReturn)));
        const maxDrawdown = computed(() => computeMaxDrawdown(positionHistory.value));
        const curve = computed(() => {
            const pts = positionHistory.value;
            if (pts.length < 2) return null;
            const ys = pts.map(p => p.cumReturn);
            const minY = Math.min(...ys), maxY = Math.max(...ys);
            const spanY = (maxY - minY) || 1;
            const W = 100, H = 30;
            const coords = pts.map((p, i) => {
                const x = (i / (pts.length - 1)) * W;
                const y = H - ((p.cumReturn - minY) / spanY) * (H - 3) - 1.5;
                return [x, y];
            });
            const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
            const area = `${line} L100 ${H} L0 ${H} Z`;
            return { line, area, up: ys[ys.length - 1] >= ys[0], count: pts.length };
        });

        // 每日一份组合快照（同日覆盖）——收益曲线、回撤与收益月历的数据来源
        watch(summary, (s) => {
            if (!serverTimeAnchor || demoMode.value || !s) return;
            let snap = null;
            if (s.pricedCount > 0 && s.totalValue > 0) {
                snap = {
                    date: formatDate(),
                    value: Number(s.totalValue.toFixed(2)),
                    cost: Number(s.totalValuedCost.toFixed(2)),
                    cumProfit: Number(s.totalCumProfit.toFixed(2)),
                    cumReturn: Number(s.totalCumReturn.toFixed(4)),
                    dailyProfit: s.totalDailyProfit !== null ? Number(s.totalDailyProfit.toFixed(2)) : null,
                    dailyReturn: s.totalDailyReturn !== null ? Number(s.totalDailyReturn.toFixed(4)) : null
                };
            } else if (s.isWatchlistOnly && s.valuedCount === holdings.value.length && s.watchlistAvgDailyReturn !== null) {
                snap = {
                    date: formatDate(),
                    value: 0,
                    cost: 0,
                    cumProfit: 0,
                    cumReturn: 0,
                    dailyProfit: null,
                    dailyReturn: Number(s.watchlistAvgDailyReturn.toFixed(4)),
                    watchlistOnly: true
                };
            }
            if (!snap) return;
            const previous = history.value.find(item => item.date === snap.date);
            if (previous && Object.keys(snap).every(key => previous[key] === snap[key])) return;
            const next = upsertHistorySnapshot(history.value, snap);
            history.value = next;
            saveHistory(next);
        });

        function showToast(message, type = 'info') {
            const id = ++toastSeq;
            toasts.value.push({ id, message, type });
            setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id); }, 3000);
        }

        async function getEstimateForForm(code) {
            const today = formatDate();
            const cached = selectPreferredFundEstimate(realtimeFundEstimates[code], officialFundNAVs[code], today);
            if (cached?.gsz > 0 && cached.valueDate === today) return cached;
            try {
                const estimate = await fetchFundEstimate(code, item => cacheFundEstimate(code, item));
                return selectPreferredFundEstimate(cached, estimate);
            } catch (err) {
                if (cached?.source === 'official' && cached.gsz > 0) return cached;
                throw err;
            }
        }

        // 累计收益（元）与累计收益率（%）以总投入为桥双向联动，只保留 2 位小数避免来回换算漂移
        function round2(n) { return Math.round(n * 100) / 100; }

        function syncRateFromProfit() {
            const cost = safeNum(form.costAmount);
            form.cumulativeRate = (cost > 0 && form.cumulativeProfit !== '')
                ? String(round2(safeNum(form.cumulativeProfit) / cost * 100)) : '';
        }

        function onCostInput(val) {
            form.costAmount = val;
            syncRateFromProfit();
        }

        function onProfitInput(val) {
            form.cumulativeProfit = val;
            syncRateFromProfit();
        }

        function onRateInput(val) {
            form.cumulativeRate = val;
            const cost = safeNum(form.costAmount);
            if (val === '') form.cumulativeProfit = '';
            else if (cost > 0) form.cumulativeProfit = String(round2(cost * safeNum(val) / 100));
        }

        async function submitForm() {
            const code = form.code.trim();
            if (!code) return showToast('请输入基金代码', 'error');
            if (!/^\d{6}$/.test(code)) return showToast('基金代码应为6位数字', 'error');

            const costAmount = safeNum(form.costAmount);
            const cumulativeProfit = safeNum(form.cumulativeProfit);

            if (costAmount <= 0) return showToast('总投入必须大于 0', 'error');
            if (costAmount + cumulativeProfit <= 0) return showToast('总投入 + 录入累计收益必须大于 0', 'error');

            let nextHolding;
            isUpdating.value = true;
            try {
                await syncServerTime();
                if (!serverTimeAnchor) throw new Error('暂时无法校准服务器时间，请重试');
                updateTradingClock();
                const estimate = await getEstimateForForm(code);
                const previous = editingIndex.value >= 0 ? holdings.value[editingIndex.value] : {};
                nextHolding = { ...buildAmountBasedHolding(code, costAmount, cumulativeProfit, estimate, previous), group: form.group };
            } catch (err) {
                console.warn(err);
                showToast(err.message || '获取净值失败，暂时无法计算', 'error');
                isUpdating.value = false;
                return;
            }
            isUpdating.value = false;

            const replacedDemo = demoMode.value;
            if (demoMode.value) {
                demoMode.value = false;
                holdings.value = loadHoldings();
                editingIndex.value = -1;
            }
            const savedAt = nextHolding.baselineAt;
            if (editingIndex.value >= 0) {
                holdings.value[editingIndex.value] = { ...nextHolding, updatedAt: savedAt };
                showToast('已更新: ' + code, 'success');
            } else {
                const existIdx = holdings.value.findIndex(h => h.code === code);
                if (existIdx >= 0) {
                    if (confirm('该基金已存在，是否更新持仓数据？')) {
                        holdings.value[existIdx] = { ...nextHolding, createdAt: holdings.value[existIdx].createdAt, updatedAt: savedAt };
                        showToast('已更新: ' + code, 'success');
                    } else { return; }
                } else {
                    holdings.value.push({ ...nextHolding, createdAt: savedAt, updatedAt: savedAt });
                    trackEvent('holding_add', { code, isDemo: false });
                    maybeShowPwaPrompt('holding_added');
                    showToast(replacedDemo ? ('已一键替换示例组合并保存: ' + code) : ('已添加: ' + code), 'success');
                }
            }
            saveHoldings(holdings.value);
            resetForm();
            fetchSingle(code);
        }

        function startEdit(index) {
            const h = holdings.value[index];
            const m = metrics.value[index];
            editingIndex.value = index;
            form.code = h.code;
            form.group = h.group || '';
            form.costAmount = h.costAmount || '';
            // 回填当前实际累计收益（按份额反推），而不是建仓时录入的那个初始值
            const derived = resolveBaselineProfit(h, fundEstimates[h.code]);
            form.cumulativeProfit = derived != null ? derived
                : (h.baselineProfit != null ? h.baselineProfit
                : (m && m.hasPosition ? Number(m.cumulativeProfit.toFixed(2)) : ''));
            syncRateFromProfit();
            formOpen.value = true;
            nextTick(() => costInput.value && costInput.value.focus());
        }

        function openCreateForm() {
            editingIndex.value = -1;
            form.code = '';
            form.costAmount = '';
            form.cumulativeProfit = '0';
            form.group = workspace.activeGroup.value === '*' ? '' : workspace.activeGroup.value;
            form.cumulativeRate = '';
            formOpen.value = true;
            nextTick(() => codeInput.value && codeInput.value.focus());
        }

        function resetForm() {
            editingIndex.value = -1;
            form.code = ''; form.costAmount = ''; form.cumulativeProfit = ''; form.cumulativeRate = '';
            formOpen.value = false;
        }

        function recalculateHoldings(silent = false) {
            holdings.value = holdings.value.map(normalizeHoldingRecord);
            if (!demoMode.value) saveHoldings(holdings.value);
            if (!silent) showToast('已整理持仓成本，正在重新估值', 'success');
            refreshAll(silent, !silent);
        }

        function editFirstSuspicious() {
            if (suspiciousHoldings.value.length === 0) return;
            startEdit(suspiciousHoldings.value[0].index);
        }

        function clearSuspiciousHoldings() {
            const count = suspiciousHoldings.value.length;
            if (count === 0) return;
            if (!confirm(`确定清除 ${count} 只旧版误填持仓？清除后可按「基金代码 + 总投入 + 录入累计收益」重新录入。`)) return;
            const suspiciousCodes = new Set(suspiciousHoldings.value.map(item => item.holding.code));
            holdings.value = holdings.value.filter(h => !suspiciousCodes.has(h.code));
            suspiciousCodes.forEach(code => {
                delete fundEstimates[code];
                delete realtimeFundEstimates[code];
                delete officialFundNAVs[code];
                delete realtimeCandidatePool[code];
            });
            resetForm();
            if (!demoMode.value) saveHoldings(holdings.value);
            showToast(`已清除 ${count} 只疑似数据`, 'success');
        }

        function removeHoldingAtIndex(index) {
            if (index < 0 || index >= holdings.value.length) return null;
            const removed = holdings.value[index];
            const code = removed.code;
            holdings.value.splice(index, 1);
            delete fundEstimates[code];
            delete realtimeFundEstimates[code];
            delete officialFundNAVs[code];
            delete realtimeCandidatePool[code];
            if (!demoMode.value) saveHoldings(holdings.value);
            if (editingIndex.value === index) resetForm();
            else if (editingIndex.value > index) editingIndex.value--;
            return removed;
        }

        function deleteFund(index) {
            if (index < 0 || index >= holdings.value.length) return;
            const holding = holdings.value[index];
            const { costAmount } = normalizeHoldingNumbers(holding);
            if (demoMode.value || !(costAmount > 0)) {
                const msg = demoMode.value ? '确定从示例组合中移除该基金？' : '确定移除该自选关注？';
                if (typeof confirm === 'function' && !confirm(msg)) return;
                removeHoldingAtIndex(index);
                showToast('已移出列表', 'info');
                return;
            }
            const metric = metrics.value.find(m => m.code === holding.code);
            const estProfit = metric && metric.hasPosition && metric.hasValuation
                ? roundMoney2(metric.cumulativeProfit)
                : roundMoney2(safeNum(holding.baselineProfit));
            removeTarget.index = index;
            removeTarget.code = holding.code;
            removeTarget.name = (metric && metric.name) || holding.name || `基金${holding.code}`;
            removeTarget.costAmount = roundMoney2(costAmount);
            removeTarget.estimatedProfit = estProfit;
            removeTarget.realizedProfitInput = String(estProfit);
            removeModalOpen.value = true;
        }

        function closeRemoveModal() {
            removeModalOpen.value = false;
            removeTarget.index = -1;
        }

        function confirmClearPosition() {
            const idx = holdings.value.findIndex(h => h.code === removeTarget.code);
            if (idx < 0) {
                closeRemoveModal();
                return false;
            }
            const profitVal = nullableNum(removeTarget.realizedProfitInput);
            if (profitVal === null) {
                showToast('请输入有效的落袋收益金额（亏损填负数）', 'error');
                return false;
            }
            const holding = holdings.value[idx];
            const metric = metrics.value.find(m => m.code === holding.code) || null;
            const rec = createClearedPositionRecord(holding, metric, profitVal, fundNow());
            clearedPositions.value = [rec, ...clearedPositions.value].slice(0, 200);
            saveClearedPositions(clearedPositions.value);
            removeHoldingAtIndex(idx);
            closeRemoveModal();
            showToast(`已清仓归档 ${rec.name} · 落袋 ${formatSignedMoney(rec.realizedProfit)} 已计入累计总收益`, 'success');
            return true;
        }

        function confirmHardDeletePosition() {
            const idx = holdings.value.findIndex(h => h.code === removeTarget.code);
            const label = removeTarget.name || removeTarget.code;
            if (idx >= 0) removeHoldingAtIndex(idx);
            closeRemoveModal();
            showToast(`已彻底删除 ${label}（不计入历史收益）`, 'info');
            return true;
        }

        function openClearedModal() {
            clearedModalOpen.value = true;
        }

        function closeClearedModal() {
            clearedModalOpen.value = false;
        }

        function restoreClearedPosition(id) {
            const recIdx = clearedPositions.value.findIndex(r => r && r.id === id);
            if (recIdx < 0) return false;
            const rec = clearedPositions.value[recIdx];
            if (demoMode.value) {
                demoMode.value = false;
                holdings.value = loadHoldings();
            }
            if (holdings.value.some(h => h.code === rec.code)) {
                showToast('该基金已在当前持仓中，请直接编辑合并', 'info');
                return false;
            }
            if (!rec.snapshot) {
                showToast('该条历史清仓记录缺少原始持仓快照，请手工重新录入', 'error');
                return false;
            }
            const restored = normalizeHoldingRecord(rec.snapshot);
            holdings.value.push(restored);
            saveHoldings(holdings.value);
            clearedPositions.value = clearedPositions.value.filter(r => r && r.id !== id);
            saveClearedPositions(clearedPositions.value);
            showToast(`已撤销清仓，${rec.name} 已恢复至当前持仓`, 'success');
            refreshAll();
            return true;
        }

        function deleteClearedRecord(id) {
            clearedPositions.value = clearedPositions.value.filter(r => r && r.id !== id);
            saveClearedPositions(clearedPositions.value);
            showToast('已删除该条清仓记录', 'info');
        }

        function fetchSingle(code) {
            fetchFundEstimate(code, item => cacheFundEstimate(code, item)).then(data => {
                dataStatus.value = data.source === 'official'
                    ? (data.valueDate === formatDate() ? '当日官方净值' : '最新官方净值')
                    : '当日实时估算';
                const h = holdings.value.find(h => h.code === code);
                if (h && !h.name && data.name) { h.name = data.name; saveHoldings(holdings.value); }
            }).catch(err => { console.warn(err.message); });
        }

        async function refreshAll(silent = false, forceOfficial = false, isRetry = false) {
            if (holdings.value.length === 0 || fundRefreshInFlight) return;
            fundRefreshInFlight = true;
            if (!silent) isUpdating.value = true;

            const codes = holdings.value.map(h => h.code);
            const freshCodes = new Set();
            const receivedKinds = new Map(codes.map(code => [code, new Set()]));
            const today = formatDate();

            try {
                // 1. 并发启动官方净值查询（非阻塞主源与备用源）
                const officialAttemptAt = fundNow();
                let officialPromise = null;
                let officialSnapshotPromise = Promise.resolve(officialFundNAVs);
                if (shouldRefreshOfficial(lastOfficialAttemptAt, officialAttemptAt, forceOfficial)) {
                    lastOfficialAttemptAt = officialAttemptAt;
                    officialPromise = fetchOfficialEstimates(codes).then(estimates => {
                        codes.forEach(code => applyFundEstimate(code, estimates && estimates[code]));
                        return estimates || {};
                    }).catch(err => {
                        console.warn('官方净值获取失败:', err);
                        return {};
                    });
                    officialSnapshotPromise = officialPromise;
                } else {
                    codes.forEach(code => {
                        const estimate = officialFundNAVs[code];
                        if (estimate && estimate.source === 'official'
                            && fundNow() - safeNum(estimate.fetchedAt) < OFFICIAL_REFRESH_INTERVAL) {
                            receivedKinds.get(code).add('official');
                        }
                    });
                }

                // 辅助函数：更新单只基金估值
                function applyFundEstimate(code, data) {
                    if (!data) return;
                    cacheFundEstimate(code, data, today);
                    receivedKinds.get(code).add(data.source === 'official' ? 'official' : 'estimate');
                }

                // 判断估值是否延迟（>= 90 秒）
                function isDelayedEstimate(est) {
                    if (!est) return true;
                    if (est.valueDate !== today) return true;
                    const ts = parseEstimateTimestamp(est.gztime || est.estTime);
                    if (!ts) return false;
                    return (fundNow() - ts) >= ESTIMATE_DELAY_THRESHOLD;
                }

                // 2. 备用源调度
                const fallbackPromises = new Map();
                function triggerFallback(code) {
                    if (!isTradingTime.value || fallbackPromises.has(code)) return;
                    const sources = [fetchRealtimeEstimate];
                    if (code === DAYFUND_FUND_CODE) sources.push(fetchDayfundEstimate);
                    const p = Promise.all(sources.map(fetchEstimate => Promise.resolve().then(() => fetchEstimate(code))
                        .then(fallbackData => {
                            if (fallbackData) {
                                applyFundEstimate(code, fallbackData);
                            }
                        })
                        .catch(err => {
                            console.warn(`基金 ${code} 备用估值获取失败:`, err);
                        })));
                    fallbackPromises.set(code, p);
                }

                // 分时接口与批量快照并行，逐只应用更新的数据，不等待其他基金。
                const intradayPromises = codes.map(code => fetchSinaIntradayEstimate(code)
                    .then(data => applyFundEstimate(code, data))
                    .catch(err => console.warn(`基金 ${code} 新浪分时估值获取失败:`, err)));

                // 2.5 智能分类型穿透估值（与新浪并发启动，复用官方净值请求不重复发请求）
                const smartPromise = isTradingTime.value
                    ? fetchSmartFundEstimates(codes, {
                        baseEstimates: { ...officialFundNAVs, ...fundEstimates },
                        officialPromise: officialSnapshotPromise,
                        fetchMissingOfficial: false,
                        marketOpen: isTradingTime.value,
                        triggerCalibration: true
                    }).then(smartMap => {
                        codes.forEach(code => {
                            if (smartMap && smartMap[code]) applyFundEstimate(code, smartMap[code]);
                        });
                    }).catch(err => console.warn('智能穿透估值失败:', err))
                    : Promise.resolve();

                // 3. 批量快照查询与超时调度（若 800ms 内未响应，立即拉取备用源）
                const PRIMARY_GRACE_MS = 800;
                let primaryResolved = false;
                const graceTimer = setTimeout(() => {
                    if (!primaryResolved && isTradingTime.value) {
                        codes.forEach(code => triggerFallback(code));
                    }
                }, PRIMARY_GRACE_MS);

                const primaryPromise = Promise.resolve().then(() => fetchSinaEstimates(codes))
                    .then(sinaEstimates => {
                        primaryResolved = true;
                        clearTimeout(graceTimer);
                        (codes || []).forEach(code => {
                            const sinaData = sinaEstimates && sinaEstimates[code];
                            if (sinaData) {
                                applyFundEstimate(code, sinaData);
                                if (isDelayedEstimate(sinaData)) {
                                    triggerFallback(code);
                                }
                            } else {
                                triggerFallback(code);
                            }
                        });
                    })
                    .catch(err => {
                        primaryResolved = true;
                        clearTimeout(graceTimer);
                        console.warn('新浪估值获取失败:', err);
                        codes.forEach(code => triggerFallback(code));
                    });

                // 4. 等待主源及已触发的备用源
                await Promise.all([primaryPromise, smartPromise, ...intradayPromises]);
                if (fallbackPromises.size > 0) {
                    await Promise.allSettled(Array.from(fallbackPromises.values()));
                }

                // 5. 官方净值已在返回时应用，此处只等待查询完成。
                if (officialPromise) await officialPromise;

                // 6. 整理 stale 标记与基金名称
                codes.forEach(code => {
                    const estimate = fundEstimates[code];
                    if (estimate) {
                        const kind = estimate.source === 'official' ? 'official' : 'estimate';
                        if (receivedKinds.get(code).has(kind)) freshCodes.add(code);
                        estimate.isStale = !freshCodes.has(code);
                    }
                    const h = holdings.value.find(item => item.code === code);
                    if (h && !h.name && estimate && estimate.name) h.name = estimate.name;
                });

                const staleCodes = metrics.value.filter(metric => metric.isStale).map(metric => metric.code);
                const unavailableCodes = codes.filter(code => !freshCodes.has(code) && !fundEstimates[code]);
                const failCount = staleCodes.length + unavailableCodes.length;
                const freshData = codes.filter(code => freshCodes.has(code)).map(code => fundEstimates[code]).filter(Boolean);
                const realtimeTotal = freshData.filter(item => item.source !== 'official').length;
                const officialCount = freshData.filter(item => item.source === 'official').length;
                const officialTodayCount = freshData.filter(item =>
                    item.source === 'official' && item.valueDate === formatDate()
                ).length;
                const freshStatus = realtimeTotal > 0
                    ? (officialCount > 0 ? '实时估算 / 官方净值' : '当日实时估算')
                    : (officialCount > 0
                        ? (officialTodayCount > 0 ? '当日官方净值' : '最新官方净值')
                        : '数据不可用');
                dataStatus.value = freshData.length > 0
                    ? freshStatus + (staleCodes.length > 0 ? ` · ${staleCodes.length}只旧数据` : '')
                    : (staleCodes.length > 0 ? '刷新失败 · 显示旧数据' : '数据不可用');

                if (!demoMode.value) saveHoldings(holdings.value);
                // 自动重试机制：若处于交易时段且全部刷新失败，1.5秒后自动静默重试一次
                if (!isRetry && isTradingTime.value && freshCodes.size === 0 && staleCodes.length > 0) {
                    setTimeout(() => {
                        refreshAll(true, false, true);
                    }, 1500);
                }

                if (!silent) {
                    if (failCount > 0 && failCount < codes.length) showToast(`${failCount} 只基金当前显示过期或旧数据`, 'error');
                    else if (failCount === codes.length && staleCodes.length > 0) showToast('行情时间较旧，当前保留已有数据', 'error');
                    else if (failCount === codes.length) showToast('所有基金获取失败，请检查网络', 'error');
                    else if (realtimeTotal === 0) showToast(`已刷新，当前显示${dataStatus.value}`, 'info');
                    else showToast('刷新完成', 'success');
                }
            } finally {
                if (!silent) isUpdating.value = false;
                fundRefreshInFlight = false;
            }
        }
        async function refreshMarket(silent = false) {
            if (isMarketUpdating.value) return;
            isMarketUpdating.value = true;
            isMarketInitialFetching.value = true;
            hotBoardSyncProgress.done = 0;
            hotBoardSyncProgress.total = HOT_FUNDS_CATALOG.length;
            hotBoardSyncProgress.refining = false;

            const handleBoardProgress = ({ board, estimates, phase, done, total }) => {
                if (phase === 'progress') {
                    hotBoardSyncProgress.done = Number(done || 0);
                    hotBoardSyncProgress.total = Number(total || HOT_FUNDS_CATALOG.length);
                    return;
                }
                if (estimates) {
                    Object.entries(estimates).forEach(([code, est]) => {
                        boardEstimates[code] = est;
                        if (est.source === 'official') {
                            const prevOff = officialFundNAVs[code];
                            const nextOff = selectPreferredFundEstimate(prevOff, est, formatDate());
                            if (nextOff) officialFundNAVs[code] = nextOff;
                        }
                    });
                }
                if (Array.isArray(board) && board.some(row => row.hasData)) {
                    hotBoard.value = board;
                    hotBoardUpdatedAt.value = new Date(fundNow());
                    hotBoardError.value = '';
                    hotBoardInitialLoading.value = false;
                    hotBoardDataSource.value = 'live';
                }
                if (phase === 1) {
                    isMarketInitialFetching.value = false;
                    hotBoardSyncProgress.refining = true;
                }
            };

            const indexTask = fetchIndexQuotes().then(quotes => {
                indexQuotes.value = quotes;
                indexUpdatedAt.value = new Date(fundNow());
                indexError.value = '';
                if (quotes && quotes._stale) {
                    const labelTime = quotes._displayTime
                        || (quotes._cachedAt && quotes._cachedAt.length >= 16 ? quotes._cachedAt.slice(11, 16) : '')
                        || (quotes._cachedAtMs ? formatTime(new Date(quotes._cachedAtMs)) : '');
                    indexCacheBanner.value = labelTime ? `行情缓存兜底 ${labelTime}` : '行情缓存兜底';
                } else {
                    indexCacheBanner.value = '';
                }
                if (Array.isArray(quotes) && quotes.some(q => q && q.hasData && q.turnoverYuan > 0)) {
                    ensureMarketTurnoverHistory();
                }
                return { ok: true };
            }).catch(err => {
                console.warn('大盘指数获取失败:', err);
                const cached = loadIndexQuotesCache();
                if (cached) {
                    indexQuotes.value = cached;
                    indexError.value = '';
                    indexCacheBanner.value = cached._cachedAtMs
                        ? `行情缓存兜底 ${formatTime(new Date(cached._cachedAtMs))}`
                        : '行情缓存兜底';
                    return { ok: true };
                }
                indexError.value = '指数暂不可用';
                return { ok: false };
            });

            const boardTask = fetchHotFundBoard(HOT_FUNDS_CATALOG, handleBoardProgress).then(board => {
                if (board && board.some(row => row.hasData)) {
                    hotBoard.value = board;
                    hotBoardUpdatedAt.value = new Date(fundNow());
                    hotBoardError.value = '';
                    hotBoardDataSource.value = 'live';
                }
                return { ok: true };
            }).catch(err => {
                if (!hotBoard.value.some(row => row.hasData)) {
                    console.warn('热门基金估值获取失败:', err);
                    hotBoardError.value = '估值暂不可用';
                }
                return { ok: false };
            });

            const [boardResult, indexResult] = await Promise.all([boardTask, indexTask]);
            hotBoardInitialLoading.value = false;
            isMarketInitialFetching.value = false;
            hotBoardSyncProgress.refining = false;

            if (!silent) {
                const hasError = !indexResult.ok || !boardResult.ok || Boolean(hotBoardError.value);
                showToast(hasError ? '部分市场数据获取失败' : '市场数据已刷新', hasError ? 'error' : 'success');
            }
            isMarketUpdating.value = false;
        }

        async function refreshDashboard() {
            if (isUpdating.value || isMarketInitialFetching.value) return;
            if (needsServerTimeResync()) {
                await syncServerTime();
                updateTradingClock();
            }
            if (holdings.value.length === 0) {
                await refreshMarket(false);
                return;
            }
            await Promise.all([
                refreshAll(false, true),
                refreshMarket(true)
            ]);
        }

        function checkTradingTime() {
            const now = beijingDate(currentTime.value);
            const day = now.getUTCDay();
            if (day === 0 || day === 6) { isTradingTime.value = false; return; }
            const hhmm = now.getUTCHours() * 100 + now.getUTCMinutes();
            isTradingTime.value = (hhmm >= 900 && hhmm <= 1130) || (hhmm >= 1300 && hhmm <= 1600);
        }

        function updateTradingClock() {
            serverTimeSynced.value = isServerTimeSynced();
            currentTime.value = new Date(fundNow());
            checkTradingTime();
        }

        function getFundRefreshInterval() {
            const day = beijingDate(currentTime.value).getUTCDay();
            if (day === 0 || day === 6) return 30 * 60 * 1000;
            if (isTradingTime.value) return 10 * 1000;
            return 5 * 60 * 1000;
        }

        function getMarketRefreshInterval() {
            const day = beijingDate(currentTime.value).getUTCDay();
            if (day === 0 || day === 6) return 30 * 60 * 1000;
            if (isTradingTime.value) return 30 * 1000;
            return 5 * 60 * 1000;
        }

        function stopAutoRefresh() {
            if (fundRefreshTimer) clearInterval(fundRefreshTimer);
            if (marketRefreshTimer) clearInterval(marketRefreshTimer);
            fundRefreshTimer = null;
            marketRefreshTimer = null;
            currentFundInterval = 0;
            currentMarketInterval = 0;
        }

        function startAutoRefresh() {
            if (document.hidden) {
                stopAutoRefresh();
                return;
            }
            const fundInterval = getFundRefreshInterval();
            const marketInterval = getMarketRefreshInterval();

            if (fundRefreshTimer && fundInterval !== currentFundInterval) {
                clearInterval(fundRefreshTimer);
                fundRefreshTimer = null;
            }
            if (!fundRefreshTimer) {
                currentFundInterval = fundInterval;
                fundRefreshTimer = setInterval(() => {
                    refreshAll(true);
                    workspace.refreshDetailQuotes();
                }, fundInterval);
            }

            if (marketRefreshTimer && marketInterval !== currentMarketInterval) {
                clearInterval(marketRefreshTimer);
                marketRefreshTimer = null;
            }
            if (!marketRefreshTimer) {
                currentMarketInterval = marketInterval;
                marketRefreshTimer = setInterval(() => {
                    refreshMarket(true);
                }, marketInterval);
            }
        }

        async function handleVisibilityChange() {
            if (document.hidden) {
                stopAutoRefresh();
                return;
            }
            await syncServerTime();
            if (!clockTimer || document.hidden) return;
            updateTradingClock();
            if (holdings.value.length > 0) refreshAll(true);
            refreshMarket(true);
            startAutoRefresh();
        }

        function formatTime(date) {
            if (!date) return '';
            return beijingDate(date).toISOString().slice(11, 19);
        }

        function getMergedFundCatalogPairs() {
            const seen = new Set();
            const merged = [];
            for (const item of HOT_FUNDS_CATALOG) {
                if (!seen.has(item.code)) {
                    seen.add(item.code);
                    merged.push([item.code, item.name]);
                }
            }
            for (const h of holdings.value) {
                if (h?.code && h?.name && !seen.has(h.code)) {
                    seen.add(h.code);
                    merged.push([h.code, h.name]);
                }
            }
            for (const pair of fundNameIndexPairs.value) {
                if (Array.isArray(pair) && pair[0] && pair[1] && !seen.has(pair[0])) {
                    seen.add(pair[0]);
                    merged.push(pair);
                }
            }
            return merged;
        }

        function ensureFundNameIndex() {
            if (fundNameIndexPairs.value.length > 0) return Promise.resolve(getMergedFundCatalogPairs());
            if (fundNameIndexPromise) return fundNameIndexPromise;
            fundNameIndexPromise = fetch('/zh/fund-name-index.json', { cache: 'force-cache' })
                .then(res => (res.ok ? res.json() : null))
                .then(payload => {
                    if (payload && Array.isArray(payload.funds)) {
                        fundNameIndexPairs.value = payload.funds;
                    }
                    return getMergedFundCatalogPairs();
                })
                .catch(() => getMergedFundCatalogPairs())
                .finally(() => { fundNameIndexPromise = null; });
            return fundNameIndexPromise;
        }

        function buildCurrentMatcher() {
            if (!p1) return null;
            return p1.buildFundNameMatcher(getMergedFundCatalogPairs(), HOT_FUNDS_CATALOG.map(h => h.code));
        }

        const ocrSelectedValidCount = computed(() => {
            if (!p1) return 0;
            return ocrRows.value.filter(row => {
                if (!row.selected || !/^\d{6}$/.test(String(row.code || '').trim())) return false;
                return p1.deriveHoldingAmounts(row, ocrAmountMode.value, { allowWatchlist: true }).valid;
            }).length;
        });

        function openOcrImport(initialTab = 'screenshot') {
            ocrError.value = '';
            ocrDragOver.value = false;
            ocrInputTab.value = initialTab === 'text' ? 'text' : 'screenshot';
            ocrImportOpen.value = true;
            ensureFundNameIndex();
        }

        function closeOcrImport() {
            if (ocrImporting.value) return;
            ocrImportOpen.value = false;
            ocrDragOver.value = false;
        }

        function switchFormToOcrImport(initialTab = 'screenshot') {
            resetForm();
            openOcrImport(initialTab);
        }

        function triggerOcrFilePicker() {
            if (ocrFileInput.value) ocrFileInput.value.click();
        }

        async function runOcrOnFiles(files) {
            const imgs = [...(files || [])].filter(f => f && (!f.type || f.type.startsWith('image/'))).slice(0, 5);
            if (!imgs.length || !p1) {
                if (!imgs.length) ocrError.value = '请选择有效的持仓截图图片（PNG/JPG/WebP）';
                return;
            }
            ocrInputTab.value = 'screenshot';
            ocrBusy.value = true;
            ocrProgress.value = 5;
            ocrProgressLabel.value = '正在准备全市场基金索引…';
            ocrError.value = '';
            try {
                const catalog = await ensureFundNameIndex();
                const res = await p1.runLocalScreenshotOcr(imgs, {
                    catalog,
                    preferredCodes: HOT_FUNDS_CATALOG.map(h => h.code),
                    onProgress: ({ progress, label }) => {
                        ocrProgress.value = progress;
                        ocrProgressLabel.value = label;
                    }
                });
                if (!res.rows.length) {
                    ocrError.value = '未从截图中识别出基金条目，请裁剪保留清晰的「基金名称 / 金额 / 收益」区域，或切换到文本批量粘贴。';
                } else {
                    const existing = new Set(ocrRows.value.map(r => r.code).filter(Boolean));
                    for (const r of res.rows) {
                        if (r.code && existing.has(r.code)) continue;
                        if (r.code) existing.add(r.code);
                        ocrRows.value.push(r);
                    }
                    showToast(`本机识别出 ${res.rows.length} 只基金，请核对后导入`, 'success');
                }
            } catch (err) {
                console.warn(err);
                ocrError.value = err?.message || '本机 OCR 识别失败，请检查截图或使用文本粘贴。';
            } finally {
                ocrBusy.value = false;
            }
        }

        function onOcrFilesChange(event) {
            const files = event?.target?.files;
            if (files && files.length) runOcrOnFiles(files);
            if (event?.target) event.target.value = '';
        }

        function onOcrDrop(event) {
            ocrDragOver.value = false;
            const files = event?.dataTransfer?.files;
            if (files && files.length) runOcrOnFiles(files);
        }

        function handleOcrPaste(event) {
            if (!ocrImportOpen.value || ocrInputTab.value !== 'screenshot' || ocrBusy.value) return;
            const items = event?.clipboardData?.items || [];
            const files = [];
            for (const it of items) {
                if (it.kind === 'file' && it.type.startsWith('image/')) {
                    const f = it.getAsFile();
                    if (f) files.push(f);
                }
            }
            if (files.length) {
                event.preventDefault();
                runOcrOnFiles(files);
            }
        }

        async function parsePastedHoldingsText() {
            if (!p1) return;
            ocrError.value = '';
            await ensureFundNameIndex();
            const matcher = buildCurrentMatcher();
            const parsed = p1.parseTextHoldings(ocrPasteText.value, matcher);
            if (!parsed.length) {
                ocrError.value = '未能识别出基金代码或名称，支持粘贴多个 6 位代码（如 005827 012414 000216）或「代码 金额 收益」格式。';
                return;
            }
            ocrRows.value = parsed;
            showToast(`已解析 ${parsed.length} 条待导入记录`, 'success');
        }

        function clearOcrRows() {
            ocrRows.value = [];
            ocrError.value = '';
        }

        function addBlankOcrRow() {
            ocrRows.value.push({
                id: `ocr-manual-${Date.now()}-${ocrRows.value.length}`,
                rawName: '',
                code: '',
                name: '',
                candidates: [],
                score: 0,
                confidence: 'low',
                amount: '',
                profit: 0,
                rate: null,
                selected: true
            });
        }

        function removeOcrRow(idx) {
            ocrRows.value.splice(idx, 1);
        }

        function onOcrCodeInput(row) {
            const code = String(row.code || '').replace(/\D/g, '').slice(0, 6);
            row.code = code;
            if (/^\d{6}$/.test(code)) {
                const matcher = buildCurrentMatcher();
                const hit = matcher ? matcher.get(code) : null;
                if (hit) {
                    row.name = hit.name;
                    row.confidence = 'high';
                    row.score = 100;
                } else {
                    const hot = HOT_FUNDS_CATALOG.find(h => h.code === code);
                    row.name = hot ? hot.name : (publicFundNames[code] || `基金 ${code}`);
                    row.confidence = 'medium';
                }
            }
        }

        function applyOcrCandidate(row, code) {
            row.code = code;
            onOcrCodeInput(row);
        }

        function isHoldingDuplicate(code) {
            return /^\d{6}$/.test(String(code || '')) && holdings.value.some(h => h.code === code);
        }

        function previewOcrRowStatus(row) {
            if (!p1) return { valid: false, text: '—' };
            if (!/^\d{6}$/.test(String(row.code || '').trim())) {
                return { valid: false, text: '需填 6 位代码' };
            }
            const derived = p1.deriveHoldingAmounts(row, ocrAmountMode.value, { allowWatchlist: true });
            if (!derived.valid) return { valid: false, text: derived.error };
            if (derived.isWatchlistOnly) return { valid: true, text: '仅自选（0 金额）' };
            return { valid: true, text: `投入 ${formatMoney(derived.costAmount)}` };
        }

        async function confirmOcrImport() {
            if (!p1 || ocrImporting.value) return;
            const picked = [];
            const seen = new Set();
            for (const row of ocrRows.value) {
                const code = String(row.code || '').trim();
                if (!row.selected || !/^\d{6}$/.test(code) || seen.has(code)) continue;
                const derived = p1.deriveHoldingAmounts(row, ocrAmountMode.value, { allowWatchlist: true });
                if (!derived.valid) continue;
                seen.add(code);
                picked.push({ row, code, ...derived });
            }
            if (!picked.length) {
                showToast('没有可导入的有效基金行，请核对代码和金额', 'error');
                return;
            }
            ocrImporting.value = true;
            try {
                await syncServerTime();
                updateTradingClock();
                const codes = picked.map(x => x.code);
                const estMap = {};
                for (let i = 0; i < codes.length; i += 30) {
                    const chunk = codes.slice(i, i + 30);
                    const [offRes, sinaRes] = await Promise.allSettled([
                        fetchOfficialEstimates(chunk),
                        fetchSinaEstimates(chunk)
                    ]);
                    if (offRes.status === 'fulfilled' && offRes.value) {
                        Object.entries(offRes.value).forEach(([c, v]) => { estMap[c] = v; });
                    }
                    if (sinaRes.status === 'fulfilled' && sinaRes.value) {
                        Object.entries(sinaRes.value).forEach(([c, v]) => {
                            estMap[c] = selectPreferredFundEstimate(estMap[c] || null, v, formatDate()) || v;
                        });
                    }
                }
                const missingCodes = picked.filter(item => !item.isWatchlistOnly && !(estMap[item.code]?.gsz > 0)).map(x => x.code);
                for (const code of missingCodes) {
                    try {
                        const est = await getEstimateForForm(code);
                        if (est) estMap[code] = est;
                    } catch {}
                }

                if (demoMode.value) {
                    demoMode.value = false;
                    holdings.value = loadHoldings();
                }

                let added = 0;
                let updated = 0;
                let skipped = 0;
                for (const item of picked) {
                    const est = estMap[item.code] || fundEstimates[item.code] || boardEstimates[item.code] || officialFundNAVs[item.code] || null;
                    const existIdx = holdings.value.findIndex(h => h.code === item.code);
                    const prev = existIdx >= 0 ? holdings.value[existIdx] : {};
                    if (existIdx >= 0 && !ocrOverwriteExisting.value) {
                        skipped++;
                        continue;
                    }
                    if (item.isWatchlistOnly) {
                        const watchName = (est && est.name) || item.row.name || resolveFundName(item.code);
                        const nowIso = new Date(fundNow()).toISOString();
                        const watchRec = {
                            code: item.code,
                            name: watchName,
                            shares: 0,
                            costPrice: 0,
                            costAmount: 0,
                            group: existIdx >= 0 ? (prev.group || '') : '',
                            createdAt: existIdx >= 0 ? (prev.createdAt || nowIso) : nowIso,
                            updatedAt: nowIso
                        };
                        if (est) cacheFundEstimate(item.code, est);
                        if (existIdx >= 0) {
                            holdings.value[existIdx] = watchRec;
                            updated++;
                        } else {
                            holdings.value.push(watchRec);
                            if (added === 0) {
                                trackEvent('holding_add', { code: item.code, isDemo: false });
                                maybeShowPwaPrompt('holding_added');
                            }
                            added++;
                        }
                        continue;
                    }
                    if (!est || !(resolveBasisNAV(est) > 0)) {
                        skipped++;
                        continue;
                    }
                    const enrichedEst = { ...est, name: est.name || item.row.name || resolveFundName(item.code) };
                    const nextRec = buildAmountBasedHolding(item.code, item.costAmount, item.cumulativeProfit, enrichedEst, prev);
                    if (existIdx >= 0) {
                        holdings.value[existIdx] = { ...nextRec, group: prev.group || '', createdAt: prev.createdAt || nextRec.baselineAt, updatedAt: nextRec.baselineAt };
                        updated++;
                    } else {
                        holdings.value.push({ ...nextRec, group: '', createdAt: nextRec.baselineAt, updatedAt: nextRec.baselineAt });
                        if (added === 0) {
                            trackEvent('holding_add', { code: item.code, isDemo: false });
                            maybeShowPwaPrompt('holding_added');
                        }
                        added++;
                    }
                }

                if (added + updated > 0) {
                    saveHoldings(holdings.value);
                    ocrImportOpen.value = false;
                    ocrRows.value = [];
                    ocrPostImportBanner.value = { added, updated, skipped };
                    refreshAll(true, true);
                    showToast(`导入完成：新增 ${added} 只，更新 ${updated} 只${skipped ? `，跳过 ${skipped} 只` : ''}`, 'success');
                } else {
                    showToast(`未能导入（跳过 ${skipped} 只；若已存在请勾选覆盖）`, 'error');
                }
            } catch (err) {
                console.warn(err);
                showToast(err?.message || '批量导入失败，请稍后重试', 'error');
            } finally {
                ocrImporting.value = false;
            }
        }

        function exportHoldingsJsonDirect() {
            markBackupOrSyncDone();
            if (typeof workspace.downloadBackup === 'function') {
                workspace.downloadBackup();
                return;
            }
            try {
                const payload = {
                    version: 1,
                    exportedAt: new Date(fundNow()).toISOString(),
                    holdings: holdings.value,
                    groups: workspace.groups ? workspace.groups.value : [],
                    clearedPositions: clearedPositions.value
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `持仓视界-本机备份-${formatDate(currentTime.value)}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                showToast('已导出本机持仓 JSON 备份', 'success');
            } catch {
                workspace.openWorkspaceDialog('backup');
            }
        }

        function redrawReportCanvas() {
            if (!reportCardOpen.value || !reportCanvas.value) return;
            if (reportCardTab.value === 'fund') {
                if (p1 && singleFundCardData.value) {
                    p1.renderSingleFundCardCanvas(reportCanvas.value, singleFundCardData.value, {
                        theme: reportCardTheme.value
                    });
                }
                return;
            }
            if (reportCardTab.value === 'meditation') {
                if (p2) {
                    p2.renderMeditationCardCanvas(reportCanvas.value, {
                        date: formatDate(currentTime.value),
                        alias: zenProfile.value.alias,
                        roomName: meditationRoomName.value,
                        liveCount: meditationPresence.roomLiveCount,
                        todayCompleted: meditationPresence.todayCompleted,
                        resistedCount: zenProfile.value.resistedCount,
                        threeLines: calmThreeLines.value
                    }, { theme: reportCardTheme.value });
                }
                return;
            }
            if (reportCardTab.value === 'dca108') {
                if (p2) {
                    p2.renderDca108CardCanvas(reportCanvas.value, {
                        date: formatDate(currentTime.value),
                        alias: zenProfile.value.alias,
                        stats: dca108Stats.value
                    }, { theme: reportCardTheme.value, hideAmounts: reportCardHideAmounts.value });
                }
                return;
            }
            if (!p1) return;
            if (reportCardTab.value === 'evening') {
                p1.renderEveningRevealCanvas(reportCanvas.value, eveningReveal.value, {
                    theme: reportCardTheme.value,
                    hideAmounts: reportCardHideAmounts.value
                });
            } else {
                p1.renderClosingReportCanvas(reportCanvas.value, closingReportData.value, {
                    theme: reportCardTheme.value
                });
            }
        }

        async function hydratePortfolioOverlapForCard() {
            const topCodes = metrics.value
                .slice()
                .sort((a, b) => (b.currentValue || b.costAmount || 0) - (a.currentValue || a.costAmount || 0))
                .slice(0, 8)
                .map(m => m.code);
            const missingDisclosures = topCodes.filter(c => !(workspace.detailCache[c]?.disclosure || getCachedStructuralProfile(c)?.disclosure));
            const needMarket = !benchmark.value;
            if (!missingDisclosures.length && !needMarket) return;
            reportOverlapLoading.value = true;
            try {
                const tasks = missingDisclosures.map(async code => {
                    if (!workspace.detailCache[code]) workspace.detailCache[code] = {};
                    try {
                        const payload = await fetchFundMobileData('FundMNInverstPosition', code);
                        workspace.detailCache[code].disclosure = normalizeFundHoldings(payload);
                    } catch {}
                });
                if (needMarket) tasks.push(refreshMarket(true));
                await Promise.allSettled(tasks);
            } finally {
                reportOverlapLoading.value = false;
                nextTick(redrawReportCanvas);
            }
        }

        function openReportCard(tab = 'closing') {
            const validTabs = ['fund', 'closing', 'evening', 'meditation', 'dca108'];
            const nextTab = validTabs.includes(tab) ? tab : 'closing';
            if ((nextTab === 'closing' || nextTab === 'evening') && !holdings.value.length) {
                showToast('请先添加持仓或载入示例持仓后再生成估值/对账卡片', 'info');
                return;
            }
            reportCardTab.value = nextTab;
            reportCardOpen.value = true;
            trackEvent('share_click', { code: nextTab === 'fund' ? singleFundCardCode.value : (workspace.detailCode.value || '') });
            nextTick(redrawReportCanvas);
            if (nextTab === 'closing') hydratePortfolioOverlapForCard();
        }

        function openTodayCard(tab = 'closing') {
            reportCardHideAmounts.value = true;
            openReportCard(tab === 'evening' ? 'evening' : 'closing');
        }

        function openSingleFundTodayCard(code) {
            const clean = String(code || workspace.detailCode.value || '').trim();
            if (!/^\d{6}$/.test(clean)) return;
            singleFundCardCode.value = clean;
            reportCardHideAmounts.value = true;
            openReportCard('fund');
        }

        function closeReportCard() {
            reportCardOpen.value = false;
        }

        function downloadReportCard() {
            if (!reportCanvas.value) return;
            redrawReportCanvas();
            const link = document.createElement('a');
            const prefixMap = {
                fund: `持仓视界-今日卡-${singleFundCardCode.value || '单基'}`,
                closing: isPostCloseSession.value ? '持仓视界-收盘估值卡' : '持仓视界-盘中估值卡',
                evening: '持仓视界-今日对账卡',
                meditation: '持仓视界-静坐留念',
                dca108: '持仓视界-定投108挑战'
            };
            const namePrefix = prefixMap[reportCardTab.value] || '持仓视界-日报卡';
            link.download = `${namePrefix}-${formatDate(currentTime.value)}.png`;
            link.href = reportCanvas.value.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            link.remove();
            trackEvent('share_click', { code: workspace.detailCode.value || '' });
            showToast('已下载高清日报卡片 PNG', 'success');
        }

        async function copyReportCardImage() {
            if (!reportCanvas.value || !navigator?.clipboard?.write || typeof ClipboardItem === 'undefined') {
                showToast('当前浏览器不支持一键复制图片，请点击「下载高清 PNG」', 'info');
                return;
            }
            redrawReportCanvas();
            try {
                const blob = await new Promise(resolve => reportCanvas.value.toBlob(resolve, 'image/png'));
                if (!blob) throw new Error('生成图片失败');
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                trackEvent('share_click', { code: workspace.detailCode.value || '' });
                showToast('日报卡片图片已复制到剪贴板', 'success');
            } catch {
                showToast('浏览器未授予剪贴板图片权限，请直接点击「下载高清 PNG」', 'info');
            }
        }

        async function copyReportCardText() {
            const text = activeReportText.value;
            if (!text) return;
            try {
                await navigator.clipboard.writeText(text);
                trackEvent('share_click', { code: workspace.detailCode.value || '' });
                showToast('文字战报已复制到剪贴板', 'success');
            } catch {
                showToast('请手动全选下方文本框复制', 'info');
            }
        }

        // ===== P2 回撤静坐室与定投 108 交互 =====
        function applyMeditationPresence(data) {
            if (!data || !data.ok) return;
            meditationPresence.roomLiveCount = Number(data.roomLiveCount || 0);
            meditationPresence.totalLiveCount = Number(data.totalLiveCount || 0);
            meditationPresence.todayCompleted = Number(data.todayCompleted || 0);
            meditationPresence.totalCompleted = Number(data.totalCompleted || 0);
            if (Array.isArray(data.sitters)) meditationPresence.sitters = data.sitters;
        }

        async function fetchMeditationStatus() {
            try {
                const res = await fetch('/api/meditation/status', { cache: 'no-store' });
                if (res.ok) applyMeditationPresence(await res.json());
            } catch {}
        }

        async function sendMeditationHeartbeat() {
            if (!meditationOpen.value) return;
            const room = meditationRoomCode.value || 'all';
            const est = room !== 'all' ? (fundEstimates[room] || boardEstimates[room]) : null;
            try {
                const res = await fetch('/api/meditation/heartbeat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    cache: 'no-store',
                    body: JSON.stringify({
                        sid: zenProfile.value.sid,
                        room,
                        alias: zenProfile.value.alias,
                        avatar: zenProfile.value.avatar,
                        pct: est && Number.isFinite(Number(est.gszzl)) ? Number(est.gszzl) : summary.value.totalDailyReturn
                    })
                });
                if (res.ok) applyMeditationPresence(await res.json());
            } catch {}
        }

        function sendMeditationLeave(useBeacon = false) {
            const body = JSON.stringify({ sid: zenProfile.value.sid });
            if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                try {
                    navigator.sendBeacon('/api/meditation/leave', new Blob([body], { type: 'application/json' }));
                    return;
                } catch {}
            }
            try {
                fetch('/api/meditation/leave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
            } catch {}
        }

        async function ensureMeditationFundData(code) {
            if (!p2) return;
            const target = /^\d{6}$/.test(String(code || '')) ? String(code) : (metrics.value[0]?.code || '005827');
            if (!meditationDrawdownMap[target]) {
                const cachedSrv = typeof getServerFundDrawdown === 'function' ? getServerFundDrawdown(target) : null;
                if (cachedSrv) {
                    meditationDrawdownMap[target] = cachedSrv;
                } else {
                    fetchFundMobileData('FundMNHisNetList', target, { pageIndex: '1', pageSize: '500' })
                        .then(payload => {
                            const rows = normalizeFundHistory(payload);
                            const computed = p2.computeDrawdownRecoveryStats(rows);
                            if (computed) meditationDrawdownMap[target] = computed;
                        })
                        .catch(() => {});
                }
            }
            if (/^\d{6}$/.test(String(code || '')) && code !== 'all') {
                if (!workspace.detailCache[code]) workspace.detailCache[code] = {};
                let disc = workspace.detailCache[code].disclosure || getCachedStructuralProfile(code)?.disclosure;
                if (!disc) {
                    try {
                        const payload = await fetchFundMobileData('FundMNInverstPosition', code);
                        disc = normalizeFundHoldings(payload);
                        workspace.detailCache[code].disclosure = disc;
                    } catch {}
                }
                if (disc && Array.isArray(disc.rows) && disc.rows.length) {
                    try {
                        const quotes = await fetchHoldingQuotes(disc.rows);
                        Object.entries(quotes || {}).forEach(([k, v]) => { meditationQuotes[k] = v; });
                    } catch {}
                }
            }
        }

        function stopMeditationBreathTimer() {
            if (meditationBreathTimer) {
                clearInterval(meditationBreathTimer);
                meditationBreathTimer = null;
            }
            meditationRunning.value = false;
        }

        function startMeditationTimer() {
            if (meditationRunning.value || meditationCompleted.value) return;
            meditationRunning.value = true;
            meditationBreathTimer = setInterval(() => {
                if (meditationSecondsLeft.value > 1) {
                    meditationSecondsLeft.value -= 1;
                } else {
                    meditationSecondsLeft.value = 0;
                    stopMeditationBreathTimer();
                    meditationCompleted.value = true;
                    if (meditationSoundEnabled.value && p2) p2.playCalmChime();
                    zenProfile.value = {
                        ...zenProfile.value,
                        totalSessions: Number(zenProfile.value.totalSessions || 0) + 1
                    };
                    if (p2) p2.saveZenProfile(zenProfile.value);
                    fetch('/api/meditation/complete', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            sid: zenProfile.value.sid,
                            room: meditationRoomCode.value || 'all',
                            alias: zenProfile.value.alias
                        })
                    }).then(r => (r.ok ? r.json() : null)).then(res => {
                        if (res && res.ok) {
                            meditationPresence.todayCompleted = Number(res.todayCompleted || meditationPresence.todayCompleted);
                            meditationPresence.totalCompleted = Number(res.totalCompleted || meditationPresence.totalCompleted);
                        }
                    }).catch(() => {});
                }
            }, 1000);
        }

        function pauseMeditationTimer() {
            stopMeditationBreathTimer();
        }

        function resetMeditationTimer() {
            stopMeditationBreathTimer();
            meditationCompleted.value = false;
            meditationSecondsLeft.value = 60;
        }

        function calmRoomUrl(code = '', pct = null) {
            const params = new URLSearchParams();
            const cleanCode = String(code || '').trim();
            if (/^\d{6}$/.test(cleanCode)) params.set('code', cleanCode);
            if (pct !== null && pct !== undefined && pct !== '' && Number.isFinite(Number(pct))) {
                params.set('pct', Number(pct).toFixed(2));
            }
            const qs = params.toString();
            return qs ? `/zh/calm.html?${qs}` : '/zh/calm.html';
        }

        function openMeditationRoom(code = 'all') {
            meditationRoomCode.value = /^\d{6}$/.test(String(code || '')) ? String(code) : 'all';
            meditationOpen.value = true;
            resetMeditationTimer();
            startMeditationTimer();
            sendMeditationHeartbeat();
            if (meditationHeartbeatTimer) clearInterval(meditationHeartbeatTimer);
            meditationHeartbeatTimer = setInterval(sendMeditationHeartbeat, 25000);
            ensureMeditationFundData(meditationRoomCode.value);
            hydratePortfolioOverlapForCard();
        }

        function closeMeditationRoom() {
            meditationOpen.value = false;
            stopMeditationBreathTimer();
            if (meditationHeartbeatTimer) {
                clearInterval(meditationHeartbeatTimer);
                meditationHeartbeatTimer = null;
            }
            sendMeditationLeave(false);
        }

        function onMeditationRoomChange() {
            sendMeditationHeartbeat();
            ensureMeditationFundData(meditationRoomCode.value);
        }

        function rerollMyZenAlias() {
            if (!p2) return;
            zenProfile.value = p2.rerollZenAlias(zenProfile.value);
            sendMeditationHeartbeat();
        }

        function confirmHoldCalmly() {
            zenProfile.value = {
                ...zenProfile.value,
                resistedCount: Number(zenProfile.value.resistedCount || 0) + 1
            };
            if (p2) p2.saveZenProfile(zenProfile.value);
            showToast(`已记下「${zenProfile.value.alias}」第 ${zenProfile.value.resistedCount} 次克制冲动，继续拿稳`, 'success');
            closeMeditationRoom();
        }

        function submitDca108Checkin() {
            if (!p2) return;
            const fundName = dca108Form.fundCode ? resolveFundName(dca108Form.fundCode) : '';
            const res = p2.addDca108Checkin(dca108State.value, {
                date: formatDate(currentTime.value),
                amount: dca108Form.amount,
                fundCode: dca108Form.fundCode,
                fundName,
                mood: dca108Form.mood,
                marketPct: benchmark.value ? benchmark.value.changePercent : null
            });
            dca108State.value = p2.saveDca108State(res.state);
            if (dca108State.value.soundEnabled) p2.playWoodenBeadClick();
            showToast(res.justCompletedCycle
                ? '🎉 108 颗定投念珠已满一圈！为你坚持的纪律喝彩'
                : `已点亮第 ${res.record.beadIndex} 颗定投念珠（本圈 ${dca108Stats.value.currentCycleBeads}/108）`, 'success');
        }

        function toggleDca108Sound(enabled) {
            if (!p2) return;
            dca108State.value = p2.saveDca108State({ ...dca108State.value, soundEnabled: Boolean(enabled) });
        }

        function applyDca108Backfill() {
            if (!p2) return;
            const cnt = Math.max(1, Math.min(108, Math.floor(safeNum(dca108BackfillCount.value))));
            const amt = Math.max(0, safeNum(dca108BackfillAmount.value));
            const fundName = dca108Form.fundCode ? resolveFundName(dca108Form.fundCode) : '';
            dca108State.value = p2.saveDca108State(p2.backfillDca108Beads(dca108State.value, cnt, amt, dca108Form.fundCode, fundName, formatDate(currentTime.value)));
            if (dca108State.value.soundEnabled) p2.playWoodenBeadClick();
            showToast(`已补录 ${cnt} 期历史定投到念珠进度`, 'success');
        }

        function deleteDca108Record(id) {
            if (!p2) return;
            dca108State.value = p2.saveDca108State(p2.removeDca108Record(dca108State.value, id));
        }

        function handleMeditationPageHide() {
            if (meditationOpen.value) sendMeditationLeave(true);
        }

        watch([reportCardOpen, reportCardTab, reportCardTheme, reportCardHideAmounts, singleFundCardCode, singleFundCardData, closingReportData, eveningReveal, meditationPresence, calmThreeLines, dca108Stats], () => {
            if (reportCardOpen.value) nextTick(redrawReportCanvas);
        });
        watch(holdings, () => {
            if (pushSubscribed.value && !demoMode.value) syncPushSubscriptionCodes();
        }, { deep: true });
        watch(summaryMode, (mode) => {
            if (mode === 'reconcile') trackEvent('reconcile_view');
        });
        watch(eveningRevealExpanded, (expanded, prev) => {
            if (expanded && !prev) trackEvent('reconcile_view');
        });
        watch(() => workspace.detailTab.value, (tab) => {
            if (tab === 'review') trackEvent('reconcile_view', { code: workspace.detailCode.value || '' });
        });
        watch(eveningReveal, (rev) => {
            if (!autoExpandedEveningOnce && rev && rev.phase === 'reconciled' && beijingDate(currentTime.value).getUTCHours() >= 19) {
                eveningRevealExpanded.value = true;
                autoExpandedEveningOnce = true;
            }
        });
        watch(liveTabTitle, (nextTitle) => {
            try {
                if (typeof document !== 'undefined' && nextTitle && document.title !== nextTitle) {
                    document.title = nextTitle;
                }
            } catch {}
        }, { immediate: true });

        onMounted(async () => {
            const storedHoldings = loadHoldings();
            if (holdings.value !== initialHoldings || storedHoldings.length !== holdings.value.length) {
                holdings.value = storedHoldings;
            }
            clockTimer = setInterval(() => {
                serverTimeSynced.value = isServerTimeSynced();
                currentTime.value = new Date(fundNow());
                if (!document.hidden && needsServerTimeResync() && canAttemptServerTimeResync()) {
                    syncServerTime().then(synced => {
                        if (synced && clockTimer) updateTradingClock();
                    });
                }
            }, 1000);
            document.addEventListener('visibilitychange', handleVisibilityChange);
            document.addEventListener('click', handleGlobalDetailsClick);
            syncTabFromHash();
            try {
                const hSync = String(window.location?.hash || '');
                const sm = hSync.match(/#sync=(HV1-[0-9a-f]{16}-[A-Za-z0-9_-]{20,32})/i);
                if (sm) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                    nextTick(() => openSyncModal(sm[1]));
                }
            } catch {}
            if (typeof window !== 'undefined' && window.addEventListener) {
                window.addEventListener('paste', handleOcrPaste);
                window.addEventListener('pagehide', handleMeditationPageHide);
                window.addEventListener('hashchange', syncTabFromHash);
                window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
                window.addEventListener('appinstalled', handleAppInstalled);
            }
            try {
                pwaVisitCount = (Number(localStorage.getItem(PWA_VISIT_COUNT_KEY) || '0') || 0) + 1;
                localStorage.setItem(PWA_VISIT_COUNT_KEY, String(pwaVisitCount));
                maybeShowPwaPrompt('visit');
            } catch {}
            const snapshotUrl = typeof document !== 'undefined' && document.getElementById
                ? document.getElementById('app')?.getAttribute?.('data-snapshot-url')
                : '';
            const snapshotPromise = snapshotUrl
                ? fetchCatalogSnapshot(snapshotUrl).then(snap => {
                    if (snap && clockTimer) applyCatalogSnapshot(snap);
                }).catch(() => {})
                : Promise.resolve();
            // 路由直达：首屏同步承接静态/参数基金路由，避免等 syncServerTime() 引起英雄区高度跳变
            try {
                if (initialRouteCode) {
                    nextTick(() => { openFundByCode(initialRouteCode, false); });
                }
                window.addEventListener('popstate', () => {
                    const c = resolveRouteFundCode();
                    if (c) {
                        openFundByCode(c, false);
                    } else if (workspace.detailCode.value) {
                        workspace.closeFundDetails();
                        restoreDefaultSeo();
                    }
                });
            } catch (err) {}
            await syncServerTime();
            if (!clockTimer) return;
            updateTradingClock();
            await snapshotPromise;
            await waitForPageLoad(400);
            if (!clockTimer) return;
            fetchMeditationStatus();
            if (holdings.value.length > 0) refreshAll();
            if (pushSupported.value) {
                ensureServiceWorkerRegistered().then(async reg => {
                    try {
                        const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
                        if (sub) pushSubscribed.value = true;
                    } catch {}
                });
            }
            // P0-4: 首屏先完成搜索框与汇总骨架渲染，60 只大表与大盘行情异步补齐
            const scheduleBoardHydration = () => {
                if (!clockTimer) return;
                refreshMarket(true);
            };
            if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(scheduleBoardHydration, { timeout: 350 });
            } else if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(() => setTimeout(scheduleBoardHydration, 0));
            } else {
                scheduleBoardHydration();
            }
            startAutoRefresh();
            tradingCheckTimer = setInterval(async () => {
                if (!document.hidden) await syncServerTime();
                if (!clockTimer) return;
                updateTradingClock();
                startAutoRefresh();
            }, 60 * 1000);
        });

        onBeforeUnmount(() => {
            stopAutoRefresh();
            if (tradingCheckTimer) clearInterval(tradingCheckTimer);
            if (clockTimer) clearInterval(clockTimer);
            clockTimer = null;
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            document.removeEventListener('click', handleGlobalDetailsClick);
            stopMeditationBreathTimer();
            if (meditationHeartbeatTimer) clearInterval(meditationHeartbeatTimer);
            if (typeof window !== 'undefined' && window.removeEventListener) {
                window.removeEventListener('paste', handleOcrPaste);
                window.removeEventListener('pagehide', handleMeditationPageHide);
                window.removeEventListener('hashchange', syncTabFromHash);
                window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
                window.removeEventListener('appinstalled', handleAppInstalled);
            }
        });

        return {
            ...workspace, exportBackup: exportBackupWithMark, detailEstimate, filteredMetrics, holdingIndex, holdingGroup, importPortfolio,
            holdings, demoMode, loadDemoHoldings, clearDemoHoldings, openDemoPenetration, openDemoReconcile, applyCatalogSnapshot,
            fundEstimates, realtimeFundEstimates, officialFundNAVs, boardEstimates,
            form, formOpen, editingIndex, codeInput, costInput,
            isUpdating, lastUpdated, displayUpdatedAt, serverTimeSynced, dataStatus, currentTime, isTradingTime,
            tradingStatusLabel, marketFreshnessLabel, snapshotLatestDate, hotBoardInitialLoading,
            toasts, metrics, summary, realizedSummary, totalCumulativeAllProfit, clearedPositions, clearedModalOpen, removeModalOpen, removeTarget, removePreviewRedeemAmount,
            closeRemoveModal, confirmClearPosition, confirmHardDeletePosition, openClearedModal, closeClearedModal, restoreClearedPosition, deleteClearedRecord,
            isPortfolioCoverageComplete, allMetricsOfficial, liveTabTitle, staleCount, quoteFreshness, suspiciousHoldings, insights, holdingWeight,
            isMarketUpdating, isMarketInitialFetching, hotBoardDataSource, hotBoardSyncProgress, hotBoard, hotBoardUpdatedAt, hotBoardError, hotBoardExpanded, hotBoardStats,
            indexQuotes, indexUpdatedAt, indexError, indexCacheBanner, marketTurnover, benchmark, vsBenchmark, history, maxDrawdown, curve,
            submitForm, onCostInput, onProfitInput, onRateInput, openCreateForm, startEdit, resetForm, recalculateHoldings, editFirstSuspicious, clearSuspiciousHoldings, deleteFund, refreshAll, refreshMarket, refreshDashboard, formatTime,
            formatMoney, formatSignedMoney,
            formatNAV, formatShares, formatSignedPercent, formatIndexValue, profitClass, showToast,
            quickSearchInput, hotFundsList, HOT_FUNDS_CATALOG, currentDetailTitle, detailModelSummary,
            SCREENER_CATEGORIES, SCREENER_THEMES, SCREENER_SHARES,
            screenerCategory, screenerTheme, screenerShareClass, screenerKeyword, screenerSort,
            screenerFiltersOpen, activeScreenerFilterCount, hasActiveScreenerFilters, resetScreenerFilters,
            filteredHotBoard, groupedHotBoard, displayedHotBoard, selectBoardShareVariant, formatBoardTime,
            activeWorkspaceTab, switchWorkspaceTab, closeClosestDetails,
            OVERLAP_PRESETS, overlapItems, overlapExpanded, overlapCodeInput, overlapLoading, overlapErrors, overlapStockQuotes,
            overlapReport, overlapVerdictClass, formatOverlapLevel, isInOverlap, overlapAmountValue, updateOverlapAmount,
            resetOverlapEqualWeights, clearOverlapFunds, removeOverlapFund, toggleOverlapFund, addOverlapFromInput,
            applyOverlapPreset, importHoldingsToOverlap, compareFilteredTop, refreshOverlapData,
            openFundByCode, closeFundDetailsAndUrl, doQuickSearch, isInWatchlist, toggleWatchlistFund, addCurrentToWatchlist, addFormCodeAsWatchlist, onHotFundLinkClick,
            ocrImportOpen, ocrInputTab, ocrDragOver, ocrBusy, ocrProgress, ocrProgressLabel, ocrError, ocrPasteText,
            ocrAmountMode, ocrOverwriteExisting, ocrRows, ocrImporting, ocrFileInput, ocrSelectedValidCount, ocrPostImportBanner, exportHoldingsJsonDirect,
            openOcrImport, closeOcrImport, switchFormToOcrImport, triggerOcrFilePicker, onOcrFilesChange, onOcrDrop,
            parsePastedHoldingsText, clearOcrRows, addBlankOcrRow, removeOcrRow, onOcrCodeInput, applyOcrCandidate,
            isHoldingDuplicate, previewOcrRowStatus, confirmOcrImport,
            eveningReveal, eveningRevealExpanded, showYesterdayRecapStrip, openYesterdayRecap, dismissYesterdayRecap,
            bookmarkHintDismissed, backupHintDismissed, hasBackupOrSync, bookmarkShortcutLabel, activeRetentionNudge,
            markBackupOrSyncDone, dismissBookmarkHint, dismissBackupHint,
            pnlCalendarExpanded, pnlCalendarMonth, monthlyCalendar, shiftPnlCalendarMonth,
            summaryMode, tableDensity, setTableDensity, shortFundName, portfolioOverlapReport, isPostCloseSession, closingReportData, activeReportText,
            reportCardOpen, reportCardTab, reportCardTheme, reportCardHideAmounts, singleFundCardCode, singleFundCardData, reportCanvas, reportOverlapLoading,
            openReportCard, openTodayCard, openSingleFundTodayCard, closeReportCard, downloadReportCard, copyReportCardImage, copyReportCardText,
            zenProfile, zenSelfAvatar, calmBanner, calmBannerShortReason, calmThresholdPct, setCalmThreshold, meditationOtherLiveCount,
            meditationOpen, meditationRoomCode, meditationRoomOptions,
            meditationRoomName, meditationSecondsLeft, meditationRunning, meditationCompleted, meditationSoundEnabled,
            meditationPresence, meditationDisplaySitters, breathPhase, calmThreeLines,
            calmRoomUrl, openMeditationRoom, closeMeditationRoom, onMeditationRoomChange, startMeditationTimer,
            pauseMeditationTimer, resetMeditationTimer, rerollMyZenAlias, confirmHoldCalmly,
            dca108State, dca108Expanded, dca108Form, dca108MoodOptions, dca108BeadCoords, dca108Stats, dca108FundOptions,
            dca108BackfillCount, dca108BackfillAmount, submitDca108Checkin, toggleDca108Sound,
            applyDca108Backfill, deleteDca108Record,
            trackEvent, recordPushSubscribe, recentTrackedEvents,
            pushSupported, pushSubscribed, pushBusy, togglePushSubscription, ensureServiceWorkerRegistered,
            pwaPromptVisible, pwaPromptMode, triggerPwaInstall, dismissPwaPrompt, maybeShowPwaPrompt,
            syncModalOpen, syncBusy, syncError, syncCodeValue, syncExpiresAt, syncRestoreInput, syncQrSvg,
            openSyncModal, closeSyncModal, generateEncryptedSyncCode, restoreFromSyncCode, deleteEncryptedSyncCode, copySyncCode, copySyncLink
        };
    }
}).mount('#app');
