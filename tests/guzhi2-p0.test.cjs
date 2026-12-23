const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
const fund005827Html = fs.readFileSync(path.join(root, 'zh/fund/005827.html'), 'utf8');
const featureSource = fs.readFileSync(path.join(root, 'fund-features.js'), 'utf8');
const inlineScript = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');

function createAppHarness() {
    const now = Date.parse('2026-11-25T11:00:00+08:00');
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
    vm.runInNewContext(featureSource + '\n' + inlineScript, context);
    return { app, context, now };
}

test('静态 HTML 壳层不含裸 {{ }} 模板，且包含全部 60 只精选基金 SSR 快照', () => {
    const stripScripts = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    for (const [label, html] of [['zh/index.html', zhHtml], ['zh/fund/005827.html', fund005827Html]]) {
        const visible = stripScripts(html);
        assert.equal(visible.includes('{{'), false, `${label} 裸 HTML 不应包含 {{`);
        assert.equal(visible.includes('}}'), false, `${label} 裸 HTML 不应包含 }}`);
    }
    assert.doesNotMatch(stripScripts(zhHtml), /等待数据/);
    const { app } = createAppHarness();
    assert.equal(app.HOT_FUNDS_CATALOG.length, 60);
    const ssrMatch = zhHtml.match(/<div id="zh-ssr-snapshot"[\s\S]*?<!--\/build:ssr-snapshot-->/);
    assert.ok(ssrMatch, 'zh/index.html 应包含 #zh-ssr-snapshot 区块');
    for (const item of app.HOT_FUNDS_CATALOG) {
        assert.ok(ssrMatch[0].includes(item.code), `SSR 快照应包含基金 ${item.code}`);
    }
});

test('seedFromCatalogSnapshot 预热结构缓存与复盘记录，并支持本地+服务端实盘合并', () => {
    const { app, context, now } = createAppHarness();
    const count = context.seedFromCatalogSnapshot({
        version: 1,
        latestNavDate: '2026-11-25',
        funds: {
            '005827': {
                code: '005827',
                name: '易方达蓝筹精选混合',
                ftype: '混合型-偏股',
                stockRatio: 92.5,
                disclosure: {
                    date: '2026-09-30',
                    rows: [{ code: '600519', name: '贵州茅台', weight: 6.37, symbol: 'sh600519', txSymbol: 'sh600519', market: 'CN' }]
                },
                calibration: { mode: 'holdings', sampleDays: 30, beta1: 1.0, beta2: 0.1, r2: 0.91, mae30: 0.25, mae10: 0.22, maePrior: 0.27, driftSuspected: false, confidence: 'high', calibratedAt: now },
                backtestReview: {
                    mode: 'holdings', sampleDays: 2, r2: 0.91, mae: 0.25, hitRate05: 100, maxAbsDev: 0.3,
                    days: [
                        { date: '2026-11-25', estPct: -0.4, officialPct: -0.51, deviation: 0.11 },
                        { date: '2026-11-24', estPct: 0.8, officialPct: 0.72, deviation: 0.08 }
                    ]
                },
                liveReview: [
                    { date: '2026-11-25', estNav: 1.3310, estPct: -0.35, estTime: '2026-11-25 15:00:00', estSource: 'sina', officialNav: 1.3289, officialPct: -0.51, deviation: 0.158 },
                    { date: '2026-11-24', estNav: 1.3400, estPct: 0.90, estTime: '2026-11-24 15:00:00', estSource: 'sina', officialNav: 1.3357, officialPct: 0.50, deviation: 0.322 }
                ]
            }
        }
    });
    assert.equal(count, 1);
    assert.equal(context.getCachedStructuralProfile('005827', now).disclosure.rows[0].code, '600519');

    app.notifySnapshotLoaded();
    app.detailCode.value = '005827';
    assert.equal(app.detailBacktestReview.value.sampleDays, 2);
    assert.equal(app.combinedReviewStats.value.count, 2);

    // 本地已有同日采样时，本地优先覆盖服务端记录
    app.recordObservation('005827', {
        source: 'smart-holdings', valueDate: '2026-11-25', gztime: '2026-11-25 14:59:00', gsz: 1.3295, gszzl: -0.47, receivedAt: now
    });
    app.recordObservation('005827', {
        source: 'official', valueDate: '2026-11-25', gsz: 1.3289, gszzl: -0.51, receivedAt: now
    });
    const merged = app.combinedReviewRows.value;
    assert.equal(merged.length, 2);
    assert.equal(merged[0].origin, 'local');
    assert.equal(merged[1].origin, 'server');
});

test('calibrateFundRegression 返回 30 日拟合明细 backtestDays、命中率与最大偏差', () => {
    const { context } = createAppHarness();
    const fundReturns = {};
    const primarySeries = {};
    for (let i = 1; i <= 20; i++) {
        const d = `2026-10-${String(i).padStart(2, '0')}`;
        primarySeries[d] = i % 2 === 0 ? 1.0 : -1.0;
        fundReturns[d] = primarySeries[d] * 0.95;
    }
    const cal = context.calibrateFundRegression({ mode: 'etf', fundReturns, primarySeries, today: '2026-11-01' });
    assert.equal(cal.sampleDays, 20);
    assert.equal(cal.backtestDays.length, 20);
    assert.equal(cal.backtestDays[0].date, '2026-10-20');
    assert.equal(cal.hitRate05, 100);
    assert.ok(cal.maxAbsDev < 0.5);
});

