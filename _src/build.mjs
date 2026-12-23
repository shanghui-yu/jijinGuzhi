import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from './lib/front-matter.mjs';
import { replaceRegion, marker } from './lib/regions.mjs';
import { addSocialHead } from './lib/social.mjs';
import { latestArticles, mergeGuides, sitemapEntries, sitemapZhEntries, sitemapEnEntries, renderSitemap, renderSitemapIndex } from './lib/collections.mjs';
import { renderArticle } from './templates/article.mjs';
import { learnIndexShell } from './templates/learn-index.mjs';
import { renderFeed } from './templates/feed.mjs';
import { decodeHtml, escapeHtml, renderHeader, renderFooter, renderRelatedTools, renderArticleCard, renderCalculatorGroups, renderGuides, renderToolBreadcrumb, renderToolJsonLd, renderLearnFilters, renderFeedLink } from './templates/shared.mjs';

export const sourceRoot = path.dirname(fileURLToPath(import.meta.url));
export const projectRoot = path.dirname(sourceRoot);
const json = async file => JSON.parse(await readFile(path.join(sourceRoot, file), 'utf8'));
const read = file => readFile(path.join(projectRoot, file), 'utf8');

const ZH_CSS_SOURCES = [
  'assets/fonts.css',
  'zh/zh-base.css',
  'fund-features.css',
  'toolsite.css',
  'ui-refresh.css',
  'fund-screener.css',
  'fund-p1.css',
  'fund-p2.css',
  'zh-minimal.css',
];

const ZH_JS_SOURCES = [
  'fund-features.js',
  'fund-p1.js',
  'fund-p2.js',
  'zh/zh-app.js',
];

const EN_HOME_CSS_SOURCES = [
  'assets/fonts.css',
  'toolsite.css',
  'ui-refresh.css',
  'guide.css',
  'tools/tools.css',
  'learn/learn.css',
  'home.css',
];

function minifyCssSafe(css) {
  let out = '';
  let i = 0;
  const len = css.length;
  let quote = null;
  while (i < len) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += css[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n') + '\n';
}

function shortHash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 10);
}

