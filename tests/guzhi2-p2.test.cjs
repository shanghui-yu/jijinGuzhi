const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const p1Source = fs.readFileSync(path.join(root, 'fund-p1.js'), 'utf8');
const p2Source = fs.readFileSync(path.join(root, 'fund-p2.js'), 'utf8');
const featureSource = fs.readFileSync(path.join(root, 'fund-features.js'), 'utf8');
const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
const fund005827Html = fs.readFileSync(path.join(root, 'zh/fund/005827.html'), 'utf8');
const inlineScript = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');

function createP2Context() {
    const context = {
        Date, Math, JSON, Map, Set, Array, Number, String, Boolean, RegExp, Object,
        console
    };
    vm.runInNewContext(p2Source, context);
    return context.FundP2;
}

function createFullP2AppHarness() {
    const now = Date.parse('2026-11-26T14:30:00+08:00');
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
            return { ok: true, json: async () => ({ ok: true }) };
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
    vm.runInNewContext(featureSource + '\n' + p1Source + '\n' + p2Source + '\n' + inlineScript, context);
    return { app, context, now };
}

test('computeDrawdownRecoveryStats 与 formatDrawdownRecoveryLine 准确统计历史回撤回本节奏', () => {
    const p2 = createP2Context();
    // 构造 40 个交易日：第1次回撤 -6%（第 8 日触底 -> 第 13 日回本，5 天），第2次回撤 -8%（第 20 日触底 -> 第 30 日回本，10 天），末尾再回撤 -6%（未回本）
    const pcts = [
        0, 0.5, 0.5, -2.5, -2.0, -1.5, -0.5, 0.2,
        1.5, 1.5, 1.5, 1.5, 1.0, 0.5, 0.2, -3.0,
        -2.5, -2.0, -1.5, 0.1, 1.2, 1.2, 1.2, 1.2,
        1.2, 1.2, 1.2, 1.2, 1.2, 1.0, 0.5, -2.5,
        -2.0, -1.5, -0.8, 0.1, 0.2, 0.1, 0.0, 0.1
    ];
    let nav = 1.0;
    const rows = pcts.map((pct, i) => {
        nav = nav * (1 + pct / 100);
        return {
            date: `2026-01-${String(i + 1).padStart(2, '0')}`,
            nav: Number(nav.toFixed(4)),
            percent: pct
        };
    });
    const stats = p2.computeDrawdownRecoveryStats(rows);
    assert.equal(stats.sampleDays, 40);
    assert.equal(stats.dipCount5, 3);
    assert.equal(stats.recoveredCount5, 2);
    assert.ok(stats.medianRecoveryDays5 >= 4 && stats.medianRecoveryDays5 <= 12);
    assert.ok(stats.sharpDropCount >= 4);
    assert.ok(stats.currentDrawdownPct < -4);

    const line = p2.formatDrawdownRecoveryLine(stats, '易方达蓝筹精选');
    assert.match(line, /3 次 ≥5% 回撤/);
    assert.match(line, /已收复 2 次/);
});

test('shouldHighlightCalmBanner 与 buildCalmThreeLines 大跌触发逻辑与三行数字生成准确', () => {
    const p2 = createP2Context();
    const calmOk = p2.shouldHighlightCalmBanner({
        summary: { dailyPricedCount: 1, totalDailyReturn: 0.45 },
        benchmark: { changePercent: 0.30 },
        metrics: [{ code: '005827', name: '蓝筹精选', hasValuation: true, estChangePercent: 0.45, currentValue: 1000 }]
    });
    assert.equal(calmOk.active, false);

    const calmDrop = p2.shouldHighlightCalmBanner({
        summary: { dailyPricedCount: 2, totalDailyReturn: -2.15 },
        benchmark: { changePercent: -1.40 },
        metrics: [
            { code: '005827', name: '易方达蓝筹', hasValuation: true, estChangePercent: -1.2, currentValue: 6000 },
            { code: '161725', name: '招商中证白酒', hasValuation: true, estChangePercent: -3.4, currentValue: 4000 }
        ]
    });
    assert.equal(calmDrop.active, true);
    assert.equal(calmDrop.focusCode, '161725');
    assert.match(calmDrop.reason, /你的组合今日 -2\.15%/);

    const lines = p2.buildCalmThreeLines({
        roomCode: '161725',
        fundName: '招商中证白酒指数(LOF)A',
        fundPercent: -3.4,
        holding: { code: '161725', name: '招商中证白酒指数(LOF)A' },
        holdingWeightPct: 40.0,
        disclosure: {
            rows: [
                { code: '600519', name: '贵州茅台', weight: 15.2, symbol: 'sh600519', txSymbol: 'sh600519' },
                { code: '000858', name: '五粮液', weight: 14.1, symbol: 'sz000858', txSymbol: 'sz000858' }
            ]
        },
        stockQuotes: {
            sh600519: { percent: -3.2 },
            sz000858: { percent: -4.1 }
        },
        drawdownStats: {
            sampleDays: 500, maxDrawdownPct: -25.4, currentDrawdownPct: -8.2,
            dipCount5: 4, recoveredCount5: 3, medianRecoveryDays5: 35,
            sharpThreshold: -2.0, sharpDropCount: 8, sharpDropRecovered: 6, sharpDropMedianDays: 9
        }
    });
    assert.equal(lines.length, 3);
    assert.match(lines[0].text, /40\.0%/);
    assert.match(lines[1].text, /中位 35 个交易日/);
    assert.match(lines[2].text, /五粮液.*-4\.10%/);
});

