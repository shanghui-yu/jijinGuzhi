const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const featureSource = fs.readFileSync(path.join(root, 'fund-features.js'), 'utf8');
const p1Source = fs.readFileSync(path.join(root, 'fund-p1.js'), 'utf8');
const p2Source = fs.readFileSync(path.join(root, 'fund-p2.js'), 'utf8');
const p1Css = fs.readFileSync(path.join(root, 'fund-p1.css'), 'utf8');
const p2Css = fs.readFileSync(path.join(root, 'fund-p2.css'), 'utf8');
const screenerCss = fs.readFileSync(path.join(root, 'fund-screener.css'), 'utf8');
const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
const inlineScript = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
const fundIndexPayload = JSON.parse(fs.readFileSync(path.join(root, 'zh/fund-name-index.json'), 'utf8'));

function createAuditHarness(isoTime = '2026-11-26T13:37:00+08:00', { initialStorage = {}, location = null } = {}) {
    const now = Date.parse(isoTime);
    const storage = new Map(Object.entries(initialStorage));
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
            getItem: k => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        window: { location, addEventListener() {}, removeEventListener() {}, history: { pushState() {} } },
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
    return { app, context, storage, now };
}

test('A1: applyCatalogSnapshot 在交易日盘中将昨日快照明确标为 snapshot 并置灰降权', () => {
    const { app, context } = createAuditHarness('2026-11-26T13:37:00+08:00');
    app.applyCatalogSnapshot({
        version: 1,
        latestNavDate: '2026-11-25',
        funds: {
            '005827': { code: '005827', name: '易方达蓝筹精选混合', nav: 1.3289, navDate: '2026-11-25', navChangeNum: -0.51 }
        }
    });
    assert.equal(app.hotBoardDataSource.value, 'snapshot');
    assert.equal(app.hotBoard.value.some(r => r.isSnapshotFallback), true);
    assert.equal(context.FundP2.shouldHighlightCalmBanner({
        hotBoardStats: { avg: -2.67 },
        hotBoardIsSnapshotFallback: true
    }).active, false, '昨日快照跌幅不应误触发今日回撤静坐横幅');
    assert.match(zhHtml, /昨日收盘快照/);
    assert.match(screenerCss, /\.hotboard-list\.is-snapshot-fallback \.hotboard-item-wrap/);
});

test('A2: 北京时间盘中 20:30 净值揭晓目标日期锚定当日且分离昨日对账结果', () => {
    const { context } = createAuditHarness('2026-11-26T13:37:00+08:00');
    const report = context.FundP1.buildEveningRevealReport({
        holdings: [
            { code: '005827', name: '易方达蓝筹精选混合', shares: 1000, costAmount: 1300 },
            { code: '008888', name: '华夏芯片ETF联接C', shares: 1000, costAmount: 1300 }
        ],
        fundArchive: {
            '005827': { days: [{ date: '2026-11-25', estimate: { nav: 1.335, percent: -0.05 }, official: { nav: 1.3289, percent: -0.51 } }] }
        },
        officialFundNAVs: {
            '005827': { gsz: 1.3289, gszzl: -0.51, valueDate: '2026-11-25', source: 'official' },
            '008888': { gsz: 1.3470, gszzl: -6.03, valueDate: '2026-11-25', source: 'official' }
        },
        today: '2026-11-26',
        beijingHour: 13,
        isTradingDay: true
    });
    assert.equal(report.targetDate, '2026-11-26');
    assert.equal(report.isToday, true);
    assert.equal(report.phase, 'daytime_pending');
    assert.equal(report.publishedCount, 0);
    assert.match(report.headline, /15:02.*20:30/);
    assert.ok(report.previousDay);
    assert.equal(report.previousDay.date, '2026-11-25');
    assert.equal(report.previousDay.publishedCount, 2);

    const text = context.FundP1.formatEveningRevealText(report);
    assert.match(text, /2026-11-26/);
    assert.match(text, /15:02 收盘定格/);
});

