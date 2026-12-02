// One-time extraction. Existing data/sources are never overwritten on a repeated run.
import { readFile, writeFile, mkdir, readdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { insertRegion, stripMarkers } from './lib/regions.mjs';
import { decodeHtml } from './templates/shared.mjs';

const src = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(src);
const read = file => readFile(path.join(root, file), 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex');
async function exists(file) { try { await access(file); return true; } catch { return false; } }
async function save(file, content) {
  const target = path.join(src, file);
  if (await exists(target)) return;
  await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, content);
}
const saveJson = (file, data) => save(file, JSON.stringify(data, null, 2) + '\n');
const find = (html, pattern) => { const m = html.match(pattern); if (!m) throw new Error(`Migration: missing ${pattern}`); return m[1] ?? m[0]; };
const header = /<header class="app-header">[\s\S]*?<\/header>/;
const footer = /<footer class="site-footer-bar">[\s\S]*?<\/footer>/;
const guides = /<section class="guide-section" aria-labelledby="guides-title">[\s\S]*?<\/section>/;
const related = /<nav class="related-tools"[\s\S]*?<\/nav>/;
const cards = html => [...html.matchAll(/<a class="learn-card" href="\/en\/learn\/([^"/]+)\.html">[\s\S]*?<\/a>/g)];
const chinese = html => html.match(/<link rel="alternate" hreflang="zh-CN" href="https:\/\/sh\.113688\.xyz([^"]+)">/)?.[1] || null;
const entries = xml => [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => Object.fromEntries([...m[1].matchAll(/<(loc|lastmod|changefreq|priority)>(.*?)<\/\1>/g)].map(x => [x[1], x[2]])));
export async function migrate() {
  const files = [];
  for (const dir of ['en', 'en/tools', 'en/learn']) {
    for (const file of (await readdir(path.join(root, dir))).sort()) if (file.endsWith('.html')) files.push(`${dir}/${file}`);
  }
  const pages = new Map(await Promise.all(files.map(async file => [file, stripMarkers(await read(file))])));
  const index = pages.get('en/tools/index.html');
  const learn = pages.get('en/learn/index.html');
  const sitemap = entries(await read('sitemap.xml'));
  const reference = pages.get('en/learn/extra-mortgage-payment.html');
  const categories = [{ id: 'retirement', label: 'Retirement' }, { id: 'loans', label: 'Loans &amp; Debt' }, { id: 'saving', label: 'Saving &amp; Investing' }];
  const calculators = [];
  const relatedLinks = [...find(pages.get('en/tools/loan-payoff.html'), related).matchAll(/<a href="\/en\/tools\/([^"]+)"[^>]*><strong>(.*?)<\/strong><small>(.*?)<\/small><\/a>/g)];
  for (const category of categories) {
    const group = find(index, new RegExp(`<section class="tool-group" id="${category.id}"[\\s\\S]*?</section>`));
    for (const m of group.matchAll(/<a class="tool-card" href="\/en\/tools\/([^"]+)">[\s\S]*?<\/a>/g)) {
      const file = m[1], page = pages.get(`en/tools/${file}`), r = relatedLinks.find(r => r[1] === file);
      calculators.push({ file, cardTitle: decodeHtml(find(m[0], /<h2>(.*?)<\/h2>/)), cardDescription: decodeHtml(find(m[0], /<p>(.*?)<\/p>/)), icon: find(m[0], /<span class="tool-card-icon">(.*?)<\/span>/), menuLabel: decodeHtml(find(find(index, header), new RegExp(`<a href="/en/tools/${file.replace('.', '\\.')}"[^>]*>(.*?)</a>`))), category: category.id, zh: chinese(page), guides: [...find(page, guides).matchAll(/href="\/en\/learn\/([^"/]+)\.html"/g)].map(g => g[1]), relatedTitle: decodeHtml(r[2]), relatedDescription: decodeHtml(r[3]) });
    }
  }
  const footerHtml = find(reference, footer);
  const site = {
    url: 'https://113688.xyz', name: 'Holdings Vista', categories,
    assets: Object.fromEntries([...reference.matchAll(/<link rel="stylesheet" href="([^?]+)\?v=([^"]+)">/g)].map(m => [m[1], m[2]]).concat([...pages.get('en/tools/index.html').matchAll(/<link rel="stylesheet" href="([^?]+)\?v=([^"]+)">/g)].map(m => [m[1], m[2]]), [...pages.get('en/tools/loan-payoff.html').matchAll(/<script[^>]*src="([^?]+)\?v=([^"]+)"/g)].map(m => [m[1], m[2]]))),
    favicon: find(reference, /<link rel="icon" href="([^"]+)">/),
    footerLinks: [...footerHtml.matchAll(/<a href="([^"]+)" class="footer-text-btn">(.*?)<\/a>/g)].map(m => ({ href: m[1], label: decodeHtml(m[2]) })),
    footerLegal: { learn: find(footerHtml, /<p class="footer-legal-copy">(.*?)<\/p>/), default: find(pages.get('en/index.html'), /<p class="footer-legal-copy">(.*?)<\/p>/), creditCard: find(pages.get('en/tools/credit-card-payoff.html'), /<p class="footer-legal-copy">(.*?)<\/p>/) },
    relatedToolsOrder: relatedLinks.map(m => m[1]), articleOrder: cards(learn).map(m => m[1]),
    englishPages: files.filter(file => !file.startsWith('en/learn/') || file.endsWith('/index.html')).map(file => {
      const loc = `https://113688.xyz/${file.replace(/index\.html$/, '')}`;
      return { file, zh: chinese(pages.get(file)), ...sitemap.find(e => e.loc === loc) };
    })
  };
  await saveJson('data/site.json', site); await saveJson('data/calculators.json', calculators);
  await saveJson('data/sitemap-extra.json', sitemap.filter(e => !new URL(decodeHtml(e.loc)).pathname.startsWith('/en/')));
  await saveJson('data/migration-baseline.json', { pages: Object.fromEntries([...pages].map(([file, html]) => [file, hash(html)])), sitemap });

  for (const card of cards(learn)) {
    const slug = card[1], page = pages.get(`en/learn/${slug}.html`);
    const schema = JSON.parse(find(page, /<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/));
    const region = find(page, /(<section class="guide-hero"[\s\S]*?<\/main>)/);
    const h1 = decodeHtml(find(region, /<h1 id="article-title">(.*?)<\/h1>/).replace(/<span>(.*?)<\/span>/g, '*$1*'));
    const toolName = decodeHtml(find(region, /<span>Related tool: (.*?)<\/span>/));
    const cta = find(region, /<div class="article-cta">([\s\S]*?)<\/div>\n            <p class="article-note">/);
    const asideCalculators = find(region, /<h2 id="related-calculators">Related calculators<\/h2><ul>([\s\S]*?)<\/ul>/);
    const asideArticles = region.match(/<h2 id="related-articles">Related articles<\/h2><ul>([\s\S]*?)<\/ul>/)?.[1] || '';
    const data = {
      slug, title: schema.headline, h1, seoTitle: decodeHtml(find(page, /<title>(.*?)<\/title>/)), description: decodeHtml(find(page, /<meta name="description" content="([^"]+)">/)),
      cardTitle: decodeHtml(find(card[0], /<h2[^>]*>(.*?)<\/h2>/)), cardDescription: decodeHtml(find(card[0], /<p>(.*?)<\/p>/)), tag: decodeHtml(find(card[0], /<span class="learn-tag">(.*?)<\/span>/)),
      date: schema.datePublished, updated: schema.dateModified, readTime: Number(find(region, /<span>(\d+) min read<\/span>/)),
      tool: { name: toolName, href: `/en/tools/${calculators.find(c => c.relatedTitle === toolName)?.file || find(cta, /href="\/en\/tools\/([^?"#]+)/)}` },
      cta: { title: decodeHtml(find(cta, /<strong>(.*?)<\/strong>/)), text: decodeHtml(find(cta, /<span>(.*?)<\/span>/)), href: decodeHtml(find(cta, /href="([^"]+)"/)), label: decodeHtml(find(cta, /<a[^>]*>(.*?)<\/a>/)) },
      note: decodeHtml(find(region, /<p class="article-note">(.*?)<\/p>/)), relatedCalculators: [...asideCalculators.matchAll(/href="\/en\/tools\/([^"?#]+)[^"]*"/g)].map(m => m[1]), relatedArticles: [...asideArticles.matchAll(/href="\/en\/learn\/([^"/]+)\.html"/g)].map(m => m[1]), guideFor: [], draft: false, format: 'html'
    };
    if (data.cardTitle === data.title) delete data.cardTitle;
    if (data.cardDescription === data.description) delete data.cardDescription;
    if (data.seoTitle === `${data.title} - Holdings Vista`) delete data.seoTitle;
    if (chinese(page)) data.zh = chinese(page);
    const fm = Object.entries(data).flatMap(([key, value]) => typeof value === 'object' && !Array.isArray(value) ? [`${key}:`, ...Object.entries(value).map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`)] : [`${key}: ${JSON.stringify(value)}`]).join('\n');
    await save(`content/en/learn/${slug}.md`, `---\n${fm}\n---\n${region}\n`);
  }
  let learnShell = learn.replace(header, '{{header}}').replace(footer, '{{footer}}');
  const articleCards = cards(learn).map(m => m[0]);
  learnShell = learnShell.replace(articleCards.join('\n        '), '{{cards}}');
  await save('templates/learn-index.mjs', `// Preserve the existing index shell, including whitespace.\nexport const learnIndexShell = ${JSON.stringify(learnShell)};\n`);

  for (const [file, page] of pages) {
    let output = insertRegion(page, 'header', find(page, header));
    output = insertRegion(output, 'footer', find(page, footer));
    if (file.startsWith('en/tools/') && !file.endsWith('/index.html')) {
      output = insertRegion(output, 'related-tools', find(page, related));
      output = insertRegion(output, 'guides', find(page, guides));
    }
    if (file === 'en/index.html' || file === 'en/tools/index.html') {
      const groups = [...page.matchAll(/<section class="tool-group"[\s\S]*?<\/section>/g)];
      const first = groups[0].index, last = groups.at(-1);
      output = insertRegion(output, 'calculator-groups', page.slice(first, last.index + last[0].length));
    }
    if (file === 'en/index.html') {
      const list = find(page, /<div class="learn-list">([\s\S]*?)<\/div>/);
      output = insertRegion(output, 'latest-articles', list);
    }
    if (stripMarkers(output) !== page) throw new Error(`Marker stripping differs: ${file}`);
    if (output !== await read(file)) await writeFile(path.join(root, file), output);
  }
  console.log(`Migration: ${files.length} English pages marked; 12 article sources extracted (idempotent).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await migrate();