export function normalizeArticle(metadata, body, filename) {
  const fail = message => { throw new Error(`${filename}: ${message}`); };
  for (const field of ['slug', 'title', 'description', 'tag', 'date']) {
    if (typeof metadata[field] !== 'string' || !metadata[field].trim()) fail(`required string field ${field}`);
  }
  if (!/^[a-z0-9_][a-z0-9_-]*$/.test(metadata.slug) || metadata.slug === 'index') fail('invalid or reserved slug');
  if (`${metadata.slug}.md` !== filename) fail('slug must equal the file name without .md');
  for (const field of ['date', 'updated']) if (metadata[field] !== undefined) {
    const date = metadata[field];
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) fail(`${field} must be a valid YYYY-MM-DD date`);
  }
  if (!metadata.tool || typeof metadata.tool.name !== 'string' || !metadata.tool.name.trim() || typeof metadata.tool.href !== 'string') fail('tool.name and tool.href are required');
  for (const field of ['relatedCalculators', 'relatedArticles', 'guideFor']) if (metadata[field] !== undefined && (!Array.isArray(metadata[field]) || metadata[field].some(item => typeof item !== 'string'))) fail(`${field} must be an array of strings`);
  for (const field of ['h1', 'seoTitle', 'cardTitle', 'cardDescription', 'note', 'zh']) if (metadata[field] !== undefined && typeof metadata[field] !== 'string') fail(`${field} must be a string`);
  if (metadata.zh !== undefined && (!metadata.zh.startsWith('/') || metadata.zh.startsWith('//'))) fail('zh must be a site-relative path');
  if (metadata.draft !== undefined && typeof metadata.draft !== 'boolean') fail('draft must be true or false');
  if (metadata.format !== undefined && !['md', 'html'].includes(metadata.format)) fail('format must be md or html');
  if (metadata.readTime !== undefined && (!Number.isInteger(metadata.readTime) || metadata.readTime < 1)) fail('readTime must be a positive integer');
  if (metadata.cta !== undefined && (!metadata.cta || Array.isArray(metadata.cta) || typeof metadata.cta !== 'object' || Object.values(metadata.cta).some(value => typeof value !== 'string'))) fail('cta must contain string fields');
  const words = body.replace(/<[^>]*>/g, ' ').match(/\b[\w’'-]+\b/g)?.length || 0;
  return { relatedCalculators: [], relatedArticles: [], guideFor: [], draft: false, format: 'md', ...metadata, updated: metadata.updated || metadata.date, readTime: metadata.readTime ?? Math.max(3, Math.ceil(words / 200)), body };
}

export function validateArticles(articles, calculators, siteUrl = 'https://113688.xyz') {
  const seen = new Set(), files = new Set(calculators.map(c => c.file));
  const bySlug = new Map(articles.map(a => [a.slug, a]));
  for (const article of articles) {
    const fail = message => { throw new Error(`${article.slug}: ${message}`); };
    if (seen.has(article.slug)) fail('duplicate slug'); seen.add(article.slug);
    for (const field of ['relatedCalculators', 'guideFor']) for (const file of article[field]) if (!files.has(file)) fail(`${field} references nonexistent calculator ${file}`);
    let tool;
    try { tool = new URL(article.tool.href, siteUrl); } catch { fail('invalid tool.href'); }
    if (tool.origin !== siteUrl || !tool.pathname.startsWith('/en/tools/') || !files.has(tool.pathname.slice('/en/tools/'.length))) fail(`tool.href must point to an existing calculator: ${article.tool.href}`);
    for (const slug of article.relatedArticles) if (!bySlug.has(slug) || bySlug.get(slug).draft) fail(`relatedArticles references missing or draft article ${slug}`);
  }
}

export async function validateLinks(outputs, site, articles, root = projectRoot) {
  const drafts = new Set(articles.filter(a => a.draft).map(a => `en/learn/${a.slug}.html`));
  const renderedFiles = new Set(articles.filter(a => !a.draft).map(a => `en/learn/${a.slug}.html`));
  const errors = [];
  const diskExists = new Map();
  for (const [file, html] of outputs) {
    if (!file.endsWith('.html')) continue;
    const virtualFile = file.startsWith('_src/preview/') ? file.slice('_src/preview/'.length) : file;
    const base = `${site.url}/${virtualFile.replace(/index\.html$/, '')}`;
    const markup = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    const ids = new Set([...markup.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map(m => decodeHtml(m[1])));
    for (const match of markup.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const href = decodeHtml(match[1] ?? match[2] ?? match[3]);
      let url; try { url = new URL(href, base); } catch { errors.push(`${file}: invalid href ${href}`); continue; }
      if (url.origin !== site.url) continue;
      let target; try { target = decodeURIComponent(url.pathname).replace(/^\//, ''); } catch { errors.push(`${file}: invalid URL encoding ${href}`); continue; }
      if (!target || target.endsWith('/')) target += 'index.html';
      if (drafts.has(target) && target !== virtualFile) { errors.push(`${file}: link to draft article ${href}`); continue; }
      const samePage = target === virtualFile;
      if (!samePage && !outputs.has(target) && !renderedFiles.has(target)) {
        const full = path.resolve(root, target);
        if (!full.startsWith(root + path.sep)) { errors.push(`${file}: href outside project ${href}`); continue; }
        if (!diskExists.has(target)) diskExists.set(target, await stat(full).then(s => s.isFile()).catch(() => false));
        if (!diskExists.get(target)) errors.push(`${file}: unresolved internal href ${href}`);
      }
      if (samePage && url.hash) {
        let id; try { id = decodeURIComponent(url.hash.slice(1)); } catch { id = url.hash.slice(1); }
        if (!ids.has(id)) errors.push(`${file}: missing same-page anchor ${href}`);
      }
    }
  }
  if (errors.length) throw new Error(`Internal link validation failed:\n${[...new Set(errors)].join('\n')}`);
}

export async function buildInMemory({ drafts = false, warn = console.warn } = {}) {
  const [site, calculators, extra, funds, fundHome, fundSnapshot, zhCssParts, zhJsParts, enHomeCssParts] = await Promise.all([
    json('data/site.json'), json('data/calculators.json'), json('data/sitemap-extra.json'),
    json('data/fund-profiles.json'), read('zh/index.html'),
    read('zh/fund-catalog-snapshot.json').then(JSON.parse).catch(() => null),
    Promise.all(ZH_CSS_SOURCES.map(read)),
    Promise.all(ZH_JS_SOURCES.map(read)),
    Promise.all(EN_HOME_CSS_SOURCES.map(read)),
  ]);
  const enHomeBundleCss = minifyCssSafe(enHomeCssParts.join('\n'));
  const enHomeCssHash = shortHash(enHomeBundleCss);
  const directory = path.join(sourceRoot, 'content/en/learn');
  const filenames = (await readdir(directory)).filter(file => file.endsWith('.md')).sort();
  const articles = await Promise.all(filenames.map(async filename => {
    let parsed;
    try { parsed = parseFrontMatter(await readFile(path.join(directory, filename), 'utf8')); }
    catch (error) { throw new Error(`${filename}: ${error.message}`); }
    const { metadata, body } = parsed;
    return normalizeArticle(metadata, body, filename);
  }));
  validateArticles(articles, calculators, site.url);
  for (const article of articles) if (article.description.length < 50 || article.description.length > 160) warn(`Warning: ${article.slug}: description is ${article.description.length} characters (recommended 50–160).`);
  const published = latestArticles(articles, site.articleOrder);
  const outputs = new Map();
  for (const page of site.englishPages) {
    const file = page.file;
    if (file === 'en/learn/index.html') {
      // 文章分类取其关联计算器的分类，用于 Learn 页筛选
      const categoryOf = a => calculators.find(c => new URL(a.tool.href, site.url).pathname === `/en/tools/${c.file}`)?.category || '';
      const counts = {};
      for (const a of published) counts[categoryOf(a)] = (counts[categoryOf(a)] || 0) + 1;
      outputs.set(file, addSocialHead(learnIndexShell.replace('{{feedLink}}', () => renderFeedLink(site)).replace(/<link rel="icon" href="[^"]*">/, `<link rel="icon" href="${site.favicon}">`).replace('{{header}}', () => marker('header', renderHeader(site, calculators, page))).replace('{{footer}}', () => marker('footer', renderFooter(site, file))).replace('{{filters}}', () => renderLearnFilters(site, counts, published.length)).replace('{{cards}}', () => published.map(a => renderArticleCard(a, false, categoryOf(a))).join('\n        ')), site, page));
      continue;
    }
    let html = await read(file);
    // Read hreflang from the hand-written head; fall back to the page-type rule.
    const zh = html.match(/<link\b[^>]*hreflang="zh-CN"[^>]*href="([^"]+)"/)?.[1];
    const chinese = zh ? new URL(zh, site.url).pathname : (page.zhSwitch || null);
    html = html.replace(/<link rel="icon" href="[^"]*">/, `<link rel="icon" href="${site.favicon}">`);
    html = replaceRegion(html, 'header', renderHeader(site, calculators, { file, zh: chinese }));
    html = replaceRegion(html, 'footer', renderFooter(site, file));
    const c = calculators.find(c => file === `en/tools/${c.file}`);
    if (c) {
      html = replaceRegion(html, 'related-tools', renderRelatedTools(site, calculators, c.file));
      html = replaceRegion(html, 'guides', renderGuides(mergeGuides(c, articles, site.articleOrder)));
      html = replaceRegion(html, 'breadcrumb', renderToolBreadcrumb(c));
      html = replaceRegion(html, 'jsonld', renderToolJsonLd(site, c, html));
    }
    if (file === 'en/index.html' || file === 'en/tools/index.html') html = replaceRegion(html, 'calculator-groups', renderCalculatorGroups(site, calculators, file === 'en/index.html'));
    if (file === 'en/index.html') {
      html = replaceRegion(html, 'latest-articles', '\n        ' + published.slice(0, 6).map(a => renderArticleCard(a, true)).join('\n            ') + '\n    ');
      if (html.includes('<!--build:en-home-jsonld-->')) {
        html = replaceRegion(html, 'en-home-jsonld', renderEnHomeJsonLd(site));
      }
      if (html.includes('<!--build:en-home-styles-->')) {
        html = replaceRegion(html, 'en-home-styles', `<link rel="stylesheet" href="/en/home.bundle.css?v=${enHomeCssHash}" fetchpriority="high">`);
      }
      html = html.replace(/\/hero-3d\.js\?v=[^"']+/, `/hero-3d.js?v=${site.assets['/hero-3d.js']}`);
    }
    outputs.set(file, nofollowToolParams(addSocialHead(html, site, { image: page.image || c?.image }), file));
  }
  outputs.set('en/home.bundle.css', enHomeBundleCss);
  for (const article of articles) {
    if (article.draft && !drafts) continue;
    const file = article.draft ? `_src/preview/en/learn/${article.slug}.html` : `en/learn/${article.slug}.html`;
    outputs.set(file, nofollowToolParams(renderArticle(article, site, calculators, articles), file));
  }
  const zhBundleCss = minifyCssSafe(zhCssParts.join('\n'));
  const zhTplMatch = fundHome.match(/<script type="text\/x-template" id="zh-workspace-template">([\s\S]*?)<\/script>/);
  const zhWorkspaceTplScript = zhTplMatch
    ? `;(function(){if(typeof window!=='undefined'){window.__ZH_WORKSPACE_TEMPLATE__=${JSON.stringify(zhTplMatch[1]).replace(/<\//g, '<\\/')};}})();`
    : '';
  const zhBundleJs = [zhWorkspaceTplScript, ...zhJsParts.map(src => src.trimEnd())].filter(Boolean).join('\n;\n') + '\n';
  const zhCssHash = shortHash(zhBundleCss);
  const zhJsHash = shortHash(zhBundleJs);
  outputs.set('zh/zh-app.bundle.css', zhBundleCss);
  outputs.set('zh/zh-app.bundle.js', zhBundleJs);

  const snapshotFunds = fundSnapshot?.funds || {};
  let home = replaceRegion(fundHome, 'fund-links', funds.map(({ code, name }) =>
    `            <a class="hot-chip-link" href="/zh/fund/${code}.html">${escapeHtml(name)} <span class="hot-chip-code">${code}</span></a>`).join('\n'));
  home = replaceRegion(home, 'zh-jsonld', renderZhHomeJsonLd(site));
  if (home.includes('<!--build:zh-styles-->')) {
    home = replaceRegion(home, 'zh-styles', [
      `<link rel="stylesheet" href="/zh/zh-app.bundle.css?v=${zhCssHash}" fetchpriority="high">`,
    ].join('\n'));
  }
  if (home.includes('<!--build:zh-scripts-->')) {
    home = replaceRegion(home, 'zh-scripts', [
      '<script src="/assets/vendor/vue-3.4.21.global.prod.js" defer></script>',
      `<script src="/zh/zh-app.bundle.js?v=${zhJsHash}" defer></script>`,
    ].join('\n'));
  }
  if (home.includes('<!--build:ssr-snapshot-->')) {
    home = replaceRegion(home, 'ssr-snapshot', renderHomeSsrSnapshot(funds, snapshotFunds));
  }
  outputs.set('zh/index.html', home);
  outputs.set('guzhi2.html', home);
  const latestFundDate = funds.reduce((max, f) => (f.navDate > max ? f.navDate : max), '');
  const updatedExtra = extra.map(entry => (
    entry.loc === `${site.url}/zh/` && latestFundDate && (!entry.lastmod || latestFundDate > entry.lastmod)
      ? { ...entry, lastmod: latestFundDate }
      : entry
  ));
  const fundEntries = funds.map(fund => {
    const url = `${site.url}/zh/fund/${fund.code}.html`;
    outputs.set(`zh/fund/${fund.code}.html`, renderFundProfile(home, fund, url, site, snapshotFunds[fund.code] || null, funds));
    return { loc: url, lastmod: fund.navDate, changefreq: 'daily', priority: '0.8' };
  });
  const zhSitemap = sitemapZhEntries(updatedExtra, fundEntries);
  const enSitemap = sitemapEnEntries(site, articles);
  const allSitemap = [...zhSitemap, ...enSitemap];
  const maxLastmod = entries => entries.reduce((max, e) => (e.lastmod && e.lastmod > max ? e.lastmod : max), '');
  outputs.set('sitemap-zh.xml', renderSitemap(zhSitemap));
  outputs.set('sitemap-en.xml', renderSitemap(enSitemap));
  outputs.set('sitemap.xml', renderSitemapIndex([
    { loc: `${site.url}/sitemap-zh.xml`, lastmod: maxLastmod(zhSitemap) },
    { loc: `${site.url}/sitemap-en.xml`, lastmod: maxLastmod(enSitemap) },
  ]));
  outputs.set('sitemap-pages.xml', renderSitemap(allSitemap));
  outputs.set('en/feed.xml', renderFeed(site, articles, allSitemap));
  await validateLinks(outputs, site, articles);
  return { outputs, articles, site, calculators };
}

export function nofollowToolParams(html, file = '') {
  const isToolPage = /(?:^|\/)(?:en\/)?tools\/[^/]+\.html$/.test(file);
  return html.replace(/<a\b([^>]*?)\bhref="([^"]+)"([^>]*)>/g, (tag, before, href, after) => {
    const isParamTool = /^\/(?:en\/)?tools\/[^"#]+\?/.test(href) || (isToolPage && href.startsWith('?'));
    if (!isParamTool) return tag;
    const attrs = before + after;
    if (/\brel="[^"]*\bnofollow\b[^"]*"/i.test(attrs)) return tag;
    if (/\brel="([^"]*)"/i.test(tag)) {
      return tag.replace(/\brel="([^"]*)"/i, (_, existing) => `rel="${existing ? `${existing} nofollow` : 'nofollow'}"`);
    }
    return `<a${before}href="${href}"${after} rel="nofollow">`;
  });
}

function serializeJsonLd(data) {
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/<\//g, '<\\/')}\n</script>`;
}

function renderEnHomeJsonLd(site) {
  const url = `${site.url}/en/`;
  return serializeJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${url}#website`,
        name: site.name,
        url,
        inLanguage: 'en',
        description: '19 free finance calculators for retirement, FIRE, loans, and investing. Run every calculation locally in your browser with shown formulas and no sign-up.',
        publisher: { '@id': `${url}#organization` }
      },
      {
        '@type': 'Organization',
        '@id': `${url}#organization`,
        name: site.name,
        url,
        founder: {
          '@type': 'Person',
          name: site.author.name,
          url: `${site.url}${site.author.url}`
        }
      }
    ]
  });
}

