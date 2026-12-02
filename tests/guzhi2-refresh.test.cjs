const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const featureSource = fs.readFileSync(path.join(__dirname, '..', 'fund-features.js'), 'utf8');
const script = featureSource + '\n' + fs.readFileSync(path.join(__dirname, '..', 'zh/zh-app.js'), 'utf8');
const today = '2026-09-07';
const quote = (time, source = 'sina', code = '000001') => ({
    code, name: '测试基金', dwjz: 1, gsz: 1.1, gszzl: 10,
    gztime: `${today} ${time}`, valueDate: today, source
});
const deferred = () => {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
};
async function flush() {
    for (let i = 0; i < 20; i++) await Promise.resolve();
}

const serverTime = Date.parse('2026-09-07T10:10:00+08:00');

function createHarness({ clientClockOffset = 0 } = {}) {
    let now = serverTime;
    let monotonicLag = 0;
    let sequence = 0, app;
    const timers = new Map();
    const mounted = [];
    const listeners = {};
    const scripts = [];
    const watchers = [];
    function schedule(fn, delay, interval = false) {
        const id = ++sequence;
        timers.set(id, { fn, at: now + delay, interval: interval ? delay : 0 });
        return id;
    }
    const context = {
        AbortController, TextDecoder, URLSearchParams, Blob,
        URL: { createObjectURL: blob => blob, revokeObjectURL() {} },
        Date: class extends Date {
            constructor(...args) { super(...(args.length ? args : [now + clientClockOffset])); }
            static now() { return now + clientClockOffset; }
        },
        performance: { now: () => (now - serverTime) - monotonicLag },
        fetch: async url => {
            assert.equal(url, '/api/server-time');
            return { ok: true, text: async () => (now / 1000).toFixed(3) };
        },
        console: { warn() {}, error() {} },
        setTimeout: (fn, ms) => schedule(fn, ms), clearTimeout: id => timers.delete(id),
        setInterval: (fn, ms) => schedule(fn, ms, true), clearInterval: id => timers.delete(id),
        localStorage: { getItem: () => null, setItem() {} },
        window: { addEventListener: (name, fn) => { listeners[name] = fn; }, removeEventListener() {} },
        document: {
            hidden: false,
            addEventListener: (name, fn) => { listeners[name] = fn; }, removeEventListener() {},
            createElement: () => ({ remove() { this.removed = true; } }),
            getElementById: id => scripts.find(item => item.id === id && !item.removed),
            body: { appendChild: item => scripts.push(item) }
        },
        Vue: {
            ref: value => ({ value }), reactive: value => value,
            computed: fn => ({ get value() { return fn(); } }), watch: (source, fn) => watchers.push({ source, fn }), nextTick: fn => Promise.resolve().then(() => fn && fn()),
            onMounted: fn => mounted.push(fn), onBeforeUnmount() {},
            createApp: options => ({ mount: () => { app = options.setup(); } })
        }
    };
    vm.runInNewContext(`${script}\nglobalThis.selectEstimate = selectPreferredFundEstimate;`, context);
    context.fetchSinaEstimates = async () => ({});
    context.fetchSinaIntradayEstimate = async () => null;
    context.fetchOfficialEstimates = async () => ({});
    context.fetchHotFundBoard = async () => [];
    context.fetchIndexQuotes = async () => [];
    app.holdings.value = [{ code: '000001', shares: 100, costPrice: 1, costAmount: 100 }];
    app.isTradingTime.value = true;
    return {
        app, context, scripts, listeners, mounted, watchers,
        setClientClockOffset(offset) { clientClockOffset = offset; },
        simulateSleep(ms) { now += ms; monotonicLag += ms; },
        async advance(ms) {
            const end = now + ms;
            await flush();
            while (true) {
                const next = [...timers].filter(([, timer]) => timer.at <= end)
                    .sort((a, b) => a[1].at - b[1].at)[0];
                if (!next) break;
                const [id, timer] = next;
                now = timer.at;
                if (timer.interval) timer.at += timer.interval;
                else timers.delete(id);
                timer.fn();
                await flush();
            }
            now = end;
            await flush();
        }
    };
}

