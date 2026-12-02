import { latestArticles } from '../lib/collections.mjs';
import { escapeHtml, feedTitle } from './shared.mjs';

const e = value => escapeHtml(value).replaceAll("'", '&apos;');
const isoDate = date => new Date(date).toISOString();

export function renderFeed(site, articles, sitemap) {
  const urlOf = article => `${site.url}/en/learn/${article.slug}.html`;
  const inSitemap = new Map(sitemap.map(entry => [entry.loc, entry.lastmod]));
  const entries = latestArticles(articles, site.articleOrder).filter(article => inSitemap.has(urlOf(article))).slice(0, 30);
  const updated = entries.map(article => article.updated).sort().at(-1) || inSitemap.get(`${site.url}/en/learn/`);
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${e(feedTitle(site))}</title>
  <subtitle>Plain-English guides to personal finance math, with calculator examples.</subtitle>
  <id>${e(site.url + '/en/feed.xml')}</id>
  <updated>${isoDate(updated)}</updated>
  <author><name>${e(site.author.name)}</name></author>
  <link rel="self" type="application/atom+xml" href="${e(site.url + '/en/feed.xml')}"/>
  <link rel="alternate" type="text/html" href="${e(site.url + '/en/learn/')}"/>
${entries.map(article => `  <entry>
    <title>${e(article.title)}</title>
    <link rel="alternate" href="${e(urlOf(article))}"/>
    <id>${e(urlOf(article))}</id>
    <updated>${isoDate(article.updated)}</updated>${article.date ? `\n    <published>${isoDate(article.date)}</published>` : ''}
    <summary>${e(article.description)}</summary>
  </entry>`).join('\n')}
</feed>
`;
}
