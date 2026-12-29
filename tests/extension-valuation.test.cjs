const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const extDir = path.join(__dirname, '..', 'extension');
const ext = require(path.join(extDir, 'lib', 'valuation.js'));

test('extension manifest is valid MV3 with minimal permissions and existing icons', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.host_permissions, ['https://113688.xyz/*']);
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.equal(fs.existsSync(path.join(extDir, manifest.action.default_popup)), true);
  for (const iconPath of Object.values(manifest.icons)) {
    const full = path.join(extDir, iconPath);
    assert.equal(fs.existsSync(full), true, `missing icon: ${iconPath}`);
    assert.ok(fs.statSync(full).size > 100, `icon unexpectedly tiny: ${iconPath}`);
  }
});

test('parseSinaRealtime and parseSinaOfficial parse quote lines cleanly', () => {
  const rt = ext.parseSinaRealtime(
    'var hq_str_fu_005827="易方达蓝筹精选混合,14:57:00,1.3813,1.3742,1.3742,0,0.52,2026-12-28,1.3813,0.52";\n' +
    'var hq_str_fu_161725="bad,data";'
  );
  assert.equal(Object.keys(rt).length, 1);
  assert.equal(rt['005827'].estNav, 1.3813);
  assert.equal(rt['005827'].estPct, 0.52);
  assert.equal(rt['005827'].valueDate, '2026-12-28');

  const off = ext.parseSinaOfficial(
    'var hq_str_f_005827="易方达蓝筹精选混合A,1.3900,1.3900,1.3742,2026-12-28,129.9";\n' +
    'var hq_str_f_161725="招商中证白酒指数A,0.6189,2.3350,0.6165,2026-12-25,394.1";'
  );
  assert.equal(off['005827'].pct, 1.15);
  assert.equal(off['161725'].navDate, '2026-12-25');
});

test('mergeFundQuote prefers official NAV on same/newer date and intraday estimate otherwise', () => {
  const rt = { code: '005827', name: '易方达蓝筹', time: '14:57:00', estNav: 1.38, estPct: 0.42, valueDate: '2026-12-28' };
  const olderOff = { code: '005827', name: '易方达蓝筹', nav: 1.3742, pct: -0.23, navDate: '2026-12-25' };
  const sameDayOff = { code: '005827', name: '易方达蓝筹', nav: 1.385, pct: 0.79, navDate: '2026-12-28' };
  const snap = { code: '005827', category: '主动偏股混合', calibration: { mae30: 0.21 } };

  const qIntraday = ext.mergeFundQuote(rt, olderOff, snap);
  assert.equal(qIntraday.status, 'realtime');
  assert.equal(qIntraday.displayPct, 0.42);
  assert.equal(qIntraday.mae30, 0.21);

  const qOfficial = ext.mergeFundQuote(rt, sameDayOff, snap);
  assert.equal(qOfficial.status, 'official');
  assert.equal(qOfficial.displayPct, 0.79);
});

test('calcHoldingRow, calcPortfolioSummary, searchFundIndex, and buildFundUrl work as expected', () => {
  const r1 = ext.calcHoldingRow({ code: '005827', amount: 10000 }, { status: 'realtime', displayPct: 1.5, displayNav: 1.4, displayDate: '2026-12-28', displayTime: '14:55', mae30: 0.2, hasSnapshot: true });
  const r2 = ext.calcHoldingRow({ code: '161725', amount: 5000 }, { status: 'realtime', displayPct: -1.0, displayNav: 0.6, displayDate: '2026-12-28', displayTime: '14:55', mae30: 0.1, hasSnapshot: true });
  assert.equal(r1.estProfit, 150);
  assert.equal(r2.estProfit, -50);

  const sum = ext.calcPortfolioSummary([r1, r2]);
  assert.equal(sum.totalAmount, 15000);
  assert.equal(sum.totalProfit, 100);
  assert.equal(sum.totalPct, 0.67);
  assert.equal(sum.upCount, 1);
  assert.equal(sum.downCount, 1);

  const hits = ext.searchFundIndex([['001594', '天弘银行'], ['161725', '招商白酒'], ['012414', '招商白酒C']], '1617');
  assert.equal(hits[0].code, '161725');
  assert.equal(ext.buildFundUrl('005827', true), 'https://113688.xyz/zh/fund/005827.html?utm_source=browser_ext');
  assert.equal(ext.buildFundUrl('999999', false), 'https://113688.xyz/zh/?code=999999&utm_source=browser_ext');
});