test('较旧的盘中响应不能覆盖更新的估值，当日官方净值仍优先', () => {
    const { context } = createHarness();
    const newer = quote('10:09:50', 'realtime');
    const older = quote('10:05:00');
    assert.equal(context.selectEstimate(newer, older, today), newer);
    assert.equal(context.selectEstimate(older, newer, today), newer);
    const official = { ...quote('官方净值', 'official'), gsz: 1.12 };
    assert.equal(context.selectEstimate(official, newer, today), official);
    assert.equal(context.selectEstimate(newer, official, today), official);
});

test('主源返回当天但延迟的估值时仍查询备用源，并采用较新的行情', async () => {
    const { app, context } = createHarness();
    context.fetchSinaEstimates = async () => ({ '000001': quote('10:05:00') });
    context.fetchRealtimeEstimate = async () => quote('10:09:50', 'realtime');
    await app.refreshAll(true);
    assert.equal(app.fundEstimates['000001'].gztime, `${today} 10:09:50`);
    assert.equal(app.fundEstimates['000001'].source, 'realtime');
});

test('主源慢响应不阻塞官方查询，备用源无需等待主源超时', async () => {
    const h = createHarness();
    const slow = deferred();
    let officialCalls = 0, fallbackCalls = 0;
    h.context.fetchSinaEstimates = () => slow.promise;
    h.context.fetchOfficialEstimates = async () => { officialCalls++; return {}; };
    h.context.fetchRealtimeEstimate = async () => { fallbackCalls++; return quote('10:09:50', 'realtime'); };
    const refresh = h.app.refreshAll(true);
    await h.advance(1000);
    assert.equal(officialCalls, 1);
    assert.equal(fallbackCalls, 1);
    assert.equal(h.app.fundEstimates['000001'].source, 'realtime');
    slow.resolve({ '000001': quote('10:05:00') });
    await refresh;
    assert.equal(h.app.fundEstimates['000001'].source, 'realtime');
});

test('备用返回空估值时保留新浪数据和上游时间', async () => {
    const { app, context } = createHarness();
    context.fetchSinaEstimates = async () => ({ '000001': quote('10:05:00') });
    context.fetchRealtimeEstimate = async () => null;
    await app.refreshAll(true);
    const estimate = app.fundEstimates['000001'];
    assert.equal(estimate.source, 'sina');
    assert.equal(estimate.gsz, 1.1);
    assert.equal(estimate.gztime, `${today} 10:05:00`);
    assert.equal(app.metrics.value[0].sourceName, '新浪');
    assert.equal(app.quoteFreshness.value.time, '10:05');
});

test('008989 缺少主源时显示基金速查当日估值，当日正式净值公布后优先显示正式净值', async () => {
    const { app, context } = createHarness();
    const code = '008989';
    app.holdings.value = [{ code, shares: 100, costPrice: 3, costAmount: 300 }];
    context.fetchRealtimeEstimate = async () => null;
    const prior = { ...quote('官方净值', 'official', code), valueDate: '2026-09-04', gsz: 3.23 };
    context.fetchOfficialEstimates = async () => ({ [code]: prior });
    context.fetch = async url => {
        assert.match(url, /^\/api\/fund-valuation\/008989\?minute=\d+$/);
        return { ok: true, text: async () => `2026-09-04|3.2300|3.2300|-0.0719|-2.18%|3.34%|0.1079|3.3379|3.3019|${today}|10:07:00` };
    };

    await app.refreshAll(true);
    assert.equal(app.fundEstimates[code].source, 'dayfund');
    assert.equal(app.metrics.value[0].estChangePercent, 3.34);
    assert.equal(app.metrics.value[0].estTime, `${today} 10:07:00`);
    assert.ok(Math.abs(app.metrics.value[0].dailyProfit - 10.79) < 1e-9);

    app.currentTime.value = new context.Date('2026-09-07T10:12:00+08:00');
    assert.equal(app.metrics.value[0].isStale, true);
    assert.equal(app.metrics.value[0].dailyProfit, null);
    assert.ok(Math.abs(app.metrics.value[0].displayDailyProfit - 10.79) < 1e-9);
    assert.equal(app.summary.value.dailyPricedCount, 0);

    app.currentTime.value = new context.Date('2026-09-08T10:12:00+08:00');
    assert.equal(app.metrics.value[0].displayDailyProfit, null);
    app.currentTime.value = new context.Date('2026-09-07T10:12:00+08:00');

    context.fetchOfficialEstimates = async () => ({ [code]: { ...prior, valueDate: today, gsz: 3.4 } });
    await app.refreshAll(true, true);
    assert.equal(app.fundEstimates[code].source, 'official');
    assert.equal(app.fundEstimates[code].gsz, 3.4);
});

