const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const calmHtml = fs.readFileSync(path.join(root, 'zh/calm.html'), 'utf8');
const calmCss = fs.readFileSync(path.join(root, 'zh/calm.css'), 'utf8');
const calmAppSrc = fs.readFileSync(path.join(root, 'zh/calm-app.js'), 'utf8');
const calm3dSrc = fs.readFileSync(path.join(root, 'zh/calm-3d.js'), 'utf8');
const calmSitterSrc = fs.readFileSync(path.join(root, 'zh/calm-sitter.js'), 'utf8');
const calmCrowdSrc = fs.readFileSync(path.join(root, 'zh/calm-crowd.js'), 'utf8');
const calmChantSrc = fs.readFileSync(path.join(root, 'zh/calm-chant.js'), 'utf8');
const p2Source = fs.readFileSync(path.join(root, 'fund-p2.js'), 'utf8');
const p1Source = fs.readFileSync(path.join(root, 'fund-p1.js'), 'utf8');
const featureSource = fs.readFileSync(path.join(root, 'fund-features.js'), 'utf8');
const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
const zhAppSrc = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
const fund005827Html = fs.readFileSync(path.join(root, 'zh/fund/005827.html'), 'utf8');
const sitemapXml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const sitemapZhXml = fs.readFileSync(path.join(root, 'sitemap-zh.xml'), 'utf8');
const sitemapPagesXml = fs.readFileSync(path.join(root, 'sitemap-pages.xml'), 'utf8');
const snapshotJson = fs.readFileSync(path.join(root, 'zh/fund-catalog-snapshot.json'), 'utf8');

const EXTERNAL_CDN_RE = /https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|esm\.sh|cdn\.skypack\.dev|ajax\.googleapis\.com|stackpath\.bootstrapcdn\.com)/i;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function createZhAppHarness() {
    const now = Date.parse('2026-12-01T14:30:00+08:00');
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
            getItem: k => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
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
    vm.runInNewContext(featureSource + '\n' + p1Source + '\n' + p2Source + '\n' + zhAppSrc, context);
    return { app, context, storage };
}

function createStubElement(tag = 'div', id = '') {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    let htmlValue = '';
    const el = {
        tagName: tag.toUpperCase(),
        id,
        value: '',
        textContent: '',
        get innerHTML() { return htmlValue; },
        set innerHTML(v) {
            htmlValue = String(v);
            if (htmlValue === '') el.children.length = 0;
        },
        hidden: false,
        disabled: false,
        children: [],
        style: {
            setProperty(k, v) { this[k] = v; },
            removeProperty(k) { delete this[k]; }
        },
        dataset: {},
        classList: {
            add(...cs) { cs.forEach(c => classes.add(c)); },
            remove(...cs) { cs.forEach(c => classes.delete(c)); },
            toggle(c, force) {
                const next = force === undefined ? !classes.has(c) : Boolean(force);
                if (next) classes.add(c); else classes.delete(c);
                return next;
            },
            contains: c => classes.has(c)
        },
        setAttribute(k, v) {
            attrs.set(k, String(v));
            if (k.startsWith('data-')) {
                const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
                el.dataset[camel] = String(v);
            }
        },
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        removeAttribute: k => attrs.delete(k),
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        removeEventListener() {},
        dispatchEvent(ev) {
            for (const fn of (listeners.get(ev.type) || [])) fn(ev);
        },
        appendChild(child) {
            el.children.push(child);
            return child;
        },
        remove() {},
        get firstElementChild() { return el.children[0] || null; },
        focus() {}
    };
    return el;
}