test('A3: 盘中时段快报与收盘后日报口径完全统一，盘中零“收盘日报”字样', () => {
    const { app, context } = createAuditHarness('2026-11-26T13:36:00+08:00');
    assert.equal(app.isPostCloseSession.value, false);

    const middayData = context.FundP1.buildClosingReportData({
        date: '2026-11-26',
        metrics: [{ code: '005827', name: '易方达蓝筹精选', hasValuation: true, estChangePercent: 0.52, dailyProfit: 52 }],
        summary: { totalDailyReturn: 0.52, totalDailyProfit: 52 },
        insights: { gainers: 1, losers: 0 },
        isTradingTime: true,
        isOfficialAll: false
    });
    assert.equal(middayData.sessionLabel, '盘中实时快报');
    assert.equal(middayData.cardTitle, '盘中实时快报');
    assert.equal(middayData.buttonLabel, '盘中快报卡');
    assert.equal(middayData.enSubtitle, 'PORTFOLIO INTRADAY');
    const middayText = context.FundP1.formatClosingReportText(middayData);
    assert.equal(middayText.includes('收盘日报'), false);
    assert.match(middayText, /盘中实时快报/);

    // 模板按钮与弹窗标题由 isPostCloseSession 动态控制（持仓摘要区统一为「生成今日卡 →」）
    assert.match(zhHtml, /isPostCloseSession \? '收盘日报卡' : '盘中快报卡'/);
    assert.match(zhHtml, /生成今日卡 →/);
    assert.match(zhHtml, /isPostCloseSession \? '今日收盘估值卡' : '今日盘中估值卡'/);
});

test('A4: 静坐室单人诚实人数文案与静室代号刷新持久化', () => {
    const h1 = createAuditHarness('2026-11-26T14:00:00+08:00');
    const firstAlias = h1.app.zenProfile.value.alias;
    const savedRaw = h1.storage.get('jijin_zen_profile_v1');
    assert.ok(savedRaw, '首次加载应持久化静室档案');

    // 模拟刷新页面后用同一个 localStorage 重建应用
    const h2 = createAuditHarness('2026-11-26T14:05:00+08:00', {
        initialStorage: { jijin_zen_profile_v1: savedRaw }
    });
    assert.equal(h2.app.zenProfile.value.alias, firstAlias);
    assert.equal(h2.app.meditationOtherLiveCount.value, 0);

    const soloText = h1.context.FundP2.formatMeditationShareText({
        date: '2026-11-26',
        alias: firstAlias,
        liveCount: 1,
        todayCompleted: 5,
        resistedCount: 2
    });
    assert.equal(soloText.includes('位基民同室'), false);
    assert.match(soloText, /今日全站累计已完成 5 人次/);

    const multiText = h1.context.FundP2.formatMeditationShareText({
        date: '2026-11-26',
        alias: firstAlias,
        liveCount: 3,
        todayCompleted: 5,
        resistedCount: 2
    });
    assert.match(multiText, /除我外还有 2 位基民/);
});

test('A5: 示例持仓立即全覆盖估值（15 只各 ¥10）；估值覆盖不全时门控派生占比', () => {
    const { app } = createAuditHarness('2026-11-26T13:38:00+08:00');
    const realSnapshot = JSON.parse(fs.readFileSync(path.join(root, 'zh/fund-catalog-snapshot.json'), 'utf8'));
    app.applyCatalogSnapshot(realSnapshot);
    app.loadDemoHoldings();
    assert.equal(app.holdings.value.length, 15);
    assert.equal(app.isPortfolioCoverageComplete.value, true);
    assert.equal(app.summary.value.pricedCount, 15);
    assert.ok(app.holdings.value.every(h => h.costAmount === 10));
    assert.ok(app.summary.value.totalCost === 150);

    // 移除其中 2 只的估值后，isPortfolioCoverageComplete 为 false，避免前端渲染「100% 头号持仓」
    delete app.fundEstimates['008888'];
    delete app.fundEstimates['002611'];
    assert.equal(app.summary.value.pricedCount, 13);
    assert.equal(app.isPortfolioCoverageComplete.value, false);
});

test('A6 & A7: 复盘双轨卡片区隔 + QDII 美股隔夜北京时间明确标注', () => {
    assert.match(zhHtml, /<span>你的实盘对账<\/span>/);
    assert.match(zhHtml, /服务端预计算 · 非实盘成绩/);

    const { context } = createAuditHarness('2026-11-26T13:40:00+08:00');
    assert.equal(
        context.formatBoardQuoteTimeLabel({
            code: '270042',
            name: '广发纳斯达克100ETF联接人民币(QDII)A',
            themes: ['美股海外'],
            hasData: true,
            isOfficial: false,
            time: '05:00'
        }),
        '美股隔夜 05:00 北京时间'
    );
    assert.equal(
        context.formatBoardQuoteTimeLabel({
            code: '005827',
            name: '易方达蓝筹精选混合',
            themes: ['消费白酒'],
            hasData: true,
            isOfficial: false,
            sourceLabel: '新浪',
            time: '13:40'
        }),
        '盘中估值 13:40 · 新浪'
    );
});