test('基金速查旧日期或涨跌与净值不一致时不使用估值', async () => {
    const { context } = createHarness();
    for (const [date, percent] of [['2026-09-04', '3.34%'], [today, '1.34%']]) {
        context.fetch = async () => ({
            ok: true,
            text: async () => `2026-09-03|3.2300|3.2300|-0.0719|-2.18%|${percent}|0.1079|3.3379|3.3019|${date}|10:07:00`
        });
        assert.equal(await context.fetchDayfundEstimate(), null);
    }
});

test('基金速查同分钟内复用有效缓存，减少 10 秒轮询重复回源', async () => {
    const h = createHarness();
    let calls = 0;
    h.context.fetch = async () => {
        calls++;
        return {
            ok: true,
            status: 200,
            text: async () => `2026-09-04|3.2300|3.2300|-0.0719|-2.18%|3.34%|0.1079|3.3379|3.3019|${today}|10:09:00`
        };
    };
    const first = await h.context.fetchDayfundEstimate('008989');
    assert.equal(first.source, 'dayfund');
    assert.equal(calls, 1);

    await h.advance(30 * 1000);
    const second = await h.context.fetchDayfundEstimate('008989');
    assert.equal(second.gszzl, 3.34);
    assert.equal(calls, 1, '50 秒内应复用内存缓存，不重复请求后端');

    await h.advance(30 * 1000);
    const third = await h.context.fetchDayfundEstimate('008989');
    assert.equal(third.source, 'dayfund');
    assert.equal(calls, 2, '超过 50 秒后应允许重新拉取最新估值');
});

test('基金速查超时或上游降级 204 时触发指数退避熔断，冷却到期后自动恢复', async () => {
    const h = createHarness();
    let calls = 0;
    let mode = 'degraded-204';
    h.context.fetch = async () => {
        calls++;
        if (mode === 'degraded-204') {
            return {
                ok: true,
                status: 204,
                headers: { get: name => (name.toLowerCase() === 'x-dayfund-upstream' ? 'error' : null) },
                text: async () => ''
            };
        }
        if (mode === '504') {
            return { ok: false, status: 504, text: async () => '' };
        }
        return {
            ok: true,
            status: 200,
            text: async () => `2026-09-04|3.2300|3.2300|-0.0719|-2.18%|3.34%|0.1079|3.3379|3.3019|${today}|10:12:00`
        };
    };

    assert.equal(await h.context.fetchDayfundEstimate('008989'), null);
    assert.equal(calls, 1);

    // 冷却期（2 分钟）内直接跳过网络请求
    await h.advance(60 * 1000);
    assert.equal(await h.context.fetchDayfundEstimate('008989'), null);
    assert.equal(calls, 1, '首次失败 2 分钟冷却期内不应重复打上游');

    // 2 分钟到期后第二次失败（504），退避翻倍至 4 分钟
    await h.advance(61 * 1000);
    mode = '504';
    await assert.rejects(h.context.fetchDayfundEstimate('008989'), /504/);
    assert.equal(calls, 2);

    await h.advance(3 * 60 * 1000);
    assert.equal(await h.context.fetchDayfundEstimate('008989'), null);
    assert.equal(calls, 2, '连续第二次失败应退避 4 分钟');

    // 4 分钟到期后上游恢复，成功拿到 200 并重置退避
    await h.advance(61 * 1000);
    mode = 'ok';
    const recovered = await h.context.fetchDayfundEstimate('008989');
    assert.equal(recovered.source, 'dayfund');
    assert.equal(calls, 3);
});