test('榜单与详情页估值保持统一，详情刷新后同步更新榜单行', async () => {
    const { app, context, now } = createAppHarness();
    const today = context.formatDate(now);
    app.hotBoard.value = [
        { code: '005827', name: '易方达蓝筹精选混合', percent: 0.75, isOfficial: false, time: '11:00', hasData: true }
    ];
    app.boardEstimates['005827'] = {
        code: '005827', name: '易方达蓝筹精选混合', source: 'sina', valueDate: today,
        gztime: `${today} 11:00:00`, dwjz: 1.3289, gsz: 1.3389, gszzl: 0.75, receivedAt: now
    };
    context.fetchFundEstimate = async (code, onData) => {
        await Promise.resolve();
        const updated = {
            code, name: '易方达蓝筹精选混合', source: 'smart-holdings', valueDate: today,
            gztime: `${today} 11:00:10`, dwjz: 1.3289, gsz: 1.3387, gszzl: 0.74, receivedAt: now + 1000
        };
        onData(updated);
        return updated;
    };
    context.fetchFundMobileData = async () => { throw new Error('skip'); };

    app.openFundByCode('005827', false);
    // 打开瞬间直接承接榜单的 +0.75%
    assert.equal(app.detailEstimate.value.estimate.percent, 0.75);
    await new Promise(r => setTimeout(r, 20));
    // 单只刷新出 +0.74% 后，榜单和详情同步收敛到 +0.74%
    assert.equal(app.detailEstimate.value.estimate.percent, 0.74);
    assert.equal(app.hotBoard.value[0].percent, 0.74);
});

test('Nginx 301 重定向配置与 about.html 数量文案准确', () => {
    const nginxConf = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');
    assert.match(nginxConf, /location\s*=\s*\/zh\/tools\s*\{\s*return 301 https:\/\/113688\.xyz\/tools\/;/);
    assert.match(nginxConf, /location\s*~\s*\^\/zh\/tools\/\(\.\*\)\$\s*\{\s*return 301 https:\/\/113688\.xyz\/tools\/\$1\$is_args\$args;/);
    assert.match(nginxConf, /location\s*=\s*\/zh\/learn\s*\{\s*return 301 https:\/\/113688\.xyz\/learn\/;/);
    assert.match(nginxConf, /location\s*=\s*\/zh\/fund-catalog-snapshot\.json/);

    const aboutHtml = fs.readFileSync(path.join(root, 'about.html'), 'utf8');
    assert.match(aboutHtml, /11 篇文章/);
    assert.match(aboutHtml, /19 个英文理财计算器/);
});

test('Vue 3 运行时模板编译器能无错编译替换后的 zh/index.html 与 005827 基金页', () => {
    const vueSrc = fs.readFileSync(path.join(root, 'assets/vendor/vue-3.4.21.global.prod.js'), 'utf8');
    const vueCtx = {
        console, Math, Object, Array, String, Number, Boolean, RegExp, Date, JSON, Map, Set, Symbol, Error, TypeError, RangeError, SyntaxError, Promise, setTimeout, clearTimeout,
        document: { createElement: () => ({ set innerHTML(v) { this.textContent = v; }, textContent: '' }) }
    };
    vm.runInNewContext(vueSrc, vueCtx);
    assert.equal(typeof vueCtx.Vue.compile, 'function');

    const sharedTplMatch = zhHtml.match(/<script type="text\/x-template" id="zh-workspace-template">([\s\S]*?)<\/script>/);
    assert.ok(sharedTplMatch, 'zh/index.html 应包含共享 #zh-workspace-template');
    for (const [label, pageHtml, isFund] of [['zh/index.html', zhHtml, false], ['zh/fund/005827.html', fund005827Html, true]]) {
        const appMatch = pageHtml.match(/<div id="app"[^>]*>([\s\S]*?)<\/div>\s*(?:<script type="text\/x-template" id="zh-workspace-template">|<!--build:zh-scripts-->)/);
        assert.ok(appMatch, `${label} 应包含 #app`);
        const mountedTemplate = isFund
            ? appMatch[1].replace(/(<div id="zh-ssr-snapshot"[\s\S]*?<!--\/build:ssr-snapshot-->\s*<\/div>)/, sharedTplMatch[1] + '\n$1')
            : appMatch[1].replace(/<div id="zh-ssr-snapshot"[\s\S]*?<!--\/build:ssr-snapshot-->\s*<\/div>/, sharedTplMatch[1]);
        const errors = [];
        const renderFn = vueCtx.Vue.compile(mountedTemplate, {
            decodeEntities: text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'),
            onError: err => errors.push(err)
        });
        assert.equal(errors.length, 0, `${label} Vue 模板编译不应报错: ${errors.map(e => e.message).join('; ')}`);
        assert.equal(typeof renderFn, 'function', `${label} 应编译生成 render 函数`);
    }
});