test('zh/calm.html SEO 元信息、JSON-LD、零外部 CDN、零 emoji 与核心自托管引用完整', () => {
    assert.match(calmHtml, /<link rel="canonical" href="https:\/\/113688\.xyz\/zh\/calm\.html">/);
    assert.match(calmHtml, /<title>[^<]*静坐室[^<]*<\/title>/);
    assert.match(calmHtml, /<meta name="description" content="[^"]{40,220}">/);
    assert.match(calmHtml, /<meta property="og:url" content="https:\/\/113688\.xyz\/zh\/calm\.html">/);
    assert.match(calmHtml, /<meta name="twitter:card" content="summary_large_image">/);

    const ldMatch = calmHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, 'zh/calm.html 必须包含 JSON-LD 结构化数据');
    const jsonLd = JSON.parse(ldMatch[1]);
    assert.equal(jsonLd['@type'], 'WebApplication');
    assert.equal(jsonLd.url, 'https://113688.xyz/zh/calm.html');
    assert.equal(jsonLd.isAccessibleForFree, true);

    // 零外部 CDN，且所有样式与脚本均自托管
    assert.equal(EXTERNAL_CDN_RE.test(calmHtml), false, 'zh/calm.html 不得引用任何外部 CDN');
    assert.equal(EXTERNAL_CDN_RE.test(calmCss), false, 'zh/calm.css 不得引用任何外部 CDN');
    for (const m of calmHtml.matchAll(/<(?:script|link)\b[^>]+(?:src|href)="([^"]+)"/gi)) {
        const assetUrl = m[1];
        if (assetUrl.startsWith('data:')) continue;
        if (/^https?:\/\//i.test(assetUrl)) {
            assert.ok(assetUrl.startsWith('https://113688.xyz/'), `禁止外部域名资源: ${assetUrl}`);
        }
    }

    assert.match(calmHtml, /<link rel="stylesheet" href="\/assets\/fonts\.css">/);
    assert.match(calmHtml, /<link rel="stylesheet" href="\/zh\/calm\.css\?v=\d{8}">/);
    assert.match(calmHtml, /<script src="\/fund-p2\.js" defer><\/script>/);
    assert.match(calmHtml, /<script src="\/zh\/calm-app\.js\?v=\d{8}" defer><\/script>/);

    // <body> 零 emoji、单 h1、返回 /zh/、2D fallback 与 3D 舞台结构齐全
    const bodyHtml = calmHtml.slice(calmHtml.indexOf('<body'));
    assert.equal(EMOJI_RE.test(bodyHtml), false, 'zh/calm.html <body> 不得包含 emoji');
    assert.equal((calmHtml.match(/<h1\b/gi) || []).length, 1, 'zh/calm.html 应恰好包含 1 个 <h1>');
    assert.match(calmHtml, /href="\/zh\/"/);
    assert.match(calmHtml, /id="calm-canvas-host"/);
    assert.match(calmHtml, /id="calm-fallback-stage"/);
    assert.match(calmHtml, /id="calm-room-select"/);
    assert.match(calmHtml, /id="calm-start-btn"/);
    assert.match(calmHtml, /id="calm-mode-btn"/);
    assert.match(calmHtml, /id="calm-hud-toggle"/);
});

