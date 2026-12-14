/* =========================================================
 * 持仓视界 P1 核心模块（零服务端图片上传）
 * 1. 本机浏览器 OCR 截图解析 + 全市场基金模糊匹配 + 文本批量解析
 * 2. 15:00 收盘日报卡数据汇总 & Canvas 分享图生成
 * 3. 20:30 晚间净值揭晓自动对账 & Canvas 分享图生成
 * ========================================================= */

function p1Round2(n) {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function p1SafeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

function p1NullableNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

function p1FormatSignedPct(v, digits = 2) {
    const n = p1NullableNum(v);
    if (n === null) return '—';
    const fixed = Math.abs(n).toFixed(digits);
    return (n > 0 ? '+' : (n < 0 ? '-' : '')) + fixed + '%';
}

function p1FormatMoney(v) {
    const n = p1NullableNum(v);
    if (n === null) return '—';
    return '¥' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function p1FormatSignedMoney(v) {
    const n = p1NullableNum(v);
    if (n === null) return '—';
    const sign = n > 0 ? '+' : (n < 0 ? '-' : '');
    return sign + '¥' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const OCR_UI_NOISE_RE = /(?:支付宝|天天基金|余额宝|财富号|理财智库|自选基金|持有基金|基金详情|金选|定投中|已定投|日定投|周定投|月定投|定投|满7天|免申购费|免赎回费|低费率|待更新|场外|热销|人气|热|净值估算|更新中|收益明细|查看全部|昨日收益|持有收益|累计收益|持仓金额|当前市值|预估收益|持有(?!期))/g;
const OCR_CHROME_ROW_RE = /^(?:全部|偏股|偏债|指数|黄金|QDII|货币|债基|固收|混合|股票|定投|排序|管理|添加|编辑|筛选|搜索|首页|理财|基金|自选|我的|(?:基金|账户|持仓|理财)?总(?:资产|金额|市值)(?:\([元￥]\))?|总资产|总金额|昨日收益|持有收益|累计收益|收益明细|查看全部|金额\/昨日|名称|持有|估值|涨跌幅|收益率)$/i;

function normalizeOcrFundName(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    s = s
        .replace(/[（【〔]/g, '(')
        .replace(/[）】〕]/g, ')')
        .replace(/[·•・`'"“”‘’|｜\\/_~～*＊#@$￥¥]/g, '')
        .replace(/(?:\.\.\.|…)+$/g, '')
        .replace(OCR_UI_NOISE_RE, '');

    const replacements = [
        [/混台/g, '混合'],
        [/联按/g, '联接'],
        [/联搂/g, '联接'],
        [/蓝等/g, '蓝筹'],
        [/白洒/g, '白酒'],
        [/半导休/g, '半导体'],
        [/医庁/g, '医疗'],
        [/指致/g, '指数'],
        [/发起试/g, '发起式'],
        [/发超/g, '发起'],
        [/L[0O]F/gi, 'LOF'],
        [/[0O]DII|QD11|QDI1|QD1I/gi, 'QDII'],
        [/[E工]丁F|工TF|ET下/gi, 'ETF']
    ];
    for (const [re, rep] of replacements) {
        s = s.replace(re, rep);
    }
    return s.replace(/\s+/g, '').trim();
}

function normalizeOcrNumber(raw) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw).trim();
    if (!s) return null;
    s = s
        .replace(/[¥￥元,\s]/g, '')
        .replace(/^[—–－一]/, '-')
        .replace(/^十/, '+')
        .replace(/(\d)。(\d)/g, '$1.$2')
        .replace(/[Oo]/g, '0')
        .replace(/[lI|]/g, '1');
    const isPercent = s.endsWith('%');
    if (isPercent) s = s.slice(0, -1);
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) return null;
    const value = Number(s);
    if (!Number.isFinite(value)) return null;
    return {
        value,
        hasExplicitSign: /^[+-]/.test(s),
        isPercent,
        raw: String(raw)
    };
}

function extractShareClassP1(name) {
    const clean = String(name || '').trim().replace(/(?:\.\.\.|…)+$/g, '');
    const m = clean.match(/(?:[\u4e00-\u9fa5\d)）])([ACEYI])(?:类|份额)?$/i);
    return m ? m[1].toUpperCase() : '';
}

function compactFundKey(name) {
    return normalizeOcrFundName(name)
        .replace(/[()（）\-]/g, '')
        .toUpperCase();
}

function buildFundNameMatcher(catalogPairs = [], preferredCodes = []) {
    const preferredSet = new Set(Array.isArray(preferredCodes) ? preferredCodes : [...(preferredCodes || [])]);
    const items = [];
    const byCode = new Map();
    const bigramIndex = new Map();

    const addEntry = (code, name) => {
        const cleanCode = String(code || '').trim();
        const cleanName = String(name || '').trim();
        if (!/^\d{6}$/.test(cleanCode) || !cleanName || byCode.has(cleanCode)) return;
        const normName = normalizeOcrFundName(cleanName);
        const compact = compactFundKey(cleanName);
        if (!compact) return;
        const bigrams = new Set();
        for (let i = 0; i < compact.length - 1; i++) {
            bigrams.add(compact.slice(i, i + 2));
        }
        const entry = {
            code: cleanCode,
            name: cleanName,
            normName,
            compact,
            bigrams,
            shareClass: extractShareClassP1(cleanName),
            preferred: preferredSet.has(cleanCode)
        };
        const idx = items.length;
        items.push(entry);
        byCode.set(cleanCode, entry);
        for (const bg of bigrams) {
            let list = bigramIndex.get(bg);
            if (!list) {
                list = [];
                bigramIndex.set(bg, list);
            }
            list.push(idx);
        }
    };

    for (const row of (catalogPairs || [])) {
        if (Array.isArray(row)) addEntry(row[0], row[1]);
        else if (row && typeof row === 'object') addEntry(row.code, row.name);
    }

    function scoreCandidate(entry, qCompact, qClass) {
        if (!qCompact) return 0;
        if (entry.compact === qCompact) return 100;
        let score = 0;
        if (qCompact.length >= 4 && entry.compact.startsWith(qCompact)) {
            score = Math.max(score, Math.min(92, 62 + (qCompact.length / entry.compact.length) * 30));
        } else if (qCompact.length >= 4 && entry.compact.includes(qCompact)) {
            score = Math.max(score, Math.min(82, 52 + (qCompact.length / entry.compact.length) * 28));
        } else if (entry.compact.length >= 4 && qCompact.startsWith(entry.compact)) {
            score = Math.max(score, Math.min(85, 55 + (entry.compact.length / qCompact.length) * 28));
        }

        // 顺序子序列字符覆盖度 + 2-gram Jaccard 重合度
        let qi = 0;
        let matchedChars = 0;
        for (let ei = 0; ei < entry.compact.length && qi < qCompact.length; ei++) {
            if (entry.compact[ei] === qCompact[qi]) {
                matchedChars++;
                qi++;
            }
        }
        const seqCov = matchedChars / qCompact.length;
        let inter = 0;
        const qBgCount = Math.max(1, qCompact.length - 1);
        for (let i = 0; i < qCompact.length - 1; i++) {
            if (entry.bigrams.has(qCompact.slice(i, i + 2))) inter++;
        }
        const union = qBgCount + Math.max(1, entry.bigrams.size) - inter;
        const jaccard = union > 0 ? inter / union : 0;
        const qBgCov = inter / qBgCount;
        const fuzzyScore = seqCov * 34 + qBgCov * 24 + jaccard * 18;
        score = Math.max(score, Math.min(84, fuzzyScore));

        if (qClass && entry.shareClass) {
            score += qClass === entry.shareClass ? 12 : -15;
        }
        if (entry.preferred) score += 3;
        return Math.max(0, Math.min(99, Math.round(score)));
    }

    function match(rawName, explicitCode = '') {
        const cleanExplicit = String(explicitCode || '').trim();
        if (/^\d{6}$/.test(cleanExplicit) && byCode.has(cleanExplicit)) {
            const hit = byCode.get(cleanExplicit);
            return {
                code: hit.code,
                name: hit.name,
                score: 100,
                confidence: 'high',
                candidates: [{ code: hit.code, name: hit.name, score: 100 }]
            };
        }
        const rawStr = String(rawName || '').trim();
        const codeInName = rawStr.match(/(?:^|\D)(\d{6})(?:\D|$)/);
        if (codeInName && byCode.has(codeInName[1])) {
            const hit = byCode.get(codeInName[1]);
            return {
                code: hit.code,
                name: hit.name,
                score: 100,
                confidence: 'high',
                candidates: [{ code: hit.code, name: hit.name, score: 100 }]
            };
        }

        const qNorm = normalizeOcrFundName(rawStr);
        const qClass = extractShareClassP1(qNorm || rawStr);
        const qCompact = compactFundKey(rawStr);
        if (!qCompact || qCompact.length < 2) {
            return { code: '', name: '', score: 0, confidence: 'low', candidates: [] };
        }

        const hitCounts = new Map();
        for (let i = 0; i < qCompact.length - 1; i++) {
            const list = bigramIndex.get(qCompact.slice(i, i + 2));
            if (!list) continue;
            for (const idx of list) {
                hitCounts.set(idx, (hitCounts.get(idx) || 0) + 1);
            }
        }
        // 同时优先考察所有热门基金，避免短名截断漏掉高权重热门基金
        const candidateSet = new Set(
            [...hitCounts.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 160)
                .map(x => x[0])
        );
        for (let i = 0; i < items.length && candidateSet.size < 220; i++) {
            if (items[i].preferred) candidateSet.add(i);
        }

        const scored = [];
        for (const idx of candidateSet) {
            const entry = items[idx];
            const score = scoreCandidate(entry, qCompact, qClass);
            if (score >= 28) {
                scored.push({ code: entry.code, name: entry.name, score, preferred: entry.preferred });
            }
        }
        scored.sort((a, b) => b.score - a.score || (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0) || a.code.localeCompare(b.code));
        const top3 = scored.slice(0, 3).map(({ code, name, score }) => ({ code, name, score }));
        const best = top3[0];
        if (!best) {
            return { code: '', name: '', score: 0, confidence: 'low', candidates: [] };
        }
        return {
            code: best.code,
            name: best.name,
            score: best.score,
            confidence: best.score >= 75 ? 'high' : (best.score >= 48 ? 'medium' : 'low'),
            candidates: top3
        };
    }

    return { size: items.length, get: code => byCode.get(String(code || '').trim()) || null, match };
}

function finalizeParsedHoldingRow(fields, matcher, rowIdx) {
    let { rawName = '', explicitCode = '', amount = null, profit = null, rate = null } = fields;
    if (amount !== null && rate !== null && profit === null && rate > -99) {
        profit = p1Round2(amount - amount / (1 + rate / 100));
    }
    if (profit !== null && profit > 0 && rate !== null && rate < -0.2) {
        profit = -Math.abs(profit);
    }
    const cleanName = normalizeOcrFundName(rawName) || String(rawName || '').trim();
    const matched = matcher
        ? matcher.match(cleanName || rawName, explicitCode)
        : { code: explicitCode || '', name: cleanName, score: explicitCode ? 100 : 0, confidence: explicitCode ? 'high' : 'low', candidates: [] };
    if (!matched.code && amount === null && profit === null) return null;
    if (!cleanName && !explicitCode) return null;
    return {
        id: `ocr-${rowIdx}-${matched.code || Date.now()}`,
        rawName: String(rawName || '').trim() || matched.name || explicitCode,
        code: matched.code || explicitCode || '',
        name: matched.name || cleanName || (explicitCode ? `基金 ${explicitCode}` : ''),
        candidates: matched.candidates || [],
        score: matched.score || 0,
        confidence: matched.confidence || 'low',
        amount: amount !== null ? p1Round2(amount) : '',
        profit: profit !== null ? p1Round2(profit) : (amount !== null ? 0 : ''),
        rate: rate !== null ? p1Round2(rate) : null,
        watchlistOnly: Boolean(matched.code && amount === null && profit === null),
        selected: Boolean(matched.code && ((amount !== null && amount > 0) || (amount === null && profit === null)))
    };
}

function deduplicateParsedRows(rows) {
    const seen = new Map();
    const result = [];
    for (const row of rows) {
        if (!row) continue;
        if (!row.code) {
            result.push(row);
            continue;
        }
        const prevIdx = seen.get(row.code);
        if (prevIdx === undefined) {
            seen.set(row.code, result.length);
            result.push(row);
        } else {
            const prev = result[prevIdx];
            const prevReady = (prev.amount > 0 ? 2 : 0) + (prev.score || 0) / 100;
            const curReady = (row.amount > 0 ? 2 : 0) + (row.score || 0) / 100;
            if (curReady > prevReady) result[prevIdx] = row;
        }
    }
    return result;
}

function parseOcrTextLine(lineText, matcher) {
    const line = String(lineText || '').trim();
    if (!line || OCR_CHROME_ROW_RE.test(line.replace(/\s+/g, ''))) return null;
    const tokens = line
        .replace(/[，,;\t]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
    if (!tokens.length) return null;

    let explicitCode = '';
    const textParts = [];
    const numTokens = [];
    for (const tok of tokens) {
        if (!explicitCode && /^\d{6}$/.test(tok)) {
            explicitCode = tok;
            continue;
        }
        const parsedNum = normalizeOcrNumber(tok);
        if (parsedNum) {
            numTokens.push(parsedNum);
        } else {
            textParts.push(tok);
        }
    }
    const rawName = textParts.join(' ').trim();
    if (!rawName && !explicitCode) return { isNumericOnly: numTokens.length > 0, numTokens };

    let amount = null;
    let profit = null;
    let rate = null;
    for (const nt of numTokens) {
        if (nt.isPercent) {
            if (rate === null) rate = nt.value;
        } else if (nt.hasExplicitSign && amount !== null && profit === null) {
            profit = nt.value;
        } else if (amount === null && !nt.hasExplicitSign && nt.value >= 0.01) {
            amount = nt.value;
        } else if (profit === null) {
            profit = nt.value;
        }
    }
    return { isNumericOnly: false, rawName, explicitCode, amount, profit, rate };
}

function parseTextHoldings(rawText, matcher) {
    const lines = String(rawText || '').split(/\r?\n/);
    const staged = [];
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || /^#/.test(line)) continue;
        const multiTokens = line.replace(/[，,;；、|\t]+/g, ' ').split(/\s+/).filter(Boolean);
        if (multiTokens.length >= 2 && multiTokens.every(t => /^\d{6}$/.test(t))) {
            const isMultiCodeLine = multiTokens.length >= 3
                || /^0/.test(multiTokens[1])
                || Boolean(matcher && typeof matcher.get === 'function' && matcher.get(multiTokens[1]));
            if (isMultiCodeLine) {
                for (const tok of multiTokens) {
                    staged.push({ isNumericOnly: false, rawName: '', explicitCode: tok, amount: null, profit: null, rate: null });
                }
                continue;
            }
        }
        const parsed = parseOcrTextLine(line, matcher);
        if (!parsed) continue;
        if (parsed.isNumericOnly) {
            const last = staged[staged.length - 1];
            if (last) {
                for (const nt of parsed.numTokens) {
                    if (nt.isPercent && last.rate === null) last.rate = nt.value;
                    else if (last.amount === null && !nt.hasExplicitSign && nt.value >= 0.01) last.amount = nt.value;
                    else if (last.profit === null) last.profit = nt.value;
                }
            }
            continue;
        }
        if (!/[\u4e00-\u9fa5]/.test(parsed.rawName) && !parsed.explicitCode) continue;
        staged.push(parsed);
    }
    return deduplicateParsedRows(staged.map((item, i) => finalizeParsedHoldingRow(item, matcher, i)));
}

function extractBboxWords(ocrInput) {
    if (Array.isArray(ocrInput?.words) && ocrInput.words.length) {
        return ocrInput.words.filter(w => w && w.text && w.bbox);
    }
    if (Array.isArray(ocrInput?.lines) && ocrInput.lines.length) {
        const words = [];
        for (const line of ocrInput.lines) {
            if (Array.isArray(line?.words) && line.words.length) {
                for (const w of line.words) {
                    if (w && w.text && w.bbox) words.push(w);
                }
            } else if (line && line.text && line.bbox) {
                words.push({ text: line.text, bbox: line.bbox });
            }
        }
        return words;
    }
    return [];
}

function parseOcrHoldings(ocrInput, matcher) {
    if (typeof ocrInput === 'string') {
        return parseTextHoldings(ocrInput, matcher);
    }
    const words = extractBboxWords(ocrInput);
    if (!words.length) {
        return parseTextHoldings(ocrInput?.text || '', matcher);
    }

    const widths = words.map(w => p1SafeNum(w.bbox.x1));
    const heights = words.map(w => Math.max(4, p1SafeNum(w.bbox.y1) - p1SafeNum(w.bbox.y0)));
    heights.sort((a, b) => a - b);
    const medH = heights[Math.floor(heights.length / 2)] || 24;
    const W = p1SafeNum(ocrInput.width) || Math.max(...widths, 1000);
    const H = p1SafeNum(ocrInput.height) || Math.max(...words.map(w => p1SafeNum(w.bbox.y1)), 1800);

    // 过滤手机顶部系统状态栏（时间 / 信号 / 电量）
    const filteredWords = words
        .filter(w => String(w.text || '').trim() && p1SafeNum(w.bbox.y0) >= H * 0.04)
        .map(w => ({
            text: String(w.text).trim(),
            x0: p1SafeNum(w.bbox.x0),
            y0: p1SafeNum(w.bbox.y0),
            x1: p1SafeNum(w.bbox.x1),
            y1: p1SafeNum(w.bbox.y1),
            cy: (p1SafeNum(w.bbox.y0) + p1SafeNum(w.bbox.y1)) / 2
        }))
        .sort((a, b) => a.cy - b.cy || a.x0 - b.x0);

    const rows = [];
    for (const w of filteredWords) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(w.cy - last.cy) <= medH * 0.65) {
            last.words.push(w);
            last.y0 = Math.min(last.y0, w.y0);
            last.y1 = Math.max(last.y1, w.y1);
            last.cy = (last.y0 + last.y1) / 2;
        } else {
            rows.push({ words: [w], y0: w.y0, y1: w.y1, cy: w.cy });
        }
    }

    // 把每行按横坐标间隔拼接成列区块
    const structuredRows = rows.map(row => {
        const sorted = row.words.slice().sort((a, b) => a.x0 - b.x0);
        const cells = [];
        for (const w of sorted) {
            const prev = cells[cells.length - 1];
            const gap = prev ? (w.x0 - prev.x1) : Infinity;
            const prevIsNum = prev && normalizeOcrNumber(prev.text) !== null;
            const curParsed = normalizeOcrNumber(w.text);
            const curIsNum = curParsed !== null;
            const isAmountToken = curIsNum && (curParsed.hasExplicitSign || curParsed.isPercent || /[,.\u002B\u002D]/.test(w.text) || w.x0 >= W * 0.42);
            const sameSide = prev && ((prev.x0 < W * 0.45 && w.x0 < W * 0.48 && !isAmountToken) || (prevIsNum === curIsNum && gap <= medH * 0.55));
            if (prev && !(!prevIsNum && isAmountToken) && (gap <= medH * 0.45 || (sameSide && gap <= medH * 0.9))) {
                prev.text += w.text;
                prev.x1 = Math.max(prev.x1, w.x1);
            } else {
                cells.push({ text: w.text, x0: w.x0, x1: w.x1 });
            }
        }
        return { y0: row.y0, y1: row.y1, cy: row.cy, cells, joined: cells.map(c => c.text).join('') };
    });

    // 查找表头（如「名称 / 金额 / 持有收益」），忽略上方总资产卡片
    let bodyStartIdx = 0;
    for (let i = 0; i < structuredRows.length; i++) {
        const txt = structuredRows[i].joined.replace(/\s+/g, '');
        if (/名称/.test(txt) && /(金额|持有收益|昨日|估值|收益率|最新净值)/.test(txt)) {
            bodyStartIdx = i + 1;
            break;
        }
    }

    const bodyRows = structuredRows.slice(bodyStartIdx);
    const items = [];
    for (let i = 0; i < bodyRows.length; i++) {
        const row = bodyRows[i];
        const cleanJoined = row.joined.replace(/\s+/g, '');
        if (!cleanJoined || OCR_CHROME_ROW_RE.test(cleanJoined) || /^(?:\d{1,2}:\d{2}|[45]G|\d+%)$/.test(cleanJoined)) {
            continue;
        }

        const leftCells = [];
        const numCells = [];
        let explicitCode = '';
        for (const c of row.cells) {
            const cleanCell = c.text.trim();
            if (!cleanCell) continue;
            if (/^\d{6}$/.test(cleanCell) && !explicitCode) {
                explicitCode = cleanCell;
                continue;
            }
            const parsedNum = normalizeOcrNumber(cleanCell);
            if (parsedNum) {
                numCells.push({ ...parsedNum, x0: c.x0, x1: c.x1 });
            } else if (c.x0 < W * 0.62) {
                leftCells.push(cleanCell);
            }
        }

        const rawNameCandidate = leftCells.join('').trim();
        const cleanedLabel = normalizeOcrFundName(rawNameCandidate);
        const hasFundName = (/[\u4e00-\u9fa5]{2,}/.test(cleanedLabel) && !OCR_CHROME_ROW_RE.test(cleanedLabel)) || Boolean(explicitCode);
        if (!hasFundName) continue;

        let amount = null;
        let profit = null;
        let rate = null;

        // 按 X 坐标从左到右判定数值列（中列多为持有金额，右列多为收益）
        const nonPctNums = numCells.filter(n => !n.isPercent).sort((a, b) => a.x0 - b.x0);
        const pctNums = numCells.filter(n => n.isPercent);
        if (pctNums.length) rate = pctNums[0].value;

        if (nonPctNums.length >= 2) {
            const first = nonPctNums[0];
            const second = nonPctNums[nonPctNums.length - 1];
            amount = first.value >= 0.01 ? first.value : null;
            profit = second.value;
        } else if (nonPctNums.length === 1) {
            const only = nonPctNums[0];
            if (only.hasExplicitSign || only.x0 >= W * 0.72) {
                profit = only.value;
            } else if (only.value >= 0.01) {
                amount = only.value;
            }
        }

        // 检查紧随其后的次行（常见于支付宝/天天基金两行样式：第2行带收益率 % 与昨日收益）
        let consumedNextRows = 0;
        for (let look = 1; look <= 2 && i + look < bodyRows.length; look++) {
            const nextRow = bodyRows[i + look];
            const anchorY1 = bodyRows[i + look - 1].y1;
            if (nextRow.y0 - anchorY1 > medH * 2.8) break;
            const nextLeft = nextRow.cells.filter(c => c.x0 < W * 0.56 && !normalizeOcrNumber(c.text) && !/^\d{6}$/.test(c.text.trim()))
                .map(c => normalizeOcrFundName(c.text)).join('');
            const nextHasNewFund = /[\u4e00-\u9fa5]{3,}/.test(nextLeft) && !OCR_CHROME_ROW_RE.test(nextLeft);
            if (nextHasNewFund) break;

            for (const c of nextRow.cells) {
                const nt = normalizeOcrNumber(c.text);
                if (!nt) continue;
                if (nt.isPercent && rate === null) {
                    rate = nt.value;
                } else if (!nt.isPercent) {
                    if (amount === null && !nt.hasExplicitSign && c.x0 < W * 0.7 && nt.value >= 0.01) {
                        amount = nt.value;
                    } else if (profit === null && (nt.hasExplicitSign || c.x0 >= W * 0.6)) {
                        profit = nt.value;
                    }
                }
            }
            consumedNextRows += 1;
        }
        i += consumedNextRows;

        const finalized = finalizeParsedHoldingRow({
            rawName: rawNameCandidate,
            explicitCode,
            amount,
            profit,
            rate
        }, matcher, items.length);
        if (finalized) items.push(finalized);
    }

    return deduplicateParsedRows(items);
}

function deriveHoldingAmounts(row, amountMode = 'value', options = {}) {
    const amount = p1NullableNum(row?.amount);
    const profit = p1NullableNum(row?.profit) ?? 0;
    const allowWatchlist = Boolean(options && options.allowWatchlist);
    if (allowWatchlist && (amount === null || amount === 0) && profit === 0) {
        return { costAmount: 0, cumulativeProfit: 0, isWatchlistOnly: true, valid: true, error: '' };
    }
    if (amount === null || !(amount > 0)) {
        return { costAmount: 0, cumulativeProfit: p1Round2(profit), valid: false, error: '金额需大于 0' };
    }
    const costAmount = amountMode === 'cost' ? p1Round2(amount) : p1Round2(amount - profit);
    const cumulativeProfit = p1Round2(profit);
    if (!(costAmount > 0)) {
        return { costAmount, cumulativeProfit, valid: false, error: '折算投入需大于 0（若为总投入请切换模式）' };
    }
    if (!((costAmount + cumulativeProfit) > 0)) {
        return { costAmount, cumulativeProfit, valid: false, error: '当前市值需大于 0' };
    }
    return { costAmount, cumulativeProfit, valid: true, error: '' };
}

function computePercentile(hist, total, p) {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= target) return i;
    }
    return 255;
}

function preprocessOcrCanvas(imageSource) {
    if (typeof document === 'undefined') return null;
    const rawW = imageSource.naturalWidth || imageSource.width || 1080;
    const rawH = imageSource.naturalHeight || imageSource.height || 1920;
    const targetW = Math.min(2000, Math.max(1400, rawW * (rawW < 900 ? 2 : 1)));
    const scale = targetW / rawW;
    const width = Math.round(rawW * scale);
    const height = Math.round(rawH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imageSource, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const totalPixels = width * height;
    const hist = new Uint32Array(256);
    const gray = new Uint8Array(totalPixels);
    let lumSum = 0;

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        gray[p] = g;
        hist[g]++;
        lumSum += g;
    }

    const isDarkMode = (lumSum / Math.max(1, totalPixels)) < 125;
    const pLow = computePercentile(hist, totalPixels, 0.04);
    const pHigh = Math.max(pLow + 16, computePercentile(hist, totalPixels, 0.96));
    const span = 255 / (pHigh - pLow);

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        let v = Math.max(0, Math.min(255, Math.round((gray[p] - pLow) * span)));
        if (isDarkMode) v = 255 - v;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

let tesseractScriptPromise = null;
function loadTesseractScript() {
    if (typeof window === 'undefined') return Promise.reject(new Error('仅支持浏览器环境运行 OCR'));
    if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
        return Promise.resolve(window.Tesseract);
    }
    if (tesseractScriptPromise) return tesseractScriptPromise;
    tesseractScriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/assets/vendor/tesseract/tesseract.min.js';
        script.async = true;
        script.onload = () => {
            if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
                resolve(window.Tesseract);
            } else {
                reject(new Error('Tesseract 脚本加载异常'));
            }
        };
        script.onerror = () => {
            tesseractScriptPromise = null;
            reject(new Error('未能加载本机 OCR 引擎脚本'));
        };
        document.head.appendChild(script);
    });
    return tesseractScriptPromise;
}

function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(`图片无法读取：${file?.name || '未知文件'}`));
        };
        img.src = url;
    });
}

async function runLocalScreenshotOcr(files, options = {}) {
    const fileList = [...(files || [])].slice(0, 5);
    if (!fileList.length) return { rows: [], rawText: '' };
    const { onProgress, catalog = [], preferredCodes = [] } = options;
    const reportProgress = (pct, label) => {
        if (typeof onProgress === 'function') onProgress({ progress: pct, label });
    };

    reportProgress(5, '正在加载本机 OCR 识别引擎（首次约 3–5 秒，截图不会上传）…');
    const Tesseract = await loadTesseractScript();
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
    let activeFileIndex = 0;

    const worker = await Tesseract.createWorker('chi_sim+eng', 1, {
        workerPath: `${origin}/assets/vendor/tesseract/worker.min.js`,
        corePath: `${origin}/assets/vendor/tesseract`,
        langPath: `${origin}/assets/vendor/tesseract/lang-data`,
        workerBlobURL: false,
        logger: msg => {
            if (!msg) return;
            if (msg.status === 'recognizing text' && Number.isFinite(msg.progress)) {
                const overall = 25 + ((activeFileIndex + msg.progress) / fileList.length) * 70;
                reportProgress(Math.round(overall), `正在识别第 ${activeFileIndex + 1}/${fileList.length} 张截图 (${Math.round(msg.progress * 100)}%)…`);
            } else if (msg.status === 'loading language traineddata' && Number.isFinite(msg.progress)) {
                reportProgress(10 + Math.round(msg.progress * 14), '正在载入中文词库到本机内存…');
            }
        }
    });

    const matcher = buildFundNameMatcher(catalog, preferredCodes);
    const allRows = [];
    const rawChunks = [];

    try {
        for (let i = 0; i < fileList.length; i++) {
            activeFileIndex = i;
            reportProgress(Math.round(25 + (i / fileList.length) * 70), `正在预处理第 ${i + 1}/${fileList.length} 张截图…`);
            const img = await loadImageFromFile(fileList[i]);
            const canvas = preprocessOcrCanvas(img);
            const res = await worker.recognize(canvas);
            const data = res?.data || {};
            if (data.text) rawChunks.push(data.text);
            const parsed = parseOcrHoldings({
                width: canvas.width,
                height: canvas.height,
                words: data.words,
                lines: data.lines,
                text: data.text || ''
            }, matcher);
            allRows.push(...parsed);
        }
    } finally {
        await worker.terminate().catch(() => {});
    }

    reportProgress(100, '本地识别完成，请核对代码与金额');
    return {
        rows: deduplicateParsedRows(allRows),
        rawText: rawChunks.join('\n---\n')
    };
}

/* =========================================================
 * 2. 15:00 收盘日报卡数据汇总 & Canvas 分享图
 * ========================================================= */

function buildClosingReportData({
    date = '',
    metrics = [],
    summary = {},
    insights = {},
    benchmark = null,
    vsBenchmark = null,
    portfolioOverlap = null,
    hideAmounts = false,
    isTradingTime = false,
    isOfficialAll = false
} = {}) {
    const priced = (metrics || []).filter(m => m && m.hasValuation);
    const totalCount = (metrics || []).length;
    const pricedCount = priced.length;
    const gainers = insights.gainers ?? priced.filter(m => m.estChangePercent > 0).length;
    const losers = insights.losers ?? priced.filter(m => m.estChangePercent < 0).length;

    const totalDailyReturn = p1NullableNum(summary.totalDailyReturn);
    const totalDailyProfit = p1NullableNum(summary.totalDailyProfit);
    const hs300Pct = benchmark && Number.isFinite(Number(benchmark.changePercent)) ? Number(benchmark.changePercent) : null;
    const vsHs300 = vsBenchmark !== null && vsBenchmark !== undefined && Number.isFinite(Number(vsBenchmark))
        ? Number(vsBenchmark)
        : (totalDailyReturn !== null && hs300Pct !== null && pricedCount > 0 ? totalDailyReturn - hs300Pct : null);

    let bestFund = insights.best || null;
    if (!bestFund && priced.length) {
        bestFund = priced.slice().sort((a, b) => (p1SafeNum(b.dailyProfit ?? b.estChangePercent) - p1SafeNum(a.dailyProfit ?? a.estChangePercent)))[0];
    }
    let worstFund = insights.worst || null;
    if (!worstFund && priced.length) {
        worstFund = priced.slice().sort((a, b) => (p1SafeNum(a.dailyProfit ?? a.estChangePercent) - p1SafeNum(b.dailyProfit ?? b.estChangePercent)))[0];
    }

    let warning = { level: 'info', title: '组合分布提示', text: '暂未获取到足够重仓股披露，可稍后打开重仓穿透面板核对集中度。' };
    const ovSum = portfolioOverlap?.summary;
    if (ovSum && ovSum.analyzedCount >= 2 && ovSum.top1Stock) {
        const top1 = ovSum.top1Stock;
        const maxPair = ovSum.maxPair && !ovSum.maxPair.limited ? ovSum.maxPair : null;
        if ((maxPair && maxPair.weightOverlapPct >= 20) || top1.totalPortfolioWeight >= 8) {
            const pairPart = maxPair && maxPair.weightOverlapPct >= 20
                ? `「${maxPair.nameA}」与「${maxPair.nameB}」前十大重仓重合达 ${maxPair.weightOverlapPct.toFixed(1)}%`
                : `共 ${ovSum.overlappedStockCount} 只交叉重仓股`;
            warning = {
                level: 'danger',
                title: '高集中度穿透警告',
                text: `第一大隐形重仓 ${top1.name} 已占组合 ${top1.totalPortfolioWeight.toFixed(2)}%（${top1.fundCount} 只基金共持），${pairPart}，波动时同涨同跌效应较强。`
            };
        } else if (ovSum.overlappedStockCount >= 2) {
            warning = {
                level: 'warn',
                title: '中等重合度提示',
                text: `组合内发现 ${ovSum.overlappedStockCount} 只交叉重仓股，头号隐形重仓 ${top1.name} 占组合 ${top1.totalPortfolioWeight.toFixed(2)}%，建议关注单一风格暴露。`
            };
        } else {
            warning = {
                level: 'ok',
                title: '分散度健康',
                text: `穿透前十大重仓分散度良好，头号隐形单股 ${top1.name} 仅占组合 ${top1.totalPortfolioWeight.toFixed(2)}%。`
            };
        }
    } else if (insights.top && p1SafeNum(insights.topWeight) >= 40) {
        warning = {
            level: 'warn',
            title: '单基仓位偏高警告',
            text: `第一大持仓「${insights.top.name}」占组合市值 ${insights.topWeight.toFixed(1)}%，组合净值波动高度受单只基金影响。`
        };
    }

    const sessionLabel = isOfficialAll ? '官方净值终版' : (isTradingTime ? '盘中实时快报' : '收盘日报');
    const cardTitle = isOfficialAll ? '每日收益日报（官方）' : (isTradingTime ? '盘中实时快报' : '每日收盘日报');
    const buttonLabel = isTradingTime ? '盘中快报卡' : '收盘日报卡';
    const enSubtitle = isTradingTime ? 'PORTFOLIO INTRADAY' : 'PORTFOLIO DAILY';
    let beatLabel = '等待沪深300基准';
    if (vsHs300 !== null) {
        beatLabel = vsHs300 > 0.005 ? `跑赢沪深300 +${vsHs300.toFixed(2)}%`
            : (vsHs300 < -0.005 ? `跑输沪深300 ${vsHs300.toFixed(2)}%` : '与沪深300基本持平');
    }

    return {
        date: date || new Date().toISOString().slice(0, 10),
        isTradingTime: Boolean(isTradingTime),
        isIntraday: Boolean(isTradingTime),
        sessionLabel,
        cardTitle,
        buttonLabel,
        enSubtitle,
        hideAmounts: Boolean(hideAmounts),
        totalCount,
        pricedCount,
        gainers,
        losers,
        totalDailyReturn,
        totalDailyProfit,
        hs300Pct,
        vsHs300,
        beatLabel,
        bestFund: bestFund ? {
            code: bestFund.code,
            name: bestFund.name || bestFund.code,
            percent: p1NullableNum(bestFund.estChangePercent),
            dailyProfit: p1NullableNum(bestFund.dailyProfit)
        } : null,
        worstFund: worstFund ? {
            code: worstFund.code,
            name: worstFund.name || worstFund.code,
            percent: p1NullableNum(worstFund.estChangePercent),
            dailyProfit: p1NullableNum(worstFund.dailyProfit)
        } : null,
        penetrationWarning: warning
    };
}

function formatClosingReportText(data) {
    if (!data) return '';
    const profitText = data.hideAmounts ? '' : `（${p1FormatSignedMoney(data.totalDailyProfit)}）`;
    const bestText = data.bestFund
        ? `${data.bestFund.name} ${p1FormatSignedPct(data.bestFund.percent)}${data.hideAmounts ? '' : ' ' + p1FormatSignedMoney(data.bestFund.dailyProfit)}`
        : '—';
    const worstText = data.worstFund
        ? `${data.worstFund.name} ${p1FormatSignedPct(data.worstFund.percent)}${data.hideAmounts ? '' : ' ' + p1FormatSignedMoney(data.worstFund.dailyProfit)}`
        : '—';
    return [
        `【持仓视界 · ${data.date} ${data.sessionLabel}】`,
        `今日组合收益：${p1FormatSignedPct(data.totalDailyReturn)}${profitText} · ${data.gainers}涨 ${data.losers}跌`,
        `大盘对照：${data.beatLabel}${data.hs300Pct !== null ? `（沪深300 ${p1FormatSignedPct(data.hs300Pct)}）` : ''}`,
        `贡献第一名：${bestText}`,
        `拖累第一名：${worstText}`,
        `穿透警告：${data.penetrationWarning?.text || ''}`,
        '工具来源：https://113688.xyz/zh/'
    ].join('\n');
}

/* =========================================================
 * 3. 20:30 晚间净值揭晓自动对账 & Canvas 分享图
 * ========================================================= */

function buildEveningRevealReport({
    holdings = [],
    metrics = [],
    fundArchive = {},
    officialFundNAVs = {},
    realtimeFundEstimates = {},
    getServerReview = null,
    today = '',
    beijingHour = 12,
    isTradingDay = true
} = {}) {
    const list = Array.isArray(holdings) ? holdings : [];
    if (!list.length) return null;

    // 确定目标日期：交易日始终对齐今日（防止盘中误显示昨日作为“目标日期”）；非交易日回溯最近一个有官方净值的交易日
    let latestOfficialDate = '';
    for (const h of list) {
        const off = officialFundNAVs[h.code];
        if (off && off.valueDate && off.valueDate > latestOfficialDate) latestOfficialDate = off.valueDate;
        const archDays = fundArchive?.[h.code]?.days || [];
        for (const d of archDays) {
            if (d?.official?.nav > 0 && d.date && d.date > latestOfficialDate) {
                latestOfficialDate = d.date;
            }
        }
        const srvRows = typeof getServerReview === 'function' ? (getServerReview(h.code)?.liveReview || []) : [];
        for (const sr of srvRows) {
            if (sr && sr.officialNav > 0 && sr.date && sr.date > latestOfficialDate) {
                latestOfficialDate = sr.date;
            }
        }
    }
    const targetDate = isTradingDay ? today : (latestOfficialDate || today);
    const metricByCode = new Map((metrics || []).map(m => [m.code, m]));

    function computeForDate(dateStr) {
        const rows = [];
        let publishedCount = 0;
        let pairedCount = 0;
        let savedEstimateCount = 0;
        let totalProfitDiffYuan = 0;
        let hasAnyProfitDiff = false;
        let absDevSum = 0;
        let weightedDevNum = 0;
        let weightedDevDen = 0;

        for (const h of list) {
            const code = h.code;
            const archDay = (fundArchive?.[code]?.days || []).find(d => d.date === dateStr) || null;
            const rtEst = realtimeFundEstimates?.[code];
            const liveOff = officialFundNAVs?.[code];
            const serverRows = typeof getServerReview === 'function' ? (getServerReview(code)?.liveReview || []) : [];
            const srvDay = Array.isArray(serverRows) ? serverRows.find(r => r && r.date === dateStr) : null;

            let est = null;
            let estOrigin = '';
            if (archDay?.estimate?.nav > 0) {
                est = archDay.estimate;
                estOrigin = '本机采样';
            } else if (rtEst && rtEst.valueDate === dateStr && rtEst.gsz > 0) {
                est = { nav: rtEst.gsz, percent: p1NullableNum(rtEst.gszzl), quoteTime: rtEst.gztime, source: rtEst.source };
                estOrigin = '本机采样';
            } else if (srvDay && p1NullableNum(srvDay.estNav) > 0) {
                est = {
                    nav: Number(srvDay.estNav),
                    percent: p1NullableNum(srvDay.estPct),
                    quoteTime: srvDay.estTime || `${dateStr} 15:00`,
                    source: srvDay.estSource || 'server-close'
                };
                estOrigin = '15:00定格';
            }

            let official = null;
            if (liveOff && liveOff.valueDate === dateStr && liveOff.gsz > 0) {
                official = { nav: liveOff.gsz, percent: p1NullableNum(liveOff.gszzl) };
            } else if (archDay?.official?.nav > 0) {
                official = { nav: archDay.official.nav, percent: p1NullableNum(archDay.official.percent) };
            } else if (srvDay && p1NullableNum(srvDay.officialNav) > 0) {
                official = { nav: Number(srvDay.officialNav), percent: p1NullableNum(srvDay.officialPct) };
            }

            if (est) savedEstimateCount++;
            if (official) publishedCount++;

            const shares = p1SafeNum(h.shares);
            let status = 'waiting';
            let deviationPct = null;
            let returnDiffPct = null;
            let profitDiffYuan = null;

            if (official && est) {
                status = 'paired';
                pairedCount++;
                deviationPct = (est.nav / official.nav - 1) * 100;
                absDevSum += Math.abs(deviationPct);
                if (est.percent !== null && official.percent !== null) {
                    returnDiffPct = est.percent - official.percent;
                }
                const weightBasis = shares > 0 ? shares * official.nav : p1SafeNum(h.costAmount);
                if (weightBasis > 0) {
                    weightedDevNum += deviationPct * weightBasis;
                    weightedDevDen += weightBasis;
                }
                if (shares > 0) {
                    profitDiffYuan = shares * (official.nav - est.nav);
                    totalProfitDiffYuan += profitDiffYuan;
                    hasAnyProfitDiff = true;
                }
            } else if (official) {
                status = 'official_only';
            }

            const m = metricByCode.get(code);
            rows.push({
                code,
                name: h.name || m?.name || `基金 ${code}`,
                status,
                estNav: est ? est.nav : null,
                estPct: est ? est.percent : null,
                estOrigin,
                officialNav: official ? official.nav : null,
                officialPct: official ? official.percent : null,
                deviationPct,
                returnDiffPct,
                profitDiffYuan,
                weightValue: m?.currentValue || p1SafeNum(h.costAmount)
            });
        }

        const pairedItems = rows.filter(x => x.status === 'paired');
        const sortedByAcc = pairedItems.slice().sort((a, b) => Math.abs(a.deviationPct) - Math.abs(b.deviationPct));
        const mostAccurate = sortedByAcc[0] || null;
        const largestMiss = sortedByAcc.length ? sortedByAcc[sortedByAcc.length - 1] : null;
        const avgAbsDeviation = pairedCount > 0 ? absDevSum / pairedCount : null;
        const weightedDeviationPct = weightedDevDen > 0 ? weightedDevNum / weightedDevDen : null;

        rows.sort((a, b) => {
            const order = { paired: 0, official_only: 1, waiting: 2 };
            if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
            return Math.abs(b.deviationPct || 0) - Math.abs(a.deviationPct || 0) || b.weightValue - a.weightValue;
        });

        return {
            date: dateStr,
            publishedCount,
            pairedCount,
            savedEstimateCount,
            avgAbsDeviation,
            weightedDeviationPct,
            totalProfitDiffYuan: hasAnyProfitDiff ? p1Round2(totalProfitDiffYuan) : null,
            hasAnyProfitDiff,
            mostAccurate,
            largestMiss,
            items: rows
        };
    }

    const cur = computeForDate(targetDate);
    let previousDay = null;
    if (isTradingDay && targetDate === today && cur.publishedCount === 0 && latestOfficialDate && latestOfficialDate < today) {
        const prev = computeForDate(latestOfficialDate);
        if (prev.publishedCount > 0) previousDay = prev;
    }

    let phase = 'daytime_pending';
    if (cur.pairedCount > 0 && targetDate === today) phase = 'reconciled';
    else if (cur.pairedCount > 0) phase = 'previous_day';
    else if (isTradingDay && beijingHour >= 19 && cur.publishedCount === 0) phase = 'evening_waiting';
    else if (cur.savedEstimateCount > 0) phase = 'daytime_armed';

    const isPostClose = Boolean(isTradingDay && beijingHour >= 15);
    let headline = '';
    let subline = '';
    if (phase === 'reconciled' || phase === 'previous_day') {
        const absText = Math.abs(cur.weightedDeviationPct ?? cur.avgAbsDeviation ?? 0).toFixed(2);
        const dirWord = (cur.weightedDeviationPct ?? 0) > 0.02 ? '高估' : ((cur.weightedDeviationPct ?? 0) < -0.02 ? '低估' : '仅偏差');
        const diffSuffix = cur.hasAnyProfitDiff
            ? ` · 实际比白天估值${cur.totalProfitDiffYuan >= 0 ? '多赚 ' : '少 '}${p1FormatSignedMoney(cur.totalProfitDiffYuan)}`
            : '';
        headline = `${targetDate === today ? '今天' : targetDate + ' '}组合估值${dirWord} ${absText}%（已对账 ${cur.pairedCount}/${list.length} 只${diffSuffix}）`;
        subline = `平均单基绝对偏差 ${cur.avgAbsDeviation.toFixed(2)}%${cur.mostAccurate ? ` · 最准 ${cur.mostAccurate.name}（${p1FormatSignedPct(cur.mostAccurate.deviationPct)}）` : ''}`;
    } else if (phase === 'evening_waiting') {
        headline = `${targetDate} 晚间净值待揭晓 · 已留存 ${cur.savedEstimateCount}/${list.length} 只收盘估值`;
        subline = '基金公司通常在 19:30–22:30 陆续更新官方净值，点击右侧刷新即可实时对账。';
    } else if (phase === 'daytime_armed') {
        headline = `已留存今日 ${cur.savedEstimateCount}/${list.length} 只估值 · 今晚 20:30 回来看净值揭晓对账`;
        subline = isPostClose
            ? `目标日期 ${targetDate} · 今日 15:02 收盘定格已完成，今晚 20:30 起可对账。`
            : `目标日期 ${targetDate} · 今日采样将于 15:02 收盘定格后补齐，今晚 20:30 起可对账。`;
    } else {
        headline = isPostClose
            ? '今日 15:02 收盘定格已完成，今晚 20:30 起可对账'
            : '今日采样将于 15:02 收盘定格后生成，今晚 20:30 起可对账';
        subline = isPostClose
            ? `目标日期 ${targetDate} · 等待晚间 19:30–22:30 官方净值公布后自动配对。`
            : `目标日期 ${targetDate} · 盘中停留或刷新本页也会自动留存本机估值样本。`;
    }

    return {
        targetDate,
        isToday: targetDate === today,
        isPostClose,
        phase,
        totalCount: list.length,
        publishedCount: cur.publishedCount,
        pairedCount: cur.pairedCount,
        savedEstimateCount: cur.savedEstimateCount,
        avgAbsDeviation: cur.avgAbsDeviation,
        weightedDeviationPct: cur.weightedDeviationPct,
        totalProfitDiffYuan: cur.totalProfitDiffYuan,
        mostAccurate: cur.mostAccurate,
        largestMiss: cur.largestMiss,
        headline,
        subline,
        items: cur.items,
        previousDay
    };
}

function formatEveningRevealText(report, { hideAmounts = false } = {}) {
    if (!report) return '';
    if (report.pairedCount === 0 && (report.phase === 'daytime_pending' || report.phase === 'daytime_armed')) {
        const lines = [
            `【持仓视界 · ${report.targetDate} 晚间净值对账预约】`,
            report.isPostClose
                ? '今日 15:02 收盘定格已完成，今晚 20:30 起可对账。'
                : '今日采样将于 15:02 收盘定格后生成，今晚 20:30 起可对账。',
            `已留存今日估值：${report.savedEstimateCount}/${report.totalCount} 只`
        ];
        if (report.previousDay && report.previousDay.pairedCount > 0) {
            lines.push(`【昨日 ${report.previousDay.date} 对账回顾】已配对 ${report.previousDay.pairedCount}/${report.totalCount} 只，平均偏差 ${(report.previousDay.avgAbsDeviation ?? 0).toFixed(2)}%`);
        }
        lines.push('工具来源：https://113688.xyz/zh/');
        return lines.join('\n');
    }
    const diffLine = (!hideAmounts && report.totalProfitDiffYuan !== null)
        ? `实际与白天估值差额：${p1FormatSignedMoney(report.totalProfitDiffYuan)}`
        : '实际与白天估值差额：金额已隐藏';
    const topRows = report.items.filter(x => x.status === 'paired').slice(0, 5).map(x =>
        `- ${x.name}：估 ${p1FormatSignedPct(x.estPct)} vs 官 ${p1FormatSignedPct(x.officialPct)}（偏差 ${p1FormatSignedPct(x.deviationPct)}）`
    );
    return [
        `【持仓视界 · ${report.targetDate} 晚间净值对账】`,
        report.headline.replace(/\s*·\s*实际比白天估值[^\）]+/, ''),
        diffLine,
        ...(topRows.length ? topRows : ['暂无已配对明细']),
        '工具来源：https://113688.xyz/zh/'
    ].join('\n');
}

/* =========================================================
 * 4. Canvas 高清票根卡片绘制工具（1080 × 1440 小红书 3:4 比例）
 * 四卡统一模板：暖纸外框 + 深绿渐变票面 + 半调点阵 + 金色票孔虚线撕线 + 竖排英文票根
 * ========================================================= */

const CARD_PALETTES = {
    dark: {
        outerBg: '#F7F5EF',
        bgTop: '#0E3B2E',
        bgBottom: '#14532D',
        dotColor: 'rgba(245, 241, 230, 0.08)',
        card: 'rgba(10, 44, 34, 0.56)',
        cardSoft: 'rgba(245, 241, 230, 0.08)',
        border: 'rgba(201, 162, 39, 0.65)',
        borderSoft: 'rgba(245, 241, 230, 0.16)',
        goldLine: 'rgba(201, 162, 39, 0.58)',
        text: '#F5F1E6',
        muted: 'rgba(245, 241, 230, 0.72)',
        accent: '#C9A227',
        accentText: '#0E3B2E',
        accentSoft: 'rgba(201, 162, 39, 0.16)',
        gain: '#FF6B60',
        gainSoft: 'rgba(217, 45, 32, 0.22)',
        loss: '#4ADE80',
        lossSoft: 'rgba(5, 150, 105, 0.22)',
        calm: '#4ADE80',
        warnBg: 'rgba(201, 162, 39, 0.14)',
        dangerBg: 'rgba(217, 45, 32, 0.18)'
    },
    light: {
        outerBg: '#E7E2D6',
        bgTop: '#FFFFFF',
        bgBottom: '#F7F5EF',
        dotColor: 'rgba(14, 59, 46, 0.05)',
        card: '#FFFFFF',
        cardSoft: '#F7F5EF',
        border: 'rgba(201, 162, 39, 0.72)',
        borderSoft: '#E7E2D6',
        goldLine: 'rgba(201, 162, 39, 0.72)',
        text: '#1A1F1C',
        muted: '#5C665F',
        accent: '#C9A227',
        accentText: '#FFFFFF',
        accentSoft: 'rgba(201, 162, 39, 0.12)',
        gain: '#D92D20',
        gainSoft: 'rgba(217, 45, 32, 0.08)',
        loss: '#059669',
        lossSoft: 'rgba(5, 150, 105, 0.08)',
        calm: '#14532D',
        warnBg: 'rgba(201, 162, 39, 0.10)',
        dangerBg: 'rgba(217, 45, 32, 0.08)'
    }
};

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawSpacedText(ctx, text, x, y, spacing = 3) {
    let cursor = x;
    for (const ch of Array.from(String(text || ''))) {
        ctx.fillText(ch, cursor, y);
        cursor += ctx.measureText(ch).width + spacing;
    }
}

function traceTicketPath(ctx, tx, ty, tw, th, tr, tearY, notchR) {
    ctx.beginPath();
    ctx.moveTo(tx + tr, ty);
    ctx.lineTo(tx + tw - tr, ty);
    ctx.arcTo(tx + tw, ty, tx + tw, ty + tr, tr);
    ctx.lineTo(tx + tw, tearY - notchR);
    ctx.arc(tx + tw, tearY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(tx + tw, ty + th - tr);
    ctx.arcTo(tx + tw, ty + th, tx + tw - tr, ty + th, tr);
    ctx.lineTo(tx + tr, ty + th);
    ctx.arcTo(tx, ty + th, tx, ty + th - tr, tr);
    ctx.lineTo(tx, tearY + notchR);
    ctx.arc(tx, tearY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(tx, ty + tr);
    ctx.arcTo(tx, ty, tx + tr, ty, tr);
    ctx.closePath();
}

function drawTicketShell(ctx, {
    theme = 'dark',
    badgeChar = '值',
    title = '持仓视界',
    subtitle = '',
    pillText = '',
    serialDate = '',
    serialTag = 'DAILY',
    stubFootnote = '数据仅存本机浏览器 · 投资有风险，入市需谨慎'
} = {}) {
    const W = 1080;
    const H = 1440;
    const p = CARD_PALETTES[theme === 'light' ? 'light' : 'dark'];
    const fontSerif = '"Noto Serif SC", "Songti SC", "STSong", serif';
    const fontSans = '"Noto Sans SC", -apple-system, "PingFang SC", sans-serif';
    const fontMono = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace';

    const tx = 28;
    const ty = 28;
    const tw = W - 56;
    const th = H - 56;
    const tr = 32;
    const tearY = 1200;
    const notchR = 24;

    ctx.fillStyle = p.outerBg;
    ctx.fillRect(0, 0, W, H);

    // 票面主体渐变与半调点阵纹理
    ctx.save();
    traceTicketPath(ctx, tx, ty, tw, th, tr, tearY, notchR);
    const bg = ctx.createLinearGradient(0, ty, 0, ty + th);
    bg.addColorStop(0, p.bgTop);
    bg.addColorStop(1, p.bgBottom);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = p.dotColor;
    for (let gx = tx + 16; gx < tx + tw; gx += 24) {
        for (let gy = ty + 16; gy < ty + th; gy += 24) {
            ctx.beginPath();
            ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();

    // 票面外金边与票孔边框
    ctx.save();
    traceTicketPath(ctx, tx, ty, tw, th, tr, tearY, notchR);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // 1px 虚线撕线
    ctx.save();
    ctx.strokeStyle = p.goldLine;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(tx + notchR + 14, tearY);
    ctx.lineTo(tx + tw - notchR - 14, tearY);
    ctx.stroke();
    ctx.restore();

    // 顶部品牌徽章 + 宋体标题
    drawRoundedRect(ctx, 72, 68, 56, 56, 14);
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = p.accentText;
    ctx.font = `700 30px ${fontSerif}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeChar, 100, 97);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = p.text;
    ctx.font = `700 34px ${fontSerif}`;
    ctx.fillText(title, 144, 96);
    ctx.fillStyle = p.muted;
    ctx.font = `500 20px ${fontMono}`;
    ctx.fillText(subtitle, 144, 128);

    if (pillText) {
        drawRoundedRect(ctx, W - 268, 74, 196, 44, 22);
        ctx.fillStyle = p.accentSoft;
        ctx.fill();
        ctx.strokeStyle = p.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = p.accent;
        ctx.font = `600 20px ${fontSans}`;
        ctx.textAlign = 'center';
        ctx.fillText(pillText, W - 170, 103);
    }

    // 撕线下票根区：左日期编号与签名，右竖排金色英文 HOLDINGS VISTA · DAILY LEDGER
    const serialCode = (serialDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
    ctx.textAlign = 'left';
    ctx.fillStyle = p.accent;
    ctx.font = `600 18px ${fontMono}`;
    drawSpacedText(ctx, `NO.${serialCode}-${serialTag}`, 72, 1258, 2.5);

    ctx.fillStyle = p.text;
    ctx.font = `700 28px ${fontSerif}`;
    ctx.fillText('持仓视界 · 113688.xyz', 72, 1316);

    ctx.fillStyle = p.muted;
    ctx.font = `500 20px ${fontSans}`;
    ctx.fillText(stubFootnote, 72, 1358);

    // 票根右侧竖排条形装饰线 + 竖排金色英文
    const barWidths = [3, 1.5, 4, 2, 1.5, 3, 2, 4, 1.5, 2.5, 3.5, 1.5];
    let bx = 846;
    ctx.fillStyle = p.goldLine;
    for (const bw of barWidths) {
        ctx.fillRect(bx, 1244, bw, 118);
        bx += bw + 4;
    }

    ctx.save();
    ctx.translate(960, 1384);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = p.accent;
    ctx.font = `600 15px ${fontMono}`;
    ctx.textAlign = 'left';
    drawSpacedText(ctx, 'HOLDINGS VISTA', 0, -14, 3);
    drawSpacedText(ctx, 'DAILY LEDGER', 8, 12, 3);
    ctx.restore();

    return { W, H, p, fontSerif, fontSans, fontMono, tearY };
}

function wrapCanvasText(ctx, text, maxWidth, maxLines = 3) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let current = '';
    for (const ch of chars) {
        const next = current + ch;
        if (ctx.measureText(next).width > maxWidth && current) {
            lines.push(current);
            current = ch;
            if (lines.length >= maxLines) {
                lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
                return lines;
            }
        } else {
            current = next;
        }
    }
    if (current) lines.push(current);
    return lines;
}

function renderClosingReportCanvas(canvas, data, { theme = 'dark' } = {}) {
    if (!canvas || !data) return;
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSans, fontMono } = drawTicketShell(ctx, {
        theme,
        badgeChar: '值',
        title: '持仓视界 · ' + (data.cardTitle || (data.isTradingTime ? '盘中实时快报' : '每日收盘日报')),
        subtitle: `${data.date} · ${data.enSubtitle || (data.isTradingTime ? 'PORTFOLIO INTRADAY' : 'PORTFOLIO DAILY')}`,
        pillText: data.sessionLabel,
        serialDate: data.date,
        serialTag: data.isTradingTime ? 'INTRADAY' : 'DAILY',
        stubFootnote: '本机 OCR 建账 · 重仓穿透体检 · 20:30 官方净值对账（估值仅供参考）'
    });

    // 主收益区
    drawRoundedRect(ctx, 72, 174, W - 144, 382, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const retVal = data.totalDailyReturn;
    const retColor = retVal > 0 ? p.gain : (retVal < 0 ? p.loss : p.text);
    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`今日组合收益率（覆盖 ${data.pricedCount}/${data.totalCount} 只基金）`, 112, 232);

    ctx.fillStyle = retColor;
    ctx.font = `800 104px ${fontMono}`;
    ctx.fillText(p1FormatSignedPct(retVal), 108, 350);

    ctx.fillStyle = data.hideAmounts ? p.muted : retColor;
    ctx.font = `700 40px ${fontMono}`;
    ctx.fillText(data.hideAmounts ? '金额已隐藏（隐私模式）' : p1FormatSignedMoney(data.totalDailyProfit), 112, 412);

    // 跑赢沪深300 + 涨跌家数条
    drawRoundedRect(ctx, 112, 448, W - 224, 72, 14);
    ctx.fillStyle = data.vsHs300 > 0 ? p.gainSoft : (data.vsHs300 < 0 ? p.lossSoft : p.cardSoft);
    ctx.fill();
    ctx.fillStyle = p.text;
    ctx.font = `700 25px ${fontSans}`;
    ctx.fillText(data.beatLabel + (data.hs300Pct !== null ? `（沪深300 ${p1FormatSignedPct(data.hs300Pct)}）` : ''), 136, 493);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText(`${data.gainers} 涨 · ${data.losers} 跌`, W - 136, 493);

    // 双列：贡献第一 / 拖累第一
    const colW = (W - 144 - 24) / 2;
    const cards = [
        { title: '今日贡献第一名', item: data.bestFund, fallback: '暂无上涨贡献', x: 72, tone: p.gain },
        { title: '今日拖累第一名', item: data.worstFund, fallback: '暂无下跌拖累', x: 72 + colW + 24, tone: p.loss }
    ];
    for (const c of cards) {
        drawRoundedRect(ctx, c.x, 584, colW, 266, 22);
        ctx.fillStyle = p.card;
        ctx.fill();
        ctx.strokeStyle = p.borderSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = p.muted;
        ctx.font = `600 23px ${fontSans}`;
        ctx.fillText(c.title, c.x + 32, 634);

        if (c.item) {
            const nameLines = wrapCanvasText(ctx, c.item.name, colW - 64, 2);
            ctx.fillStyle = p.text;
            ctx.font = `700 28px ${fontSans}`;
            nameLines.forEach((ln, idx) => ctx.fillText(ln, c.x + 32, 690 + idx * 40));

            const itemVal = c.item.percent;
            ctx.fillStyle = itemVal > 0 ? p.gain : (itemVal < 0 ? p.loss : c.tone);
            ctx.font = `800 40px ${fontMono}`;
            ctx.fillText(p1FormatSignedPct(c.item.percent), c.x + 32, 804);
            if (!data.hideAmounts && c.item.dailyProfit !== null) {
                ctx.fillStyle = p.muted;
                ctx.font = `600 23px ${fontMono}`;
                ctx.fillText(p1FormatSignedMoney(c.item.dailyProfit), c.x + 224, 804);
            }
        } else {
            ctx.fillStyle = p.muted;
            ctx.font = `600 26px ${fontSans}`;
            ctx.fillText(c.fallback, c.x + 32, 722);
        }
    }

    // 重仓穿透警告区
    const warn = data.penetrationWarning || { level: 'info', title: '穿透提示', text: '' };
    drawRoundedRect(ctx, 72, 878, W - 144, 286, 22);
    ctx.fillStyle = warn.level === 'danger' ? p.dangerBg : (warn.level === 'warn' ? p.warnBg : p.cardSoft);
    ctx.fill();
    ctx.strokeStyle = warn.level === 'danger' ? p.gain : p.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 先按正文行数算出纵向偏移：4 行时位置不变，行数少时标题与正文在框内垂直居中
    ctx.font = `500 26px ${fontSans}`;
    const warnLines = wrapCanvasText(ctx, warn.text, W - 216, 4);
    const warnDy = Math.round((4 - Math.max(1, warnLines.length)) * 22);

    // 矢量三角警示标（无 emoji）
    const warnStroke = warn.level === 'danger' ? p.gain : p.accent;
    ctx.save();
    ctx.strokeStyle = warnStroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(118, 916 + warnDy);
    ctx.lineTo(106, 938 + warnDy);
    ctx.lineTo(130, 938 + warnDy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.fillStyle = warnStroke;
    ctx.font = `700 26px ${fontSans}`;
    ctx.fillText(warn.title, 144, 936 + warnDy);

    ctx.fillStyle = p.text;
    ctx.font = `500 26px ${fontSans}`;
    warnLines.forEach((ln, idx) => ctx.fillText(ln, 108, 994 + warnDy + idx * 44));
}

function renderEveningRevealCanvas(canvas, report, { theme = 'dark', hideAmounts = false } = {}) {
    if (!canvas || !report) return;
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSans, fontMono } = drawTicketShell(ctx, {
        theme,
        badgeChar: '兑',
        title: '持仓视界 · 今晚净值揭晓对账',
        subtitle: `${report.targetDate} · 20:30 NAV RECONCILE`,
        pillText: '净值对账单',
        serialDate: report.targetDate,
        serialTag: 'NAV2030',
        stubFootnote: '实盘盘中估值对比基金公司官方净值 · 数据仅存本机浏览器'
    });

    // 顶部总偏差块
    drawRoundedRect(ctx, 72, 174, W - 144, 290, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 25px ${fontSans}`;
    ctx.fillText(`已对账 ${report.pairedCount} / ${report.totalCount} 只基金 · 组合净值偏差`, 112, 230);

    const devVal = report.weightedDeviationPct ?? report.avgAbsDeviation;
    ctx.fillStyle = p.accent;
    ctx.font = `800 88px ${fontMono}`;
    ctx.fillText(devVal !== null ? `偏 ${Math.abs(devVal).toFixed(2)}%` : '待公布', 108, 336);

    ctx.fillStyle = hideAmounts ? p.muted : (report.totalProfitDiffYuan >= 0 ? p.gain : p.loss);
    ctx.font = `700 28px ${fontSans}`;
    const diffSummary = hideAmounts
        ? '金额已隐藏（仅核对收益率偏差）'
        : (report.totalProfitDiffYuan !== null
            ? `实际收益比白天估值${report.totalProfitDiffYuan >= 0 ? '多赚 ' : '少 '}${p1FormatSignedMoney(report.totalProfitDiffYuan)}`
            : report.subline);
    const diffLines = wrapCanvasText(ctx, diffSummary, W - 224, 2);
    diffLines.forEach((ln, idx) => ctx.fillText(ln, 112, 404 + idx * 36));

    // 明细列表（最多 6 行）
    drawRoundedRect(ctx, 72, 492, W - 144, 672, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = p.muted;
    ctx.font = `600 22px ${fontSans}`;
    ctx.fillText('基金名称', 108, 546);
    ctx.textAlign = 'right';
    ctx.fillText('白天估值', 670, 546);
    ctx.fillText('官方净值', 835, 546);
    ctx.fillText('偏差', 972, 546);

    const rows = report.items.filter(x => x.status === 'paired').slice(0, 6);
    rows.forEach((r, idx) => {
        const y = 612 + idx * 90;
        drawRoundedRect(ctx, 100, y - 40, W - 200, 72, 14);
        ctx.fillStyle = p.cardSoft;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = p.text;
        ctx.font = `600 24px ${fontSans}`;
        const label = r.name.length > 13 ? r.name.slice(0, 13) + '…' : r.name;
        ctx.fillText(label, 120, y + 4);

        ctx.textAlign = 'right';
        ctx.font = `600 23px ${fontMono}`;
        ctx.fillStyle = p.muted;
        ctx.fillText(p1FormatSignedPct(r.estPct), 670, y + 4);
        ctx.fillStyle = r.officialPct > 0 ? p.gain : (r.officialPct < 0 ? p.loss : p.text);
        ctx.fillText(p1FormatSignedPct(r.officialPct), 835, y + 4);
        ctx.fillStyle = Math.abs(r.deviationPct) <= 0.3 ? p.accent : p.text;
        ctx.fillText(p1FormatSignedPct(r.deviationPct), 972, y + 4);
    });

    if (!rows.length) {
        ctx.textAlign = 'center';
        ctx.fillStyle = p.muted;
        ctx.font = `600 26px ${fontSans}`;
        ctx.fillText(
            (report.phase === 'daytime_pending' || report.phase === 'daytime_armed')
                ? (report.isPostClose
                    ? '今日 15:02 收盘定格已完成，今晚 20:30 揭晓对账'
                    : '今日采样将于 15:02 定格，今晚 20:30 揭晓对账')
                : '等待当晚官方净值陆续公布后自动配对',
            W / 2,
            812
        );
    }
}

function buildSingleFundCardData({
    code = '',
    name = '',
    date = '',
    estPct = null,
    officialPct = null,
    deviationPct = null,
    mae30d = null,
    hitRate05 = null,
    modelLabel = '盘中穿透估值',
    topHoldings = [],
    isPostClose = false
} = {}) {
    const cleanCode = String(code || '').trim();
    const cleanName = String(name || '').trim() || `基金 ${cleanCode}`;
    const cleanDate = String(date || '').trim() || new Date().toISOString().slice(0, 10);
    const estNum = p1NullableNum(estPct);
    const offNum = p1NullableNum(officialPct);
    const devNum = p1NullableNum(deviationPct);
    const maeNum = p1NullableNum(mae30d);
    const hitNum = p1NullableNum(hitRate05);
    const primaryPct = offNum !== null ? offNum : estNum;
    const holdings = Array.isArray(topHoldings)
        ? topHoldings.slice(0, 5).map(h => ({
            name: String(h?.name || h?.code || '').trim(),
            weight: p1NullableNum(h?.weight)
        })).filter(h => h.name)
        : [];
    return {
        code: cleanCode,
        name: cleanName,
        date: cleanDate,
        estPct: estNum,
        officialPct: offNum,
        primaryPct,
        deviationPct: devNum,
        mae30d: maeNum,
        hitRate05: hitNum,
        modelLabel: String(modelLabel || '盘中穿透估值'),
        topHoldings: holdings,
        isPostClose: Boolean(isPostClose),
        siteName: '持仓视界',
        siteDomain: '113688.xyz'
    };
}

function formatSingleFundCardText(data) {
    if (!data) return '';
    const pctStr = data.primaryPct !== null ? p1FormatSignedPct(data.primaryPct) : '待更新';
    const parts = [
        `【持仓视界 · 今日估值卡】${data.date}`,
        `${data.name}（${data.code}）`,
        `${data.officialPct !== null ? '官方净值涨跌' : '盘中预估涨跌'}：${pctStr}`
    ];
    if (data.deviationPct !== null) {
        parts.push(`最新日对账偏差：${p1FormatSignedPct(data.deviationPct)}`);
    }
    if (data.mae30d !== null) {
        parts.push(`近 30 日模型 MAE：${Number(data.mae30d).toFixed(2)}%${data.hitRate05 !== null ? `（≤0.5% 命中率 ${Number(data.hitRate05).toFixed(1)}%）` : ''}`);
    }
    if (data.topHoldings && data.topHoldings.length) {
        parts.push('前五大重仓：' + data.topHoldings.map(h => `${h.name}${h.weight !== null ? ` ${h.weight.toFixed(1)}%` : ''}`).join('、'));
    }
    parts.push('仅展示涨跌与偏差比例，不含任何个人金额 · 估值仅供参考，以官方净值为准');
    parts.push('来源：持仓视界 113688.xyz');
    return parts.join('\n');
}

function renderSingleFundCardCanvas(canvas, data, { theme = 'dark' } = {}) {
    if (!canvas || !data) return;
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSans, fontMono } = drawTicketShell(ctx, {
        theme,
        badgeChar: '估',
        title: '持仓视界 · 单基今日估值卡',
        subtitle: `${data.date} · 113688.xyz · NO AMOUNTS`,
        pillText: data.officialPct !== null ? '已对账' : (data.isPostClose ? '收盘定格' : '盘中估值'),
        serialDate: data.date,
        serialTag: data.code || 'FUND',
        stubFootnote: '仅展示涨跌与偏差%，不露任何持仓金额 · 估值仅供参考，以官方净值为准'
    });

    // 主涨跌区
    drawRoundedRect(ctx, 72, 174, W - 144, 390, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`${data.code} · ${data.modelLabel}`, 112, 232);

    ctx.fillStyle = p.text;
    ctx.font = `700 38px ${fontSans}`;
    const titleLines = wrapCanvasText(ctx, data.name, W - 224, 2);
    titleLines.forEach((ln, idx) => ctx.fillText(ln, 112, 290 + idx * 48));

    const pct = data.primaryPct;
    ctx.fillStyle = pct > 0 ? p.gain : (pct < 0 ? p.loss : p.text);
    ctx.font = `800 108px ${fontMono}`;
    ctx.fillText(pct !== null ? p1FormatSignedPct(pct) : '--', 108, 470);

    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText(
        data.officialPct !== null ? '当日官方净值涨跌（仅百分比，无金额）' : '今日盘中实时预估涨跌（估值仅供参考）',
        112,
        526
    );

    // 对账偏差与 30 日精度双卡
    const colW = (W - 144 - 24) / 2;
    const statCards = [
        {
            label: '最新日对账偏差',
            val: data.deviationPct !== null ? p1FormatSignedPct(data.deviationPct) : '待晚间揭晓',
            sub: '每天公开对账、估错了摆出来',
            x: 72
        },
        {
            label: '近 30 日模型平均偏差 MAE',
            val: data.mae30d !== null ? `${Number(data.mae30d).toFixed(2)}%` : '样本积累中',
            sub: data.hitRate05 !== null ? `偏差 ≤0.5% 命中率 ${Number(data.hitRate05).toFixed(1)}%` : '基于季报重仓穿透复盘',
            x: 72 + colW + 24
        }
    ];
    for (const sc of statCards) {
        drawRoundedRect(ctx, sc.x, 590, colW, 210, 22);
        ctx.fillStyle = p.card;
        ctx.fill();
        ctx.strokeStyle = p.borderSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = p.muted;
        ctx.font = `600 22px ${fontSans}`;
        ctx.fillText(sc.label, sc.x + 30, 640);
        ctx.fillStyle = p.accent;
        ctx.font = `800 44px ${fontMono}`;
        ctx.fillText(sc.val, sc.x + 30, 718);
        ctx.fillStyle = p.muted;
        ctx.font = `500 21px ${fontSans}`;
        ctx.fillText(sc.sub, sc.x + 30, 768);
    }

    // 季报前五大披露重仓（纯权重%）
    drawRoundedRect(ctx, 72, 828, W - 144, 336, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText('最新披露重仓权重（仅百分比 · 持仓视界 113688.xyz）', 108, 880);

    if (data.topHoldings && data.topHoldings.length) {
        data.topHoldings.slice(0, 5).forEach((h, idx) => {
            const y = 934 + idx * 46;
            ctx.textAlign = 'left';
            ctx.fillStyle = p.text;
            ctx.font = `600 24px ${fontSans}`;
            ctx.fillText(`${idx + 1}. ${h.name}`, 108, y);
            ctx.textAlign = 'right';
            ctx.fillStyle = p.accent;
            ctx.font = `700 24px ${fontMono}`;
            ctx.fillText(h.weight !== null ? `${h.weight.toFixed(2)}%` : '—', W - 108, y);
        });
    } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = p.muted;
        ctx.font = `500 24px ${fontSans}`;
        ctx.fillText('ETF 联接基金或暂未披露个股前十明细，盘中跟踪目标 ETF 估算。', 108, 960);
    }
}

const FundP1 = {
    normalizeOcrFundName,
    normalizeOcrNumber,
    extractShareClassP1,
    compactFundKey,
    buildFundNameMatcher,
    parseOcrHoldings,
    parseTextHoldings,
    deriveHoldingAmounts,
    preprocessOcrCanvas,
    runLocalScreenshotOcr,
    buildClosingReportData,
    formatClosingReportText,
    CARD_PALETTES,
    drawRoundedRect,
    wrapCanvasText,
    drawTicketShell,
    renderClosingReportCanvas,
    buildEveningRevealReport,
    formatEveningRevealText,
    renderEveningRevealCanvas,
    buildSingleFundCardData,
    formatSingleFundCardText,
    renderSingleFundCardCanvas
};
if (typeof globalThis !== 'undefined') globalThis.FundP1 = FundP1;
