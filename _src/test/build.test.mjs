import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { stripMarkers, insertRegion } from '../lib/regions.mjs';
import { addSocialHead } from '../lib/social.mjs';
import { latestArticles, mergeGuides, sitemapEntries } from '../lib/collections.mjs';
import { renderMarkdown } from '../lib/markdown.mjs';
import { renderArticle } from '../templates/article.mjs';
import { renderFeed } from '../templates/feed.mjs';
import { decodeHtml, escapeHtml, renderFeedLink } from '../templates/shared.mjs';
import { siteManifest } from '../lib/deploy-verify.mjs';
import { buildInMemory, normalizeArticle, validateArticles, validateLinks, sourceRoot } from '../build.mjs';

const load = file => readFile(`${sourceRoot}/${file}`, 'utf8').then(JSON.parse);
const [site, calculators] = await Promise.all([load('data/site.json'), load('data/calculators.json')]);
const sample = `---
slug: sample
title: A sample "growth" guide
h1: A sample *growth* guide
description: A sample article that explains compound growth with assumptions, a formula, a table, and a calculator you can change yourself.
tag: Saving & Investing
date: 2026-10-03
tool:
  name: Compound Interest Calculator
  href: /en/tools/compound.html
relatedCalculators: [compound.html]
relatedArticles: []
guideFor: [compound.html]
draft: false
---
First paragraph with **strong text** and a [calculator](/en/tools/compound.html).

## Clear assumptions {#assumptions toc="Short assumptions"}

:::callout
Keep assumptions visible.
:::

## Growth table

| Year | Balance |
| --- | ---: |
| 1 | 10500 |

## Formula {#math}

:::formula
Balance = principal × (1 + rate)^years
:::

<p data-example="raw">Raw <em>HTML</em> stays.</p>

## Growth table

[Back to assumptions](#assumptions).
`;
function sampleArticle() {
  const { metadata, body } = parseFrontMatter(sample);
  return normalizeArticle(metadata, body, 'sample.md');
}

test('front matter: plain/quoted strings, numbers, booleans, arrays, nested fields', () => {
  const { metadata: m, body } = parseFrontMatter(String.raw`---
title: "A title: with commas, and \"quotes\""
single: 'it''s a title'
plain: words: more words
number: 3.5
draft: true
enabled: false
empty: []
nullable: null
array: [one, "two, three", 'it''s four', 5, false]
tool:
  name: Calculator
  href: /en/tools/compound.html?rate=5
---
Body
`);
  assert.equal(m.title, 'A title: with commas, and "quotes"');
  assert.equal(m.single, "it's a title");
  assert.equal(m.plain, 'words: more words');
  assert.equal(m.number, 3.5); assert.equal(m.draft, true); assert.equal(m.enabled, false);
  assert.equal(m.nullable, null); assert.deepEqual(m.empty, []);
  assert.deepEqual(m.array, ['one', 'two, three', "it's four", 5, false]);
  assert.equal(m.tool.href, '/en/tools/compound.html?rate=5'); assert.equal(body, 'Body\n');
});

test('front matter rejects duplicates, deeper indentation, and malformed arrays', () => {
  for (const input of ['title: a\ntitle: b', 'tool:\n    name: a', 'list: [a, "b]']) assert.throws(() => parseFrontMatter(`---\n${input}\n---\nBody`));
  assert.throws(() => parseFrontMatter('No front matter'), /Expected front matter/);
});