test('定投 108 挑战状态机（打卡、补录、108 满圈翻篇、删除重排）与隐私分享文案准确', () => {
    const p2 = createP2Context();
    const coords = p2.buildDca108BeadCoords(160, 160, 132);
    assert.equal(coords.length, 108);
    assert.deepEqual([...coords.filter(c => c.isQuarter).map(c => c.index)], [27, 54, 81, 108]);

    let state = p2.normalizeDca108State(null);
    state = p2.backfillDca108Beads(state, 107, 500, '005827', '易方达蓝筹精选', '2026-11-25');
    let stats = p2.computeDca108Stats(state, '2026-11-26');
    assert.equal(stats.totalBeads, 107);
    assert.equal(stats.currentCycleBeads, 107);
    assert.equal(stats.nextBeadInCycle, 108);

    const res108 = p2.addDca108Checkin(state, { date: '2026-11-26', amount: 800, fundCode: '005827', fundName: '易方达蓝筹精选', mood: '大跌敢买' });
    assert.equal(res108.justCompletedCycle, true);
    state = res108.state;
    stats = p2.computeDca108Stats(state, '2026-11-26');
    assert.equal(stats.completedCycles, 1);
    assert.equal(stats.currentCycleBeads, 108);
    assert.equal(stats.isExactFullCycle, true);

    const res109 = p2.addDca108Checkin(state, { date: '2026-11-26', amount: 500, mood: '按计划执行' });
    stats = p2.computeDca108Stats(res109.state, '2026-11-26');
    assert.equal(stats.totalBeads, 109);
    assert.equal(stats.currentCycle, 2);
    assert.equal(stats.currentCycleBeads, 1);

    const trimmed = p2.removeDca108Record(res109.state, res108.record.id);
    assert.equal(trimmed.records.length, 108);
    assert.equal(trimmed.records[107].beadIndex, 108);

    const maskedText = p2.formatDca108ShareText({ date: '2026-11-26', alias: '慢慢的脚步', stats, hideAmounts: true });
    assert.match(maskedText, /定投金额已隐藏/);
    assert.equal(maskedText.includes('¥'), false);
});