function renderZhHomeJsonLd(site) {
  const url = `${site.url}/zh/`;
  return serializeJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${url}#app`,
        name: '持仓视界 · 基金估值、重仓穿透与持仓对账工具',
        url,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'All',
        inLanguage: 'zh-CN',
        isAccessibleForFree: true,
        description: '免费免登录查场外基金盘中参考估值与最新净值：支持任意 6 位代码、截图本地导入持仓、前十大重仓穿透及晚间官方净值偏差对账，数据仅存本机，仅供参考。',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' }
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: [
          {
            '@type': 'Question',
            name: '基金盘中实时估值和基金公司官方净值有什么区别？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '盘中实时估值在每个交易日 09:30–15:00 根据基金最近披露的重仓股或目标 ETF 实时行情动态推算，仅供参考；真实收益以基金公司和托管行在当晚 19:00–23:30 公布的官方单位净值为准。'
            }
          },
          {
            '@type': 'Question',
            name: '如何检测多只场外基金的重仓股是否重复？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '可在页面“多基金重仓股穿透与重叠度对比”中输入或勾选 2–6 只基金，系统会自动拉取最新季报前十大重仓并按等权或投入金额加权汇总，计算每只股票的穿透总仓位以及两两基金的重合度。'
            }
          },
          {
            '@type': 'Question',
            name: '录入的基金持仓和收益数据会上传到服务器吗？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '不会。所有持仓成本、分组、本地采样与历史收益曲线仅保存在浏览器 localStorage 中，无需注册登录，支持随时导出 JSON 备份。'
            }
          }
        ]
      }
    ]
  });
}