test('Markdown article renders the existing structure, head, h2/TOC, containers, CTA, and shared navigation', async () => {
  const article = sampleArticle(), html = renderArticle(article, site, calculators);
  assert.match(html, /<title>A sample &quot;growth&quot; guide - Holdings Vista<\/title>/);
  assert.ok(html.includes(`<meta name="description" content="${article.description}">`));
  assert.match(html, /rel="canonical" href="https:\/\/113688\.xyz\/en\/learn\/sample.html"/);
  assert.match(html, /hreflang="en" href="https:\/\/113688\.xyz\/en\/learn\/sample.html"/);
  assert.doesNotMatch(html, /<link[^>]+hreflang="(?:zh-CN|x-default)"/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/)[1]);
  assert.equal(schema['@type'], 'Article'); assert.equal(schema.headline, article.title);
  assert.equal(schema.datePublished, article.date); assert.equal(schema.dateModified, article.date);
  assert.equal(schema.mainEntityOfPage, `${site.url}/en/learn/sample.html`);
  assert.match(html, /<h1 id="article-title">A sample <span>growth<\/span> guide<\/h1>/);
  for (const pattern of [/<canvas class="hero-canvas"/, /<main class="guide-main">/, /<div class="article-layout">/, /<article class="article-body" id="article">/, /<aside class="article-aside"/, /<p class="article-lead">First paragraph/, /<div class="table-scroll-x"><table>/, /<div class="callout">/, /<div class="formula">/, /<p data-example="raw">Raw <em>HTML<\/em> stays./]) assert.match(html, pattern);
  const { toc } = renderMarkdown(article.body);
  assert.deepEqual(toc, [{ id: 'assumptions', label: 'Short assumptions' }, { id: 'growth-table', label: 'Growth table' }, { id: 'math', label: 'Formula' }, { id: 'growth-table-2', label: 'Growth table' }]);
  const body = html.match(/<article class="article-body"[\s\S]*?<\/article>/)[0];
  const h2Ids = [...body.matchAll(/<h2 id="([^"]+)">/g)].map(m => m[1]);
  const tocIds = [...html.match(/aria-label="On this page">[\s\S]*?<\/nav>/)[0].matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(h2Ids, tocIds);
  assert.match(html, /href="#assumptions">Short assumptions<\/a>/);
  assert.match(html, /<div class="article-cta">/); assert.match(html, /Open Compound Interest Calculator →/);
  assert.match(html, /Educational estimate\. Not investment advice\./);
  assert.match(html, /<a class="active" aria-current="page" href="\/en\/learn\/">Learn<\/a>/);
  assert.match(html, /<a href="\/learn\/" lang="zh-CN" hreflang="zh-CN">中文<\/a>/);
  assert.equal(article.readTime, 3);
  await validateLinks(new Map([['en/learn/sample.html', html]]), site, [article]);
});

test('Chinese alternates, updated date, custom CTA, and read-time override', () => {
  const a = { ...sampleArticle(), zh: '/learn/compound-72.html', updated: '2026-10-04', readTime: 7, seoTitle: 'Custom SEO title', cta: { title: 'Custom CTA', text: 'Custom explanation.', href: '/en/tools/compound.html?rate=4', label: 'Try it →' } };
  const html = renderArticle(a, site, calculators);
  assert.match(html, /<title>Custom SEO title<\/title>/);
  assert.ok(html.includes(`hreflang="zh-CN" href="${site.url}/learn/compound-72.html"`));
  assert.ok(html.includes(`hreflang="x-default" href="${site.url}/en/learn/sample.html"`)); // 英文为默认语言
  assert.match(html, /href="\/learn\/compound-72.html" lang="zh-CN"/);
  assert.match(html, /Updated 2026-10-04/); assert.match(html, /7 min read/); assert.match(html, /<strong>Custom CTA<\/strong>/);
});

test('English Learn index keeps English as x-default while preserving the Chinese alternate', async () => {
  const { outputs } = await buildInMemory({ warn: () => {} });
  const head = outputs.get('en/learn/index.html').split('</head>')[0];
  assert.ok(head.includes(`hreflang="x-default" href="${site.url}/en/learn/"`));
  assert.ok(head.includes(`hreflang="zh-CN" href="${site.url}/learn/"`));
  assert.ok(head.includes(`rel="canonical" href="${site.url}/en/learn/"`));
});