test('deployment/meditation-server.py 匿名在场、TTL 过期与日清零统计正确', () => {
    const pyCheck = `
import importlib.util, tempfile, os
spec = importlib.util.spec_from_file_location("med_srv", ${JSON.stringify(path.join(root, 'deployment/meditation-server.py'))})
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

t = [1795651200.0] # 2026-11-26 08:00 CST
with tempfile.TemporaryDirectory() as d:
    sf = os.path.join(d, "stats.json")
    store = mod.MeditationStore(stats_file=sf, now_fn=lambda: t[0])
    sc, r1 = store.heartbeat({"sid": "test_user_001", "room": "005827", "alias": "<b>青松</b>", "avatar": 99, "pct": -2.5})
    assert sc == 200 and r1["roomLiveCount"] == 1 and r1["sitters"][0]["alias"] == "b青松/b"
    assert r1["sitters"][0]["avatar"] == 11 and r1["sitters"][0]["isSelf"] is True

    store.heartbeat({"sid": "test_user_002", "room": "161725", "alias": "竹影", "avatar": 2, "pct": -1.8})
    st_all = store.status("all")
    assert st_all["totalLiveCount"] == 2
    assert store.status("005827")["roomLiveCount"] == 1

    # 完座一次，并在 10 秒冷却期内防重复计数
    sc_c1, c1 = store.complete({"sid": "test_user_001", "room": "005827"})
    assert sc_c1 == 200 and c1["todayCompleted"] == 1 and c1["duplicate"] is False
    sc_c2, c2 = store.complete({"sid": "test_user_001", "room": "005827"})
    assert c2["todayCompleted"] == 1 and c2["duplicate"] is True

    # 80 秒后心跳超时自动清理
    t[0] += 80.0
    assert store.status("all")["totalLiveCount"] == 0

    # 次日 rollover 保留 totalCompleted、清零 todayCompleted
    t[0] += 86400.0
    st_next = store.status("all")
    assert st_next["todayCompleted"] == 0 and st_next["totalCompleted"] == 1

    # 离开立即清理
    store.heartbeat({"sid": "test_user_003", "room": "all", "alias": "云卷"})
    assert store.leave({"sid": "test_user_003"})[1]["totalLiveCount"] == 0
print("PY_MEDITATION_OK")
`;
    const out = execFileSync('python3', ['-c', pyCheck], { encoding: 'utf8' }).trim();
    assert.equal(out, 'PY_MEDITATION_OK');
});

test('Nginx、快照 drawdownRecovery、Hero 文案与 Vue 3 编译全面就绪', () => {
    const nginxConf = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');
    assert.match(nginxConf, /location\s+\/api\/meditation\/[\s\S]*?127\.0\.0\.1:8788/);

    const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'zh/fund-catalog-snapshot.json'), 'utf8'));
    assert.ok(snapshot.funds['005827'].drawdownRecovery);
    assert.ok(snapshot.funds['005827'].drawdownRecovery.sampleDays >= 200);

    assert.match(zhHtml, /<h1 id="toolsite-title">场外基金<span>盘中实时估值<\/span>查询<\/h1>/);
    assert.match(zhHtml, /大跌的时候，先来这里坐一会儿再决定卖不卖。/);
    assert.match(fund005827Html, /<h1 id="toolsite-title">易方达蓝筹精选混合（005827）<\/h1>/);

    const { app } = createFullP2AppHarness();
    assert.ok(app.calmBanner && app.dca108Stats && app.meditationOpen);
    assert.equal(typeof app.openMeditationRoom, 'function');
    assert.equal(typeof app.submitDca108Checkin, 'function');

    const vueSrc = fs.readFileSync(path.join(root, 'assets/vendor/vue-3.4.21.global.prod.js'), 'utf8');
    const vueCtx = {
        console, Math, Object, Array, String, Number, Boolean, RegExp, Date, JSON, Map, Set, Symbol, Error, TypeError, RangeError, SyntaxError, Promise, setTimeout, clearTimeout,
        document: { createElement: () => ({ set innerHTML(v) { this.textContent = v; }, textContent: '' }) }
    };
    vm.runInNewContext(vueSrc, vueCtx);
    const sharedTplMatch = zhHtml.match(/<script type="text\/x-template" id="zh-workspace-template">([\s\S]*?)<\/script>/);
    for (const [label, pageHtml, isFund] of [['zh/index.html', zhHtml, false], ['zh/fund/005827.html', fund005827Html, true]]) {
        const visible = pageHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        assert.equal(visible.includes('{{'), false, `${label} 裸 HTML 不应含 {{`);
        const appMatch = pageHtml.match(/<div id="app"[^>]*>([\s\S]*?)<\/div>\s*(?:<script type="text\/x-template" id="zh-workspace-template">|<!--build:zh-scripts-->)/);
        const mountedTemplate = isFund
            ? appMatch[1].replace(/(<div id="zh-ssr-snapshot"[\s\S]*?<!--\/build:ssr-snapshot-->\s*<\/div>)/, sharedTplMatch[1] + '\n$1')
            : appMatch[1].replace(/<div id="zh-ssr-snapshot"[\s\S]*?<!--\/build:ssr-snapshot-->\s*<\/div>/, sharedTplMatch[1]);
        const errors = [];
        vueCtx.Vue.compile(mountedTemplate, {
            decodeEntities: text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'),
            onError: err => errors.push(err)
        });
        assert.equal(errors.length, 0, `${label} Vue 编译报错: ${errors.map(e => e.message).join('; ')}`);
    }
});