test('分时通道提供更新估值，其他慢请求不阻塞已返回的基金', async () => {
    const h = createHarness();
    const slow = deferred();
    h.app.holdings.value.push({ code: '000002', name: '第二只基金' });
    h.context.fetchSinaEstimates = async () => ({
        '000001': quote('10:08:00'), '000002': quote('10:08:00', 'sina', '000002')
    });
    h.context.fetchRealtimeEstimate = async () => null;
    h.context.fetchSinaIntradayEstimate = code => code === '000001'
        ? Promise.resolve({ ...quote('10:10:00', 'sina-intraday'), name: '' }) : slow.promise;
    const refresh = h.app.refreshAll(true);
    await flush();
    assert.equal(h.app.fundEstimates['000001'].gztime, `${today} 10:10:00`);
    assert.equal(h.app.fundEstimates['000001'].name, '测试基金');
    assert.equal(h.app.metrics.value[0].sourceName, '新浪分时');
    slow.reject(new Error('单只基金分时请求超时'));
    await refresh;
    assert.equal(h.app.fundEstimates['000001'].source, 'sina-intraday');
    assert.equal(h.app.fundEstimates['000002'].gztime, `${today} 10:08:00`);
    assert.equal(h.app.quoteFreshness.value.time, '10:08–10:10');
    assert.equal(h.app.quoteFreshness.value.ageLabel, '最旧2分前');
});

test('单只备用请求卡住时，其他基金及获取时间立即更新', async () => {
    const { app, context } = createHarness();
    const slow = deferred();
    app.holdings.value.push({ code: '000002' });
    context.fetchRealtimeEstimate = code => code === '000001'
        ? Promise.resolve(quote('10:09:50', 'realtime')) : slow.promise;
    const refresh = app.refreshAll(true);
    await flush();
    assert.equal(app.fundEstimates['000001']?.source, 'realtime');
    assert.ok(app.lastUpdated.value, '获取时间不应等待其他慢请求');
    slow.reject(new Error('备用源不可用'));
    await refresh;
});

test('更新失败后仍能再次刷新，旧行情不会倒退', async () => {
    const { app, context } = createHarness();
    let calls = 0;
    context.fetchSinaEstimates = async () => { calls++; return { '000001': quote('10:09:50') }; };
    context.saveHoldings = () => { throw new Error('测试处理异常'); };
    await assert.rejects(app.refreshAll(), /测试处理异常/);
    assert.equal(app.isUpdating.value, false);
    await assert.rejects(app.refreshAll(), /测试处理异常/);
    assert.equal(calls, 2);
});

test('盘中估值每 10 秒刷新，估值榜与指数仍每 30 秒，隐藏暂停并在恢复时刷新', async () => {
    const h = createHarness();
    let fundCalls = 0, marketCalls = 0;
    h.context.fetchSinaEstimates = async () => { fundCalls++; return { '000001': quote('10:09:50') }; };
    h.context.fetchHotFundBoard = async () => { marketCalls++; return []; };
    await Promise.all(h.mounted.map(fn => fn()));
    h.app.holdings.value = [{ code: '000001' }];
    await h.advance(30000);
    assert.equal(fundCalls, 3);
    assert.equal(marketCalls, 2, '包括首次加载和第 30 秒');
    h.context.document.hidden = true;
    h.listeners.visibilitychange();
    await h.advance(30000);
    assert.equal(fundCalls, 3);
    h.context.document.hidden = false;
    await h.listeners.visibilitychange();
    await flush();
    assert.equal(fundCalls, 4);
});


test('单只查询分别交付盘中估值和正式净值', async () => {
    const { context } = createHarness();
    context.fetchSinaEstimates = async () => ({ '000001': quote('10:10:00') });
    context.fetchOfficialEstimates = async () => ({ '000001': quote('官方净值', 'official') });
    const records = [];
    await context.fetchFundEstimate('000001', data => records.push(data));
    assert.deepEqual(records.map(item => item.source).sort(), ['official', 'sina']);
});

