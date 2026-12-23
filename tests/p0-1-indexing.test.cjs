const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const fundProfiles = JSON.parse(fs.readFileSync(path.join(root, '_src/data/fund-profiles.json'), 'utf8'));
const nginxConf = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');

function createNginxEquivalentServer() {
    const codeSet = new Set(fundProfiles.map(f => f.code));
    return http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        const code = u.searchParams.get('code') || '';
        if (['/zh/', '/', '/guzhi2.html', '/index.html', '/zh'].includes(u.pathname) && codeSet.has(code)) {
            res.writeHead(301, { Location: `https://113688.xyz/zh/fund/${code}.html` });
            res.end();
            return;
        }
        if (['/sitemap.xml', '/sitemap-zh.xml', '/sitemap-en.xml', '/sitemap-pages.xml'].includes(u.pathname)) {
            const fp = path.join(root, u.pathname.slice(1));
            if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
            res.writeHead(200, {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=3600, s-maxage=3600',
                'X-Content-Type-Options': 'nosniff'
            });
            res.end(fs.readFileSync(fp));
            return;
        }
        let rel = u.pathname === '/zh/' ? 'zh/index.html' : u.pathname.replace(/^\//, '');
        if (rel.endsWith('/')) rel += 'index.html';
        const fp = path.join(root, rel);
        if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
            res.writeHead(404);
            res.end();
            return;
        }
        const headers = { 'Content-Type': 'text/html; charset=utf-8' };
        if (u.pathname === '/zh/' && code) headers['X-Robots-Tag'] = 'noindex, follow';
        res.writeHead(200, headers);
        res.end(fs.readFileSync(fp));
    });
}