function fundDeviationExplanation(fund) {
  const hasHk = (fund.topHoldings || []).some(h => /^\d{5}$/.test(h.code));
  if (fund.linkedETF) {
    return `${fund.name}（${fund.code}）属于 ETF 联接基金，主要跟踪${fund.linkedETF}。盘中估值通常按目标 ETF 实时涨跌估算，而正式净值还会受预留现金比例、大额申赎摊薄及跟踪误差影响。`;
  }
  if (hasHk || /QDII|沪港深/.test(fund.name)) {
    return `${fund.name}（${fund.code}）涉及港股或跨境持仓，盘中估值按公开季报前十大重仓推算，实际正式净值还会受港股/海外交易时段差异、汇率中间价折算以及基金经理季报后调仓影响。`;
  }
  return `${fund.name}（${fund.code}）的盘中估值主要依据${fund.holdingsDate || '最新'}季报披露的前十大重仓股实时涨跌加权估算，未覆盖全部持仓且存在季报后调仓滞后，正式净值以基金公司当晚公告为准。`;
}

function formatSignedPct(val, digits = 2) {
  let num = Number(val);
  if (!Number.isFinite(num)) return '—';
  if (Math.abs(num) < 0.5 * 10 ** (-digits)) num = 0;
  return `${num >= 0 ? '+' : ''}${num.toFixed(digits)}%`;
}