test('zh/calm-3d.js ESM 语法有效、仅导入自托管 Three.js r169，且 reducedMotion 与无 WebGL 降级安全无报错', async () => {
    // 1. Node ESM 语法检查
    for (const file of ['calm-3d.js', 'calm-sitter.js', 'calm-crowd.js', 'calm-chant.js']) {
        execFileSync(process.execPath, ['--check', path.join(root, 'zh', file)], { encoding: 'utf8' });
    }

    // 2. 自托管 Three.js 引用与零外部 CDN
    const threeVendorPath = path.join(root, 'assets/vendor/three-0.169.0.module.min.js');
    assert.equal(fs.existsSync(threeVendorPath), true, '自托管 Three.js r169 应存在');
    assert.match(calm3dSrc, /import \* as THREE from '\/assets\/vendor\/three-0\.169\.0\.module\.min\.js';/);
    assert.equal(EXTERNAL_CDN_RE.test(calm3dSrc + calmSitterSrc + calmCrowdSrc + calmChantSrc), false, '3D 场景与人物模块不得引用外部 CDN');
    assert.match(calm3dSrc, /export function createCalmScene\(/);
    assert.match(calm3dSrc, /Math\.min\(window\.devicePixelRatio \|\| 1,\s*2\)/);
    assert.match(calm3dSrc, /webglcontextlost/);

    // 3. 在 Node 中真实加载 ESM 并验证 reducedMotion: true 与无 DOM/WebGL 降级契约
    const threeFileUrl = pathToFileURL(threeVendorPath).href;
    const toDataUrl = src => `data:text/javascript;base64,${Buffer.from(src.replace(
        "'/assets/vendor/three-0.169.0.module.min.js'",
        JSON.stringify(threeFileUrl)
    ), 'utf8').toString('base64')}`;
    const sitterUrl = toDataUrl(calmSitterSrc);
    const link = (src, file, url) => {
        const out = src.replace(new RegExp(`'/zh/${file}\\.js\\?v=\\d{8}'`), JSON.stringify(url));
        assert.notEqual(out, src, `应带版本号引用 ${file}.js`);
        return out;
    };
    const crowdUrl = toDataUrl(link(calmCrowdSrc, 'calm-sitter', sitterUrl));
    const sceneSrc = link(link(calm3dSrc, 'calm-sitter', sitterUrl), 'calm-crowd', crowdUrl);
    const mod = await import(toDataUrl(sceneSrc));
    assert.equal(typeof mod.createCalmScene, 'function');

    // 小行者：走完栈桥 → 行礼 → 坐上蒲团，全程坐标有效；圆满后浮起、蒲团回弹
    const THREE = await import(threeFileUrl);
    const { createSitter } = await import(sitterUrl);
    const sitter = createSitter({
        path: [new THREE.Vector3(3, 0.3, -3), new THREE.Vector3(1.3, 0.3, 0), new THREE.Vector3(0, 0.3, 1)],
        seatHeight: 0.216,
        blushTex: null
    });
    const play = (seconds, s) => {
        for (let i = 0; i < seconds * 60; i++) sitter.update(1 / 60, s);
        sitter.root.traverse(o => {
            const pos = o.geometry && o.geometry.getAttribute('position');
            if (pos) assert.ok(pos.array.every(Number.isFinite), '人物顶点不得出现 NaN');
        });
    };
    play(1, { breath: 0.3, meditating: false, completed: false });
    assert.equal(sitter.seated, false, '开场应在走路，尚未入座');
    play(14, { breath: 0.3, meditating: false, completed: false });
    assert.equal(sitter.seated, true, '应已坐上蒲团');
    assert.ok(sitter.weight > 0.99);
    play(4, { breath: 0.8, meditating: true, completed: false });
    play(6, { breath: 0.8, meditating: false, completed: true });
    assert.ok(sitter.root.position.y > 0.4, '圆满后应浮起');
    assert.ok(sitter.weight < 0.01, '浮起后蒲团应回弹');

    let unavailableCalls = 0;
    const ctrlReduced = mod.createCalmScene(
        { clientWidth: 1440, clientHeight: 900 },
        { reducedMotion: true, onWebGLUnavailable: () => { unavailableCalls += 1; } }
    );
    assert.equal(ctrlReduced.mode, 'fallback');
    assert.equal(unavailableCalls, 1);

    // 所有控制器方法均应存在且可安全调用不抛错
    for (const method of ['setBreath', 'setSitters', 'triggerChimeRipple', 'setCompleted', 'setPaused', 'resize', 'dispose']) {
        assert.equal(typeof ctrlReduced[method], 'function', `fallback controller 应提供 ${method}()`);
    }
    assert.doesNotThrow(() => {
        ctrlReduced.setBreath('inhale', 0.5, true);
        ctrlReduced.setSitters([{ alias: '青松', isSelf: true }]);
        ctrlReduced.triggerChimeRipple(1.1);
        ctrlReduced.setCompleted(true);
        ctrlReduced.setPaused(true);
        ctrlReduced.resize();
        ctrlReduced.dispose();
    });

    // 无容器/无 DOM 时同样优雅降级
    const ctrlNoDom = mod.createCalmScene(null, {
        reducedMotion: false,
        onWebGLUnavailable: () => { unavailableCalls += 1; }
    });
    assert.equal(ctrlNoDom.mode, 'fallback');
    assert.equal(unavailableCalls, 2);
});

test('zh/calm-app.js 语法有效、支持共享存储/?code=/API 生命周期与 2D 降级运行无报错', async () => {
    execFileSync(process.execPath, ['--check', path.join(root, 'zh/calm-app.js')], { encoding: 'utf8' });
    assert.equal(EXTERNAL_CDN_RE.test(calmAppSrc), false, 'zh/calm-app.js 不得引用外部 CDN');

    // 关键契约源码校验
    assert.match(calmAppSrc, /jijin_zen_profile_v1/);
    assert.match(calmAppSrc, /fund_estimate_holdings_v1/);
    assert.match(calmAppSrc, /\/api\/meditation\/status/);
    assert.match(calmAppSrc, /\/api\/meditation\/heartbeat/);
    assert.match(calmAppSrc, /\/api\/meditation\/complete/);
    assert.match(calmAppSrc, /\/api\/meditation\/leave/);
    assert.match(calmAppSrc, /params\.get\('code'\)/);
    assert.match(calmAppSrc, /import\('\/zh\/calm-3d\.js\?v=\d{8}'\)/);
    assert.match(calmAppSrc, /import\('\/zh\/calm-chant\.js\?v=\d{8}'\)/);
    // 四个模块与样式必须用同一个版本号，否则浏览器会混用新旧缓存
    const versions = new Set([calmHtml, calmAppSrc, calm3dSrc, calmCrowdSrc]
        .flatMap(src => [...src.matchAll(/\/zh\/calm[\w-]*\.(?:js|css)\?v=(\d{8})/g)].map(m => m[1])));
    assert.equal(versions.size, 1, `静坐室资源版本号不一致: ${[...versions]}`);
    assert.match(calmAppSrc, /prefers-reduced-motion:\s*reduce/);
    assert.match(calmAppSrc, /sendBeacon/);

    // VM 端到端运行：携带 ?code=161725&pct=-3.20 + 本地持仓 + 模拟离线 404 API + reducedMotion 2D 降级
    const storage = new Map([
        ['fund_estimate_holdings_v1', JSON.stringify([
            { code: '161725', name: '招商中证白酒指数(LOF)A', shares: 2000, costPrice: 1.0, costAmount: 2000 },
            { code: '005827', name: '易方达蓝筹精选混合', shares: 1500, costPrice: 1.5, costAmount: 2250 }
        ])],
        ['jijin_zen_profile_v1', JSON.stringify({
            sid: 'zen_test_sync',
            alias: '山间青松',
            avatar: 2,
            resistedCount: 3,
            totalSessions: 4
        })]
    ]);

    const elements = new Map();
    const getOrCreateEl = (id, tag = 'div') => {
        if (!elements.has(id)) elements.set(id, createStubElement(tag, id));
        return elements.get(id);
    };
    const bodyEl = createStubElement('body');
    const fetchedUrls = [];
    const errors = [];

    const win = {
        innerWidth: 1440,
        innerHeight: 900,
        location: {
            href: 'https://113688.xyz/zh/calm.html?code=161725&pct=-3.20',
            pathname: '/zh/calm.html',
            search: '?code=161725&pct=-3.20'
        },
        history: { replaceState() {} },
        matchMedia: query => ({ matches: query.includes('prefers-reduced-motion') }),
        addEventListener() {},
        removeEventListener() {},
        setTimeout: () => 1,
        clearTimeout() {},
        setInterval: () => 1,
        clearInterval() {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame() {}
    };

    const doc = {
        readyState: 'complete',
        hidden: false,
        body: bodyEl,
        getElementById: id => getOrCreateEl(id, id === 'calm-room-select' ? 'select' : 'div'),
        querySelectorAll: () => [],
        createElement: tag => createStubElement(tag),
        addEventListener() {},
        removeEventListener() {}
    };

    const context = {
        window: win,
        document: doc,
        navigator: { sendBeacon: () => true },
        localStorage: {
            getItem: k => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        URL, URLSearchParams, Blob, Date, Math, JSON, Map, Set, Array, Number, String, Boolean, RegExp, Object,
        performance: { now: () => 100 },
        setTimeout: () => 1,
        clearTimeout() {},
        setInterval: () => 1,
        clearInterval() {},
        console: {
            warn: (...args) => errors.push(args.join(' ')),
            error: (...args) => errors.push(args.join(' '))
        },
        fetch: async url => {
            fetchedUrls.push(String(url));
            if (String(url).includes('fund-catalog-snapshot.json')) {
                return { ok: true, status: 200, json: async () => JSON.parse(snapshotJson) };
            }
            return { ok: false, status: 404, json: async () => ({}) };
        }
    };
    win.localStorage = context.localStorage;
    win.document = doc;
    win.navigator = context.navigator;
    win.URL = URL;
    win.URLSearchParams = URLSearchParams;
    win.fetch = context.fetch;

    vm.runInNewContext(p2Source, context);
    win.FundP2 = context.FundP2;
    vm.runInNewContext(calmAppSrc, context);

    // 等待异步 snapshot 与 presence 404 微任务完成
    await new Promise(resolve => setTimeout(resolve, 25));

    assert.equal(errors.length, 0, `calm-app.js 运行期不应产生 console 报错: ${errors.join('; ')}`);
    assert.equal(bodyEl.dataset.renderMode, 'fallback', 'reduced-motion 应切换至 2D fallback 模式');
    assert.equal(elements.get('calm-mode-label').textContent, '2D');
    assert.equal(elements.get('calm-fallback-stage').getAttribute('aria-hidden'), 'false');
    assert.equal(elements.get('calm-self-alias').textContent, '山间青松');
    assert.equal(elements.get('calm-room-select').value, '161725');
    assert.match(elements.get('calm-context-name').textContent, /161725/);
    assert.equal(elements.get('calm-context-pct').textContent, '-3.20%');
    assert.ok(fetchedUrls.some(u => u.includes('/zh/fund-catalog-snapshot.json')));
    assert.ok(fetchedUrls.some(u => u.includes('/api/meditation/status?room=161725')));
    assert.equal(elements.get('calm-lines-grid').children.length, 3, '应渲染 3 条清醒事实');
    const line2Text = elements.get('calm-lines-grid').children[1].children[1].textContent;
    assert.match(line2Text, /回撤|交易日/, `第 2 条应包含 161725 的历史回撤回本事实，实际: ${line2Text}`);
});

test('主站 /zh/ 入口链接、calmRoomUrl 助手、基金单页、Vue 3 编译与 Sitemap 全面接入 /zh/calm.html', () => {
    // 1. zh/zh-app.js calmRoomUrl 行为与向后兼容
    const { app } = createZhAppHarness();
    assert.equal(typeof app.calmRoomUrl, 'function');
    assert.equal(app.calmRoomUrl(), '/zh/calm.html');
    assert.equal(app.calmRoomUrl('all'), '/zh/calm.html');
    assert.equal(app.calmRoomUrl('005827'), '/zh/calm.html?code=005827');
    assert.equal(app.calmRoomUrl('161725', -3.4), '/zh/calm.html?code=161725&pct=-3.40');
    assert.equal(app.calmRoomUrl('all', -2.15), '/zh/calm.html?pct=-2.15');
    assert.equal(app.calmRoomUrl('invalid', 'NaN'), '/zh/calm.html');
    // 原有静坐室兼容接口完整保留
    assert.equal(typeof app.openMeditationRoom, 'function');
    assert.ok(app.meditationOpen && app.calmBanner && app.meditationOtherLiveCount);

    // 2. zh/index.html 三个入口均指向 /zh/calm.html 且零 emoji
    assert.match(zhHtml, /<a class="header-calm-link" :href="calmRoomUrl\(\)" href="\/zh\/calm\.html" title="进入 3D 东方水镜静坐室">静坐室<\/a>/);
    assert.match(zhHtml, /<a class="btn btn-primary" :href="calmRoomUrl\(calmBanner\.focusCode, calmBanner\.dropPct\)"[^>]*>进入 3D 静坐室<\/a>/);
    assert.match(zhHtml, /<a class="btn-add-to-watchlist" v-if="detailCode" :href="calmRoomUrl\(detailCode\)"[^>]*>/);
    const zhBody = zhHtml.slice(zhHtml.indexOf('<body>'), zhHtml.indexOf('<script src="/assets/vendor/vue'));
    assert.equal(EMOJI_RE.test(zhBody), false, 'zh/index.html <body> 不得残留 emoji');

    // 3. 构建生成的基金详情静态页同样包含 /zh/calm.html 入口
    assert.match(fund005827Html, /class="header-calm-link" :href="calmRoomUrl\(\)" href="\/zh\/calm\.html"/);

    // 4. sitemap-zh.xml、sitemap-pages.xml 均已收录 https://113688.xyz/zh/calm.html，且 sitemap.xml 指向 sitemap-zh.xml
    const expectedEntryRe = /<loc>https:\/\/113688\.xyz\/zh\/calm\.html<\/loc>\s*<lastmod>2026-12-01<\/lastmod>\s*<changefreq>monthly<\/changefreq>\s*<priority>0\.7<\/priority>/;
    assert.match(sitemapXml, /<loc>https:\/\/113688\.xyz\/sitemap-zh\.xml<\/loc>/, 'sitemap.xml 索引应包含 sitemap-zh.xml');
    assert.match(sitemapZhXml, expectedEntryRe, 'sitemap-zh.xml 应包含 /zh/calm.html 条目');
    assert.match(sitemapPagesXml, expectedEntryRe, 'sitemap-pages.xml 应包含 /zh/calm.html 条目');
});
