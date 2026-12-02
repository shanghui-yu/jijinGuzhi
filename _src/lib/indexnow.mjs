// 部署后通知 IndexNow（Bing、Yandex 等）：只提交本次 rsync 实际上传、且在 sitemap.xml 里的页面。
// 用法：node _src/lib/indexnow.mjs <rsync 输出日志> [--dry-run]
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [logFile, flag] = process.argv.slice(2);
const dryRun = flag === '--dry-run';
if (!logFile) { console.error('用法：node _src/lib/indexnow.mjs <rsync 日志> [--dry-run]'); process.exit(2); }

const site = JSON.parse(await readFile(path.join(projectRoot, '_src/data/site.json'), 'utf8'));
const sitemapZh = await readFile(path.join(projectRoot, 'sitemap-zh.xml'), 'utf8').catch(() => '');
const sitemapEn = await readFile(path.join(projectRoot, 'sitemap-en.xml'), 'utf8').catch(() => '');
const sitemapFallback = (!sitemapZh && !sitemapEn) ? await readFile(path.join(projectRoot, 'sitemap.xml'), 'utf8') : '';
const combinedXml = `${sitemapZh}\n${sitemapEn}\n${sitemapFallback}`;
const inSitemap = new Set([...combinedXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]));

// rsync -v 每行一个上传的相对路径；index.html 对应目录网址，zh/fund/<code>.html 对应 /zh/fund/<code>.html
const uploaded = (await readFile(logFile, 'utf8')).split('\n').map(line => line.trim()).filter(line => line.endsWith('.html'));
const toPublicUrl = file => {
  const legacyMatch = file.match(/^zh\/\.fund-pages\/(\d{6})\.html$/);
  if (legacyMatch) return `${site.url}/zh/fund/${legacyMatch[1]}.html`;
  return `${site.url}/${file.replace(/(^|\/)index\.html$/, '$1')}`;
};
const urls = [...new Set(uploaded.map(toPublicUrl))].filter(url => inSitemap.has(url));

if (!urls.length) { console.log('IndexNow：本次没有 sitemap 内的页面更新，跳过。'); process.exit(0); }
const host = new URL(site.url).host;
const body = { host, key: site.indexNowKey, keyLocation: `${site.url}/${site.indexNowKey}.txt`, urlList: urls };
if (dryRun) { console.log(`IndexNow dry run：将提交 ${urls.length} 个网址`); for (const url of urls) console.log(`  ${url}`); process.exit(0); }

const response = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
console.log(`IndexNow：提交 ${urls.length} 个网址 → HTTP ${response.status}`);
if (response.status >= 400) process.exit(1);