function renderHomeSsrSnapshot(funds, snapshotFunds = {}) {
  const latestDate = funds.reduce((max, f) => (f.navDate > max ? f.navDate : max), '');
  const rowsHtml = funds.map(p => {
    const snap = snapshotFunds[p.code] || {};
    const bt = snap.backtestReview || null;
    const maeText = bt && Number.isFinite(Number(bt.mae)) ? `${Number(bt.mae).toFixed(2)}%` : '—';
    const chg = p.navChange || '—';
    const chgCls = chg.startsWith('+') ? 'gain' : (chg.startsWith('-') ? 'loss' : '');
    let focus = '—';
    if (p.linkedETF) focus = `跟踪 ${escapeHtml(p.linkedETF)}`;
    else if (Array.isArray(p.topHoldings) && p.topHoldings.length) {
      focus = p.topHoldings.slice(0, 3).map(h => escapeHtml(h.name)).join('、');
    }
    return `                        <tr><td><a href="/zh/fund/${p.code}.html">${escapeHtml(p.name)}</a></td><td><code>${p.code}</code></td><td>${escapeHtml(p.category || '')}</td><td class="right">${escapeHtml(p.nav)}</td><td class="right ${chgCls}">${escapeHtml(chg)}</td><td>${focus}</td><td class="right">${maeText}</td></tr>`;
  }).join('\n');
  return [
    '        <section class="ssr-summary-skeleton" id="zh-firstpaint-skeleton" aria-label="首屏摘要骨架">',
    '            <div class="ssr-skel-card"><span>今日组合收益</span><strong>准备就绪…</strong></div>',
    '            <div class="ssr-skel-card"><span>重仓穿透检测</span><strong>2–6 只对比</strong></div>',
    '            <div class="ssr-skel-card"><span>15:00 定格对账</span><strong>每晚公开复盘</strong></div>',
    '            <div class="ssr-skel-card"><span>数据隐私存储</span><strong>仅存本机浏览器</strong></div>',
    '        </section>',
    '        <section class="ssr-board-card" id="fund-screener" aria-labelledby="ssr-board-title">',
    '            <div class="ssr-board-head">',
    `                <h2 id="ssr-board-title">精选 ${funds.length} 只热门场外基金 · 最新净值与模型精度快照（截至 ${escapeHtml(latestDate)}）</h2>`,
    '                <p>本表为服务端预渲染的热门基金最新官方净值与近 30 日模型偏差基线；浏览器加载后会自动切换为实时筛选榜单与盘中估值。全市场任意 6 位基金代码均可在上方搜索框查询。</p>',
    '            </div>',
    '            <div class="ssr-table-wrap">',
    '                <table class="ssr-fund-table">',
    '                    <thead><tr><th>基金名称</th><th>代码</th><th>类型</th><th class="right">最新净值</th><th class="right">日涨跌</th><th>重仓 / 跟踪标的</th><th class="right">30日MAE</th></tr></thead>',
    '                    <tbody>',
    rowsHtml,
    '                    </tbody>',
    '                </table>',
    '            </div>',
    '        </section>',
    '        <section class="ssr-static-card" id="fund-overlap">',
    '            <h2>多基金重仓股穿透与重叠度对比</h2>',
    '            <p>支持输入任意 2–6 只公募基金代码（不限热门榜单），自动读取最新季报前十大重仓股并按等权或投入金额加权汇总，计算每只股票的穿透总仓位与两两基金重合度。热门示例：<a href="/zh/fund/005827.html">易方达蓝筹精选 (005827)</a> · <a href="/zh/fund/161725.html">招商中证白酒 (161725)</a> · <a href="/zh/fund/320007.html">诺安成长 (320007)</a>。</p>',
    '        </section>',
    '        <section class="ssr-static-card" id="my-holdings">',
    '            <h2>本机持仓账本与估值对账</h2>',
    '            <p>无需注册登录，所有持仓金额、分组与估值采样记录仅保存于本机浏览器 localStorage 中，支持随时导出 JSON 备份。</p>',
    '        </section>',
    '        <section class="ssr-static-card" id="calm-room">',
    '            <h2>回撤静坐室（60 秒冷静陪伴）</h2>',
    '            <p>大跌的时候，先来这里坐一会儿再决定卖不卖。匿名同坐、禁言无喊单，展示真实穿透仓位、历史回本周期与今日最大拖累重仓股。<a href="/zh/calm.html">进入 3D 东方水镜回撤静坐室 →</a></p>',
    '        </section>',
    '        <section class="ssr-static-card" id="dca-108">',
    '            <h2>定投 108 挑战</h2>',
    '            <p>每定投一期点亮一颗念珠，108 期圆满成一圈，记录全部保存在本机浏览器。</p>',
    '        </section>',
  ].join('\n');
}

