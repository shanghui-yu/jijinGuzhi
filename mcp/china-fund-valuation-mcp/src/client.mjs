const DEFAULT_BASE_URL = 'https://113688.xyz';
const CODE_RE = /^\d{6}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SNAPSHOT_TTL_MS = 10 * 60 * 1000;
const INDEX_TTL_MS = 6 * 60 * 60 * 1000;

function toFinite(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function parseSinaRealtime(text) {
  const out = {};
  if (typeof text !== 'string') return out;
  const re = /var\s+hq_str_fu_(\d{6})="([^"]*)";/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const code = m[1];
    const fields = m[2].split(',');
    if (fields.length < 8) continue;
    const estNav = toFinite(fields[2]);
    const prevNav = toFinite(fields[3]);
    const estPct = toFinite(fields[6]);
    const valueDate = fields[7].trim();
    if (!DATE_RE.test(valueDate) || estNav === null || estNav <= 0 || estPct === null) continue;
    out[code] = {
      code,
      name: fields[0].trim(),
      time: fields[1].trim(),
      estNav,
      prevNav: prevNav !== null && prevNav > 0 ? prevNav : null,
      estPct: Number(estPct.toFixed(2)),
      valueDate,
      source: 'sina',
    };
  }
  return out;
}

export function parseSinaOfficial(text) {
  const out = {};
  if (typeof text !== 'string') return out;
  const re = /var\s+hq_str_f_(\d{6})="([^"]*)";/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const code = m[1];
    const fields = m[2].split(',');
    if (fields.length < 5) continue;
    const nav = toFinite(fields[1]);
    const prevNav = toFinite(fields[3]);
    const navDate = fields[4].trim();
    if (!DATE_RE.test(navDate) || nav === null || nav <= 0) continue;
    const pct = prevNav !== null && prevNav > 0 ? Number(((nav / prevNav - 1) * 100).toFixed(2)) : null;
    out[code] = {
      code,
      name: fields[0].trim(),
      nav,
      prevNav: prevNav !== null && prevNav > 0 ? prevNav : null,
      pct,
      navDate,
      source: 'official',
    };
  }
  return out;
}

function buildFundUrl(baseUrl, code, hasSnapshot) {
  return hasSnapshot
    ? `${baseUrl}/zh/fund/${code}.html`
    : `${baseUrl}/zh/?code=${code}`;
}