test('较旧响应不能篡改已选行情的抓取时间，展示无需等待慢基金', async () => {
    const h = createHarness();
    const slow = deferred();
    const receivedAt = h.context.Date.now() - 100;
    h.context.fetchSinaEstimates = async () => ({ '000001': {
        ...quote('10:09:50'), receivedAt: receivedAt + 50, requestStartedAt: receivedAt - 50
    } });
    h.context.fetchSinaIntradayEstimate = async () => ({
        ...quote('10:10:00', 'sina-intraday'), receivedAt, requestStartedAt: receivedAt - 500
    });
    h.context.fetchOfficialEstimates = () => slow.promise;
    const refresh = h.app.refreshAll(true);
    await flush();
    assert.equal(h.app.fundEstimates['000001'].receivedAt, receivedAt);
    assert.equal(h.app.fundEstimates['000001'].requestStartedAt, receivedAt - 500);
    assert.ok(h.app.fundEstimates['000001'].displayedAt >= receivedAt);
    assert.ok(h.app.displayUpdatedAt.value);
    assert.equal(h.app.lastUpdated.value.getTime(), receivedAt + 50);
    slow.resolve({});
    await refresh;
});

test('刷新失败保留旧记录并标记，正式净值缓存不能掩盖估值失败', async () => {
    const h = createHarness();
    h.context.fetchSinaEstimates = async () => ({ '000001': quote('10:10:00') });
    h.context.fetchOfficialEstimates = async () => ({ '000001': {
        ...quote('官方净值', 'official'), valueDate: '2026-09-04', fetchedAt: h.context.Date.now()
    } });
    await h.app.refreshAll(true);
    h.context.fetchSinaEstimates = async () => ({});
    h.context.fetchRealtimeEstimate = async () => null;
    await h.app.refreshAll(true);
    assert.equal(h.app.fundEstimates['000001'].source, 'sina');
    assert.equal(h.app.metrics.value[0].isStale, true);
    assert.match(h.app.dataStatus.value, /刷新失败/);
    h.context.fetchSinaEstimates = async () => ({ '000001': quote('10:10:00') });
    await h.app.refreshAll(true);
    assert.equal(h.app.metrics.value[0].isStale, false);
});

test('官方净值先返回时立即展示，不等待盘中接口', async () => {
    const h = createHarness();
    const slow = deferred();
    h.context.fetchSinaEstimates = () => slow.promise;
    h.context.fetchOfficialEstimates = async () => ({ '000001': quote('官方净值', 'official') });
    const refresh = h.app.refreshAll(true);
    await flush();
    assert.equal(h.app.fundEstimates['000001']?.source, 'official');
    slow.resolve({ '000001': quote('10:10:00') });
    await refresh;
});


test('正式净值优先展示，盘中记录仍分别保留，新增基金亦如此', async () => {
    const h = createHarness();
    h.context.fetchSinaEstimates = async () => ({ '000003': quote('10:10:00', 'sina', '000003') });
    h.context.fetchOfficialEstimates = async () => ({ '000003': quote('官方净值', 'official', '000003') });
    h.app.form.code = '000003';
    h.app.form.costAmount = '100';
    h.app.form.cumulativeProfit = '0';
    await h.app.submitForm();
    assert.equal(h.app.fundEstimates['000003'].source, 'official');
    assert.equal(h.app.realtimeFundEstimates['000003'].source, 'sina');
    assert.equal(h.app.officialFundNAVs['000003'].source, 'official');
});

test('设备时钟慢一天时，新增基金仍按服务器日期选择当日估值', async () => {
    const h = createHarness({ clientClockOffset: -86400000 });
    const { app, context } = h;
    const code = '000003';
    context.fetchSinaIntradayEstimate = async () => context.normalizeFundData({
        FCODE: code, NAV: 2, GSZ: 2.2, GSZZL: 10, GZTIME: `${today} 10:09:50`
    });
    context.fetchOfficialEstimates = async () => ({ [code]: {
        ...quote('官方净值', 'official', code), valueDate: '2026-09-04', gsz: 1.9
    } });
    app.form.code = code;
    app.form.costAmount = '100';
    app.form.cumulativeProfit = '0';
    await app.submitForm();

    const holding = app.holdings.value.find(item => item.code === code);
    assert.equal(app.fundEstimates[code].valueDate, today);
    assert.equal(holding.shares, 50);
    assert.equal(holding.createdAt, new Date(serverTime).toISOString());
    assert.equal(holding.baselineAt, holding.createdAt);
    assert.ok(Math.abs(app.metrics.value.find(item => item.code === code).dailyProfit - 10) < 1e-9);

    h.setClientClockOffset(86400000);
    await h.advance(1500);
    assert.equal(context.fundNow(), serverTime + 1500);
    assert.equal(app.formatTime(context.fundNow()), '10:10:01');
});

