(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.HoldingsVistaExt = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SITE_BASE = 'https://113688.xyz';
  const CODE_RE = /^\d{6}$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const DEFAULT_WATCHLIST = [
    { code: '005827', name: '易方达蓝筹精选混合', amount: 0 },
    { code: '161725', name: '招商中证白酒指数(LOF)A', amount: 0 },
    { code: '001594', name: '天弘中证银行ETF联接A', amount: 0 },
    { code: '002611', name: '博时黄金ETF联接C', amount: 0 },
  ];

  function toFinite(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function parseSinaRealtime(text) {
    const out = {};
    if (typeof text !== 'string') return out;
    const re = /var\s+hq_str_fu_(\d{6})="([^"]*)";/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const code = m[1];
      const fields = m[2].split(',');
      if (fields.length < 8) continue;
      const name = fields[0].trim();
      const time = fields[1].trim();
      const estNav = toFinite(fields[2]);
      const prevNav = toFinite(fields[3]);
      const estPct = toFinite(fields[6]);
      const valueDate = fields[7].trim();
      if (!DATE_RE.test(valueDate) || estNav === null || estNav <= 0 || estPct === null) continue;
      out[code] = {
        code,
        name,
        time,
        estNav,
        prevNav: prevNav !== null && prevNav > 0 ? prevNav : null,
        estPct,
        valueDate,
        source: 'sina',
      };
    }
    return out;
  }

  function parseSinaOfficial(text) {
    const out = {};
    if (typeof text !== 'string') return out;
    const re = /var\s+hq_str_f_(\d{6})="([^"]*)";/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const code = m[1];
      const fields = m[2].split(',');
      if (fields.length < 5) continue;
      const name = fields[0].trim();
      const nav = toFinite(fields[1]);
      const prevNav = toFinite(fields[3]);
      const navDate = fields[4].trim();
      if (!DATE_RE.test(navDate) || nav === null || nav <= 0) continue;
      const pct = prevNav !== null && prevNav > 0 ? Number(((nav / prevNav - 1) * 100).toFixed(2)) : null;
      out[code] = {
        code,
        name,
        nav,
        prevNav: prevNav !== null && prevNav > 0 ? prevNav : null,
        pct,
        navDate,
        source: 'official',
      };
    }
    return out;
  }

  function mergeFundQuote(realtime, official, snapshotEntry) {
    const rt = realtime && CODE_RE.test(realtime.code) ? realtime : null;
    const off = official && CODE_RE.test(official.code) ? official : null;
    const snap = snapshotEntry && typeof snapshotEntry === 'object' ? snapshotEntry : null;

    const useOfficial = Boolean(off && (!rt || off.navDate >= rt.valueDate));
    const code = (off && off.code) || (rt && rt.code) || (snap && snap.code) || '';
    const name = (rt && rt.name) || (off && off.name) || (snap && snap.name) || code;

    let displayPct = null;
    let displayNav = null;
    let displayDate = '';
    let displayTime = '';
    let status = 'none';

    if (useOfficial) {
      displayNav = off.nav;
      displayPct = off.pct !== null ? off.pct : (snap ? toFinite(snap.navChangeNum) : null);
      displayDate = off.navDate;
      displayTime = '官方净值';
      status = 'official';
    } else if (rt) {
      displayNav = rt.estNav;
      displayPct = Number(rt.estPct.toFixed(2));
      displayDate = rt.valueDate;
      displayTime = rt.time ? rt.time.slice(0, 5) : '';
      status = 'realtime';
    } else if (snap) {
      displayNav = toFinite(snap.nav);
      displayPct = toFinite(snap.navChangeNum);
      displayDate = typeof snap.navDate === 'string' ? snap.navDate : '';
      displayTime = '快照净值';
      status = 'snapshot';
    }

    const mae30 = snap && snap.calibration ? toFinite(snap.calibration.mae30) : null;
    const category = snap && snap.category ? String(snap.category) : '';

    return {
      code,
      name,
      status,
      displayNav,
      displayPct,
      displayDate,
      displayTime,
      mae30,
      category,
      hasSnapshot: Boolean(snap),
      realtime: rt,
      official: off,
    };
  }

  function calcHoldingRow(holding, quote) {
    const code = holding && CODE_RE.test(String(holding.code || '')) ? String(holding.code) : '';
    const amountRaw = toFinite(holding && holding.amount);
    const amount = amountRaw !== null && amountRaw > 0 ? Number(amountRaw.toFixed(2)) : 0;
    const q = quote || mergeFundQuote(null, null, null);
    const pct = toFinite(q.displayPct);
    const estProfit = amount > 0 && pct !== null ? Number(((amount * pct) / 100).toFixed(2)) : null;

    return {
      code,
      name: q.name || (holding && holding.name) || code,
      amount,
      status: q.status,
      displayNav: q.displayNav,
      displayPct: pct,
      displayDate: q.displayDate,
      displayTime: q.displayTime,
      mae30: q.mae30,
      category: q.category,
      hasSnapshot: q.hasSnapshot,
      estProfit,
    };
  }

  function calcPortfolioSummary(rows) {
    let totalAmount = 0;
    let totalProfit = 0;
    let pricedAmount = 0;
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;

    for (const row of Array.isArray(rows) ? rows : []) {
      const pct = toFinite(row.displayPct);
      if (pct !== null) {
        if (pct > 0) upCount++;
        else if (pct < 0) downCount++;
        else flatCount++;
      }
      if (row.amount > 0) {
        totalAmount += row.amount;
        if (row.estProfit !== null) {
          totalProfit += row.estProfit;
          pricedAmount += row.amount;
        }
      }
    }

    const totalPct = pricedAmount > 0 ? Number(((totalProfit / pricedAmount) * 100).toFixed(2)) : null;
    return {
      totalAmount: Number(totalAmount.toFixed(2)),
      totalProfit: pricedAmount > 0 ? Number(totalProfit.toFixed(2)) : null,
      totalPct,
      pricedAmount: Number(pricedAmount.toFixed(2)),
      upCount,
      downCount,
      flatCount,
      count: Array.isArray(rows) ? rows.length : 0,
    };
  }

  function searchFundIndex(indexFunds, query, limit) {
    const maxItems = typeof limit === 'number' && limit > 0 ? limit : 8;
    const q = String(query || '').trim().toLowerCase();
    if (!q || !Array.isArray(indexFunds)) return [];

    const exact = [];
    const codePrefix = [];
    const nameMatch = [];
    for (const item of indexFunds) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const code = String(item[0] || '');
      const name = String(item[1] || '');
      const nameLow = name.toLowerCase();
      if (code === q) exact.push({ code, name });
      else if (code.startsWith(q)) codePrefix.push({ code, name });
      else if (nameLow.includes(q)) nameMatch.push({ code, name });
      if (exact.length + codePrefix.length + nameMatch.length >= maxItems * 6) break;
    }
    return exact.concat(codePrefix, nameMatch).slice(0, maxItems);
  }

  function buildFundUrl(code, hasStaticPage) {
    const c = String(code || '').trim();
    if (!CODE_RE.test(c)) return `${SITE_BASE}/zh/?utm_source=browser_ext`;
    if (hasStaticPage) return `${SITE_BASE}/zh/fund/${c}.html?utm_source=browser_ext`;
    return `${SITE_BASE}/zh/?code=${c}&utm_source=browser_ext`;
  }

  return {
    SITE_BASE,
    DEFAULT_WATCHLIST,
    parseSinaRealtime,
    parseSinaOfficial,
    mergeFundQuote,
    calcHoldingRow,
    calcPortfolioSummary,
    searchFundIndex,
    buildFundUrl,
  };
});