test('B1-B8: 紧凑布局、A/C 份额合并、默认折叠、无深蓝底压深绿字高对比危机', () => {
    const { app, context } = createAuditHarness('2026-11-26T13:40:00+08:00');

    // B2: 60 只精选合并 A/C 份额为 49 只（11 组含 [A][C] 切换）
    const grouped = context.groupFundBoardByShareClass(app.HOT_FUNDS_CATALOG, {});
    assert.equal(grouped.length, 49);
    const pairs = grouped.filter(r => r.variants && r.variants.length === 2);
    assert.equal(pairs.length, 11);

    const switched = context.groupFundBoardByShareClass(app.HOT_FUNDS_CATALOG, { '天弘恒生科技ETF联接': 'C' });
    const hstech = switched.find(r => r.baseName === '天弘恒生科技ETF联接');
    assert.equal(hstech.code, '012349');

    // B2/B5/B6: 默认仅显示 10 条、DCA108 默认折叠、穿透台默认折叠、筛选抽屉默认收起
    assert.equal(app.displayedHotBoard.value.length, 10);
    assert.equal(app.dca108Expanded.value, false);
    assert.equal(app.overlapExpanded.value, false);
    assert.equal(app.screenerFiltersOpen.value, false);

    // B3: 删除 .quick-tools，折叠 hot-funds-bar 与 zh-seo-guide
    assert.equal(zhHtml.includes('class="quick-tools"'), false);
    assert.match(zhHtml, /<details class="hot-chips-drawer">/);
    assert.match(zhHtml, /<details class="zh-seo-guide zh-guide-accordion"/);

    // B4: 默认空持仓平盘时不显示全宽静坐横幅
    assert.equal(app.calmBanner.value.active, false);

    // B7: fund-p1.css 与 fund-p2.css 中不得出现任何深海蓝黑背景值
    for (const darkToken of [
        'rgba(7, 11, 19', 'rgba(11, 18, 30', 'rgba(13, 20, 34',
        'rgba(15, 23, 38', 'rgba(17, 26, 43', 'rgba(17, 27, 45',
        'rgba(20, 32, 54', '#111927'
    ]) {
        assert.equal(p1Css.includes(darkToken), false, `fund-p1.css 不应含深蓝背景 ${darkToken}`);
        assert.equal(p2Css.includes(darkToken), false, `fund-p2.css 不应含深蓝背景 ${darkToken}`);
    }

    // 回归防线：禁止 .hotboard-row 使用外层 <button>（防止与内嵌 A/C <button> 冲突导致破版）
    assert.match(zhHtml, /<div class="hotboard-row" role="button" tabindex="0"/);
    assert.equal(/<button[^>]*class="hotboard-row"/.test(zhHtml), false);
    assert.match(screenerCss, /\.hb-name\s*\{[^}]*flex-direction:\s*row;/);
    // 禁止在 1241px+ 宽屏隐藏 .freshness-status
    assert.equal(
        /\.header-right:has\(\.header-portfolio-pill\)\s*\.freshness-status\s*\{\s*display:\s*none/.test(screenerCss),
        false
    );
});

test('A2 盘后 15:02 时态切换：15:39 时应显示“收盘定格已完成”而非“将于 15:02”', () => {
    const { context } = createAuditHarness('2026-11-26T15:39:00+08:00');
    const postCloseReport = context.FundP1.buildEveningRevealReport({
        holdings: [{ code: '005827', name: '易方达蓝筹精选混合', shares: 1000, costAmount: 1300 }],
        fundArchive: { '005827': { days: [{ date: '2026-11-26', estimate: { nav: 1.33, percent: 0.1 } }] } },
        officialFundNAVs: {},
        today: '2026-11-26',
        beijingHour: 15,
        isTradingDay: true
    });
    assert.equal(postCloseReport.isPostClose, true);
    assert.match(postCloseReport.subline, /15:02 收盘定格已完成/);
    assert.equal(postCloseReport.subline.includes('将于 15:02'), false);
    const txt = context.FundP1.formatEveningRevealText(postCloseReport);
    assert.match(txt, /15:02 收盘定格已完成/);
    assert.equal(txt.includes('将于 15:02'), false);
});

test('C2: 合成支付宝/天天基金 3 只持仓截图布局 OCR 解析与金额反推端到端正确', () => {
    const p1 = createAuditHarness().context.FundP1;
    const matcher = p1.buildFundNameMatcher(fundIndexPayload.funds, ['005827', '008888', '002611']);
    const synthLayout = {
        width: 1170,
        height: 2532,
        words: [
            { text: '基金总资产(元)', bbox: { x0: 60, y0: 210, x1: 300, y1: 245 } },
            { text: '26,975.69', bbox: { x0: 60, y0: 260, x1: 340, y1: 305 } },
            { text: '易方达蓝筹精选混合', bbox: { x0: 60, y0: 520, x1: 450, y1: 556 } },
            { text: '11,280.00', bbox: { x0: 520, y0: 520, x1: 710, y1: 556 } },
            { text: '+1,280.00', bbox: { x0: 880, y0: 520, x1: 1090, y1: 556 } },
            { text: '华夏国证半导体芯片ETF联接C', bbox: { x0: 60, y0: 680, x1: 500, y1: 716 } },
            { text: '7,420.00', bbox: { x0: 520, y0: 680, x1: 710, y1: 716 } },
            { text: '-580.00', bbox: { x0: 880, y0: 680, x1: 1090, y1: 716 } },
            { text: '博时黄金ETF联接C', bbox: { x0: 60, y0: 840, x1: 440, y1: 876 } },
            { text: '8,275.69', bbox: { x0: 520, y0: 840, x1: 710, y1: 876 } },
            { text: '+920.00', bbox: { x0: 880, y0: 840, x1: 1090, y1: 876 } }
        ]
    };
    const rows = p1.parseOcrHoldings(synthLayout, matcher);
    assert.equal(rows.length, 3);
    assert.deepEqual([...rows.map(r => r.code)], ['005827', '008888', '002611']);
    const chip = p1.deriveHoldingAmounts(rows[1], 'value');
    assert.equal(chip.valid, true);
    assert.equal(chip.costAmount, 8000);
    assert.equal(chip.cumulativeProfit, -580);
});

test('极简改版回归：zh-minimal.css、三标签切换、更多操作折叠与无 hero-3d 残留', () => {
    const minimalCssPath = path.join(root, 'zh-minimal.css');
    assert.equal(fs.existsSync(minimalCssPath), true, 'zh-minimal.css should exist');
    const minimalCss = fs.readFileSync(minimalCssPath, 'utf8');
    assert.match(minimalCss, /\.header-nav\s+\.nav-tab-btn\.is-tab-active/);
    assert.match(minimalCss, /\.more-actions-popover/);
    assert.match(minimalCss, /\.hotboard-item-wrap\s+\.hotboard-row\s*\{[^}]*grid-template-columns:\s*18px minmax\(0,\s*1fr\) auto/);
    const max480Block = minimalCss.slice(minimalCss.indexOf('@media (max-width: 480px)'));
    assert.equal(/\.hotboard-row\s*\{[^}]*58px/.test(max480Block), false, '480px breakpoint should not force 4-column .hotboard-row');
    assert.match(minimalCss, /\.tool-hero-fund-search\s+\.search-input-wrap\s+\.search-icon\s*\{[^}]*position:\s*static\s*!important/);
    assert.match(minimalCss, /\.hb-rank\.top\s*\{[^}]*color:\s*var\(--green-900\)\s*!important/);

    assert.match(zhHtml, /href="\/zh\/zh-app\.bundle\.css\?v=[0-9a-f]{10}"/);
    assert.match(zhHtml, /src="\/zh\/zh-app\.bundle\.js\?v=[0-9a-f]{10}" defer/);
    assert.equal(zhHtml.includes('/fund-screener.css'), false, 'zh/index.html 应合并零散外链 CSS 为单包');
    assert.ok(zhHtml.length < 180000, `zh/index.html 抽离内联 JS/CSS 后应大幅瘦身，实际 ${zhHtml.length} 字节`);
    assert.match(inlineScript, /window\[callbackName\]\s*=\s*\(\)\s*=>\s*\{\};/);
    assert.equal(zhHtml.includes('/hero-3d.js'), false, 'zh/index.html should remove hero-3d.js');
    assert.equal(zhHtml.includes('class="hero-canvas"'), false, 'zh/index.html should remove .hero-canvas');

    assert.match(zhHtml, /<details class="more-actions-menu">/);
    assert.match(zhHtml, /@click="switchWorkspaceTab\('portfolio'\)"[^>]*>我的持仓<\/button>/);
    assert.match(zhHtml, /@click="switchWorkspaceTab\('board'\)"[^>]*>热门榜单<\/button>/);
    assert.match(zhHtml, /@click="switchWorkspaceTab\('overlap'\)"[^>]*>重仓穿透<\/button>/);
    assert.match(zhHtml, /id="fund-screener" v-show="activeWorkspaceTab === 'board'(?: \|\| \(activeWorkspaceTab === 'portfolio' && holdings\.length === 0\))?"/);
    assert.match(zhHtml, /id="fund-overlap" v-show="activeWorkspaceTab === 'overlap'"/);
    assert.match(zhHtml, /id="my-holdings" v-show="activeWorkspaceTab === 'portfolio'"/);

    const { app } = createAuditHarness();
    const readVal = (r) => (r && typeof r === 'object' && 'value' in r ? r.value : r);
    assert.equal(readVal(app.activeWorkspaceTab), 'portfolio');

    app.switchWorkspaceTab('board');
    assert.equal(readVal(app.activeWorkspaceTab), 'board');

    app.switchWorkspaceTab('overlap');
    assert.equal(readVal(app.activeWorkspaceTab), 'overlap');
    assert.equal(readVal(app.overlapExpanded), true, 'switching to overlap tab should expand overlap console');

    app.switchWorkspaceTab('portfolio');
    assert.equal(readVal(app.activeWorkspaceTab), 'portfolio');
});

test('设计改版回归：暖纸深绿金变量、零 emoji、简称规则、密度开关与票根模板', () => {
    const minimalCss = fs.readFileSync(path.join(root, 'zh-minimal.css'), 'utf8');
    for (const token of ['--paper:', '#F7F5EF', '--green-900:', '#0E3B2E', '--green-700:', '#14532D', '--gold:', '#C9A227', '--r-card: 16px', '--r-btn:  10px']) {
        assert.equal(minimalCss.includes(token), true, `zh-minimal.css 应包含 ${token}`);
    }
    assert.equal(minimalCss.includes('#111827'), false, '全站禁止残留纯黑按钮色 #111827');

    // 校验模板区间无 emoji 图标残留
    const tplMatch = zhHtml.match(/<div id="app"[\s\S]*?<\/script>/g);
    const bodySection = zhHtml.slice(zhHtml.indexOf('<body>'), zhHtml.indexOf('<script src="/assets/vendor/vue'));
    assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(bodySection), false, 'zh/index.html 模板区域不得残留 emoji 图标');

    assert.match(p1Source, /HOLDINGS VISTA/);
    assert.match(p1Source, /DAILY LEDGER/);
    assert.match(p2Source, /drawTicketShell/);

    const { app } = createAuditHarness();
    assert.equal(app.shortFundName('永赢先进制造智选混合发起C'), '永赢先进制造C');
    assert.equal(app.shortFundName('易方达蓝筹精选混合'), '易方达蓝筹精选');
    assert.equal(app.shortFundName('申万菱信新能源汽车主题灵活配置混合A'), '申万菱信新能源汽车A');
    for (const f of app.HOT_FUNDS_CATALOG) {
        const s = app.shortFundName(f.name);
        assert.equal(s.includes('…') || s.includes('...'), false);
        assert.ok(s.length <= 15, `简称过长 (${s.length}): ${f.name} -> ${s}`);
    }

    assert.equal(app.tableDensity.value, 'compact');
    app.setTableDensity('comfortable');
    assert.equal(app.tableDensity.value, 'comfortable');
    assert.equal(app.summaryMode.value, 'today');
});