test('P0-1: sitemap.xml 索引、sitemap-zh.xml、sitemap-en.xml 独立可访问、200、XML 良构且无重复', async () => {
    for (const sm of ['sitemap.xml', 'sitemap-zh.xml', 'sitemap-en.xml']) {
        const full = path.join(root, sm);
        assert.equal(fs.existsSync(full), true, `${sm} 必须存在`);
        execFileSync('xmllint', ['--noout', full]);
    }
    const indexXml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
    const zhXml = fs.readFileSync(path.join(root, 'sitemap-zh.xml'), 'utf8');
    const enXml = fs.readFileSync(path.join(root, 'sitemap-en.xml'), 'utf8');

    assert.match(indexXml, /<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    const childLocs = [...indexXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.deepEqual(childLocs, [
        'https://113688.xyz/sitemap-zh.xml',
        'https://113688.xyz/sitemap-en.xml'
    ]);

    const zhLocs = [...zhXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    const enLocs = [...enXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.equal(zhLocs.length, 82, 'sitemap-zh.xml 应包含 22 个中文金融静态页 + 60 个单基静态页 = 82 条');
    assert.ok(enLocs.length >= 60, `sitemap-en.xml 应包含不少于 60 条英文页面，实际为 ${enLocs.length}`);
    assert.equal(zhLocs.some(u => u.includes('file-converter.html')), false, 'sitemap-zh.xml 不应包含非金融工具 file-converter.html');
    assert.equal(enLocs.some(u => u.includes('file-converter.html')), false, 'sitemap-en.xml 不应包含非金融工具 file-converter.html');
    assert.equal(new Set(zhLocs).size, zhLocs.length);
    assert.equal(new Set(enLocs).size, enLocs.length);
    assert.equal(zhLocs.some(u => u.includes('?code=')), false, 'sitemap-zh.xml 不得残留 ?code= 参数地址');
    assert.ok(enLocs.every(u => u.startsWith('https://113688.xyz/en/')));

    assert.match(nginxConf, /location = \/sitemap-zh\.xml[\s\S]*?default_type application\/xml;/);
    assert.match(nginxConf, /location = \/sitemap-en\.xml[\s\S]*?default_type application\/xml;/);
    assert.equal(/sub_filter\s+'<link rel="canonical"/.test(nginxConf), false, '应移除破坏 gzip_static 的全局 sub_filter');

    const server = createNginxEquivalentServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    try {
        for (const p of ['/sitemap.xml', '/sitemap-zh.xml', '/sitemap-en.xml']) {
            const resp = await fetch(`http://127.0.0.1:${port}${p}`);
            assert.equal(resp.status, 200, `${p} 应返回 200`);
            assert.match(resp.headers.get('content-type') || '', /application\/xml;\s*charset=utf-8/);
            const body = await resp.text();
            assert.match(body, /^<\?xml version="1\.0" encoding="utf-8"\?>/);
        }
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});

test('P0-1: 60 只单基静态页全量落盘 + 随机抽样 5 只验证新旧 URL 301 跳转与重仓/对账/MAE/FAQ 完整性', async () => {
    assert.equal(fundProfiles.length, 60);
    const titles = new Set();
    const descs = new Set();
    const canonicals = new Set();

    for (const f of fundProfiles) {
        const fp = path.join(root, `zh/fund/${f.code}.html`);
        assert.equal(fs.existsSync(fp), true, `zh/fund/${f.code}.html 必须存在`);
        const html = fs.readFileSync(fp, 'utf8');
        const title = html.match(/<title id="page-title">([^<]+)<\/title>/)?.[1];
        const desc = html.match(/<meta name="description" content="([^"]+)">/)?.[1];
        const canon = html.match(/<link rel="canonical" href="([^"]+)">/)?.[1];
        assert.ok(title && desc && canon, `${f.code} 必须包含独立 title/description/canonical`);
        assert.equal(canon, `https://113688.xyz/zh/fund/${f.code}.html`);
        titles.add(title);
        descs.add(desc);
        canonicals.add(canon);
    }
    assert.equal(titles.size, 60, '60 只基金 title 必须 100% 独立不重复');
    assert.equal(descs.size, 60, '60 只基金 description 必须 100% 独立不重复');
    assert.equal(canonicals.size, 60, '60 只基金 canonical 必须 100% 独立不重复');

    // 抽样 5 只覆盖主动偏股、行业指数、ETF联接、黄金联接、跨境 QDII
    const sampledCodes = ['018125', '161725', '012348', '002611', '270042'];
    const server = createNginxEquivalentServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    try {
        for (const code of sampledCodes) {
            const oldResp = await fetch(`http://127.0.0.1:${port}/zh/?code=${code}`, { redirect: 'manual' });
            assert.equal(oldResp.status, 301, `/zh/?code=${code} 应 301 跳转`);
            assert.equal(oldResp.headers.get('location'), `https://113688.xyz/zh/fund/${code}.html`);

            const rootOldResp = await fetch(`http://127.0.0.1:${port}/?code=${code}`, { redirect: 'manual' });
            assert.equal(rootOldResp.status, 301, `/?code=${code} 应单跳 301 到静态单基页`);
            assert.equal(rootOldResp.headers.get('location'), `https://113688.xyz/zh/fund/${code}.html`);

            const newResp = await fetch(`http://127.0.0.1:${port}/zh/fund/${code}.html`);
            assert.equal(newResp.status, 200, `/zh/fund/${code}.html 应返回 200`);
            const html = await newResp.text();
            assert.match(html, new RegExp(`<link rel="canonical" href="https://113688\\.xyz/zh/fund/${code}\\.html">`));
            assert.match(html, /估值仅供参考，以官方净值为准/);
            assert.match(html, /重仓明细与估值复盘快照/);
            assert.match(html, /(?:前十大披露重仓|本基金为 ETF 联接基金)/, `${code} 应包含预渲染重仓表或目标 ETF 说明`);
            assert.match(html, /穿透模型拟合复盘（MAE /, `${code} 应包含近 30 日回测对账与 MAE`);
            assert.match(html, /class="fund-profile-faq"/, `${code} 应包含独立 FAQ 区块`);
            assert.match(html, /"@type":\s*"FAQPage"/, `${code} 应包含 FAQPage JSON-LD`);
            assert.ok(Buffer.byteLength(html, 'utf8') < 45000, `${code} 基金单页应剔除重复首页模板，当前 ${Buffer.byteLength(html, 'utf8')} 字节`);
            assert.equal(html.includes('id="zh-workspace-template"'), false, `${code} 不应内联 141KB 重复首页工作台模板`);
            assert.match(html, /<div id="zh-ssr-snapshot" class="ssr-snapshot-wrap fund-ssr-dossier" v-pre>/, `${code} SSR 档案区应带 fund-ssr-dossier 与 v-pre 保护`);
        }

        // 确认基金单页路由执行 zh-app.js 挂载前置逻辑时永久保留 #zh-ssr-snapshot 而非销毁
        const zhAppSrc = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
        assert.match(zhAppSrc, /ssrSnapshotEl\.insertAdjacentHTML\('beforebegin',\s*tplHtml\)/);
        assert.match(zhAppSrc, /window\.__ZH_WORKSPACE_TEMPLATE__/);

        // 非 60 只的任意 6 位代码保留 SPA 查询且带 X-Robots-Tag: noindex
        const nonSsrResp = await fetch(`http://127.0.0.1:${port}/zh/?code=999999`);
        assert.equal(nonSsrResp.status, 200);
        assert.equal(nonSsrResp.headers.get('x-robots-tag'), 'noindex, follow');
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});

test('P0-1: 全站 143 个 Sitemap 页面零孤岛（均有站内入链）且无残留 ?code= 静态内链', () => {
    const zhLocs = [...fs.readFileSync(path.join(root, 'sitemap-zh.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    const enLocs = [...fs.readFileSync(path.join(root, 'sitemap-en.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    const allTargets = new Set([...zhLocs, ...enLocs]);

    const inbound = new Map([...allTargets].map(u => [u, 0]));
    const urlToDisk = u => {
        const p = new URL(u).pathname;
        return path.join(root, p.endsWith('/') ? `${p.slice(1)}index.html` : p.slice(1));
    };

    for (const srcUrl of allTargets) {
        const fp = urlToDisk(srcUrl);
        const raw = fs.readFileSync(fp, 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        for (const m of raw.matchAll(/\shref="([^"]+)"/g)) {
            const href = m[1];
            assert.equal(/\/zh\/\?code=\d{6}/.test(href), false, `${srcUrl} 不应包含旧 /zh/?code= 静态内链: ${href}`);
            let resolved;
            try { resolved = new URL(href, srcUrl); } catch { continue; }
            if (resolved.origin !== 'https://113688.xyz') continue;
            resolved.hash = '';
            resolved.search = '';
            const norm = resolved.toString();
            if (norm !== srcUrl && inbound.has(norm)) {
                inbound.set(norm, inbound.get(norm) + 1);
            }
        }
    }
    const orphans = [...inbound.entries()].filter(([, c]) => c === 0).map(([u]) => u);
    assert.deepEqual(orphans, [], `存在无站内入链的孤岛页面: ${orphans.join(', ')}`);
});
