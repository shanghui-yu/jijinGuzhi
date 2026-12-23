const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const p1Source = fs.readFileSync(path.join(root, 'fund-p1.js'), 'utf8');
const featureSource = fs.readFileSync(path.join(root, 'fund-features.js'), 'utf8');
const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
const fund005827Html = fs.readFileSync(path.join(root, 'zh/fund/005827.html'), 'utf8');
const inlineScript = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
const fundIndexPayload = JSON.parse(fs.readFileSync(path.join(root, 'zh/fund-name-index.json'), 'utf8'));

function createP1Context() {
    const context = {
        Date, Math, JSON, Map, Set, Array, Number, String, Boolean, RegExp, Object,
        URLSearchParams, console
    };
    vm.runInNewContext(p1Source, context);
    return context.FundP1;
}

function createFullAppHarness() {
    const now = Date.parse('2026-11-25T20:35:00+08:00');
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
    vm.runInNewContext(featureSource + '\n' + p1Source + '\n' + inlineScript, context);
    return { app, context, now };
}

test('自托管 Tesseract 资源与全市场基金名称索引文件就绪且有效', () => {
    const tesseractDir = path.join(root, 'assets/vendor/tesseract');
    for (const rel of [
        'tesseract.min.js',
        'worker.min.js',
        'tesseract-core-simd-lstm.wasm.js',
        'tesseract-core-lstm.wasm.js',
        'lang-data/chi_sim.traineddata.gz',
        'lang-data/eng.traineddata.gz'
    ]) {
        const stat = fs.statSync(path.join(tesseractDir, rel));
        assert.ok(stat.size > 10000, `${rel} 应非空`);
    }
    for (const gzName of ['chi_sim.traineddata.gz', 'eng.traineddata.gz']) {
        const buf = fs.readFileSync(path.join(tesseractDir, 'lang-data', gzName));
        assert.equal(buf[0], 0x1f, `${gzName} 应以 gzip 魔数开头`);
        assert.equal(buf[1], 0x8b, `${gzName} 应以 gzip 魔数开头`);
    }
    assert.ok(Array.isArray(fundIndexPayload.funds) && fundIndexPayload.funds.length > 25000);
});

test('normalizeOcrFundName 与 28,437 只全市场模糊匹配准确率与耗时达标', () => {
    const p1 = createP1Context();
    assert.equal(p1.normalizeOcrFundName('金选 易方达蓝等精选混台...'), '易方达蓝筹精选混合');
    assert.equal(p1.normalizeOcrFundName('招商中证白洒指数(L0F)A 定投'), '招商中证白酒指数(LOF)A');
    assert.equal(p1.normalizeOcrFundName('华泰柏瑞0DII工TF联按C 持有'), '华泰柏瑞QDIIETF联接C');

    const t0 = Date.now();
    const matcher = p1.buildFundNameMatcher(fundIndexPayload.funds, ['005827', '161725', '012414', '320007', '008888']);
    const r1 = matcher.match('易方达蓝等精选...');
    const r2 = matcher.match('招商中证白洒指数(L0F)A');
    const r3 = matcher.match('招商中证白酒指数(LOF)C');
    const r4 = matcher.match('诺安成长混台A');
    const elapsed = Date.now() - t0;

    assert.equal(r1.code, '005827');
    assert.ok(r1.score >= 70);
    assert.equal(r2.code, '161725');
    assert.equal(r3.code, '012414');
    assert.equal(r4.code, '320007');
    assert.ok(elapsed < 900, `全市场匹配耗时应可控，实测 ${elapsed}ms`);
});

