const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '..', 'zh/zh-app.js'), 'utf8');
function marketHarness() {
    const context = { Date, TextDecoder, URLSearchParams, AbortController, setTimeout, clearTimeout, console };
    vm.runInNewContext(script.slice(0, script.indexOf('// ===== Vue App =====')), context);
    return context;
}
test('同域行情代理返回有效行情，查询参数不附加 JSONP 回调', async () => {
    const c = marketHarness();
    const payload = { data: { diff: [{ f12: '000001', f2: 3800, f3: 0 }] } };
    let requested;
    c.fetch = async (url, options) => {
        requested = new URL(url, 'https://113688.xyz');
        assert.equal(options.cache, 'no-store');
        return { ok: true, json: async () => payload };
    };
    c.fetchJsonp = async () => { throw new Error('不应执行外域请求'); };
    const params = new URLSearchParams({ secids: '1.000001', fields: 'f12,f2,f3' });
    const result = await c.fetchEastmoneyList(params, ['/api/market/ulist']);
    assert.equal(result, payload);
    assert.equal(requested.pathname, '/api/market/ulist');
    assert.equal(requested.searchParams.get('secids'), '1.000001');
    assert.equal(requested.searchParams.has('cb'), false);
    assert.equal(params.has('cb'), false);
});
test('代理 HTTP 错误或空行情会切换备用源，保留原有外域 JSONP 通道', async () => {
    const c = marketHarness();
    const requests = [];
    c.fetch = async url => {
        requests.push(url);
        return requests.length === 1
            ? { ok: false, status: 502 }
            : { ok: true, json: async () => ({ data: null }) };
    };
    const payload = { data: { diff: [{ f12: '000001', f2: 3800 }] } };
    c.fetchJsonp = async (url, params) => {
        assert.equal(url, 'https://push2.eastmoney.com/api/qt/ulist.np/get');
        assert.equal(params.get('secids'), '1.000001');
        return payload;
    };
    const result = await c.fetchEastmoneyList(new URLSearchParams({ secids: '1.000001' }), [
        '/api/market/ulist', '/api/market-delay/ulist',
        'https://push2.eastmoney.com/api/qt/ulist.np/get'
    ]);
    assert.equal(result, payload);
    assert.equal(requests.length, 2);
});
test('切换基金时 canonical 指向该基金，关闭详情恢复首页', () => {
    const attributes = new Map();
    const document = {
        title: '',
        querySelector: selector => ({ setAttribute: (key, value) => attributes.set(selector + ':' + key, value) })
    };
    const c = { document };
    vm.runInNewContext(script.slice(script.indexOf('        function updatePageSeo'), script.indexOf('        function openFundByCode')), c);
    c.updatePageSeo('005827', '易方达蓝筹精选混合');
    assert.equal(attributes.get('link[rel="canonical"]:href'), 'https://113688.xyz/zh/fund/005827.html');
    assert.match(document.title, /005827 易方达蓝筹精选混合 盘中实时估值与最新净值（免登录）\| 持仓视界/);
    assert.match(attributes.get('meta[name="description"]:content'), /最新正式净值、历史净值走势与盘中估值查询/);
    assert.match(attributes.get('meta[name="description"]:content'), /以基金公司公布净值为准/);
    c.updatePageSeo('161725', '招商中证白酒');
    assert.equal(attributes.get('link[rel="canonical"]:href'), 'https://113688.xyz/zh/fund/161725.html');
    c.updatePageSeo('999999', '非精选基金');
    assert.equal(attributes.get('link[rel="canonical"]:href'), 'https://113688.xyz/zh/?code=999999');
    c.restoreDefaultSeo();
    assert.equal(attributes.get('link[rel="canonical"]:href'), 'https://113688.xyz/zh/');
    assert.equal(document.title, '基金实时估值查询（免费免登录）- 盘中估值、重仓穿透与净值对账 | 持仓视界');
});

test('市场代理返回 204 优雅降级时跳过 JSON 解析并触发短期熔断、平滑回退到 JSONP', async () => {
    const c = marketHarness();
    const requests = [];
    c.fetch = async url => {
        requests.push(url);
        return {
            ok: true,
            status: 204,
            headers: { get: k => (k.toLowerCase() === 'x-market-upstream' ? 'error' : '') },
            json: async () => { throw new Error('204 不应调用 json()'); }
        };
    };
    const payload = { data: { diff: [{ f12: '000001', f2: 3800 }] } };
    c.fetchJsonp = async () => payload;
    const bases = ['/api/market/ulist', '/api/market-delay/ulist', 'https://push2.eastmoney.com/api/qt/ulist.np/get'];
    const first = await c.fetchEastmoneyList(new URLSearchParams({ secids: '1.000001' }), bases);
    assert.equal(first, payload);
    assert.equal(requests.length, 2);

    // 冷却期内再次请求应直接跳过刚返回 204 的两个代理，不再重复打源站
    const second = await c.fetchEastmoneyList(new URLSearchParams({ secids: '1.000001' }), bases);
    assert.equal(second, payload);
    assert.equal(requests.length, 2);
});