test('Article FAQPage mirrors visible FAQ details and omits unrelated disclosures', () => {
  const article = sampleArticle();
  article.body += `
<details><summary>Outside the FAQ</summary><p>A disclosure.</p></details>
<section class="faq" aria-labelledby="faq">
<h2 id="faq">FAQ</h2>
<details><summary>Principal &amp; interest?</summary><p>Pay <strong>principal</strong> first.</p><p>Check the terms.</p></details>
<details><summary>What about fees?</summary><p>Fees &lt; savings is only an example.</p></details>
</section>
`;
  const schemas = html => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map(match => JSON.parse(match[1]));
  const data = schemas(renderArticle(article, site, calculators));
  assert.equal(data.length, 2);
  assert.equal(data[0]['@type'], 'Article');
  const faq = data.find(node => node['@type'] === 'FAQPage');
  assert.equal(faq['@id'], `${site.url}/en/learn/sample.html#faq`);
  assert.deepEqual(faq.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), [
    ['Principal & interest?', 'Pay principal first. Check the terms.'],
    ['What about fees?', 'Fees < savings is only an example.']
  ]);
  assert.equal(schemas(renderArticle(sampleArticle(), site, calculators)).length, 1);
});

test('raw HTML h2s enter TOC; heading ids and unclosed containers are validated', () => {
  assert.deepEqual(renderMarkdown('Lead.\n\n<h2>Raw heading</h2>\n').toc, [{ id: 'raw-heading', label: 'Raw heading' }]);
  assert.throws(() => renderMarkdown('## A {#same}\n\n## B {#same}'), /Duplicate/);
  assert.throws(() => renderMarkdown(':::callout\nUnclosed'), /Unclosed/);
  assert.match(renderMarkdown("<p class='existing'>Lead</p>").html, /<p class='article-lead existing'>Lead<\/p>/);
});

test('Guides: curated first, new guideFor articles newest first, no duplicates or drafts', () => {
  const articles = [
    { slug: 'curated', date: '2020-01-01', guideFor: ['compound.html'] },
    { slug: 'older', date: '2026-10-01', guideFor: ['compound.html'] },
    { slug: 'newest', date: '2026-10-03', guideFor: ['compound.html'] },
    { slug: 'draft', date: '2027-01-01', draft: true, guideFor: ['compound.html'] }
  ];
  assert.deepEqual(mergeGuides({ file: 'compound.html', guides: ['curated'] }, articles).map(a => a.slug), ['curated', 'newest', 'older']);
  assert.throws(() => mergeGuides({ file: 'compound.html', guides: ['draft'] }, articles), /draft article/);
});

test('Latest: descending published date, original order for ties, six-item limit', () => {
  const articles = Array.from({ length: 8 }, (_, i) => ({ slug: `a${i}`, date: i < 2 ? '2026-10-03' : '2026-10-02' }));
  articles.push({ slug: 'draft', date: '2027-01-01', draft: true });
  assert.deepEqual(latestArticles(articles, ['a1', 'a0', 'a3', 'a2'], 6).map(a => a.slug), ['a1', 'a0', 'a3', 'a2', 'a4', 'a5']);
});

test('Validation rejects mismatched slugs, missing fields, invalid dates, duplicate slugs, and invalid references', () => {
  const a = sampleArticle();
  assert.throws(() => normalizeArticle(a, a.body, 'other.md'), /file name/);
  assert.throws(() => normalizeArticle({ ...a, title: '' }, a.body, 'sample.md'), /title/);
  assert.throws(() => normalizeArticle({ ...a, date: '2026-02-30' }, a.body, 'sample.md'), /valid YYYY/);
  assert.throws(() => validateArticles([a, a], calculators), /duplicate slug/);
  for (const field of ['relatedCalculators', 'guideFor']) assert.throws(() => validateArticles([{ ...a, [field]: ['missing.html'] }], calculators), /nonexistent calculator/);
  assert.throws(() => validateArticles([{ ...a, tool: { name: 'Missing', href: '/en/tools/missing.html' } }], calculators), /tool.href/);
  assert.throws(() => validateArticles([{ ...a, relatedArticles: ['draft'] }, { ...a, slug: 'draft', draft: true }], calculators), /missing or draft/);
});

