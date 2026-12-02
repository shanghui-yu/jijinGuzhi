const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

test('P1-5: 单基页与持仓页均提供「生成今日卡」，图片与文案只露涨跌与偏差%、零金额、带站点名与日期', () => {
    const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
    const fundHtml = fs.readFileSync(path.join(root, 'zh/fund/018125.html'), 'utf8');
    assert.ok(zhHtml.includes('id="portfolio-today-card-btn"') && zhHtml.includes('生成今日卡'));
    assert.ok(zhHtml.includes('id="detail-today-card-btn"'));
    assert.ok(fundHtml.includes('id="fund-profile-today-card"') && fundHtml.includes("openSingleFundTodayCard('018125')"));

    const ctx = { console, Math, Date, JSON, Array, Object, Number, String, Boolean };
    ctx.globalThis = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(root, 'fund-p1.js'), 'utf8'), ctx);
    const p1 = ctx.FundP1;

    const cardData = p1.buildSingleFundCardData({
        code: '018125',
        name: '永赢先进制造智选混合发起C',
        date: '2026-12-02',
        estPct: -1.85,
        officialPct: null,
        deviationPct: -0.14,
        mae30d: 0.43,
        hitRate05: 73.3,
        topHoldings: [{ name: '斯菱智驱', weight: 9.65 }, { name: '新泉股份', weight: 9.53 }]
    });
    const text = p1.formatSingleFundCardText(cardData);
    assert.ok(text.includes('持仓视界') && text.includes('113688.xyz') && text.includes('2026-12-02'));
    assert.ok(text.includes('-1.85%') && text.includes('-0.14%') && text.includes('0.43%'));
    assert.ok(!text.includes('¥') && !text.includes('元'));

    // Mock 2D canvas recording all fillText calls to prove image renders % + site + date and ZERO amounts
    let activeDrawn = [];
    const fakeCtx = new Proxy({
        createLinearGradient: () => ({ addColorStop() {} }),
        measureText: s => ({ width: String(s).length * 16 }),
        fillText: s => activeDrawn.push(String(s))
    }, {
        get(target, prop) {
            if (prop in target) return target[prop];
            return () => {};
        }
    });
    const fakeCanvas = { width: 0, height: 0, getContext: () => fakeCtx };
    p1.renderSingleFundCardCanvas(fakeCanvas, cardData, { theme: 'dark' });
    assert.equal(fakeCanvas.width, 1080);
    assert.equal(fakeCanvas.height, 1440);
    const joined = activeDrawn.join(' | ');
    assert.ok(joined.includes('持仓视界') && joined.includes('113688.xyz') && joined.includes('2026-12-02'));
    assert.ok(joined.includes('-1.85%') && joined.includes('-0.14%') && joined.includes('0.43%'));
    assert.ok(!joined.includes('¥') && !/\d+元/.test(joined), 'single fund today card must NEVER draw money amounts');

    // 验证持仓组合今日卡在 hideAmounts=true 时绝不画金额
    activeDrawn = [];
    const portData = p1.buildClosingReportData({
        date: '2026-12-02',
        metrics: [{ code: '005827', name: '易方达蓝筹精选混合', hasPosition: true, hasValuation: true, currentValue: 50000, displayDailyProfit: 888.88, estChangePercent: 1.78 }],
        summary: { pricedCount: 1, totalDailyReturn: 1.78, totalDailyProfit: 888.88, totalValue: 50000 },
        hideAmounts: true
    });
    p1.renderClosingReportCanvas(fakeCanvas, portData, { theme: 'light' });
    const joinedPort = activeDrawn.join(' | ');
    assert.ok(joinedPort.includes('+1.78%') && joinedPort.includes('2026-12-02') && joinedPort.includes('持仓视界'));
    assert.ok(!joinedPort.includes('888.88') && !joinedPort.includes('50000'), 'portfolio today card must hide amounts');
});