test('parseOcrHoldings 能过滤顶部总资产、配对两行收益、修正丢失负号并按市值反推投入', () => {
    const p1 = createP1Context();
    const matcher = p1.buildFundNameMatcher(fundIndexPayload.funds, ['005827', '161725', '008888']);
    const ocrResult = {
        width: 1080,
        height: 2200,
        words: [
            // 顶部状态栏（< 4% 高度）
            { text: '11:30', bbox: { x0: 40, y0: 20, x1: 120, y1: 48 } },
            // 总资产卡片
            { text: '总资产(元)', bbox: { x0: 60, y0: 140, x1: 240, y1: 170 } },
            { text: '98,765.43', bbox: { x0: 60, y0: 190, x1: 300, y1: 230 } },
            // 表头
            { text: '基金名称', bbox: { x0: 60, y0: 360, x1: 200, y1: 390 } },
            { text: '持有金额', bbox: { x0: 480, y0: 360, x1: 620, y1: 390 } },
            { text: '持有收益', bbox: { x0: 820, y0: 360, x1: 960, y1: 390 } },
            // 第一只基金（两行，正收益）
            { text: '金选 易方达蓝筹精选...', bbox: { x0: 60, y0: 440, x1: 420, y1: 472 } },
            { text: '11,280.00', bbox: { x0: 480, y0: 440, x1: 660, y1: 472 } },
            { text: '+1,280.00', bbox: { x0: 820, y0: 440, x1: 990, y1: 472 } },
            { text: '+12.80%', bbox: { x0: 840, y0: 485, x1: 990, y1: 515 } },
            // 第二只基金（负号在收益金额处被 OCR 漏掉，但第 2 行带负号百分比）
            { text: '招商中证白酒指数(L0F)A', bbox: { x0: 60, y0: 570, x1: 430, y1: 602 } },
            { text: '4,500.00', bbox: { x0: 500, y0: 570, x1: 660, y1: 602 } },
            { text: '500.00', bbox: { x0: 850, y0: 570, x1: 990, y1: 602 } },
            { text: '-10.00%', bbox: { x0: 850, y0: 614, x1: 990, y1: 644 } }
        ]
    };

    const rows = p1.parseOcrHoldings(ocrResult, matcher);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].code, '005827');
    assert.equal(rows[0].amount, 11280);
    assert.equal(rows[0].profit, 1280);

    const d0 = p1.deriveHoldingAmounts(rows[0], 'value');
    assert.equal(d0.valid, true);
    assert.equal(d0.costAmount, 10000);
    assert.equal(d0.cumulativeProfit, 1280);

    assert.equal(rows[1].code, '161725');
    assert.equal(rows[1].amount, 4500);
    assert.equal(rows[1].profit, -500);
    const d1 = p1.deriveHoldingAmounts(rows[1], 'value');
    assert.equal(d1.costAmount, 5000);
    assert.equal(d1.cumulativeProfit, -500);
});

test('parseTextHoldings 支持混合代码与名称多行解析', () => {
    const p1 = createP1Context();
    const matcher = p1.buildFundNameMatcher(fundIndexPayload.funds, ['005827', '161725']);
    const rows = p1.parseTextHoldings('005827 10000 +1280\n招商中证白酒指数(LOF)A, 4500, -500\n', matcher);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].code, '005827');
    assert.equal(rows[0].amount, 10000);
    assert.equal(rows[0].profit, 1280);
    assert.equal(rows[1].code, '161725');
    assert.equal(rows[1].amount, 4500);
    assert.equal(rows[1].profit, -500);
});

test('buildClosingReportData 与隐私模式文案生成正确（含沪深300对照、最赚最亏与高集中警告）', () => {
    const p1 = createP1Context();
    const data = p1.buildClosingReportData({
        date: '2026-11-25',
        metrics: [
            { code: '005827', name: '易方达蓝筹精选', hasValuation: true, estChangePercent: 1.85, dailyProfit: 185 },
            { code: '320007', name: '诺安成长混合', hasValuation: true, estChangePercent: -1.10, dailyProfit: -88 }
        ],
        summary: { totalDailyReturn: 0.62, totalDailyProfit: 97 },
        insights: { gainers: 1, losers: 1, best: { code: '005827', name: '易方达蓝筹精选', estChangePercent: 1.85, dailyProfit: 185 }, worst: { code: '320007', name: '诺安成长混合', estChangePercent: -1.10, dailyProfit: -88 } },
        benchmark: { name: '沪深300', changePercent: -0.25 },
        portfolioOverlap: {
            summary: {
                analyzedCount: 2,
                overlappedStockCount: 8,
                top1Stock: { name: '贵州茅台', totalPortfolioWeight: 10.61, fundCount: 2 },
                maxPair: { nameA: '易方达蓝筹精选', nameB: '易方达优质精选', weightOverlapPct: 35.55, limited: false }
            }
        },
        hideAmounts: true,
        isTradingTime: false,
        isOfficialAll: false
    });

    assert.equal(data.sessionLabel, '收盘日报');
    assert.match(data.beatLabel, /跑赢沪深300 \+0\.87%/);
    assert.equal(data.penetrationWarning.level, 'danger');
    assert.match(data.penetrationWarning.text, /贵州茅台.*10\.61%/);

    const text = p1.formatClosingReportText(data);
    assert.equal(text.includes('185'), false, '隐私模式下不得包含盈利元数');
    assert.equal(text.includes('97'), false, '隐私模式下不得包含总盈亏元数');
    assert.match(text, /\+0\.62%/);
    assert.match(text, /35\.5%/);
});