function renderFundSsrSnapshot(fund, snapshotFund = null, allFunds = []) {
  const { code, name, linkedETF, holdingsDate, topHoldings = [] } = fund;
  const snap = snapshotFund || {};
  const disclosure = snap.disclosure || {};
  const rows = (Array.isArray(disclosure.rows) && disclosure.rows.length) ? disclosure.rows : topHoldings;
  const bt = snap.backtestReview || null;
  const liveRows = Array.isArray(snap.liveReview) ? snap.liveReview : [];

  let holdingsBlock = '';
  if (rows.length && (!linkedETF || (rows[0].weight ?? 0) >= 1)) {
    const trList = rows.slice(0, 10).map(r => {
      const wStr = r.weight !== null && r.weight !== undefined ? `${Number(r.weight).toFixed(2)}%` : '—';
      return `<tr><td>${escapeHtml(r.name || r.code)}</td><td><code>${escapeHtml(r.code || '')}</code></td><td class="right">${wStr}</td></tr>`;
    }).join('');
    holdingsBlock = [
      `            <h3>${escapeHtml(name)}（${code}）前十大披露重仓（报告期 ${escapeHtml(disclosure.date || holdingsDate || '最新')}）</h3>`,
      '            <div class="ssr-table-wrap"><table class="ssr-fund-table">',
      '                <thead><tr><th>股票名称</th><th>代码</th><th class="right">占净值比</th></tr></thead>',
      `                <tbody>${trList}</tbody>`,
      '            </table></div>',
    ].join('\n');
  } else if (linkedETF) {
    holdingsBlock = `            <p>本基金为 ETF 联接基金，主要跟踪 <strong>${escapeHtml(linkedETF)}</strong>，盘中估值优先依据目标 ETF 实时 IOPV 与仓位比例联动估算。</p>`;
  }

  let backtestBlock = '';
  if (bt && Array.isArray(bt.days) && bt.days.length) {
    const btRows = bt.days.slice(0, 30).map(d =>
      `<tr><td>${escapeHtml(d.date)}</td><td class="right">${formatSignedPct(d.estPct, 2)}</td><td class="right">${formatSignedPct(d.officialPct, 2)}</td><td class="right">${formatSignedPct(d.deviation, 3)}</td></tr>`
    ).join('');
    backtestBlock = [
      `            <h3>近 ${bt.sampleDays} 个交易日穿透模型拟合复盘（MAE ${Number(bt.mae).toFixed(3)}% · 偏差 ≤0.5% 命中率 ${Number(bt.hitRate05).toFixed(1)}%）</h3>`,
      '            <div class="ssr-table-wrap"><table class="ssr-fund-table">',
      '                <thead><tr><th>净值日期</th><th class="right">模型拟合涨跌</th><th class="right">官方正式涨跌</th><th class="right">日偏差</th></tr></thead>',
      `                <tbody>${btRows}</tbody>`,
      '            </table></div>',
    ].join('\n');
  }

  let liveBlock = '';
  const pairedLive = liveRows.filter(r => r.deviation !== null && r.deviation !== undefined).slice(0, 30);
  if (pairedLive.length) {
    const lrRows = pairedLive.map(r =>
      `<tr><td>${escapeHtml(r.date)}</td><td class="right">${Number(r.estNav).toFixed(4)}</td><td class="right">${Number(r.officialNav).toFixed(4)}</td><td class="right">${formatSignedPct(r.deviation, 3)}</td></tr>`
    ).join('');
    liveBlock = [
      '            <h3>服务端 15:00 实盘定格对账记录</h3>',
      '            <div class="ssr-table-wrap"><table class="ssr-fund-table">',
      '                <thead><tr><th>净值日期</th><th class="right">15:00定格估值</th><th class="right">官方净值</th><th class="right">净值偏差</th></tr></thead>',
      `                <tbody>${lrRows}</tbody>`,
      '            </table></div>',
    ].join('\n');
  }

  let peers = allFunds.filter(p => p.code !== code && p.category === fund.category).slice(0, 6);
  if (!peers.length) peers = allFunds.filter(p => p.code !== code).slice(0, 6);
  const peerLinks = peers.map(p => `<a href="/zh/fund/${p.code}.html">${escapeHtml(p.name)} (${p.code})</a>`).join(' · ');

  return [
    '        <section class="ssr-board-card" id="fund-dossier-snapshot">',
    `            <h2>${escapeHtml(name)}（${code}）重仓明细与估值复盘快照</h2>`,
    holdingsBlock,
    backtestBlock,
    liveBlock,
    '        </section>',
    '        <section class="ssr-static-card" id="fund-dossier-overlap">',
    '            <h2>同类型基金重仓穿透与对比</h2>',
    `            <p>可将 ${escapeHtml(name)}（${code}）加入重仓穿透对比台，检测隐藏单股集中度。同类热门基金：${peerLinks}。</p>`,
    '        </section>',
    '        <section class="ssr-static-card" id="fund-dossier-holdings">',
    '            <h2>本机持仓账本</h2>',
    '            <p>支持免登录将本基金加入个人本机持仓账本，实时追踪每日估盈亏与官方对账偏差。</p>',
    '        </section>',
    '        <section class="ssr-static-card" id="fund-dossier-calm">',
    '            <h2>回撤静坐室（60 秒冷静陪伴）</h2>',
    '            <p>大跌的时候，先来这里坐一会儿再决定卖不卖。匿名同坐、禁言无喊单，展示真实穿透仓位、历史回本周期与今日最大拖累重仓股。<a href="/zh/calm.html">进入 3D 东方水镜回撤静坐室 →</a></p>',
    '        </section>',
    '        <section class="ssr-static-card" id="fund-dossier-dca">',
    '            <h2>定投 108 挑战</h2>',
    '            <p>每定投一期点亮一颗念珠，108 期圆满成一圈，记录全部保存在本机浏览器。</p>',
    '        </section>',
  ].join('\n');
}