export function createFundClient({ baseUrl = DEFAULT_BASE_URL, fetchImpl = globalThis.fetch } = {}) {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  let snapshotCache = { ts: 0, funds: {} };
  let indexCache = { ts: 0, funds: [] };

  async function fetchGbText(url) {
    const resp = await fetchImpl(url, { headers: { 'Cache-Control': 'no-cache' } });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
    const buf = await resp.arrayBuffer();
    try {
      return new TextDecoder('gb18030').decode(buf);
    } catch {
      return new TextDecoder('utf-8').decode(buf);
    }
  }

  async function getSnapshotFunds() {
    const now = Date.now();
    if (snapshotCache.ts && now - snapshotCache.ts < SNAPSHOT_TTL_MS && Object.keys(snapshotCache.funds).length > 0) {
      return snapshotCache.funds;
    }
    const resp = await fetchImpl(`${normalizedBase}/zh/fund-catalog-snapshot.json`);
    if (!resp.ok) throw new Error(`Failed to fetch snapshot: HTTP ${resp.status}`);
    const data = await resp.json();
    const funds = data && typeof data.funds === 'object' && data.funds ? data.funds : {};
    snapshotCache = { ts: now, funds };
    return funds;
  }

  async function getNameIndex() {
    const now = Date.now();
    if (indexCache.ts && now - indexCache.ts < INDEX_TTL_MS && indexCache.funds.length > 0) {
      return indexCache.funds;
    }
    const resp = await fetchImpl(`${normalizedBase}/zh/fund-name-index.json`);
    if (!resp.ok) throw new Error(`Failed to fetch fund index: HTTP ${resp.status}`);
    const data = await resp.json();
    const funds = data && Array.isArray(data.funds) ? data.funds : [];
    indexCache = { ts: now, funds };
    return funds;
  }

  async function fetchQuotes(codes) {
    const unique = [...new Set(codes.filter(c => CODE_RE.test(c)))];
    if (!unique.length) return { realtime: {}, official: {} };
    const fuUrl = `${normalizedBase}/api/sina-fund/${unique.map(c => `fu_${c}`).join(',')}`;
    const fUrl = `${normalizedBase}/api/sina-fund/${unique.map(c => `f_${c}`).join(',')}`;
    const [fuText, fText] = await Promise.all([
      fetchGbText(fuUrl).catch(() => ''),
      fetchGbText(fUrl).catch(() => ''),
    ]);
    return {
      realtime: parseSinaRealtime(fuText),
      official: parseSinaOfficial(fText),
    };
  }

  async function searchFunds(query, limit = 10) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) throw new Error('query must be a non-empty string');
    const maxItems = Math.min(Math.max(Number(limit) || 10, 1), 30);
    const [indexFunds, snapshotFunds] = await Promise.all([
      getNameIndex(),
      getSnapshotFunds().catch(() => ({})),
    ]);

    const exact = [];
    const prefix = [];
    const substr = [];
    for (const row of indexFunds) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const code = String(row[0] || '');
      const name = String(row[1] || '');
      const nameLow = name.toLowerCase();
      if (code === q) exact.push([code, name]);
      else if (code.startsWith(q)) prefix.push([code, name]);
      else if (nameLow.includes(q)) substr.push([code, name]);
      if (exact.length + prefix.length + substr.length >= maxItems * 6) break;
    }

    const picked = exact.concat(prefix, substr).slice(0, maxItems).map(([code, name]) => {
      const snap = snapshotFunds[code];
      return {
        code,
        name,
        hasReconciliationAndHoldings: Boolean(snap),
        category: snap ? snap.category : null,
        mae30Pct: snap && snap.calibration ? toFinite(snap.calibration.mae30) : null,
        url: buildFundUrl(normalizedBase, code, Boolean(snap)),
      };
    });

    return {
      query: String(query).trim(),
      count: picked.length,
      results: picked,
      source: `${normalizedBase}/zh/`,
    };
  }

  async function getFundValuation(codes) {
    const list = Array.isArray(codes) ? codes : [codes];
    const clean = [...new Set(list.map(c => String(c || '').trim()).filter(c => CODE_RE.test(c)))].slice(0, 20);
    if (!clean.length) throw new Error('codes must contain 1 to 20 valid 6-digit fund codes');

    const [quotes, snapshotFunds] = await Promise.all([
      fetchQuotes(clean),
      getSnapshotFunds().catch(() => ({})),
    ]);

    const items = clean.map(code => {
      const rt = quotes.realtime[code] || null;
      const off = quotes.official[code] || null;
      const snap = snapshotFunds[code] || null;
      const useOfficial = Boolean(off && (!rt || off.navDate >= rt.valueDate));

      const topHoldings = snap && snap.disclosure && Array.isArray(snap.disclosure.rows)
        ? snap.disclosure.rows.slice(0, 5).map(r => ({ code: r.code, name: r.name, weightPct: toFinite(r.weight) }))
        : [];

      return {
        code,
        name: (rt && rt.name) || (off && off.name) || (snap && snap.name) || code,
        displaySource: useOfficial ? 'official' : (rt ? 'intraday_estimate' : (snap ? 'snapshot' : 'unavailable')),
        displayNav: useOfficial ? off.nav : (rt ? rt.estNav : (snap ? toFinite(snap.nav) : null)),
        displayChangePct: useOfficial ? (off.pct ?? (snap ? toFinite(snap.navChangeNum) : null)) : (rt ? rt.estPct : (snap ? toFinite(snap.navChangeNum) : null)),
        intradayEstimate: rt ? { estNav: rt.estNav, estPct: rt.estPct, date: rt.valueDate, time: rt.time } : null,
        officialNav: off ? { nav: off.nav, pct: off.pct, date: off.navDate } : (snap ? { nav: toFinite(snap.nav), pct: toFinite(snap.navChangeNum), date: snap.navDate } : null),
        category: snap ? snap.category : null,
        linkedETF: snap && snap.disclosure && snap.disclosure.linkedETF ? snap.disclosure.linkedETF : null,
        mae30Pct: snap && snap.calibration ? toFinite(snap.calibration.mae30) : null,
        topHoldings,
        url: buildFundUrl(normalizedBase, code, Boolean(snap)),
      };
    });

    return {
      count: items.length,
      disclaimer: '盘中估值仅供参考，最终净值以基金公司晚间公布为准。',
      items,
      poweredBy: `${normalizedBase}/zh/`,
    };
  }

  async function analyzePortfolioPenetration(holdings) {
    if (!Array.isArray(holdings) || !holdings.length) {
      throw new Error('holdings must be a non-empty array of { code, amount }');
    }
    const normalized = [];
    for (const h of holdings.slice(0, 30)) {
      const code = String((h && h.code) || '').trim();
      const amount = toFinite(h && h.amount);
      if (!CODE_RE.test(code)) throw new Error(`Invalid fund code: ${code}`);
      if (amount === null || amount <= 0) throw new Error(`amount must be > 0 for fund ${code}`);
      normalized.push({ code, amount: Number(amount.toFixed(2)) });
    }

    const codes = [...new Set(normalized.map(h => h.code))];
    const [quotes, snapshotFunds] = await Promise.all([
      fetchQuotes(codes),
      getSnapshotFunds(),
    ]);

    let totalAmount = 0;
    let totalEstProfit = 0;
    let pricedAmount = 0;
    let coveredHoldingsAmount = 0;
    const underlyingMap = new Map();
    const fundBreakdown = [];

    for (const h of normalized) {
      totalAmount += h.amount;
      const rt = quotes.realtime[h.code] || null;
      const off = quotes.official[h.code] || null;
      const snap = snapshotFunds[h.code] || null;
      const useOfficial = Boolean(off && (!rt || off.navDate >= rt.valueDate));
      const pct = useOfficial
        ? (off.pct ?? (snap ? toFinite(snap.navChangeNum) : null))
        : (rt ? rt.estPct : (snap ? toFinite(snap.navChangeNum) : null));
      const estProfit = pct !== null ? Number(((h.amount * pct) / 100).toFixed(2)) : null;
      if (estProfit !== null) {
        totalEstProfit += estProfit;
        pricedAmount += h.amount;
      }

      const rows = snap && snap.disclosure && Array.isArray(snap.disclosure.rows) ? snap.disclosure.rows : [];
      const linkedEtf = snap && snap.disclosure && snap.disclosure.linkedETF ? snap.disclosure.linkedETF : '';
      const etfCode = snap && snap.disclosure && snap.disclosure.etfCode ? snap.disclosure.etfCode : '';
      const fundRatio = snap ? toFinite(snap.fundRatio) : null;

      if (rows.length > 0) {
        coveredHoldingsAmount += h.amount;
        for (const row of rows) {
          const w = toFinite(row.weight);
          if (!row.code || w === null || w <= 0) continue;
          const exposure = h.amount * (w / 100);
          const key = `stock:${row.code}`;
          const prev = underlyingMap.get(key) || {
            type: 'stock',
            code: row.code,
            name: row.name || row.code,
            exposureAmount: 0,
            fromFunds: new Set(),
          };
          prev.exposureAmount += exposure;
          prev.fromFunds.add(h.code);
          underlyingMap.set(key, prev);
        }
      } else if (linkedEtf && etfCode) {
        coveredHoldingsAmount += h.amount;
        const w = fundRatio !== null && fundRatio > 0 ? fundRatio : 90;
        const key = `etf:${etfCode}`;
        const prev = underlyingMap.get(key) || {
          type: 'etf',
          code: etfCode,
          name: linkedEtf,
          exposureAmount: 0,
          fromFunds: new Set(),
        };
        prev.exposureAmount += h.amount * (w / 100);
        prev.fromFunds.add(h.code);
        underlyingMap.set(key, prev);
      }

      fundBreakdown.push({
        code: h.code,
        name: (rt && rt.name) || (off && off.name) || (snap && snap.name) || h.code,
        amount: h.amount,
        portfolioWeightPct: 0,
        displaySource: useOfficial ? 'official' : (rt ? 'intraday_estimate' : (snap ? 'snapshot' : 'unavailable')),
        changePct: pct,
        estProfit,
        hasHoldingsData: rows.length > 0 || Boolean(linkedEtf && etfCode),
        disclosureDate: snap && snap.disclosure ? snap.disclosure.date : null,
      });
    }

    for (const item of fundBreakdown) {
      item.portfolioWeightPct = totalAmount > 0 ? Number(((item.amount / totalAmount) * 100).toFixed(2)) : 0;
    }

    const topUnderlying = [...underlyingMap.values()]
      .map(entry => ({
        type: entry.type,
        code: entry.code,
        name: entry.name,
        exposureAmount: Number(entry.exposureAmount.toFixed(2)),
        portfolioWeightPct: totalAmount > 0 ? Number(((entry.exposureAmount / totalAmount) * 100).toFixed(2)) : 0,
        fundCount: entry.fromFunds.size,
        fromFunds: [...entry.fromFunds].sort(),
      }))
      .sort((a, b) => b.exposureAmount - a.exposureAmount)
      .slice(0, 15);

    const overlappingUnderlying = topUnderlying.filter(x => x.fundCount >= 2);

    return {
      summary: {
        totalAmount: Number(totalAmount.toFixed(2)),
        pricedAmount: Number(pricedAmount.toFixed(2)),
        totalEstProfit: pricedAmount > 0 ? Number(totalEstProfit.toFixed(2)) : null,
        totalEstPct: pricedAmount > 0 ? Number(((totalEstProfit / pricedAmount) * 100).toFixed(2)) : null,
        holdingsCoveragePct: totalAmount > 0 ? Number(((coveredHoldingsAmount / totalAmount) * 100).toFixed(2)) : 0,
      },
      fundBreakdown,
      topUnderlying,
      overlapCount: overlappingUnderlying.length,
      poweredBy: `${normalizedBase}/zh/`,
    };
  }

  async function getFundReconciliation(code) {
    const clean = String(code || '').trim();
    if (!CODE_RE.test(clean)) throw new Error('code must be a valid 6-digit fund code');
    const snapshotFunds = await getSnapshotFunds();
    const snap = snapshotFunds[clean];
    if (!snap) {
      return {
        code: clean,
        found: false,
        message: `基金 ${clean} 暂未纳入 30 日误差回归档案（当前快照收录 ${Object.keys(snapshotFunds).length} 只热门基金），仍可通过 get_fund_valuation 查询实时估值。`,
        url: buildFundUrl(normalizedBase, clean, false),
      };
    }
    const cal = snap.calibration || null;
    const bt = snap.backtestReview || null;
    const live = Array.isArray(snap.liveReview) ? snap.liveReview.slice(0, 15) : [];
    const recentBacktest = bt && Array.isArray(bt.days) ? bt.days.slice(0, 10) : [];

    return {
      code: clean,
      found: true,
      name: snap.name,
      category: snap.category,
      latestNavDate: snap.navDate,
      latestNav: toFinite(snap.nav),
      calibration: cal ? {
        mode: cal.mode,
        sampleDays: cal.sampleDays,
        r2: cal.r2,
        mae30Pct: cal.mae30,
        mae10Pct: cal.mae10,
        hitRate05Pct: cal.hitRate05,
        maxAbsDevPct: cal.maxAbsDev,
        confidence: cal.confidence,
        driftSuspected: Boolean(cal.driftSuspected),
      } : null,
      liveCloseReconciliation: live,
      recentBacktestDays: recentBacktest,
      drawdownRecovery: snap.drawdownRecovery || null,
      url: buildFundUrl(normalizedBase, clean, true),
    };
  }

  return {
    searchFunds,
    getFundValuation,
    analyzePortfolioPenetration,
    getFundReconciliation,
  };
}