test('服务器时间不可用时保留待提交的数据，校准后可以重试', async () => {
    const { app, context } = createHarness({ clientClockOffset: 86400000 });
    const code = '000003';
    const serverFetch = context.fetch;
    context.fetch = async () => ({ ok: true, text: async () => '<html>错误页面</html>' });
    context.fetchSinaEstimates = async () => ({ [code]: quote('10:09:50', 'sina', code) });
    app.form.code = code;
    app.form.costAmount = '100';
    app.form.cumulativeProfit = '0';
    await app.submitForm();
    assert.equal(app.holdings.value.some(item => item.code === code), false);
    assert.equal(app.form.code, code);
    assert.match(app.toasts.value.at(-1).message, /无法校准服务器时间/);

    context.fetch = serverFetch;
    await app.submitForm();
    assert.equal(app.holdings.value.find(item => item.code === code).createdAt, new Date(serverTime).toISOString());
});

test('时钟驱动的重复统计不重复写入相同每日快照', async () => {
    const h = createHarness();
    await h.context.syncServerTime();
    let writes = 0;
    h.context.saveHistory = () => { writes++; };
    h.app.fundEstimates['000001'] = quote('10:10:00');
    const watcher = h.watchers.find(item => item.source === h.app.summary);
    watcher.fn(h.app.summary.value);
    watcher.fn(h.app.summary.value);
    assert.equal(writes, 1);
    h.app.fundEstimates['000001'].gsz = 1.2;
    watcher.fn(h.app.summary.value);
    assert.equal(writes, 2);
});

test('分组筛选按代码定位原始持仓，重命名和移除不改变份额', () => {
    const h = createHarness();
    h.app.holdings.value.push({ code: '000002', name: '第二只', shares: 200, costPrice: 2, costAmount: 400 });
    h.app.groupName.value = '科技';
    h.app.saveGroup();
    h.app.assignGroup('000002', '科技');
    h.app.activeGroup.value = '科技';
    assert.equal(h.app.filteredMetrics.value.length, 1);
    assert.equal(h.app.filteredMetrics.value[0].code, '000002');
    assert.equal(h.app.holdingIndex(h.app.filteredMetrics.value[0].code), 1);
    h.app.startEdit(h.app.holdingIndex('000002'));
    assert.equal(h.app.form.code, '000002');
    assert.equal(h.app.form.group, '科技');
    h.app.renameGroupFrom.value = '科技'; h.app.groupName.value = '长期';
    h.app.saveGroup();
    assert.equal(h.app.holdings.value[1].group, '长期');
    assert.equal(h.app.activeGroup.value, '长期');
    h.app.removeGroup('长期');
    assert.equal(h.app.holdings.value.length, 2);
    assert.equal(h.app.holdings.value[1].shares, 200);
    assert.equal(h.app.holdings.value[1].group, '');
    assert.equal(h.app.activeGroup.value, '');
});

test('错误备份只显示错误，不改变持仓；合并默认保留已有代码', () => {
    const h = createHarness();
    h.app.backupText.value = '{bad'; h.app.previewBackup();
    assert.equal(h.app.importPreview.value, null);
    assert.match(h.app.importError.value, /有效的 JSON/);
    assert.equal(h.app.applyBackup(), false);
    assert.equal(h.app.holdings.value[0].shares, 100);
    h.app.backupText.value = JSON.stringify({ format: 'fund-portfolio', version: 1, groups: ['科技'], archive: {}, history: [], holdings: [
        { code: '000001', shares: 999, costPrice: 1, costAmount: 999 },
        { code: '000002', shares: 200, costPrice: 2, costAmount: 400, group: '科技' }
    ] });
    h.app.previewBackup();
    assert.equal(h.app.importCounts.value.added, 1);
    assert.equal(h.app.importCounts.value.duplicates, 1);
    assert.equal(h.app.applyBackup(), true);
    assert.equal(h.app.holdings.value.length, 2);
    assert.equal(h.app.holdings.value[0].shares, 100);
    assert.equal(h.app.holdings.value[1].group, '科技');
});

