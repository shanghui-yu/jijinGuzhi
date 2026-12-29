const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

async function loadMcp() {
  const base = path.join(__dirname, '..', 'mcp', 'china-fund-valuation-mcp', 'src');
  const clientMod = await import(pathToFileURL(path.join(base, 'client.mjs')).href);
  const serverMod = await import(pathToFileURL(path.join(base, 'server.mjs')).href);
  return { ...clientMod, ...serverMod };
}

function makeMockFetch() {
  const snapshot = {
    funds: {
      '005827': {
        code: '005827',
        name: '易方达蓝筹精选混合',
        category: '主动偏股混合',
        navDate: '2026-12-25',
        nav: '1.3742',
        navChangeNum: -0.23,
        disclosure: {
          date: '2026-09-30',
          rows: [
            { code: '600519', name: '贵州茅台', weight: 10 },
            { code: '00700', name: '腾讯控股', weight: 6 },
          ],
        },
        calibration: { mode: 'holdings', sampleDays: 30, r2: 0.88, mae30: 0.21, mae10: 0.14, hitRate05: 93.3, maxAbsDev: 0.58, confidence: 'high', driftSuspected: false },
        backtestReview: { days: [{ date: '2026-12-25', estPct: -0.2, officialPct: -0.23, deviation: 0.03 }] },
        liveReview: [{ date: '2026-12-28', estPct: 0.5, officialPct: null }],
        drawdownRecovery: { maxDrawdownPct: -36.0 },
      },
      '161725': {
        code: '161725',
        name: '招商中证白酒指数(LOF)A',
        category: '指数基金',
        navDate: '2026-12-25',
        nav: '0.6189',
        navChangeNum: 0.39,
        disclosure: {
          date: '2026-09-30',
          rows: [
            { code: '600519', name: '贵州茅台', weight: 20 },
          ],
        },
        calibration: { mode: 'index', sampleDays: 30, r2: 0.996, mae30: 0.09, mae10: 0.1, hitRate05: 100, maxAbsDev: 0.2, confidence: 'high', driftSuspected: false },
      },
    },
  };
  const index = {
    funds: [
      ['005827', '易方达蓝筹精选混合'],
      ['161725', '招商中证白酒指数(LOF)A'],
      ['012414', '招商中证白酒指数(LOF)C'],
    ],
  };

  return async url => {
    if (url.endsWith('/zh/fund-catalog-snapshot.json')) {
      return { ok: true, status: 200, json: async () => snapshot };
    }
    if (url.endsWith('/zh/fund-name-index.json')) {
      return { ok: true, status: 200, json: async () => index };
    }
    if (url.includes('/api/sina-fund/fu_')) {
      const text =
        'var hq_str_fu_005827="易方达蓝筹精选混合,14:57:00,1.3879,1.3742,1.3742,0,1.00,2026-12-28,1.3879,1.00";\n' +
        'var hq_str_fu_161725="招商中证白酒指数A,14:58:00,0.6251,0.6189,2.3350,0,1.00,2026-12-28,0.6251,1.00";\n';
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(text, 'utf8') };
    }
    if (url.includes('/api/sina-fund/f_')) {
      const text =
        'var hq_str_f_005827="易方达蓝筹精选混合A,1.3742,1.3742,1.3773,2026-12-25,129.9";\n' +
        'var hq_str_f_161725="招商中证白酒指数A,0.6189,2.3350,0.6165,2026-12-25,394.1";\n';
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(text, 'utf8') };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

test('MCP handler supports initialize, tools/list, and all 4 tool calls', async () => {
  const { createFundClient, createMcpHandler } = await loadMcp();
  const handle = createMcpHandler(createFundClient({ fetchImpl: makeMockFetch() }));

  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(init.result.serverInfo.name, 'china-fund-valuation-mcp');

  const notif = await handle({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif, null);

  const list = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.deepEqual(list.result.tools.map(t => t.name), [
    'search_china_fund',
    'get_fund_valuation',
    'analyze_portfolio_penetration',
    'get_fund_reconciliation',
  ]);

  const searchRes = await handle({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'search_china_fund', arguments: { query: '白酒' } },
  });
  const searchData = JSON.parse(searchRes.result.content[0].text);
  assert.equal(searchData.count, 2);
  assert.equal(searchData.results[0].code, '161725');
  assert.equal(searchData.results[0].hasReconciliationAndHoldings, true);

  const valRes = await handle({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'get_fund_valuation', arguments: { codes: ['005827', '161725'] } },
  });
  const valData = JSON.parse(valRes.result.content[0].text);
  assert.equal(valData.count, 2);
  assert.equal(valData.items[0].displaySource, 'intraday_estimate');
  assert.equal(valData.items[0].mae30Pct, 0.21);

  const penRes = await handle({
    jsonrpc: '2.0', id: 5, method: 'tools/call',
    params: {
      name: 'analyze_portfolio_penetration',
      arguments: { holdings: [{ code: '005827', amount: 10000 }, { code: '161725', amount: 5000 }] },
    },
  });
  const penData = JSON.parse(penRes.result.content[0].text);
  assert.equal(penData.summary.totalAmount, 15000);
  assert.equal(penData.summary.totalEstProfit, 150);
  assert.equal(penData.overlapCount, 1);
  assert.equal(penData.topUnderlying[0].code, '600519');
  assert.equal(penData.topUnderlying[0].exposureAmount, 2000);

  const recRes = await handle({
    jsonrpc: '2.0', id: 6, method: 'tools/call',
    params: { name: 'get_fund_reconciliation', arguments: { code: '005827' } },
  });
  const recData = JSON.parse(recRes.result.content[0].text);
  assert.equal(recData.found, true);
  assert.equal(recData.calibration.mae30Pct, 0.21);

  const badRes = await handle({
    jsonrpc: '2.0', id: 7, method: 'tools/call',
    params: { name: 'get_fund_valuation', arguments: { codes: ['invalid'] } },
  });
  assert.equal(badRes.result.isError, true);
});
