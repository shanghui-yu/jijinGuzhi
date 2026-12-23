export function latestArticles(articles, order = [], limit = Infinity) {
  const ranks = new Map(order.map((slug, i) => [slug, i]));
  return articles.filter(a => !a.draft).slice().sort((a, b) => b.date.localeCompare(a.date) || (ranks.get(a.slug) ?? order.length) - (ranks.get(b.slug) ?? order.length) || a.slug.localeCompare(b.slug)).slice(0, limit);
}

export function mergeGuides(calculator, articles, order = []) {
  const bySlug = new Map(articles.filter(a => !a.draft).map(a => [a.slug, a]));
  const slugs = [...calculator.guides];
  for (const article of latestArticles(articles, order)) {
    if (article.guideFor?.includes(calculator.file) && !slugs.includes(article.slug)) slugs.push(article.slug);
  }
  return slugs.map(slug => {
    if (!bySlug.has(slug)) throw new Error(`${calculator.file}: Guides references missing or draft article ${slug}`);
    return bySlug.get(slug);
  });
}

export function sitemapZhEntries(extra, fundEntries) {
  return [...extra, ...fundEntries];
}

export function sitemapEnEntries(site, articles) {
  return [
    ...site.englishPages.filter(p => p.sitemap !== false).map(({ file, zh, sitemap, ...entry }) => entry),
    ...articles.filter(a => !a.draft).map(a => ({ loc: `${site.url}/en/learn/${a.slug}.html`, lastmod: a.updated, changefreq: 'monthly', priority: '0.7' })),
  ];
}

export function sitemapEntries(site, extra, articles) {
  return [...extra, ...sitemapEnEntries(site, articles)];
}

export function renderSitemap(entries) {
  return `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map(entry => `  <url>\n${['loc', 'lastmod', 'changefreq', 'priority'].filter(key => entry[key] !== undefined).map(key => `    <${key}>${entry[key]}</${key}>`).join('\n')}\n  </url>`).join('\n')}\n</urlset>\n`;
}

export function renderSitemapIndex(sitemaps) {
  return `<?xml version="1.0" encoding="utf-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemaps.map(sm => `  <sitemap>\n    <loc>${sm.loc}</loc>${sm.lastmod ? `\n    <lastmod>${sm.lastmod}</lastmod>` : ''}\n  </sitemap>`).join('\n')}\n</sitemapindex>\n`;
}