test('buildEveningRevealReport 合并本机与服务端 15:00 定格并计算精确净值偏差', () => {
    const p1 = createP1Context();
    const daytime = p1.buildEveningRevealReport({
        holdings: [{ code: '005827', name: '易方达蓝筹精选', shares: 1000, costAmount: 1200 }],
        fundArchive: { '005827': { days: [{ date: '2026-11-26', estimate: { nav: 1.335, percent: 0.46, quoteTime: '2026-11-26 14:30:00', source: 'sina' } }] } },
        officialFundNAVs: {},
        today: '2026-11-26',
        beijingHour: 14,
        isTradingDay: true
    });
    assert.equal(daytime.phase, 'daytime_armed');
    assert.match(daytime.headline, /20:30/);

    const evening = p1.buildEveningRevealReport({
        holdings: [
            { code: '005827', name: '易方达蓝筹精选', shares: 1000, costAmount: 1200 },
            { code: '161725', name: '招商中证白酒', shares: 2000, costAmount: 1800 }
        ],
        fundArchive: {
            '005827': { days: [{ date: '2026-11-26', estimate: { nav: 1.3350, percent: 0.46, quoteTime: '2026-11-26 15:00:00', source: 'sina' } }] }
        },
        officialFundNAVs: {
            '005827': { gsz: 1.3300, gszzl: 0.08, valueDate: '2026-11-26', source: 'official' },
            '161725': { gsz: 0.9100, gszzl: 1.11, valueDate: '2026-11-26', source: 'official' }
        },
        getServerReview: code => code === '161725'
            ? { liveReview: [{ date: '2026-11-26', estNav: 0.9050, estPct: 0.56, estTime: '2026-11-26 15:00:00', estSource: 'server-close' }] }
            : null,
        today: '2026-11-26',
        beijingHour: 20,
        isTradingDay: true
    });

    assert.equal(evening.phase, 'reconciled');
    assert.equal(evening.pairedCount, 2);
    // 005827: 1000 * (1.330 - 1.335) = -5.00; 161725: 2000 * (0.910 - 0.905) = +10.00 -> net +5.00
    assert.equal(evening.totalProfitDiffYuan, 5);
    const f005827 = evening.items.find(x => x.code === '005827');
    assert.equal(f005827.estOrigin, '本机采样');
    assert.ok(Math.abs(f005827.deviationPct - ((1.335 / 1.33 - 1) * 100)) < 1e-9);
    const f161725 = evening.items.find(x => x.code === '161725');
    assert.equal(f161725.estOrigin, '15:00定格');
});

test('Nginx 配置与 Python 刷新脚本满足 P1 需求且 Vue 3 模板零错误编译', () => {
    const nginxConf = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');
    assert.match(nginxConf, /location\s*=\s*\/zh\/fund-name-index\.json/);
    assert.match(nginxConf, /location\s*~\*\s*\\\.traineddata\\\.gz\$[\s\S]*?gzip\s+off;/);
    assert.match(nginxConf, /location\s*~\*\s*\\\.wasm\$/);

    const pyScript = fs.readFileSync(path.join(root, 'deployment/refresh-fund-pages.py'), 'utf8');
    assert.match(pyScript, /def refresh_fund_name_index/);
    assert.match(pyScript, /prev_hist\s*=/);

    const { app } = createFullAppHarness();
    assert.ok(app.ocrImportOpen && app.reportCardOpen);
    assert.equal(typeof app.openOcrImport, 'function');
    assert.equal(typeof app.openReportCard, 'function');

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