test('Internal links resolve generated peers, query strings, directories, and same-page anchors', async () => {
  const outputs = new Map([['en/learn/sample.html', '<h2 id="ok">OK</h2><a href="#ok">Jump</a><a href="/en/tools/?x=1">Index</a><a href="peer.html?q=1">Peer</a><a href="https://example.com/">External</a>'], ['en/learn/peer.html', '<p>Peer</p>']]);
  await validateLinks(outputs, site, []);
  await assert.rejects(validateLinks(new Map([['en/learn/sample.html', '<a href="#missing">Bad</a><a href="missing.html">Bad file</a>']]), site, []), /missing same-page anchor[\s\S]*unresolved internal href/);
});

test('Build excludes drafts from published output, cards, Guides, and sitemap; preview stays under _src', async () => {
  const normal = await buildInMemory({ warn: () => {} });
  assert.equal(normal.outputs.has('en/learn/_example-draft.html'), false);
  assert.equal(normal.outputs.has('_src/preview/en/learn/_example-draft.html'), false);
  for (const html of normal.outputs.values()) assert.equal(html.includes('_example-draft'), false);
  const preview = await buildInMemory({ drafts: true, warn: () => {} });
  assert.equal(preview.outputs.size, normal.outputs.size + preview.articles.filter(a => a.draft).length);
  assert.ok(preview.outputs.has('_src/preview/en/learn/_example-draft.html'));
  assert.equal(preview.outputs.has('en/learn/_example-draft.html'), false);
  assert.deepEqual(sitemapEntries(site, [], preview.articles), sitemapEntries(site, [], preview.articles.filter(a => !a.draft)));
  for (const [file, html] of normal.outputs) assert.equal(preview.outputs.get(file), html);
});