function renderFundProfile(home, fund, url, site, snapshotFund = null, allFunds = [fund]) {
  const { code, name, category, summary, navDate, nav, navChange, navSource, holdingsDate, linkedETF, topHoldings = [] } = fund;
  const title = `${code} ${escapeHtml(name)} 最新净值与盘中估值（免登录）| 持仓视界`;
  const description = escapeHtml(summary);
  const navChangeHtml = navChange ? `（日涨跌 ${escapeHtml(navChange)}）` : '';
  const hasSignificantHoldings = topHoldings.length > 0 && (!linkedETF || (topHoldings[0].weight ?? 0) >= 1);
  const metaParts = [];
  if (category) metaParts.push(`类型：${escapeHtml(category)}`);
  if (linkedETF) metaParts.push(`跟踪目标 ETF：<strong>${escapeHtml(linkedETF)}</strong>`);
  if (hasSignificantHoldings) {
    const list = topHoldings.map(h => `${escapeHtml(h.name)}${h.weight !== null ? `（${h.weight}%）` : ''}`).join('、');
    metaParts.push(`${holdingsDate ? `${escapeHtml(holdingsDate)} ` : ''}季报前五大重仓：${list}`);
  }
  const holdingsLine = metaParts.length
    ? `\n                <p class="fund-profile-meta">${metaParts.join(' · ')}</p>`
    : '';
  const deviationText = fundDeviationExplanation(fund);
  const navAnswerText = `${name}（${code}）截至 ${navDate} 的最新官方单位净值为 ${nav} 元${navChange ? `（日涨跌 ${navChange}）` : ''}。交易日盘中 09:30–15:00 可在本页查看实时估值，当日正式净值一般于当晚 19:00–23:30 公布。`;
  const fundJsonLd = serializeJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: `${code} ${name} 最新净值与盘中估值`,
        description: summary,
        inLanguage: 'zh-CN',
        dateModified: navDate
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '基金实时估值', item: `${site.url}/zh/` },
          { '@type': 'ListItem', position: 2, name: `${name}（${code}）`, item: url }
        ]
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: [
          {
            '@type': 'Question',
            name: `${name}（${code}）最新官方单位净值是多少？`,
            acceptedAnswer: { '@type': 'Answer', text: navAnswerText }
          },
          {
            '@type': 'Question',
            name: `为什么 ${name}（${code}）盘中估值和正式净值会有偏差？`,
            acceptedAnswer: { '@type': 'Answer', text: deviationText }
          }
        ]
      }
    ]
  });

  let out = replaceRegion(home, 'zh-jsonld', fundJsonLd);
  if (out.includes('<!--build:ssr-snapshot-->')) {
    out = replaceRegion(out, 'ssr-snapshot', renderFundSsrSnapshot(fund, snapshotFund, allFunds));
  }
  out = out
    .replace('<div id="zh-ssr-snapshot" class="ssr-snapshot-wrap">', '<div id="zh-ssr-snapshot" class="ssr-snapshot-wrap fund-ssr-dossier" v-pre>')
    .replace(/\s*<details class="hot-chips-drawer">[\s\S]*?<\/details>/, '')
    .replace(/\s*<details class="zh-seo-guide zh-guide-accordion"[\s\S]*?<\/details>/, '')
    .replace(/\s*<script type="text\/x-template" id="zh-workspace-template">[\s\S]*?<\/script>/, '');
  return out
    .replace(/(<title id="page-title">)[^<]*/, (_, open) => open + title)
    .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*/g, (_, open) => open + description)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*/g, (_, open) => open + title)
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*/g, (_, open) => open + escapeHtml(url))
    .replace('</head>', '<style>#app[v-cloak] .fund-profile { visibility: visible; } .fund-profile-meta { font-size: 13px; line-height: 1.65; margin-top: 8px; opacity: .9; } .fund-profile-faq { margin-top: 10px; font-size: 13px; line-height: 1.65; opacity: .88; } .fund-profile-faq summary { cursor: pointer; font-weight: 600; } .fund-profile-faq p { margin: 6px 0 0; }</style>\n</head>')
    .replace(/<!--fund-hero-->([\s\S]*?)<!--\/fund-hero-->/, (_, fallback) => {
      const cleanFallback = fallback
        .replace(/<h1\b[^>]*>/, '<div class="toolsite-heading">')
        .replace(/<\/h1>/, '</div>');
      return `            <div class="fund-profile" v-if="detailCode === '${code}'">
                <h1 id="toolsite-title">${escapeHtml(name)}（${code}）</h1>
                <p>${description}</p>
                <p><time datetime="${navDate}">${navDate}</time> 单位净值快照 <strong>${nav} 元</strong>${navChangeHtml} · <a href="${escapeHtml(navSource)}" style="color:inherit;text-decoration:underline">净值来源</a> · <span>估值仅供参考，以官方净值为准</span> <button type="button" class="btn btn-primary btn-sm fund-today-card-btn" id="fund-profile-today-card" @click="openSingleFundTodayCard('${code}')">生成今日卡</button></p>${holdingsLine}
                <details class="fund-profile-faq">
                    <summary>${escapeHtml(name)}（${code}）估值偏差与净值更新说明</summary>
                    <p>${escapeHtml(navAnswerText)}</p>
                    <p>${escapeHtml(deviationText)} 延伸阅读：<a href="/learn/valuation-gap.html" style="color:inherit;text-decoration:underline">盘中估值偏差原因</a> · <a href="/learn/top-holdings.html" style="color:inherit;text-decoration:underline">重仓股披露如何影响估值</a></p>
                </details>
            </div>
            <template v-else>${cleanFallback}            </template>`;
    });
}

