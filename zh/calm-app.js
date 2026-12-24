/* =========================================================
 * 持仓视界 · 3D 东方水镜回撤静坐室交互逻辑 (/zh/calm.html)
 * 复用 window.FundP2（静室身份、清醒三行、颂钵清音、留念卡）
 * 对接 /zh/calm-3d.js（Three.js 水镜静坐场景）与 /api/meditation/*
 * ========================================================= */
(function () {
    'use strict';

    const HOLDINGS_STORAGE_KEY = 'fund_estimate_holdings_v1';
    const SOUND_STORAGE_KEY = 'jijin_calm_sound_v1';
    const AUTOPLAY_WHISPER = '轻触任意处 · 梵音即起';
    const SNAPSHOT_URL = '/zh/fund-catalog-snapshot.json';
    const TOTAL_DURATION_MS = 60 * 1000;
    const CYCLE_DURATION_MS = 14 * 1000;
    const INHALE_MS = 4 * 1000;
    const HOLD_MS = 4 * 1000;
    const RING_CIRCUMFERENCE = 2 * Math.PI * 23;
    const HEARTBEAT_INTERVAL_MS = 20 * 1000;

    const BOWL_WHISPERS = [
        '一念放下，水镜自清',
        '潮起潮落，本是常事',
        '先定神，再定策',
        '慢一步，往往比快一步更稳',
        '不急于一时涨跌，静待时间复利',
        '深吸慢呼，把情绪交给水面'
    ];

    const FALLBACK_AVATARS = [
        { symbol: '松', color: '#5ee6b5', bg: 'rgba(40, 199, 144, 0.16)' },
        { symbol: '山', color: '#93c5fd', bg: 'rgba(96, 165, 250, 0.16)' },
        { symbol: '竹', color: '#86efac', bg: 'rgba(74, 222, 128, 0.15)' },
        { symbol: '云', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.16)' },
        { symbol: '月', color: '#fde68a', bg: 'rgba(231, 178, 76, 0.18)' },
        { symbol: '泉', color: '#67e8f9', bg: 'rgba(34, 211, 238, 0.15)' }
    ];

    const state = {
        roomCode: 'all',
        queryCode: '',
        queryPct: null,
        holdings: [],
        snapshotFunds: {},
        snapshotLoaded: false,
        zenProfile: null,
        presence: {
            roomLiveCount: 1,
            totalLiveCount: 1,
            todayCompleted: 0,
            totalCompleted: 0,
            sitters: []
        },
        apiDisabled: false,
        hasJoinedPresence: false,
        heartbeatTimer: null,

        // Breathing timer
        running: false,
        completed: false,
        elapsedMs: 0,
        runStartPerf: 0,
        breathRafId: null,
        lastDisplayedSec: 60,
        lastPhaseKey: 'idle',
        wasRunningBeforeHide: false,
        recordedHoldThisSession: false,

        // Scene & UI preferences
        scene: null,
        renderMode: 'webgl',
        webglSupported: true,
        reducedMotion: false,
        soundEnabled: true,
        audioCtx: null,
        chant: null,
        chantSuspendTimer: null,
        hudHidden: false,
        linesExpanded: true,
        cardTheme: 'dark',
        lastTapAt: 0,
        whisperIndex: 0,
        whisperTimer: null
    };

    const dom = {};

    function getP2() {
        return typeof window !== 'undefined' && window.FundP2 ? window.FundP2 : null;
    }

    function getZenAvatars() {
        const p2 = getP2();
        return p2 && Array.isArray(p2.ZEN_AVATARS) && p2.ZEN_AVATARS.length
            ? p2.ZEN_AVATARS
            : FALLBACK_AVATARS;
    }

    function safeNum(v) {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
    }

    function nullableNum(v) {
        if (v === '' || v === null || v === undefined) return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }

    function formatSignedPct(v) {
        const n = nullableNum(v);
        if (n === null) return '';
        return (n > 0 ? '+' : (n < 0 ? '-' : '')) + Math.abs(n).toFixed(2) + '%';
    }

    function shortFundName(name, maxLen = 14) {
        const s = String(name || '').trim();
        if (s.length <= maxLen) return s;
        return s.slice(0, maxLen) + '…';
    }

    function formatTodayDate() {
        const now = new Date();
        const bj = new Date(now.getTime() + (now.getTimezoneOffset() + 480) * 60000);
        const y = bj.getFullYear();
        const m = String(bj.getMonth() + 1).padStart(2, '0');
        const d = String(bj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function smoothstep(t) {
        const x = Math.max(0, Math.min(1, t));
        return x * x * (3 - 2 * x);
    }

    function showToast(message, durationMs = 2600) {
        if (!dom.toastRegion || !message) return;
        const el = document.createElement('div');
        el.className = 'calm-toast';
        el.textContent = message;
        dom.toastRegion.appendChild(el);
        while (dom.toastRegion.children.length > 2) {
            dom.toastRegion.firstElementChild.remove();
        }
        window.setTimeout(() => {
            el.remove();
        }, durationMs);
    }

    /* =========================================================
     * Profile & Holdings Persistence (shared with /zh/)
     * ========================================================= */

    function loadProfile() {
        const p2 = getP2();
        if (p2 && typeof p2.loadZenProfile === 'function') {
            return p2.loadZenProfile();
        }
        try {
            const raw = localStorage.getItem('jijin_zen_profile_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    return {
                        sid: String(parsed.sid || 'zen_' + Math.random().toString(36).slice(2, 12)),
                        alias: String(parsed.alias || '山间青松').slice(0, 14),
                        avatar: Number.isInteger(parsed.avatar) ? parsed.avatar : 0,
                        resistedCount: Math.max(0, Math.floor(safeNum(parsed.resistedCount))),
                        totalSessions: Math.max(0, Math.floor(safeNum(parsed.totalSessions)))
                    };
                }
            }
        } catch {}
        return {
            sid: 'zen_' + Math.random().toString(36).slice(2, 12),
            alias: '山间青松',
            avatar: 0,
            resistedCount: 0,
            totalSessions: 0
        };
    }

    function saveProfile(profile) {
        const p2 = getP2();
        if (p2 && typeof p2.saveZenProfile === 'function') {
            p2.saveZenProfile(profile);
            return;
        }
        try {
            localStorage.setItem('jijin_zen_profile_v1', JSON.stringify(profile));
        } catch {}
    }

    function getSelfAvatar() {
        const list = getZenAvatars();
        const idx = Math.abs(Number(state.zenProfile?.avatar || 0)) % list.length;
        return list[idx] || list[0];
    }

    function normalizeHolding(h) {
        if (!h || typeof h !== 'object') return null;
        const code = String(h.code || '').trim();
        if (!/^\d{6}$/.test(code)) return null;
        let shares = safeNum(h.shares);
        const costPrice = safeNum(h.costPrice);
        let costAmount = h.costAmount != null ? safeNum(h.costAmount) : 0;
        if (costAmount <= 0 && shares > 0 && costPrice > 0) {
            costAmount = shares * costPrice;
        }
        if (shares <= 0 && costAmount > 0 && costPrice > 0) {
            shares = costAmount / costPrice;
        }
        return {
            code,
            name: String(h.name || '').trim(),
            shares,
            costPrice,
            costAmount
        };
    }

    function loadLocalHoldings() {
        try {
            const raw = localStorage.getItem(HOLDINGS_STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];
            return parsed.map(normalizeHolding).filter(Boolean);
        } catch {
            return [];
        }
    }

    function parseUrlParams() {
        try {
            const params = new URLSearchParams(window.location.search);
            const rawCode = String(params.get('code') || '').trim();
            if (/^\d{6}$/.test(rawCode)) {
                state.queryCode = rawCode;
                state.roomCode = rawCode;
            } else {
                state.queryCode = '';
                state.roomCode = 'all';
            }
            const rawPct = nullableNum(params.get('pct'));
            if (rawPct !== null && Math.abs(rawPct) <= 30) {
                state.queryPct = Math.round(rawPct * 100) / 100;
            } else {
                state.queryPct = null;
            }
        } catch {}
    }

    function syncUrlWithRoom() {
        try {
            const url = new URL(window.location.href);
            if (state.roomCode && state.roomCode !== 'all') {
                url.searchParams.set('code', state.roomCode);
                if (state.roomCode === state.queryCode && state.queryPct !== null) {
                    url.searchParams.set('pct', String(state.queryPct));
                } else {
                    url.searchParams.delete('pct');
                }
            } else {
                url.searchParams.delete('code');
                url.searchParams.delete('pct');
            }
            window.history.replaceState(null, '', url.pathname + url.search);
        } catch {}
    }

    async function loadCatalogSnapshot() {
        try {
            const res = await fetch(SNAPSHOT_URL, { cache: 'default' });
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.funds && typeof data.funds === 'object') {
                state.snapshotFunds = data.funds;
            }
        } catch {} finally {
            state.snapshotLoaded = true;
            populateRoomSelector();
            renderContextAndLines();
        }
    }

    function resolveFundEntry(code) {
        if (!code || code === 'all') return null;
        return state.snapshotFunds[code] || null;
    }

    function resolveFundName(code) {
        if (!code || code === 'all') return '全站静室';
        const snap = resolveFundEntry(code);
        if (snap && snap.name) return snap.name;
        const held = state.holdings.find(h => h.code === code);
        if (held && held.name) return held.name;
        return `基金 ${code}`;
    }

    function resolveFundPct(code) {
        if (!code || code === 'all') {
            return state.queryCode === '' ? state.queryPct : null;
        }
        if (code === state.queryCode && state.queryPct !== null) {
            return state.queryPct;
        }
        const snap = resolveFundEntry(code);
        if (!snap) return null;
        const live = Array.isArray(snap.liveReview) && snap.liveReview.length
            ? nullableNum(snap.liveReview[0]?.estPct)
            : null;
        if (live !== null) return live;
        return nullableNum(snap.navChangeNum);
    }

    function getCurrentRoomDisplayName() {
        if (!state.roomCode || state.roomCode === 'all') return '全站静室';
        return `${resolveFundName(state.roomCode)} (${state.roomCode})`;
    }

    function buildMetricsFromHoldings() {
        return state.holdings.map(h => {
            const snap = resolveFundEntry(h.code);
            const nav = snap ? nullableNum(snap.nav) : null;
            const currentValue = (h.shares > 0 && nav && nav > 0)
                ? h.shares * nav
                : (h.costAmount > 0 ? h.costAmount : 0);
            const pct = resolveFundPct(h.code);
            return {
                code: h.code,
                name: h.name || (snap && snap.name) || `基金 ${h.code}`,
                costAmount: h.costAmount,
                currentValue,
                estChangePercent: pct,
                dailyProfit: pct !== null && currentValue > 0 ? (currentValue * pct) / 100 : null
            };
        });
    }

    function computeCalmLines() {
        const p2 = getP2();
        const metrics = buildMetricsFromHoldings();
        const code = state.roomCode || 'all';
        const isSingle = code !== 'all';
        const ddCode = isSingle ? code : (metrics[0]?.code || '005827');
        const fundEntry = resolveFundEntry(isSingle ? code : ddCode);
        const drawdownStats = fundEntry?.drawdownRecovery || null;
        const holding = isSingle ? (state.holdings.find(h => h.code === code) || null) : null;
        const totalPortfolioVal = metrics.reduce((sum, m) => sum + safeNum(m.currentValue || m.costAmount), 0);
        const matchedMetric = isSingle ? metrics.find(m => m.code === code) : null;
        const holdingWeightPct = (matchedMetric && totalPortfolioVal > 0)
            ? (safeNum(matchedMetric.currentValue || matchedMetric.costAmount) / totalPortfolioVal) * 100
            : 0;
        const fundName = isSingle ? resolveFundName(code) : resolveFundName(ddCode);
        const fundPercent = resolveFundPct(code);
        const disclosure = isSingle ? (fundEntry?.disclosure || null) : null;

        if (p2 && typeof p2.buildCalmThreeLines === 'function') {
            const lines = p2.buildCalmThreeLines({
                roomCode: code,
                fundName,
                fundPercent,
                metrics,
                holding,
                holdingWeightPct,
                disclosure,
                stockQuotes: {},
                portfolioOverlap: null,
                drawdownStats,
                today: formatTodayDate()
            });
            return lines.map((item, idx) => {
                let text = String(item.text || '');
                if (idx === 1 && !drawdownStats && state.snapshotLoaded) {
                    text = `「${fundName}」暂未收录在离线历史回撤快照中，可返回持仓估值页展开基金详情查看近 2 年走势与回本节奏。`;
                }
                if (idx === 2 && text.includes('正在同步个股实时涨跌')) {
                    text = text.replace('正在同步个股实时涨跌', '可返回持仓估值页穿透查看前十大重仓股实时涨跌');
                }
                return { label: item.label, text };
            });
        }

        return [
            { label: '1. 你的穿透仓位', text: '先在此安静坐满 60 秒稳住情绪，再回持仓页审视单只仓位占比。' },
            { label: '2. 这只基金大跌后多久回本', text: '历次大幅回撤后，急于在恐慌谷底割肉往往错过随后的修复窗口。' },
            { label: '3. 今天拖累最大的重仓股', text: '可返回持仓估值页穿透查看前十大重仓股与板块联动情况。' }
        ];
    }

    function populateRoomSelector() {
        const select = dom.roomSelect;
        if (!select) return;
        const current = state.roomCode || 'all';
        select.innerHTML = '';

        const allOpt = document.createElement('option');
        allOpt.value = 'all';
        allOpt.textContent = '全站静室（全部基民同坐）';
        select.appendChild(allOpt);

        const seen = new Set();

        // 1. User local holdings first
        if (state.holdings.length > 0) {
            const group = document.createElement('optgroup');
            group.label = '我的本地持仓';
            for (const h of state.holdings) {
                if (seen.has(h.code)) continue;
                seen.add(h.code);
                const opt = document.createElement('option');
                opt.value = h.code;
                const pct = resolveFundPct(h.code);
                const pctStr = pct !== null ? ` (${formatSignedPct(pct)})` : '';
                opt.textContent = `${h.code} ${shortFundName(resolveFundName(h.code))}${pctStr}`;
                group.appendChild(opt);
            }
            if (group.children.length > 0) select.appendChild(group);
        }

        // 2. Custom query code if not already listed and not in snapshot
        if (state.queryCode && !seen.has(state.queryCode) && !state.snapshotFunds[state.queryCode]) {
            seen.add(state.queryCode);
            const opt = document.createElement('option');
            opt.value = state.queryCode;
            const pctStr = state.queryPct !== null ? ` (${formatSignedPct(state.queryPct)})` : '';
            opt.textContent = `${state.queryCode} 基金 ${state.queryCode}${pctStr}`;
            select.appendChild(opt);
        }

        // 3. Snapshot popular funds
        const snapEntries = Object.values(state.snapshotFunds);
        if (snapEntries.length > 0) {
            const group = document.createElement('optgroup');
            group.label = '热门基金静室';
            for (const f of snapEntries) {
                if (!f || !f.code || seen.has(f.code)) continue;
                seen.add(f.code);
                const opt = document.createElement('option');
                opt.value = f.code;
                const pct = resolveFundPct(f.code);
                const pctStr = pct !== null ? ` (${formatSignedPct(pct)})` : '';
                opt.textContent = `${f.code} ${shortFundName(f.name)}${pctStr}`;
                group.appendChild(opt);
            }
            if (group.children.length > 0) select.appendChild(group);
        }

        select.value = current;
        if (select.value !== current) {
            state.roomCode = 'all';
            select.value = 'all';
        }
    }

    function renderContextAndLines() {
        const code = state.roomCode || 'all';
        const pct = resolveFundPct(code);
        if (dom.contextPill && dom.contextName && dom.contextPct) {
            if (code !== 'all') {
                dom.contextPill.hidden = false;
                dom.contextName.textContent = `${resolveFundName(code)} (${code})`;
                if (pct !== null) {
                    dom.contextPct.hidden = false;
                    dom.contextPct.textContent = formatSignedPct(pct);
                    dom.contextPct.className = 'calm-context-pct ' + (pct < 0 ? 'is-down' : (pct > 0 ? 'is-up' : ''));
                } else {
                    dom.contextPct.hidden = true;
                }
            } else if (pct !== null) {
                dom.contextPill.hidden = false;
                dom.contextName.textContent = '全站静室 · 今日组合';
                dom.contextPct.hidden = false;
                dom.contextPct.textContent = formatSignedPct(pct);
                dom.contextPct.className = 'calm-context-pct ' + (pct < 0 ? 'is-down' : (pct > 0 ? 'is-up' : ''));
            } else {
                dom.contextPill.hidden = true;
            }
        }

        const lines = computeCalmLines();
        if (dom.linesGrid) {
            dom.linesGrid.innerHTML = '';
            for (const line of lines) {
                const card = document.createElement('article');
                card.className = 'calm-line-item';
                const h3 = document.createElement('h3');
                h3.textContent = line.label;
                const p = document.createElement('p');
                p.textContent = line.text;
                card.appendChild(h3);
                card.appendChild(p);
                dom.linesGrid.appendChild(card);
            }
        }
    }

    /* =========================================================
     * Live Presence Lifecycle (/api/meditation/*)
     * ========================================================= */

    function getDisplaySitters() {
        const avatars = getZenAvatars();
        const list = (state.presence.sitters || []).map(s => ({
            alias: String(s.alias || '静坐行者'),
            isSelf: Boolean(s.isSelf),
            pct: nullableNum(s.pct),
            sinceSec: Math.max(0, Math.floor(safeNum(s.sinceSec))),
            avatarObj: avatars[Math.abs(Number(s.avatar || 0)) % avatars.length] || avatars[0]
        }));
        if (!list.some(s => s.isSelf)) {
            list.unshift({
                alias: state.zenProfile.alias,
                isSelf: true,
                pct: resolveFundPct(state.roomCode),
                sinceSec: 0,
                avatarObj: getSelfAvatar()
            });
        }
        return list;
    }

    function applyPresenceData(data) {
        if (!data || !data.ok) return;
        state.presence.roomLiveCount = Math.max(1, Number(data.roomLiveCount || 1));
        state.presence.totalLiveCount = Math.max(1, Number(data.totalLiveCount || 1));
        state.presence.todayCompleted = Math.max(0, Number(data.todayCompleted || 0));
        state.presence.totalCompleted = Math.max(0, Number(data.totalCompleted || 0));
        if (Array.isArray(data.sitters)) {
            state.presence.sitters = data.sitters;
        }
        renderPresenceUI();
    }

    function renderProfileChip() {
        const av = getSelfAvatar();
        if (dom.selfAvatar) {
            dom.selfAvatar.textContent = av.symbol;
            dom.selfAvatar.style.background = av.bg;
            dom.selfAvatar.style.color = av.color;
        }
        if (dom.selfAlias) {
            dom.selfAlias.textContent = state.zenProfile.alias;
        }
    }

    function renderFallbackLanterns(sitters) {
        if (!dom.fallbackLanterns) return;
        dom.fallbackLanterns.innerHTML = '';
        const visible = sitters.slice(0, 18);
        const total = Math.max(1, visible.length);
        visible.forEach((seat, idx) => {
            const dot = document.createElement('span');
            dot.className = 'fallback-lantern-dot' + (seat.isSelf ? ' is-self' : '');
            const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
            const rx = seat.isSelf ? 24 : (30 + (idx % 3) * 5.5);
            const ry = seat.isSelf ? 13 : (15 + (idx % 2) * 4.5);
            const x = 50 + Math.cos(angle) * rx;
            const y = 55 + Math.sin(angle) * ry;
            dot.style.left = `${x.toFixed(2)}%`;
            dot.style.top = `${y.toFixed(2)}%`;
            dot.style.animationDelay = `${(idx * 0.45).toFixed(2)}s`;
            dom.fallbackLanterns.appendChild(dot);
        });
    }

    function renderPresenceUI() {
        const otherCount = Math.max(0, Number(state.presence.roomLiveCount || 1) - 1);
        if (dom.presenceText) {
            dom.presenceText.textContent = otherCount > 0
                ? `除你之外，此刻还有 ${otherCount} 位同向基民在线`
                : '静室已为你点亮（此刻仅你 1 人在座）';
        }

        const sitters = getDisplaySitters();

        if (dom.sittersStats) {
            dom.sittersStats.textContent = `今日全站已坐满 ${state.presence.todayCompleted} 人次 · 你已累计忍住 ${state.zenProfile.resistedCount} 次冲动`;
        }

        if (dom.sittersList) {
            dom.sittersList.innerHTML = '';
            for (const seat of sitters) {
                const chip = document.createElement('span');
                chip.className = 'sitter-chip' + (seat.isSelf ? ' is-self' : '');
                const dot = document.createElement('span');
                dot.className = 'zen-avatar-dot';
                dot.style.background = seat.avatarObj.bg;
                dot.style.color = seat.avatarObj.color;
                dot.textContent = seat.avatarObj.symbol;
                const label = document.createElement('span');
                label.textContent = seat.isSelf ? `${seat.alias} (你)` : seat.alias;
                chip.appendChild(dot);
                chip.appendChild(label);
                dom.sittersList.appendChild(chip);
            }
        }

        renderFallbackLanterns(sitters);

        if (state.scene && typeof state.scene.setSitters === 'function') {
            try {
                state.scene.setSitters(sitters);
            } catch {}
        }
    }

    async function fetchPresenceStatus() {
        if (state.apiDisabled) return false;
        const room = encodeURIComponent(state.roomCode || 'all');
        try {
            const res = await fetch(`/api/meditation/status?room=${room}`, { cache: 'no-store' });
            if (res.status === 404 || res.status === 405 || res.status === 501) {
                state.apiDisabled = true;
                stopHeartbeatLoop();
                return false;
            }
            if (!res.ok) return false;
            const data = await res.json();
            applyPresenceData(data);
            return true;
        } catch {
            return false;
        }
    }

    async function sendHeartbeat() {
        if (state.apiDisabled || document.hidden) return;
        const room = state.roomCode || 'all';
        const pct = resolveFundPct(room);
        try {
            const res = await fetch('/api/meditation/heartbeat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                cache: 'no-store',
                body: JSON.stringify({
                    sid: state.zenProfile.sid,
                    room,
                    alias: state.zenProfile.alias,
                    avatar: state.zenProfile.avatar,
                    pct
                })
            });
            if (res.status === 404 || res.status === 405 || res.status === 501) {
                state.apiDisabled = true;
                stopHeartbeatLoop();
                return;
            }
            if (res.ok) {
                state.hasJoinedPresence = true;
                applyPresenceData(await res.json());
            }
        } catch {}
    }

    async function postMeditationComplete() {
        if (state.apiDisabled) return;
        try {
            const res = await fetch('/api/meditation/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                cache: 'no-store',
                body: JSON.stringify({
                    sid: state.zenProfile.sid,
                    room: state.roomCode || 'all',
                    alias: state.zenProfile.alias
                })
            });
            if (res.status === 404 || res.status === 405 || res.status === 501) {
                state.apiDisabled = true;
                return;
            }
            if (res.ok) {
                const data = await res.json();
                if (data && data.ok) {
                    state.presence.todayCompleted = Math.max(state.presence.todayCompleted, Number(data.todayCompleted || 0));
                    state.presence.totalCompleted = Math.max(state.presence.totalCompleted, Number(data.totalCompleted || 0));
                    renderPresenceUI();
                    updateCompletionCardMeta();
                }
            }
        } catch {}
    }

    function sendPresenceLeave() {
        if (state.apiDisabled || !state.hasJoinedPresence) return;
        const body = JSON.stringify({ sid: state.zenProfile.sid });
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
            try {
                navigator.sendBeacon('/api/meditation/leave', new Blob([body], { type: 'application/json' }));
                return;
            } catch {}
        }
        try {
            fetch('/api/meditation/leave', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                keepalive: true
            }).catch(() => {});
        } catch {}
    }

    function startHeartbeatLoop() {
        stopHeartbeatLoop();
        if (state.apiDisabled || document.hidden) return;
        state.heartbeatTimer = window.setInterval(() => {
            sendHeartbeat();
        }, HEARTBEAT_INTERVAL_MS);
    }

    function stopHeartbeatLoop() {
        if (state.heartbeatTimer) {
            window.clearInterval(state.heartbeatTimer);
            state.heartbeatTimer = null;
        }
    }

    async function initPresence() {
        renderPresenceUI();
        const reachable = await fetchPresenceStatus();
        if (reachable && !state.apiDisabled) {
            await sendHeartbeat();
            startHeartbeatLoop();
        }
    }

    /* =========================================================
     * 3D Scene Engine Integration & 2D Fallback
     * ========================================================= */

    function setRenderMode(mode) {
        const next = mode === 'webgl' ? 'webgl' : 'fallback';
        state.renderMode = next;
        document.body.dataset.renderMode = next;
        if (dom.fallbackStage) {
            dom.fallbackStage.setAttribute('aria-hidden', next === 'webgl' ? 'true' : 'false');
        }
        if (dom.modeLabel) {
            dom.modeLabel.textContent = next === 'webgl' ? '3D' : '2D';
        }
        if (dom.modeBtn) {
            dom.modeBtn.setAttribute('aria-pressed', next === 'webgl' ? 'true' : 'false');
        }
    }

    function spawnFallbackRipple() {
        if (!dom.fallbackRipples || state.reducedMotion) return;
        const ring = document.createElement('span');
        ring.className = 'fallback-ripple-ring';
        dom.fallbackRipples.appendChild(ring);
        window.setTimeout(() => ring.remove(), 2500);
    }

    function loadSoundPreference() {
        try {
            const raw = localStorage.getItem(SOUND_STORAGE_KEY);
            if (raw === 'off') return false;
            if (raw === 'on') return true;
        } catch {}
        return true;
    }

    function saveSoundPreference(enabled) {
        try {
            localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'on' : 'off');
        } catch {}
    }

    function shouldPlayChant() {
        return Boolean(state.soundEnabled && !document.hidden);
    }

    function resumeAudio(ctx) {
        if (!ctx || typeof ctx.resume !== 'function') return;
        try {
            const p = ctx.resume();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
    }

    function syncChant() {
        const ctx = state.audioCtx;
        const chant = state.chant;
        if (!ctx || !chant) return;

        if (state.chantSuspendTimer) {
            window.clearTimeout(state.chantSuspendTimer);
            state.chantSuspendTimer = null;
        }

        if (shouldPlayChant()) {
            resumeAudio(ctx);
            chant.start();
        } else {
            chant.stop();
            state.chantSuspendTimer = window.setTimeout(() => {
                state.chantSuspendTimer = null;
                if (!shouldPlayChant() && state.audioCtx === ctx && typeof ctx.suspend === 'function') {
                    try {
                        const p = ctx.suspend();
                        if (p && typeof p.catch === 'function') p.catch(() => {});
                    } catch {}
                }
            }, 1500);
        }
    }

    function isInsideSoundBtn(target) {
        if (!dom.soundBtn || !target) return false;
        if (target === dom.soundBtn) return true;
        return typeof dom.soundBtn.contains === 'function' && dom.soundBtn.contains(target);
    }

    function handleAudioUnlockGesture(event) {
        if (!shouldPlayChant()) return;
        const ctx = state.audioCtx;
        if (!ctx || ctx.state === 'running') return;
        // 声音按钮交由自身 click 决定开启或静音，避免先解锁再被切换关掉
        if (isInsideSoundBtn(event && event.target)) return;
        resumeAudio(ctx);
    }

    async function initChant() {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        const originalWhisper = dom.bowlWhisper ? dom.bowlWhisper.textContent : '';
        let ctx;
        let chant;
        try {
            const mod = await import('/zh/calm-chant.js?v=20261225');
            if (!mod || typeof mod.createChant !== 'function') return;
            ctx = new Ctor();
            chant = mod.createChant(ctx);
        } catch {
            return;
        }
        state.audioCtx = ctx;
        state.chant = chant;

        if (typeof ctx.addEventListener === 'function') {
            ctx.addEventListener('statechange', () => {
                if (ctx.state === 'running' && dom.bowlWhisper && dom.bowlWhisper.textContent === AUTOPLAY_WHISPER) {
                    dom.bowlWhisper.textContent = originalWhisper;
                }
            });
        }

        syncChant();
        window.setTimeout(() => {
            if (state.soundEnabled && ctx.state !== 'running' && dom.bowlWhisper) {
                dom.bowlWhisper.textContent = AUTOPLAY_WHISPER;
            }
        }, 500);
    }

    function playChimeAudio() {
        if (!state.soundEnabled) return;
        if (state.chant && typeof state.chant.strikeBowl === 'function') {
            try {
                state.chant.strikeBowl();
                return;
            } catch {}
        }
        const p2 = getP2();
        if (p2 && typeof p2.playCalmChime === 'function') {
            p2.playCalmChime();
        }
    }

    function flashBowlWhisper() {
        if (!dom.bowlWhisper) return;
        const line = BOWL_WHISPERS[state.whisperIndex % BOWL_WHISPERS.length];
        state.whisperIndex += 1;
        dom.bowlWhisper.textContent = line;
        dom.bowlWhisper.classList.add('is-accent');
        if (state.whisperTimer) window.clearTimeout(state.whisperTimer);
        state.whisperTimer = window.setTimeout(() => {
            if (dom.bowlWhisper) {
                dom.bowlWhisper.classList.remove('is-accent');
            }
        }, 2800);
    }

    function handleBowlTap(fromButton = false) {
        const now = Date.now();
        if (now - state.lastTapAt < 260) return;
        state.lastTapAt = now;
        playChimeAudio();
        flashBowlWhisper();
        if (state.renderMode === 'fallback') {
            spawnFallbackRipple();
        } else if (fromButton && state.scene && typeof state.scene.triggerChimeRipple === 'function') {
            try {
                state.scene.triggerChimeRipple(1);
            } catch {}
        }
    }

    async function initScene(forceWebGL = false) {
        if (!dom.canvasHost) {
            setRenderMode('fallback');
            return false;
        }
        const useReduced = forceWebGL ? false : state.reducedMotion;
        try {
            const mod = await import('/zh/calm-3d.js?v=20261225');
            if (!mod || typeof mod.createCalmScene !== 'function') {
                state.webglSupported = false;
                setRenderMode('fallback');
                return false;
            }
            if (state.scene && typeof state.scene.dispose === 'function') {
                try { state.scene.dispose(); } catch {}
                state.scene = null;
            }
            const ctrl = mod.createCalmScene(dom.canvasHost, {
                reducedMotion: useReduced,
                onBowlTap: () => handleBowlTap(false),
                onWebGLUnavailable: () => {
                    if (!useReduced) state.webglSupported = false;
                    setRenderMode('fallback');
                }
            });
            state.scene = ctrl || null;
            if (ctrl && ctrl.mode === 'webgl') {
                state.webglSupported = true;
                setRenderMode('webgl');
                if (typeof ctrl.setSitters === 'function') ctrl.setSitters(getDisplaySitters());
                if (typeof ctrl.setCompleted === 'function') ctrl.setCompleted(state.completed);
                syncBreathOutputs(state.lastPhaseKey, 0, state.running);
                return true;
            }
            if (!useReduced) state.webglSupported = false;
            setRenderMode('fallback');
            return false;
        } catch {
            if (!useReduced) state.webglSupported = false;
            setRenderMode('fallback');
            return false;
        }
    }

    async function toggleRenderMode() {
        if (state.renderMode === 'webgl') {
            if (state.scene && typeof state.scene.setPaused === 'function') {
                try { state.scene.setPaused(true); } catch {}
            }
            setRenderMode('fallback');
            showToast('已切换至 2D 节能水镜模式');
            return;
        }

        if (state.scene && state.scene.mode === 'webgl') {
            setRenderMode('webgl');
            try {
                if (typeof state.scene.setPaused === 'function') state.scene.setPaused(false);
                if (typeof state.scene.resize === 'function') state.scene.resize();
            } catch {}
            showToast('已切回 3D 静坐场景');
            return;
        }

        if (!state.webglSupported) {
            showToast('当前环境暂不支持 WebGL，已保持 2D 节能水镜模式');
            return;
        }

        const ok = await initScene(true);
        if (ok) {
            showToast('已开启 3D 静坐场景');
        } else {
            showToast('当前环境暂不支持 WebGL，已保持 2D 节能水镜模式');
        }
    }

    /* =========================================================
     * 60s Breathing Guidance Engine (4s inhale / 4s hold / 6s exhale)
     * ========================================================= */

    function computeBreathPhase(elapsedMs) {
        const cycle = elapsedMs % CYCLE_DURATION_MS;
        if (cycle < INHALE_MS) {
            return {
                phaseKey: 'inhale',
                label: '深吸气 · 4秒',
                progress: cycle / INHALE_MS
            };
        }
        if (cycle < INHALE_MS + HOLD_MS) {
            return {
                phaseKey: 'hold',
                label: '轻屏息 · 4秒',
                progress: (cycle - INHALE_MS) / HOLD_MS
            };
        }
        return {
            phaseKey: 'exhale',
            label: '慢呼气 · 6秒',
            progress: (cycle - INHALE_MS - HOLD_MS) / (CYCLE_DURATION_MS - INHALE_MS - HOLD_MS)
        };
    }

    function applyFallbackBreathVisual(phaseKey, progress, running) {
        const root = document.documentElement;
        if (state.reducedMotion) {
            root.style.setProperty('--breath-scale', '1');
            root.style.setProperty('--breath-glow', state.completed ? '0.8' : '0.35');
            return;
        }
        let scale = 1;
        let glow = 0.35;
        if (state.completed) {
            scale = 1.06;
            glow = 0.85;
        } else if (!running || phaseKey === 'idle') {
            scale = 1;
            glow = 0.35;
        } else if (phaseKey === 'inhale') {
            const e = smoothstep(progress);
            scale = 0.94 + e * 0.20;
            glow = 0.28 + e * 0.64;
        } else if (phaseKey === 'hold') {
            scale = 1.14;
            glow = 0.92;
        } else {
            const e = smoothstep(progress);
            scale = 1.14 - e * 0.20;
            glow = 0.92 - e * 0.64;
        }
        root.style.setProperty('--breath-scale', scale.toFixed(4));
        root.style.setProperty('--breath-glow', glow.toFixed(3));
    }

    function syncBreathOutputs(phaseKey, progress, running) {
        document.body.dataset.breathPhase = phaseKey;
        if (dom.phaseBar) {
            dom.phaseBar.style.width = running
                ? `${Math.max(0, Math.min(100, progress * 100)).toFixed(1)}%`
                : (state.completed ? '100%' : '0%');
        }
        applyFallbackBreathVisual(phaseKey, progress, running);
        if (state.scene && typeof state.scene.setBreath === 'function') {
            try {
                state.scene.setBreath(phaseKey, Math.max(0, Math.min(1, progress)), Boolean(running));
            } catch {}
        }
    }

    function updateCountdownRing(remainingMs) {
        const secs = Math.max(0, Math.ceil(remainingMs / 1000));
        if (secs !== state.lastDisplayedSec) {
            state.lastDisplayedSec = secs;
            if (dom.seconds) dom.seconds.textContent = `${secs}s`;
        }
        if (dom.ringProgress) {
            const ratio = Math.max(0, Math.min(1, remainingMs / TOTAL_DURATION_MS));
            const offset = RING_CIRCUMFERENCE * ratio;
            dom.ringProgress.style.strokeDashoffset = offset.toFixed(2);
        }
    }

    function updateStartButtonUI() {
        if (!dom.startBtn || !dom.startLabel) return;
        if (state.running) {
            dom.startBtn.classList.add('is-running');
            dom.startLabel.textContent = '暂停呼吸';
        } else if (state.completed) {
            dom.startBtn.classList.remove('is-running');
            dom.startLabel.textContent = '再坐 60 秒';
        } else if (state.elapsedMs > 0) {
            dom.startBtn.classList.remove('is-running');
            dom.startLabel.textContent = '继续静坐';
        } else {
            dom.startBtn.classList.remove('is-running');
            dom.startLabel.textContent = '开始 60 秒静坐';
        }
    }

    function cancelBreathRaf() {
        if (state.breathRafId !== null) {
            window.cancelAnimationFrame(state.breathRafId);
            state.breathRafId = null;
        }
    }

    function tickBreathing(now) {
        if (!state.running) return;
        const elapsed = state.elapsedMs + Math.max(0, now - state.runStartPerf);
        const remaining = Math.max(0, TOTAL_DURATION_MS - elapsed);
        updateCountdownRing(remaining);

        if (remaining <= 0) {
            finishMeditationSession();
            return;
        }

        const phase = computeBreathPhase(elapsed);
        if (phase.phaseKey !== state.lastPhaseKey) {
            state.lastPhaseKey = phase.phaseKey;
            if (dom.phaseLabel) dom.phaseLabel.textContent = phase.label;
        }
        syncBreathOutputs(phase.phaseKey, phase.progress, true);
        state.breathRafId = window.requestAnimationFrame(tickBreathing);
    }

    function startBreathing() {
        if (state.running) return;
        if (state.completed) {
            resetBreathing(false);
        }
        state.running = true;
        state.runStartPerf = performance.now();
        updateStartButtonUI();
        const phase = computeBreathPhase(state.elapsedMs);
        state.lastPhaseKey = phase.phaseKey;
        if (dom.phaseLabel) dom.phaseLabel.textContent = phase.label;
        syncBreathOutputs(phase.phaseKey, phase.progress, true);
        cancelBreathRaf();
        state.breathRafId = window.requestAnimationFrame(tickBreathing);
    }

    function pauseBreathing() {
        if (!state.running) return;
        state.elapsedMs = Math.min(TOTAL_DURATION_MS, state.elapsedMs + Math.max(0, performance.now() - state.runStartPerf));
        state.running = false;
        cancelBreathRaf();
        state.lastPhaseKey = 'idle';
        if (dom.phaseLabel) dom.phaseLabel.textContent = '已暂停';
        syncBreathOutputs('idle', 0, false);
        updateStartButtonUI();
    }

    function toggleStartPause() {
        if (state.running) pauseBreathing();
        else startBreathing();
    }

    function resetBreathing(showFeedback = false) {
        state.running = false;
        state.completed = false;
        state.elapsedMs = 0;
        state.lastDisplayedSec = -1;
        state.lastPhaseKey = 'idle';
        state.recordedHoldThisSession = false;
        cancelBreathRaf();
        document.body.classList.remove('is-completed');
        closeCompletionOverlay();
        updateCountdownRing(TOTAL_DURATION_MS);
        if (dom.phaseLabel) dom.phaseLabel.textContent = '准备开始';
        syncBreathOutputs('idle', 0, false);
        if (state.scene && typeof state.scene.setCompleted === 'function') {
            try { state.scene.setCompleted(false); } catch {}
        }
        updateStartButtonUI();
        if (showFeedback) {
            showToast('已重置 60 秒静坐计时');
        }
    }

    function finishMeditationSession() {
        state.running = false;
        state.completed = true;
        state.elapsedMs = TOTAL_DURATION_MS;
        state.recordedHoldThisSession = false;
        cancelBreathRaf();

        document.body.classList.add('is-completed');
        updateCountdownRing(0);
        state.lastPhaseKey = 'hold';
        if (dom.phaseLabel) dom.phaseLabel.textContent = '静坐圆满';
        syncBreathOutputs('hold', 1, false);
        updateStartButtonUI();

        playChimeAudio();
        if (state.renderMode === 'fallback') {
            spawnFallbackRipple();
        }
        if (state.scene) {
            try {
                if (typeof state.scene.triggerChimeRipple === 'function') state.scene.triggerChimeRipple(1.2);
                if (typeof state.scene.setCompleted === 'function') state.scene.setCompleted(true);
            } catch {}
        }

        state.zenProfile = {
            ...state.zenProfile,
            totalSessions: Number(state.zenProfile.totalSessions || 0) + 1
        };
        saveProfile(state.zenProfile);
        state.presence.todayCompleted = Math.max(1, Number(state.presence.todayCompleted || 0) + (state.apiDisabled ? 1 : 0));
        renderPresenceUI();
        postMeditationComplete();

        if (state.renderMode === 'webgl') {
            // 先让小行者合十微笑浮起，再弹出圆满卡片
            window.setTimeout(() => {
                if (state.completed) openCompletionOverlay();
            }, 2600);
        } else {
            openCompletionOverlay();
        }
    }

    /* =========================================================
     * Completion Card & Souvenir Card Modal
     * ========================================================= */

    function updateCompletionCardMeta() {
        const resisted = Number(state.zenProfile?.resistedCount || 0);
        if (dom.holdBtn) {
            if (state.recordedHoldThisSession) {
                dom.holdBtn.textContent = `已记下今日克制（累计忍住 ${resisted} 次冲动）`;
                dom.holdBtn.classList.add('is-recorded');
            } else {
                dom.holdBtn.textContent = `我今天先拿着（已忍住 ${resisted} 次冲动）`;
                dom.holdBtn.classList.remove('is-recorded');
            }
        }
        if (dom.completeMeta) {
            const doneCount = Math.max(1, Number(state.presence.todayCompleted || 0));
            dom.completeMeta.textContent = `静室代号「${state.zenProfile.alias}」· ${getCurrentRoomDisplayName()} · 今日全站累计 ${doneCount} 人次完成`;
        }
    }

    function openCompletionOverlay() {
        updateCompletionCardMeta();
        if (dom.completeOverlay) {
            dom.completeOverlay.hidden = false;
        }
        if (state.hudHidden) {
            setHudHidden(false);
        }
    }

    function closeCompletionOverlay() {
        if (dom.completeOverlay) {
            dom.completeOverlay.hidden = true;
        }
    }

    function confirmHoldCalmly() {
        if (!state.recordedHoldThisSession) {
            state.zenProfile = {
                ...state.zenProfile,
                resistedCount: Number(state.zenProfile.resistedCount || 0) + 1
            };
            saveProfile(state.zenProfile);
            state.recordedHoldThisSession = true;
            playChimeAudio();
            if (state.scene && typeof state.scene.triggerChimeRipple === 'function') {
                try { state.scene.triggerChimeRipple(0.9); } catch {}
            } else {
                spawnFallbackRipple();
            }
        }
        updateCompletionCardMeta();
        renderPresenceUI();
        showToast(`已记下「${state.zenProfile.alias}」第 ${state.zenProfile.resistedCount} 次克制冲动，今天先拿稳`);
    }

    function buildSouvenirPayload() {
        return {
            date: formatTodayDate(),
            alias: state.zenProfile.alias,
            roomName: getCurrentRoomDisplayName(),
            liveCount: Math.max(1, Number(state.presence.roomLiveCount || 1)),
            todayCompleted: Math.max(1, Number(state.presence.todayCompleted || 1)),
            resistedCount: Number(state.zenProfile.resistedCount || 0),
            threeLines: computeCalmLines()
        };
    }

    function renderFallbackSouvenirCanvas(canvas, payload, theme) {
        canvas.width = 1080;
        canvas.height = 1440;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const dark = theme !== 'light';
        ctx.fillStyle = dark ? '#071E17' : '#F7F5EF';
        ctx.fillRect(0, 0, 1080, 1440);
        ctx.strokeStyle = '#C9A227';
        ctx.lineWidth = 4;
        ctx.strokeRect(36, 36, 1008, 1368);
        ctx.fillStyle = dark ? '#F7F5EF' : '#1A1F1C';
        ctx.font = '700 48px "Noto Serif SC", serif';
        ctx.fillText('持仓视界 · 回撤静坐室', 84, 140);
        ctx.fillStyle = '#C9A227';
        ctx.font = '600 26px sans-serif';
        ctx.fillText(`静室代号：${payload.alias} · ${payload.roomName}`, 84, 210);
        ctx.fillStyle = dark ? '#F7F5EF' : '#1A1F1C';
        ctx.font = '700 44px "Noto Serif SC", serif';
        ctx.fillText('我在这里安静坐满了 60 秒', 84, 300);
        ctx.font = '500 24px sans-serif';
        ctx.fillText(`已忍住冲动赎回 ${payload.resistedCount} 次 · 今日 ${payload.todayCompleted} 人次完成`, 84, 368);
        (payload.threeLines || []).slice(0, 3).forEach((item, idx) => {
            const y = 480 + idx * 220;
            ctx.fillStyle = '#C9A227';
            ctx.font = '600 24px sans-serif';
            ctx.fillText(item.label || '', 84, y);
            ctx.fillStyle = dark ? '#E8ECEA' : '#334139';
            ctx.font = '400 24px sans-serif';
            ctx.fillText(String(item.text || '').slice(0, 36), 84, y + 48);
            if (String(item.text || '').length > 36) {
                ctx.fillText(String(item.text || '').slice(36, 72), 84, y + 88);
            }
        });
        ctx.fillStyle = '#C9A227';
        ctx.font = '500 22px monospace';
        ctx.fillText(`113688.xyz/zh/calm.html · ${payload.date}`, 84, 1340);
    }

    function renderSouvenirCard() {
        const payload = buildSouvenirPayload();
        const p2 = getP2();

        if (dom.cardCanvas) {
            let rendered = false;
            if (p2 && typeof p2.renderMeditationCardCanvas === 'function') {
                try {
                    p2.renderMeditationCardCanvas(dom.cardCanvas, payload, { theme: state.cardTheme });
                    rendered = true;
                } catch {}
            }
            if (!rendered) {
                renderFallbackSouvenirCanvas(dom.cardCanvas, payload, state.cardTheme);
            }
        }

        if (dom.shareTextarea) {
            let text = '';
            if (p2 && typeof p2.formatMeditationShareText === 'function') {
                text = p2.formatMeditationShareText(payload);
            } else {
                text = [
                    `【持仓视界 · 回撤静坐室 (${payload.date})】`,
                    `静室名「${payload.alias}」· 在「${payload.roomName}」安静坐满了 60 秒`,
                    `已忍住冲动赎回 ${payload.resistedCount} 次 · https://113688.xyz/zh/calm.html`
                ].join('\n');
            }
            dom.shareTextarea.value = text;
        }
    }

    function openSouvenirModal() {
        if (dom.cardModal) {
            dom.cardModal.hidden = false;
            renderSouvenirCard();
        }
    }

    function closeSouvenirModal() {
        if (dom.cardModal) {
            dom.cardModal.hidden = true;
        }
    }

    function downloadSouvenirPng() {
        if (!dom.cardCanvas) return;
        renderSouvenirCard();
        const link = document.createElement('a');
        link.download = `持仓视界-静坐留念-${formatTodayDate()}.png`;
        link.href = dom.cardCanvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast('已下载 1080×1440 高清静坐留念卡 PNG');
    }

    async function copySouvenirText() {
        if (!dom.shareTextarea || !dom.shareTextarea.value) return;
        const text = dom.shareTextarea.value;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                showToast('文字留念已复制到剪贴板');
                return;
            }
        } catch {}
        try {
            dom.shareTextarea.focus();
            dom.shareTextarea.select();
            document.execCommand('copy');
            showToast('文字留念已复制到剪贴板');
        } catch {
            showToast('请手动全选文本框复制');
        }
    }

    /* =========================================================
     * HUD Controls, Toggles & Keyboard Shortcuts
     * ========================================================= */

    function setHudHidden(hidden) {
        state.hudHidden = Boolean(hidden);
        document.body.classList.toggle('hud-hidden', state.hudHidden);
        if (dom.hudToggle) {
            dom.hudToggle.setAttribute('aria-pressed', state.hudHidden ? 'true' : 'false');
        }
        if (state.hudHidden) {
            closeSittersPopover();
        }
    }

    function setLinesExpanded(expanded) {
        state.linesExpanded = Boolean(expanded);
        document.body.classList.toggle('lines-expanded', state.linesExpanded);
        if (dom.linesPanel) {
            dom.linesPanel.hidden = !state.linesExpanded;
        }
        if (dom.linesToggle) {
            dom.linesToggle.setAttribute('aria-expanded', state.linesExpanded ? 'true' : 'false');
        }
        if (dom.linesToggleLabel) {
            dom.linesToggleLabel.textContent = state.linesExpanded ? '收起三行' : '清醒三行';
        }
    }

    function openSittersPopover() {
        if (!dom.sittersPopover || !dom.presenceBtn) return;
        dom.sittersPopover.hidden = false;
        dom.presenceBtn.setAttribute('aria-expanded', 'true');
    }

    function closeSittersPopover() {
        if (!dom.sittersPopover || !dom.presenceBtn) return;
        dom.sittersPopover.hidden = true;
        dom.presenceBtn.setAttribute('aria-expanded', 'false');
    }

    function toggleSittersPopover() {
        if (!dom.sittersPopover) return;
        if (dom.sittersPopover.hidden) openSittersPopover();
        else closeSittersPopover();
    }

    function rerollAlias() {
        const p2 = getP2();
        if (p2 && typeof p2.rerollZenAlias === 'function') {
            state.zenProfile = p2.rerollZenAlias(state.zenProfile);
        } else {
            const pool = ['山间青松', '静水微澜', '竹影清茶', '听雨定投', '素心长持', '晚风看云'];
            const nextAlias = pool.find(a => a !== state.zenProfile.alias) || pool[0];
            state.zenProfile = { ...state.zenProfile, alias: nextAlias };
            saveProfile(state.zenProfile);
        }
        renderProfileChip();
        renderPresenceUI();
        sendHeartbeat();
        showToast(`静室代号已换为「${state.zenProfile.alias}」`);
    }

    function toggleSound() {
        if (state.soundEnabled && state.audioCtx && state.audioCtx.state !== 'running') {
            state.soundEnabled = true;
        } else {
            state.soundEnabled = !state.soundEnabled;
        }
        saveSoundPreference(state.soundEnabled);
        if (dom.soundBtn) {
            dom.soundBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
        }
        syncChant();
        if (state.soundEnabled) {
            playChimeAudio();
            showToast('梵音已起');
        } else {
            showToast('已静音');
        }
    }

    function handleRoomChange() {
        if (!dom.roomSelect) return;
        const next = String(dom.roomSelect.value || 'all');
        state.roomCode = /^\d{6}$/.test(next) ? next : 'all';
        syncUrlWithRoom();
        renderContextAndLines();
        if (!state.apiDisabled) {
            sendHeartbeat();
        } else {
            renderPresenceUI();
        }
    }

    function handleKeydown(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        if (event.key === 'Escape') {
            if (dom.cardModal && !dom.cardModal.hidden) {
                closeSouvenirModal();
                return;
            }
            if (dom.sittersPopover && !dom.sittersPopover.hidden) {
                closeSittersPopover();
                return;
            }
            if (dom.completeOverlay && !dom.completeOverlay.hidden) {
                closeCompletionOverlay();
                return;
            }
            if (state.hudHidden) {
                setHudHidden(false);
            }
            return;
        }

        const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if ((dom.cardModal && !dom.cardModal.hidden) || (dom.completeOverlay && !dom.completeOverlay.hidden)) return;

        if (event.code === 'Space' || event.key === ' ') {
            if (tag === 'BUTTON' || tag === 'A') return;
            event.preventDefault();
            toggleStartPause();
            return;
        }

        if (event.key === 'r' || event.key === 'R') {
            event.preventDefault();
            resetBreathing(true);
            return;
        }

        if (event.key === 'h' || event.key === 'H') {
            event.preventDefault();
            setHudHidden(!state.hudHidden);
        }
    }

    function handleVisibilityChange() {
        if (document.hidden) {
            stopHeartbeatLoop();
            if (state.scene && typeof state.scene.setPaused === 'function') {
                try { state.scene.setPaused(true); } catch {}
            }
            if (state.running) {
                state.wasRunningBeforeHide = true;
                state.elapsedMs = Math.min(TOTAL_DURATION_MS, state.elapsedMs + Math.max(0, performance.now() - state.runStartPerf));
                state.running = false;
                cancelBreathRaf();
            } else {
                state.wasRunningBeforeHide = false;
            }
            syncChant();
        } else {
            if (state.renderMode === 'webgl' && state.scene && typeof state.scene.setPaused === 'function') {
                try {
                    state.scene.setPaused(false);
                    if (typeof state.scene.resize === 'function') state.scene.resize();
                } catch {}
            }
            if (!state.apiDisabled) {
                sendHeartbeat();
                startHeartbeatLoop();
            }
            if (state.wasRunningBeforeHide && !state.completed) {
                state.wasRunningBeforeHide = false;
                startBreathing();
            }
            syncChant();
        }
    }

    function bindDom() {
        dom.canvasHost = document.getElementById('calm-canvas-host');
        dom.fallbackStage = document.getElementById('calm-fallback-stage');
        dom.fallbackLanterns = document.getElementById('calm-fallback-lanterns');
        dom.fallbackRipples = document.getElementById('calm-fallback-ripples');
        dom.fallbackBowl = document.getElementById('calm-fallback-bowl');
        dom.hudRestore = document.getElementById('calm-hud-restore');
        dom.roomSelect = document.getElementById('calm-room-select');
        dom.presenceBtn = document.getElementById('calm-presence-btn');
        dom.presenceText = document.getElementById('calm-presence-text');
        dom.aliasBtn = document.getElementById('calm-alias-btn');
        dom.selfAvatar = document.getElementById('calm-self-avatar');
        dom.selfAlias = document.getElementById('calm-self-alias');
        dom.soundBtn = document.getElementById('calm-sound-btn');
        dom.modeBtn = document.getElementById('calm-mode-btn');
        dom.modeLabel = document.getElementById('calm-mode-label');
        dom.hudToggle = document.getElementById('calm-hud-toggle');
        dom.sittersPopover = document.getElementById('calm-sitters-popover');
        dom.sittersClose = document.getElementById('calm-sitters-close');
        dom.sittersStats = document.getElementById('calm-sitters-stats');
        dom.sittersList = document.getElementById('calm-sitters-list');
        dom.contextPill = document.getElementById('calm-context-pill');
        dom.contextName = document.getElementById('calm-context-name');
        dom.contextPct = document.getElementById('calm-context-pct');
        dom.bowlWhisper = document.getElementById('calm-bowl-whisper');
        dom.ringProgress = document.getElementById('calm-ring-progress');
        dom.seconds = document.getElementById('calm-seconds');
        dom.phaseLabel = document.getElementById('calm-phase-label');
        dom.phaseBar = document.getElementById('calm-phase-bar');
        dom.startBtn = document.getElementById('calm-start-btn');
        dom.startLabel = document.getElementById('calm-start-label');
        dom.resetBtn = document.getElementById('calm-reset-btn');
        dom.chimeBtn = document.getElementById('calm-chime-btn');
        dom.linesToggle = document.getElementById('calm-lines-toggle');
        dom.linesToggleLabel = document.getElementById('calm-lines-toggle-label');
        dom.linesPanel = document.getElementById('calm-lines-panel');
        dom.linesGrid = document.getElementById('calm-lines-grid');
        dom.completeOverlay = document.getElementById('calm-complete-overlay');
        dom.completeClose = document.getElementById('calm-complete-close');
        dom.completeMeta = document.getElementById('calm-complete-meta');
        dom.holdBtn = document.getElementById('calm-hold-btn');
        dom.cardBtn = document.getElementById('calm-card-btn');
        dom.sitAgainBtn = document.getElementById('calm-sit-again-btn');
        dom.cardModal = document.getElementById('calm-card-modal');
        dom.cardClose = document.getElementById('calm-card-close');
        dom.cardCanvas = document.getElementById('calm-card-canvas');
        dom.shareTextarea = document.getElementById('calm-share-textarea');
        dom.downloadPngBtn = document.getElementById('calm-download-png-btn');
        dom.copyTextBtn = document.getElementById('calm-copy-text-btn');
        dom.toastRegion = document.getElementById('calm-toast-region');
    }

    function bindEvents() {
        dom.roomSelect?.addEventListener('change', handleRoomChange);
        dom.presenceBtn?.addEventListener('click', toggleSittersPopover);
        dom.sittersClose?.addEventListener('click', closeSittersPopover);
        dom.aliasBtn?.addEventListener('click', rerollAlias);
        dom.soundBtn?.addEventListener('click', toggleSound);
        dom.modeBtn?.addEventListener('click', toggleRenderMode);
        dom.hudToggle?.addEventListener('click', () => setHudHidden(!state.hudHidden));
        dom.hudRestore?.addEventListener('click', () => setHudHidden(false));
        dom.fallbackBowl?.addEventListener('click', () => handleBowlTap(false));
        dom.startBtn?.addEventListener('click', toggleStartPause);
        dom.resetBtn?.addEventListener('click', () => resetBreathing(true));
        dom.chimeBtn?.addEventListener('click', () => handleBowlTap(true));
        dom.linesToggle?.addEventListener('click', () => setLinesExpanded(!state.linesExpanded));

        dom.completeClose?.addEventListener('click', closeCompletionOverlay);
        dom.completeOverlay?.addEventListener('click', e => {
            if (e.target === dom.completeOverlay) closeCompletionOverlay();
        });
        dom.holdBtn?.addEventListener('click', confirmHoldCalmly);
        dom.cardBtn?.addEventListener('click', openSouvenirModal);
        dom.sitAgainBtn?.addEventListener('click', () => {
            resetBreathing(false);
            startBreathing();
        });

        dom.cardClose?.addEventListener('click', closeSouvenirModal);
        dom.cardModal?.addEventListener('click', e => {
            if (e.target === dom.cardModal) closeSouvenirModal();
        });
        dom.downloadPngBtn?.addEventListener('click', downloadSouvenirPng);
        dom.copyTextBtn?.addEventListener('click', copySouvenirText);

        document.querySelectorAll('[data-card-theme]').forEach(btn => {
            btn.addEventListener('click', () => {
                const theme = btn.getAttribute('data-card-theme') === 'light' ? 'light' : 'dark';
                state.cardTheme = theme;
                document.querySelectorAll('[data-card-theme]').forEach(b => {
                    b.classList.toggle('is-active', b.getAttribute('data-card-theme') === theme);
                });
                renderSouvenirCard();
            });
        });

        document.addEventListener('keydown', handleKeydown);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        // 持续保留捕获监听，便于自动播放被拒或 iOS 来电中断后恢复音频
        ['pointerdown', 'touchend', 'click', 'keydown'].forEach(type => {
            document.addEventListener(type, handleAudioUnlockGesture, true);
        });

        let resizeRaf = null;
        window.addEventListener('resize', () => {
            if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
            resizeRaf = window.requestAnimationFrame(() => {
                if (state.renderMode === 'webgl' && state.scene && typeof state.scene.resize === 'function') {
                    try { state.scene.resize(); } catch {}
                }
            });
        });

        window.addEventListener('pagehide', event => {
            stopHeartbeatLoop();
            cancelBreathRaf();
            sendPresenceLeave();
            if (!event.persisted && state.scene && typeof state.scene.dispose === 'function') {
                try { state.scene.dispose(); } catch {}
                state.scene = null;
            }
        });
    }

    async function bootstrap() {
        bindDom();
        state.reducedMotion = Boolean(
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        );
        if (state.reducedMotion) {
            setRenderMode('fallback');
        }
        state.soundEnabled = loadSoundPreference();
        if (dom.soundBtn) {
            dom.soundBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
        }
        state.zenProfile = loadProfile();
        state.holdings = loadLocalHoldings();
        parseUrlParams();

        renderProfileChip();
        populateRoomSelector();
        renderContextAndLines();
        updateCountdownRing(TOTAL_DURATION_MS);
        updateStartButtonUI();

        // Keep center stage generous on narrow mobile screens by collapsing lines initially
        setLinesExpanded(window.innerWidth >= 860);

        bindEvents();

        // Load catalog snapshot, 3D scene, and live presence concurrently
        loadCatalogSnapshot();
        initPresence();
        initChant();
        await initScene(false);
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
        } else {
            bootstrap();
        }
    }
})();
