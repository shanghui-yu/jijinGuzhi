(function () {
  'use strict';

  const ext = globalThis.HoldingsVistaExt;
  const STORAGE_KEY = 'hv_watchlist_v1';
  const SNAPSHOT_KEY = 'hv_snapshot_cache_v1';
  const NAME_INDEX_KEY = 'hv_name_index_cache_v1';
  const SNAPSHOT_TTL_MS = 15 * 60 * 1000;
  const NAME_INDEX_TTL_MS = 24 * 60 * 60 * 1000;

  let watchlist = [];
  let snapshotFunds = {};
  let nameIndex = [];
  let quotesByCode = {};
  let lastRefreshText = '';

  const els = {
    refreshBtn: document.getElementById('refresh-btn'),
    summaryLabel: document.getElementById('summary-label'),
    summaryValue: document.getElementById('summary-value'),
    summaryPct: document.getElementById('summary-pct'),
    summarySub: document.getElementById('summary-sub'),
    searchInput: document.getElementById('search-input'),
    amountInput: document.getElementById('amount-input'),
    addBtn: document.getElementById('add-btn'),
    suggestList: document.getElementById('suggest-list'),
    statusBar: document.getElementById('status-bar'),
    fundList: document.getElementById('fund-list'),
  };

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function storageGet(keys) {
    if (hasChromeStorage()) {
      return new Promise(resolve => chrome.storage.local.get(keys, resolve));
    }
    const out = {};
    for (const k of keys) {
      try {
        const raw = localStorage.getItem(k);
        if (raw) out[k] = JSON.parse(raw);
      } catch (_) {}
    }
    return Promise.resolve(out);
  }

  function storageSet(obj) {
    if (hasChromeStorage()) {
      return new Promise(resolve => chrome.storage.local.set(obj, resolve));
    }
    for (const [k, v] of Object.entries(obj)) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (_) {}
    }
    return Promise.resolve();
  }

  function showStatus(msg) {
    if (!msg) {
      els.statusBar.hidden = true;
      els.statusBar.textContent = '';
      return;
    }
    els.statusBar.hidden = false;
    els.statusBar.textContent = msg;
  }

  function fmtPct(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
  }

  function fmtMoney(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function clsForNum(val) {
    if (val === null || val === undefined || !Number.isFinite(val) || val === 0) return '';
    return val > 0 ? 'up' : 'down';
  }

  async function fetchGbText(url) {
    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const buf = await resp.arrayBuffer();
    try {
      return new TextDecoder('gb18030').decode(buf);
    } catch (_) {
      return new TextDecoder('utf-8').decode(buf);
    }
  }

  async function loadSnapshot(force) {
    const cached = (await storageGet([SNAPSHOT_KEY]))[SNAPSHOT_KEY];
    if (!force && cached && cached.ts && Date.now() - cached.ts < SNAPSHOT_TTL_MS && cached.funds) {
      snapshotFunds = cached.funds;
      return;
    }
    try {
      const resp = await fetch(`${ext.SITE_BASE}/zh/fund-catalog-snapshot.json`, { cache: 'default' });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data && data.funds && typeof data.funds === 'object') {
        snapshotFunds = data.funds;
        await storageSet({ [SNAPSHOT_KEY]: { ts: Date.now(), funds: snapshotFunds } });
      }
    } catch (_) {
      if (cached && cached.funds) snapshotFunds = cached.funds;
    }
  }

  async function loadNameIndex() {
    if (nameIndex.length > 0) return;
    const cached = (await storageGet([NAME_INDEX_KEY]))[NAME_INDEX_KEY];
    if (cached && cached.ts && Date.now() - cached.ts < NAME_INDEX_TTL_MS && Array.isArray(cached.funds)) {
      nameIndex = cached.funds;
      return;
    }
    try {
      const resp = await fetch(`${ext.SITE_BASE}/zh/fund-name-index.json`, { cache: 'force-cache' });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data && Array.isArray(data.funds)) {
        nameIndex = data.funds;
        await storageSet({ [NAME_INDEX_KEY]: { ts: Date.now(), funds: nameIndex } });
      }
    } catch (_) {
      if (cached && Array.isArray(cached.funds)) nameIndex = cached.funds;
    }
  }

  async function refreshQuotes(forceSnapshot) {
    els.refreshBtn.disabled = true;
    showStatus('');
    try {
      await loadSnapshot(Boolean(forceSnapshot));
      const codes = watchlist.map(item => item.code).filter(c => /^\d{6}$/.test(c));
      if (!codes.length) {
        quotesByCode = {};
        render();
        return;
      }
      const fuUrl = `${ext.SITE_BASE}/api/sina-fund/${codes.map(c => `fu_${c}`).join(',')}`;
      const fUrl = `${ext.SITE_BASE}/api/sina-fund/${codes.map(c => `f_${c}`).join(',')}`;
      const [fuText, fText] = await Promise.all([
        fetchGbText(fuUrl).catch(() => ''),
        fetchGbText(fUrl).catch(() => ''),
      ]);
      const rtMap = ext.parseSinaRealtime(fuText);
      const offMap = ext.parseSinaOfficial(fText);
      const next = {};
      for (const code of codes) {
        next[code] = ext.mergeFundQuote(rtMap[code], offMap[code], snapshotFunds[code]);
      }
      quotesByCode = next;
      if (!fuText && !fText) {
        showStatus('实时行情拉取失败，当前展示本地缓存快照');
      }
      const now = new Date();
      lastRefreshText = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} 更新`;
    } catch (_) {
      showStatus('网络异常，请稍后点击刷新');
    } finally {
      els.refreshBtn.disabled = false;
      render();
    }
  }

  function render() {
    const rows = watchlist.map(h => ext.calcHoldingRow(h, quotesByCode[h.code]));
    const summary = ext.calcPortfolioSummary(rows);

    if (summary.totalAmount > 0) {
      els.summaryLabel.textContent = '今日预估盈亏（元）';
      els.summaryValue.textContent = fmtMoney(summary.totalProfit);
      els.summaryValue.className = `summary-value mono ${clsForNum(summary.totalProfit)}`;
      els.summaryPct.textContent = fmtPct(summary.totalPct);
      els.summaryPct.className = `mono ${clsForNum(summary.totalPct)}`;
      els.summarySub.textContent = `${summary.count} 只 · ${lastRefreshText || '等待刷新'}`;
    } else {
      els.summaryLabel.textContent = '自选基金涨跌分布';
      els.summaryValue.textContent = `涨 ${summary.upCount} / 跌 ${summary.downCount}`;
      els.summaryValue.className = 'summary-value';
      els.summaryPct.textContent = '填入金额可看盈亏';
      els.summaryPct.className = 'summary-sub';
      els.summarySub.textContent = lastRefreshText || '等待刷新';
    }

    els.fundList.textContent = '';
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '还没有自选基金，在上方输入 6 位代码或简称添加';
      els.fundList.appendChild(empty);
      return;
    }

    for (const row of rows) {
      const card = document.createElement('div');
      card.className = 'fund-card';

      const left = document.createElement('div');
      left.style.minWidth = '0';

      const title = document.createElement('div');
      title.className = 'fund-title';
      const link = document.createElement('a');
      link.className = 'fund-link';
      link.href = ext.buildFundUrl(row.code, row.hasSnapshot);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `${row.code} ${row.name}`;
      title.appendChild(link);

      const sub = document.createElement('div');
      sub.className = 'fund-sub';
      const tag = document.createElement('span');
      tag.className = row.status === 'official' || row.status === 'snapshot' ? 'tag tag-official' : 'tag';
      tag.textContent = row.status === 'realtime' ? `盘中 ${row.displayTime}` : (row.displayTime || '暂无');
      sub.appendChild(tag);

      if (row.displayNav !== null) {
        const navSpan = document.createElement('span');
        navSpan.className = 'mono';
        navSpan.textContent = `净值 ${row.displayNav.toFixed(4)}`;
        sub.appendChild(navSpan);
      }
      if (row.mae30 !== null) {
        const maeSpan = document.createElement('span');
        maeSpan.className = 'mono';
        maeSpan.textContent = `30日误差 ±${row.mae30.toFixed(2)}%`;
        sub.appendChild(maeSpan);
      }

      left.appendChild(title);
      left.appendChild(sub);

      const right = document.createElement('div');
      right.className = 'fund-right';

      const pct = document.createElement('div');
      pct.className = `pct-pill mono ${clsForNum(row.displayPct)}`;
      pct.textContent = fmtPct(row.displayPct);
      right.appendChild(pct);

      const rowActions = document.createElement('div');
      rowActions.className = 'row-actions';

      const amtInput = document.createElement('input');
      amtInput.className = 'mini-amount mono';
      amtInput.type = 'number';
      amtInput.min = '0';
      amtInput.step = '100';
      amtInput.placeholder = '持仓金额';
      amtInput.title = '填写持仓金额（元）计算今日预估收益';
      amtInput.value = row.amount > 0 ? String(row.amount) : '';
      amtInput.addEventListener('change', async () => {
        const nextAmt = Math.max(0, Number(amtInput.value) || 0);
        const item = watchlist.find(x => x.code === row.code);
        if (item) {
          item.amount = nextAmt;
          await storageSet({ [STORAGE_KEY]: watchlist });
          render();
        }
      });
      rowActions.appendChild(amtInput);

      const delBtn = document.createElement('button');
      delBtn.className = 'del-btn';
      delBtn.type = 'button';
      delBtn.title = '移除';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async () => {
        watchlist = watchlist.filter(x => x.code !== row.code);
        await storageSet({ [STORAGE_KEY]: watchlist });
        render();
      });
      rowActions.appendChild(delBtn);

      if (row.estProfit !== null) {
        const pSpan = document.createElement('span');
        pSpan.className = `mono ${clsForNum(row.estProfit)}`;
        pSpan.style.fontSize = '11px';
        pSpan.textContent = fmtMoney(row.estProfit);
        right.appendChild(pSpan);
      }
      right.appendChild(rowActions);

      card.appendChild(left);
      card.appendChild(right);
      els.fundList.appendChild(card);
    }
  }

  function renderSuggestions() {
    const q = els.searchInput.value.trim();
    if (!q || /^\d{6}$/.test(q) || !nameIndex.length) {
      els.suggestList.hidden = true;
      els.suggestList.textContent = '';
      return;
    }
    const matches = ext.searchFundIndex(nameIndex, q, 8);
    if (!matches.length) {
      els.suggestList.hidden = true;
      els.suggestList.textContent = '';
      return;
    }
    els.suggestList.textContent = '';
    for (const m of matches) {
      const li = document.createElement('li');
      const codeEl = document.createElement('span');
      codeEl.className = 'suggest-code mono';
      codeEl.textContent = m.code;
      const nameEl = document.createElement('span');
      nameEl.className = 'suggest-name';
      nameEl.textContent = m.name;
      li.appendChild(codeEl);
      li.appendChild(nameEl);
      li.addEventListener('mousedown', e => {
        e.preventDefault();
        addFund(m.code, m.name);
      });
      els.suggestList.appendChild(li);
    }
    els.suggestList.hidden = false;
  }

  async function addFund(codeInput, nameInput) {
    let code = String(codeInput || '').trim();
    let name = String(nameInput || '').trim();
    if (!/^\d{6}$/.test(code)) {
      const m = ext.searchFundIndex(nameIndex, code, 1)[0];
      if (!m) {
        showStatus('请输入 6 位基金代码，或从联想列表中选择');
        return;
      }
      code = m.code;
      name = m.name;
    }
    if (watchlist.some(x => x.code === code)) {
      showStatus(`基金 ${code} 已在自选列表中`);
      return;
    }
    const amount = Math.max(0, Number(els.amountInput.value) || 0);
    watchlist.unshift({ code, name: name || (snapshotFunds[code] && snapshotFunds[code].name) || code, amount });
    await storageSet({ [STORAGE_KEY]: watchlist });
    els.searchInput.value = '';
    els.amountInput.value = '';
    els.suggestList.hidden = true;
    await refreshQuotes(false);
  }

  function bindEvents() {
    els.refreshBtn.addEventListener('click', () => refreshQuotes(true));
    els.addBtn.addEventListener('click', () => addFund(els.searchInput.value));
    els.searchInput.addEventListener('focus', () => loadNameIndex());
    els.searchInput.addEventListener('input', () => {
      if (!nameIndex.length) {
        loadNameIndex().then(renderSuggestions);
      } else {
        renderSuggestions();
      }
    });
    els.searchInput.addEventListener('blur', () => {
      setTimeout(() => { els.suggestList.hidden = true; }, 120);
    });
    els.searchInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') addFund(els.searchInput.value);
    });
  }

  async function init() {
    bindEvents();
    const stored = await storageGet([STORAGE_KEY, SNAPSHOT_KEY]);
    watchlist = Array.isArray(stored[STORAGE_KEY]) ? stored[STORAGE_KEY] : ext.DEFAULT_WATCHLIST.map(x => ({ ...x }));
    if (stored[SNAPSHOT_KEY] && stored[SNAPSHOT_KEY].funds) {
      snapshotFunds = stored[SNAPSHOT_KEY].funds;
    }
    render();
    await refreshQuotes(false);
  }

  init();
})();