test('Fund profiles have distinct first-response content and are reachable from both sitemaps and the homepage', async () => {
  const { outputs } = await buildInMemory({ warn: () => {} });
  const funds = await load('data/fund-profiles.json');
  const home = outputs.get('zh/index.html');
  const config = await readFile(new URL('../../deployment/nginx-site.conf', import.meta.url), 'utf8');
  assert.equal(outputs.get('guzhi2.html'), home);
  assert.match(config, /location = \/zh\/ \{[\s\S]*?if \(\$fund_static_redirect != ""\) \{ return 301 \$fund_static_redirect; \}[\s\S]*?try_files \/zh\/index\.html =404;/);
  assert.ok(home.includes('<meta property="og:image" content="https://113688.xyz/assets/og-default.png">'));
  const homeJsonLd = JSON.parse(home.match(/<!--build:zh-jsonld-->\n<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>\n<!--\/build:zh-jsonld-->/)[1]);
  assert.ok(homeJsonLd['@graph'].some(node => node['@type'] === 'WebApplication'));
  const redirectMatch = config.match(/map \$arg_code \$fund_static_redirect \{[\s\S]*?"~\^\(([0-9|]+)\)\$"\s+https:\/\/113688\.xyz\/zh\/fund\/\$arg_code\.html;/);
  assert.ok(redirectMatch, 'nginx fund_static_redirect map must list all 60 SSR fund codes');
  const expectedCodes = funds.map(f => f.code).sort();
  assert.deepEqual(redirectMatch[1].split('|').sort(), expectedCodes);
  const indexXml = outputs.get('sitemap.xml');
  assert.match(indexXml, /<sitemapindex\b[\s\S]*?<loc>https:\/\/113688\.xyz\/sitemap-zh\.xml<\/loc>[\s\S]*?<loc>https:\/\/113688\.xyz\/sitemap-en\.xml<\/loc>/);
  for (const { code, name, navDate, nav, linkedETF, topHoldings } of funds) {
    const url = `https://113688.xyz/zh/fund/${code}.html`;
    const page = outputs.get(`zh/fund/${code}.html`);
    assert.ok(page.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(page.includes(`<meta property="og:image" content="https://113688.xyz/assets/og-default.png">`));
    assert.ok(page.includes(`<h1 id="toolsite-title">${name}（${code}）</h1>`));
    assert.ok(page.includes(`<time datetime="${navDate}">${navDate}</time> 单位净值快照 <strong>${nav} 元</strong>`));
    assert.ok(page.includes('估值仅供参考，以官方净值为准'));
    if (linkedETF) assert.ok(page.includes(linkedETF), `${code}: linkedETF rendered`);
    else if (topHoldings?.length) assert.ok(page.includes(topHoldings[0].name), `${code}: top holding rendered`);
    const schema = JSON.parse(page.match(/<!--build:zh-jsonld-->\n<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>\n<!--\/build:zh-jsonld-->/)[1]);
    assert.deepEqual(schema['@graph'].map(n => n['@type']), ['WebPage', 'BreadcrumbList', 'FAQPage']);
    assert.ok(home.includes(`href="/zh/fund/${code}.html">${name}`));
    for (const sitemap of ['sitemap-zh.xml', 'sitemap-pages.xml']) {
      const xml = outputs.get(sitemap);
      assert.equal(xml.split(`<loc>${url}</loc>`).length, 2);
      assert.ok(xml.includes(`<loc>${url}</loc>\n    <lastmod>${navDate}</lastmod>`), `${sitemap}: ${code} has lastmod`);
    }
  }
});

test('Every English sitemap HTML page has unique social tags, canonical URLs, and a local share image', async t => {
  const { outputs, articles } = await buildInMemory({ warn: () => {} });
  const byFile = new Map(articles.filter(a => !a.draft).map(a => [`en/learn/${a.slug}.html`, a]));
  const urls = [...outputs.get('sitemap-en.xml').matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(match => decodeHtml(match[1])).filter(url => new URL(url).pathname.startsWith('/en/'));
  let checked = 0;
  for (const url of urls) {
    const pathname = new URL(url).pathname;
    const file = pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '');
    const html = outputs.get(file);
    assert.ok(html, `${file}: sitemap page must be built`);
    const head = html.split('</head>')[0];
    const meta = key => {
      const matches = [...head.matchAll(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`, 'g'))];
      assert.equal(matches.length, 1, `${file}: exactly one ${key}`);
      return decodeHtml(matches[0][1]);
    };
    assert.equal(head.split('<!--build:social-->').length - 1, 1, file);
    assert.equal(head.split('<!--/build:social-->').length - 1, 1, file);
    const title = decodeHtml(head.match(/<title>([^<]*)<\/title>/)[1]).replace(/ - Holdings Vista$/, '');
    const description = decodeHtml(head.match(/<meta name="description" content="([^"]*)">/)[1]);
    const canonical = decodeHtml(head.match(/<link rel="canonical" href="([^"]*)">/)[1]);
    assert.equal(meta('og:title'), title, file);
    assert.equal(meta('og:description'), description, file);
    assert.equal(meta('og:url'), canonical, file);
    assert.equal(meta('og:url'), url, file);
    assert.equal(meta('og:site_name'), site.name, file);
    assert.equal(meta('og:locale'), 'en_US', file);
    assert.equal(meta('twitter:card'), 'summary_large_image', file);
    assert.equal(meta('twitter:title'), title, file);
    assert.equal(meta('twitter:description'), description, file);
    const image = meta('og:image');
    assert.ok(image.startsWith(`${site.url}/`), `${file}: absolute same-site HTTPS image`);
    assert.equal(meta('twitter:image'), image, file);
    const imageFile = path.join(sourceRoot, '..', decodeURIComponent(new URL(image).pathname));
    assert.ok((await stat(imageFile)).isFile(), `${file}: local image exists`);
    const png = await readFile(imageFile);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
    assert.equal(Number(meta('og:image:width')), png.readUInt32BE(16), file);
    assert.equal(Number(meta('og:image:height')), png.readUInt32BE(20), file);
    assert.ok(meta('og:image:alt').length > 0, file);
    const article = byFile.get(file);
    assert.equal(meta('og:type'), article ? 'article' : 'website', file);
    if (article) {
      assert.equal(meta('article:published_time'), new Date(article.date).toISOString(), file);
      assert.equal(meta('article:modified_time'), new Date(article.updated).toISOString(), file);
      assert.equal(meta('article:author'), site.author.name, file);
    } else assert.doesNotMatch(head, /property="article:/, file);
    assert.equal(addSocialHead(html, site, { article }), html, `${file}: social block is idempotent`);
    checked++;
  }
  const excluded = new Set(site.englishPages.filter(p => p.sitemap === false).map(p => p.file));
  assert.equal(checked, [...outputs.keys()].filter(file => file.startsWith('en/') && file.endsWith('.html') && !excluded.has(file)).length);
  const png = await readFile(path.join(sourceRoot, '../assets/og-default.png'));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  t.diagnostic(`Social metadata: ${checked} English pages, ${byFile.size} articles, ${checked - byFile.size} website pages; default image 1200x630.`);
});

test('Social head preserves existing markup, escapes values once, and prefers page images', () => {
  const original = '<html><head>\n<title>Rates &amp; &quot;fees&quot; &lt;shown&gt; - Holdings Vista</title>\n<meta name="description" content="Fees &lt; savings &amp; &quot;growth&quot;">\n<link rel="canonical" href="https://113688.xyz/en/tools/compound.html">\n</head><body>Unchanged.</body></html>';
  const image = { url: '/assets/og-default.png?custom=1&v=2', width: 1200, height: 630, alt: 'A & "custom" preview' };
  const once = addSocialHead(original, site, { image });
  assert.equal(addSocialHead(once, site, { image }), once);
  assert.equal(once.replace(/<!--build:social-->\n[\s\S]*?<!--\/build:social-->\n/, ''), original);
  assert.ok(once.includes('<meta property="og:title" content="Rates &amp; &quot;fees&quot; &lt;shown&gt;">'));
  assert.ok(once.includes('<meta property="og:description" content="Fees &lt; savings &amp; &quot;growth&quot;">'));
  assert.ok(once.includes(`<meta property="og:image" content="${site.url}/assets/og-default.png?custom=1&amp;v=2">`));
  assert.ok(once.includes('<meta property="og:image:alt" content="A &amp; &quot;custom&quot; preview">'));
  assert.match(addSocialHead(original, site, { image: '/assets/og-default.png' }), /property="og:image:width" content="1200"/);
  const article = { ...sampleArticle(), seoTitle: 'Custom social title', updated: '2026-10-05', image };
  const rendered = renderArticle(article, site, calculators);
  assert.match(rendered, /property="og:title" content="Custom social title"/);
  assert.match(rendered, /property="article:modified_time" content="2026-10-05T00:00:00.000Z"/);
  assert.ok(rendered.includes(`${site.url}/assets/og-default.png?custom=1&amp;v=2`));
});

test('Atom feed is well-formed, sitemap-only, capped at 30, newest first, and linked from generated heads', async () => {
  const { outputs, articles } = await buildInMemory({ warn: () => {} });
  const feed = outputs.get('en/feed.xml');
  execFileSync('xmllint', ['--noout', '-'], { input: feed });
  assert.match(feed, /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom">/);
  assert.ok(feed.includes(`<link rel="self" type="application/atom+xml" href="${site.url}/en/feed.xml"/>`));
  assert.ok(feed.includes(`<link rel="alternate" type="text/html" href="${site.url}/en/learn/"/>`));
  assert.ok(feed.includes(`<author><name>${site.author.name}</name></author>`));
  const published = latestArticles(articles, site.articleOrder, 30);
  const entries = [...feed.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(match => match[1]);
  assert.equal(entries.length, Math.min(articles.filter(a => !a.draft).length, 30));
  assert.deepEqual(entries.map(entry => entry.match(/<id>([^<]+)<\/id>/)[1]), published.map(a => `${site.url}/en/learn/${a.slug}.html`));
  const inSitemap = new Set([...outputs.get('sitemap-en.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
  for (const [i, entry] of entries.entries()) {
    const article = published[i], url = `${site.url}/en/learn/${article.slug}.html`;
    assert.ok(inSitemap.has(url));
    assert.ok(entry.includes(`<title>${escapeHtml(article.title).replaceAll("'", '&apos;')}</title>`));
    assert.ok(entry.includes(`<link rel="alternate" href="${url}"/>`));
    assert.ok(entry.includes(`<updated>${new Date(article.updated).toISOString()}</updated>`));
    assert.ok(entry.includes(`<published>${new Date(article.date).toISOString()}</published>`));
    assert.ok(entry.includes(`<summary>${escapeHtml(article.description).replaceAll("'", '&apos;')}</summary>`));
  }
  const updated = published.map(a => a.updated).sort().at(-1);
  assert.ok(feed.slice(0, feed.indexOf('<entry>')).includes(`<updated>${new Date(updated).toISOString()}</updated>`));
  for (const file of ['en/learn/index.html', ...published.map(a => `en/learn/${a.slug}.html`)]) {
    const head = outputs.get(file).split('</head>')[0];
    assert.equal(head.split(renderFeedLink(site)).length - 1, 1, file);
  }
});

test('Atom feed enforces the limit after sitemap filtering and escapes text without changing date sources', () => {
  const articles = Array.from({ length: 32 }, (_, i) => ({ ...sampleArticle(), slug: `a${i}`, date: '2026-10-03', updated: i === 1 ? '2026-10-05' : '2026-10-03' }));
  articles[1].title = `Growth & <fees> "today" 'tomorrow'`;
  articles[1].description = articles[1].title;
  const draft = { ...sampleArticle(), slug: 'draft', draft: true, date: '2027-01-01' };
  const sitemap = sitemapEntries(site, [], [...articles, draft]).filter(entry => entry.loc !== `${site.url}/en/learn/a0.html`);
  const feed = renderFeed({ ...site, articleOrder: articles.map(a => a.slug) }, [...articles, draft], sitemap);
  execFileSync('xmllint', ['--noout', '-'], { input: feed });
  assert.equal([...feed.matchAll(/<entry>/g)].length, 30);
  assert.deepEqual([...feed.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map(match => match[1]), articles.slice(1, 31).map(a => `${site.url}/en/learn/${a.slug}.html`));
  assert.ok(feed.includes('<title>Growth &amp; &lt;fees&gt; &quot;today&quot; &apos;tomorrow&apos;</title>'));
  assert.ok(feed.includes('<summary>Growth &amp; &lt;fees&gt; &quot;today&quot; &apos;tomorrow&apos;</summary>'));
  assert.ok(feed.includes('<updated>2026-10-05T00:00:00.000Z</updated>'));
  const withoutPublishDate = renderFeed(site, [{ ...articles[1], date: undefined }], sitemap);
  assert.doesNotMatch(withoutPublishDate, /<published>/);
  const empty = renderFeed(site, [], sitemap);
  execFileSync('xmllint', ['--noout', '-'], { input: empty });
  assert.ok(empty.includes(`<updated>${new Date(site.englishPages.find(p => p.file === 'en/learn/index.html').lastmod).toISOString()}</updated>`));
});

test('Calculator pages carry WebApplication, BreadcrumbList, and FAQPage data matching visible content', async () => {
  const { outputs } = await buildInMemory({ warn: () => {} });
  for (const c of calculators) {
    const html = outputs.get(`en/tools/${c.file}`);
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)];
    assert.equal(scripts.length, 1, c.file);
    const graph = JSON.parse(scripts[0][1])['@graph'];
    const byType = Object.fromEntries(graph.map(node => [node['@type'], node]));
    assert.equal(byType.WebApplication.url, `${site.url}/en/tools/${c.file}`);
    assert.equal(byType.WebApplication.name, c.cardTitle);
    assert.deepEqual(byType.BreadcrumbList.itemListElement.map(i => i.name), ['Home', 'Calculators', c.cardTitle]);
    const faq = html.match(/<section class="guide-section faq"[\s\S]*?<\/section>/)[0];
    assert.equal(byType.FAQPage.mainEntity.length, faq.match(/<details>/g).length, c.file);
    for (const q of byType.FAQPage.mainEntity) assert.ok(q.name && q.acceptedAnswer.text && !/[<>]/.test(q.acceptedAnswer.text), c.file);
    assert.match(html, new RegExp(`aria-label="Breadcrumb">.*<span aria-current="page">${c.cardTitle}</span>`));
  }
});

test('Marker insertion is idempotent and preserves all original whitespace', () => {
  const original = '<header>Header</header>\n<main>Body</main>';
  const once = insertRegion(original, 'header', '<header>Header</header>');
  assert.equal(insertRegion(once, 'header', '<header>Header</header>'), once);
  assert.equal(stripMarkers(once), original);
});

test('Deployment manifest hashes every included file and matches rsync exclusions without network access', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'holdings-vista-manifest-'));
  try {
    const files = ['index.html', 'en/feed.xml', 'en/learn/article.html', 'README.md', 'extension/manifest.json', 'mcp/china-fund-valuation-mcp/package.json', '_src/private.md', 'tests/a.cjs', 'output/a.png', 'diagnostics/a.txt', 'deployment/a.sh', '.playwright-cli/a.txt', '.claude/a.txt', 'en/a.backup-old.html', '.DS_Store', 'en/._article.html', 'sub/_src/a.md'];
    for (const file of files) {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await writeFile(path.join(root, file), file);
    }
    const manifest = await siteManifest(root);
    assert.deepEqual(manifest.map(item => item.file), ['en/feed.xml', 'en/learn/article.html', 'index.html']);
    for (const item of manifest) assert.equal(item.sha256, createHash('sha256').update(item.file).digest('hex'));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('robots.txt blocks API/parameter crawl noise while all built English parameterized calculator links carry rel="nofollow"', async () => {
  const robots = await readFile(new URL('../../robots.txt', import.meta.url), 'utf8');
  for (const rule of ['Disallow: /api/', 'Disallow: /cdn-cgi/', 'Disallow: /en/tools/*?', 'Disallow: /tools/*?']) {
    assert.ok(robots.includes(rule), `robots.txt missing ${rule}`);
  }
  assert.doesNotMatch(robots, /Disallow:\s*\/zh\/\?/);

  const { outputs } = await buildInMemory({ warn: () => {} });
  let paramLinks = 0;
  for (const [file, html] of outputs) {
    if (!file.startsWith('en/') || !file.endsWith('.html')) continue;
    const isToolPage = /^en\/tools\/[^/]+\.html$/.test(file);
    for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)) {
      const [tag, href] = match;
      const isParamTool = /^\/(?:en\/)?tools\/[^"#]+\?/.test(href) || (isToolPage && href.startsWith('?'));
      if (isParamTool) {
        paramLinks++;
        assert.match(tag, /\brel="[^"]*\bnofollow\b[^"]*"/, `${file}: parameterized tool link missing nofollow: ${tag}`);
      } else if (/^\/en\/tools\/[^"?#]+\.html$/.test(href)) {
        assert.doesNotMatch(tag, /\bnofollow\b/, `${file}: clean canonical tool link must stay followable: ${tag}`);
      }
    }
  }
  assert.ok(paramLinks >= 300, `expected >= 300 parameterized tool links audited, got ${paramLinks}`);
});