export async function run(args = process.argv.slice(2)) {
  const allowed = new Set(['--check', '--drafts', '--migrate']);
  for (const arg of args) if (!allowed.has(arg)) throw new Error(`Unknown option: ${arg}`);
  if (args.includes('--migrate')) {
    if (args.includes('--check')) throw new Error('--migrate writes marker comments and cannot be combined with --check');
    const { migrate } = await import('./migrate.mjs'); await migrate();
  }
  const { outputs } = await buildInMemory({ drafts: args.includes('--drafts') });
  const differences = [];
  for (const [file, html] of outputs) if (await read(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; }) !== html) differences.push(file);
  if (args.includes('--check')) {
    for (const file of differences) console.log(`DIFF ${file}`);
    console.log(`Check: ${outputs.size} outputs, ${differences.length} differences. No files written.`);
    return differences.length ? 1 : 0;
  }
  for (const file of differences) {
    const target = path.join(projectRoot, file); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, outputs.get(file));
    console.log(`WRITE ${file}`);
  }
  console.log(`Build: ${outputs.size} outputs, ${differences.length} files written.`);
  if (args.includes('--drafts')) for (const file of outputs.keys()) if (file.startsWith('_src/preview/')) console.log(`Draft preview: ${file}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await run(); } catch (error) { console.error(`Build failed: ${error.message}`); process.exitCode = 1; }
}