test('详情请求历史净值可补齐正式净值，与之前实际采样配对，失败明确显示', async () => {
    const h = createHarness();
    h.app.recordObservation('000001', quote('10:10:00'));
    h.app.detailCode.value = '000001';
    h.context.fetchFundMobileData = async endpoint => {
        if (endpoint === 'FundMNHisNetList') return { Datas: [{ FSRQ: today, DWJZ: '1.12', JZZZL: '12' }] };
        throw new Error('unavailable');
    };
    await h.app.loadFundDetails(true);
    assert.equal(h.app.reviewRows.value.length, 1);
    assert.equal(h.app.reviewRows.value[0].estimate.nav, 1.1);
    assert.equal(h.app.reviewRows.value[0].official.nav, 1.12);
    assert.equal(h.app.reviewStats.value.count, 1);
    assert.match(h.app.detailState.value.holdingsError, /获取失败/);
    assert.equal(h.app.detailState.value.loading, false);
});

test('服务器时间首次失败时标注未校准并自动重试，恢复后覆盖偏快的本机抓取时间', async () => {
    const h = createHarness({ clientClockOffset: 3600 * 1000 });
    const serverFetch = h.context.fetch;
    let serverAvailable = false;
    let timeCalls = 0;
    h.context.fetch = async url => {
        if (url === '/api/server-time') {
            timeCalls++;
            if (!serverAvailable) return { ok: false, status: 503, text: async () => '' };
            return serverFetch(url);
        }
        return serverFetch(url);
    };
    h.context.fetchSinaEstimates = async () => ({ '000001': quote('10:09:50') });
    await Promise.all(h.mounted.map(fn => fn()));
    h.app.holdings.value = [{ code: '000001', shares: 100, costPrice: 1, costAmount: 100 }];
    await h.app.refreshAll(true);
    assert.equal(h.app.serverTimeSynced.value, false);
    assert.equal(h.app.formatTime(h.app.lastUpdated.value), '11:10:00', '未校准时暂用偏快 1 小时的本机时间');

    serverAvailable = true;
    await h.advance(5000);
    assert.ok(timeCalls >= 2, '应在 5 秒内自动重试服务器时间');
    assert.equal(h.app.serverTimeSynced.value, true);
    await h.app.refreshAll(true);
    assert.equal(h.app.formatTime(h.app.lastUpdated.value), '10:10:05', '校准成功后应覆盖先前偏快的本机抓取时间');
});

test('系统休眠导致单调时钟停顿后，时钟检查立即重新校准服务器时间', async () => {
    const h = createHarness();
    const serverFetch = h.context.fetch;
    let timeCalls = 0;
    h.context.fetch = async url => {
        if (url === '/api/server-time') timeCalls++;
        return serverFetch(url);
    };
    await Promise.all(h.mounted.map(fn => fn()));
    assert.equal(timeCalls, 1);
    h.simulateSleep(15 * 1000);
    await h.advance(1000);
    assert.equal(timeCalls, 2, '休眠 15 秒唤醒后无需等待 60 秒即应重同步');
    assert.equal(h.app.formatTime(h.context.fundNow()), '10:10:16');
});

test('备份导出时间 exportedAt 使用服务器时间而非偏离的本机时间', async () => {
    const h = createHarness({ clientClockOffset: 86400000 });
    await h.context.syncServerTime();
    let exportedBlob = null;
    h.context.URL.createObjectURL = blob => { exportedBlob = blob; return 'blob:test'; };
    h.context.document.createElement = () => ({ click() {}, remove() {} });
    h.app.exportBackup();
    const payload = JSON.parse(await exportedBlob.text());
    assert.equal(payload.exportedAt, new Date(serverTime).toISOString());
});