test('P0-P2 性能与 SEO 回归：favicon、Nginx 缓存/重定向、CLS 锁高、INP 禁模糊与 CTR 摘要', () => {
    const ico = fs.readFileSync(path.join(root, 'favicon.ico'));
    assert.equal(ico[0], 0);
    assert.equal(ico[1], 0);
    assert.equal(ico[2], 1);
    assert.equal(ico[3], 0);

    const nginxConf = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');
    assert.match(nginxConf, /gzip_static\s+on;/);
    assert.match(nginxConf, /proxy_cache_path\s+\/var\/cache\/nginx\/dayfund[\s\S]*?keys_zone=dayfund_cache:4m/);
    assert.match(nginxConf, /location\s+\/\s*\{[^}]*s-maxage=3600[^}]*X-Content-Type-Options nosniff/);
    assert.match(nginxConf, /location\s*=\s*\/zh\/\s*\{[\s\S]*?if \(\$fund_static_redirect != ""\) \{ return 301 \$fund_static_redirect; \}[\s\S]*?s-maxage=1800[\s\S]*?try_files \/zh\/index\.html =404;/);
    assert.match(nginxConf, /location\s*=\s*\/sitemap-pages\.xml[\s\S]*?application\/xml[\s\S]*?Cache-Control "public, max-age=3600, s-maxage=3600"/);
    assert.equal(/location\s*=\s*\/sitemap\.xml\s*\{[^}]*expires\s+/s.test(nginxConf), false, '/sitemap.xml 不应同时输出 expires 与 add_header Cache-Control');
    assert.equal(/location\s*=\s*\/zh\/fund-catalog-snapshot\.json\s*\{[^}]*expires\s+/s.test(nginxConf), false, 'snapshot json 不应重复输出 Cache-Control');
    assert.match(nginxConf, /location\s*=\s*\/zh\s*\{[\s\S]*?return 301 https:\/\/113688\.xyz\/zh\/\$is_args\$args;/);
    assert.match(nginxConf, /location\s*=\s*\/zh\/fund-catalog-snapshot\.json[\s\S]*?Cache-Control "public, max-age=300, s-maxage=1800/);
    assert.match(nginxConf, /location\s*=\s*\/zh\/fund-name-index\.json[\s\S]*?Cache-Control "public, max-age=86400, s-maxage=86400/);
    assert.match(nginxConf, /zh-app\\\.bundle\\\.\(css\|js\)[\s\S]*?max-age=31536000, immutable/);
    assert.match(nginxConf, /location\s*~\s*"\^\/api\/fund-valuation\/[\s\S]*?proxy_cache dayfund_cache;[\s\S]*?proxy_cache_use_stale[\s\S]*?error_page 502 503 504 = @dayfund_unavailable;/);
    assert.match(nginxConf, /location @dayfund_unavailable\s*\{[\s\S]*?X-Dayfund-Upstream "error"[\s\S]*?return 204;/);
    assert.match(zhHtml, /<link rel="stylesheet" href="\/zh\/zh-app\.bundle\.css\?v=[0-9a-f]+" fetchpriority="high">/);
    assert.equal(/<link rel="preload"[^>]*as="script"/.test(zhHtml), false, 'defer 脚本不应通过 preload 与阻塞渲染的 CSS 抢占首屏带宽');

    const minimalCss = fs.readFileSync(path.join(root, 'zh-minimal.css'), 'utf8');
    assert.match(minimalCss, /html\.zh-has-holdings\s+\.tool-hero/);
    assert.match(minimalCss, /html\.js-enhanced\s+#app\[v-cloak\]\s+#zh-ssr-snapshot/);
    assert.match(minimalCss, /\.modal-backdrop\s*\{[^}]*backdrop-filter:\s*none\s*!important/);
    assert.match(minimalCss, /\.detail-modal\s*\{[^}]*backdrop-filter:\s*none\s*!important/);

    const bundleCss = fs.readFileSync(path.join(root, 'zh/zh-app.bundle.css'), 'utf8');
    const bundleJs = fs.readFileSync(path.join(root, 'zh/zh-app.bundle.js'), 'utf8');
    assert.ok(bundleCss.includes('IBM Plex Mono') && bundleCss.includes('--green-900:'), 'zh-app.bundle.css 应完整包含字体与极简主题');
    assert.ok(bundleJs.includes('HOLDINGS VISTA') && bundleJs.includes('updatePageSeo'), 'zh-app.bundle.js 应完整合并业务脚本');

    assert.match(zhHtml, /<script id="zh-prepaint-init">/);
    assert.match(inlineScript, /const initialHoldings = loadHoldings\(\);\s*const holdings = ref\(initialHoldings\);/);
    const olClose = zhHtml.indexOf('</ol>');
    const snapBanner = zhHtml.indexOf('class="snapshot-fallback-banner"');
    assert.ok(olClose > 0 && snapBanner > olClose, 'snapshot-fallback-banner 应位于 </ol> 之后避免热榜行上下跳动');
    const mountedBody = inlineScript.slice(inlineScript.indexOf('onMounted(async () =>'));
    const snapFetchIdx = mountedBody.indexOf('const snapshotPromise = snapshotUrl');
    const syncTimeIdx = mountedBody.indexOf('await syncServerTime();');
    assert.ok(snapFetchIdx > 0 && syncTimeIdx > snapFetchIdx, 'snapshot 预取应在 onMounted 的 await syncServerTime() 之前并行启动');

    const fund161725 = fs.readFileSync(path.join(root, 'zh/fund/161725.html'), 'utf8');
    assert.match(fund161725, /<title id="page-title">161725 招商中证白酒指数\(LOF\)A 最新净值与盘中估值（免登录）\| 持仓视界<\/title>/);
    assert.match(fund161725, /免登录查盘中参考估值/);

    const sitemapZhXml = fs.readFileSync(path.join(root, 'sitemap-zh.xml'), 'utf8');
    const fundProfiles = JSON.parse(fs.readFileSync(path.join(root, '_src/data/fund-profiles.json'), 'utf8'));
    const expectedLatestNavDate = fundProfiles.reduce((max, f) => (f.navDate > max ? f.navDate : max), '');
    const zhLastmod = sitemapZhXml.match(/<loc>https:\/\/113688\.xyz\/zh\/<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/)?.[1];
    assert.equal(zhLastmod, expectedLatestNavDate, `sitemap /zh/ lastmod 应随最新净值日期刷新，当前为 ${zhLastmod}`);

    const pyScript = fs.readFileSync(path.join(root, 'deployment/refresh-fund-pages.py'), 'utf8');
    assert.match(pyScript, /gzip_twin:\s*bool\s*=\s*False/);
    assert.match(pyScript, /sitemap_updates\[f"\{args\.site_url\}\/zh\/"\]\s*=\s*latest_date/);

    // 2026-12-01 优化回归：市场接口 5xx 清零、字体/英文首页 CSS 打包不可变缓存、hero-3d 延后至 load 后、/zh/calm.html 站内互链
    assert.match(nginxConf, /proxy_cache_path\s+\/var\/cache\/nginx\/market[\s\S]*?keys_zone=market_cache:4m/);
    assert.match(nginxConf, /location\s*~\s*\^\/api\/\(\?<market_channel>market\|market-delay\)[\s\S]*?proxy_cache market_cache;[\s\S]*?proxy_cache_use_stale[\s\S]*?error_page 500 502 503 504 = @market_unavailable;/);
    assert.match(nginxConf, /location @market_unavailable\s*\{[\s\S]*?X-Market-Upstream "error"[\s\S]*?return 204;/);
    assert.match(nginxConf, /location\s+\^~\s+\/assets\/fonts\/\s*\{[\s\S]*?max-age=31536000, immutable/);
    assert.match(nginxConf, /location\s*=\s*\/en\/home\.bundle\.css\s*\{[\s\S]*?max-age=31536000, immutable/);

    const hero3d = fs.readFileSync(path.join(root, 'hero-3d.js'), 'utf8');
    assert.match(hero3d, /window\.addEventListener\('load'/);
    assert.match(hero3d, /requestIdleCallback/);
    assert.match(inlineScript, /function waitForPageLoad\(/);
    assert.match(inlineScript, /return waitForPageLoad\(\)\.then\(/);

    const enHome = fs.readFileSync(path.join(root, 'en/index.html'), 'utf8');
    assert.match(enHome, /href="\/en\/home\.bundle\.css\?v=[0-9a-f]{10}" fetchpriority="high"/);
    assert.equal(enHome.includes('/home.css?v='), false, 'en/index.html 应合并 7 个阻塞样式为单包');
    assert.equal(fs.existsSync(path.join(root, 'en/home.bundle.css')), true, 'en/home.bundle.css 应由构建生成');

    assert.match(zhHtml, /<a href="\/zh\/calm\.html" class="footer-text-btn">回撤静坐室<\/a>/);
    assert.match(zhHtml, /id="calm-room"[\s\S]*?href="\/zh\/calm\.html"/);
    assert.match(fund161725, /id="fund-dossier-calm"[\s\S]*?href="\/zh\/calm\.html"/);
    assert.match(pyScript, /进入 3D 东方水镜回撤静坐室/);
    const valGap = fs.readFileSync(path.join(root, 'learn/valuation-gap.html'), 'utf8');
    assert.match(valGap, /href="\/zh\/calm\.html"/);
});

test('CLS 回归防护：首屏预判 zh-fund-route、作用域护栏、固定 PWA 横幅与同步 detailCode 水合', () => {
    const fund012414 = fs.readFileSync(path.join(root, 'zh/fund/012414.html'), 'utf8');
    const minimalCss = fs.readFileSync(path.join(root, 'zh-minimal.css'), 'utf8');

    assert.match(zhHtml, /<script id="zh-prepaint-init">[^<]*zh-fund-route/);
    assert.match(fund012414, /<script id="zh-prepaint-init">[^<]*zh-fund-route/);

    assert.match(minimalCss, /html:not\(\.zh-has-holdings\)\s+\.tool-hero:not\(\.is-compact\)\s+\.tool-hero-inner/);
    assert.match(minimalCss, /html\.zh-has-holdings\s+\.tool-hero\s+\.fund-profile-faq/);
    assert.match(minimalCss, /html\.zh-has-holdings\s+\.tool-hero\s+\.fund-profile-meta/);
    assert.match(minimalCss, /html\.zh-fund-route\s+\.hero-activation-bar\s*\{[^}]*display:\s*none\s*!important/);
    assert.match(minimalCss, /\.pwa-install-banner\s*\{[^}]*position:\s*fixed\s*;/);

    const staticFundApp = createAuditHarness('2026-12-07T14:00:00+08:00', {
        location: { pathname: '/zh/fund/012414.html', search: '', hash: '' }
    }).app;
    assert.equal(staticFundApp.detailCode.value, '012414', '静态基金页 setup() 应同步初始化 detailCode');

    const queryFundApp = createAuditHarness('2026-12-07T14:00:00+08:00', {
        location: { pathname: '/zh/', search: '?code=005827', hash: '' }
    }).app;
    assert.equal(queryFundApp.detailCode.value, '005827', '查询参数路由 setup() 应同步初始化 detailCode');

    const homeApp = createAuditHarness('2026-12-07T14:00:00+08:00', {
        location: { pathname: '/zh/', search: '', hash: '' }
    }).app;
    assert.equal(homeApp.detailCode.value, '', '首页无基金代码时 detailCode 应保持为空');
});

test('CLS 2026-12-13 二次回归防护：四槽常驻、汇总卡锁高、横幅不顶推 #my-holdings 与稳定滚动条槽', () => {
    const minimalCss = fs.readFileSync(path.join(root, 'zh-minimal.css'), 'utf8');
    const tplStart = zhHtml.indexOf('id="zh-workspace-template"');
    assert.ok(tplStart > 0);
    const tplHtml = zhHtml.slice(tplStart);

    assert.match(minimalCss, /scrollbar-gutter:\s*stable;/);
    assert.match(minimalCss, /\.holdings-panel\s+table\s*\{[^}]*table-layout:\s*fixed;/);

    // 1. insight-ribbon 常驻四槽（不再用 v-if="insights.count > 0" 整体插入）
    assert.equal(tplHtml.includes('<div class="insight-ribbon" v-if="insights.count > 0">'), false, 'insight-ribbon 不应随行情异步插入');
    assert.ok(tplHtml.includes('<div class="insight-ribbon">'), 'insight-ribbon 应在有持仓时常驻渲染四槽');

    // 2. 汇总卡内不再插入改变高度的块级 coverage-warning-banner，改为右上角内联同步徽章
    assert.equal(tplHtml.includes('class="coverage-warning-banner"'), false, '不应在 summary-card-shell 内插入块级 coverage-warning-banner');
    assert.ok(tplHtml.includes('class="coverage-sync-pill"'), '应在 summary-corner-bar 中保留同步进度内联提示');

    // 3. yesterday-recap-strip 与 calm-entry-banner 均位于 #my-holdings / table-scroll 之后，不顶推上方主表
    const holdingsIdx = tplHtml.indexOf('id="my-holdings"');
    const tableScrollIdx = tplHtml.indexOf('class="table-scroll"');
    const recapIdx = tplHtml.indexOf('id="yesterday-recap-strip"');
    const calmIdx = tplHtml.indexOf('id="calm-room"');
    assert.ok(holdingsIdx > 0 && tableScrollIdx > holdingsIdx, 'table-scroll 应位于 #my-holdings 内');
    assert.ok(recapIdx > tableScrollIdx, 'yesterday-recap-strip 应位于 table-scroll 之后避免顶推持仓表');
    assert.ok(calmIdx > holdingsIdx, 'calm-entry-banner 应位于 #my-holdings 之后避免顶推汇总卡与持仓表');
});
