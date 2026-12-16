export const escapeHtml = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const decodeHtml = value => String(value).replace(/&(amp|quot|lt|gt|apos|#39);/g, (_, entity) => ({ amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", '#39': "'" }[entity]));
export const feedTitle = site => `${site.name} Learn`;
export const renderFeedLink = site => `<link rel="alternate" type="application/atom+xml" title="${escapeHtml(feedTitle(site))}" href="${escapeHtml(site.url + '/en/feed.xml')}">`;

export function renderHeader(site, calculators, { file, zh }) {
  const calculator = calculators.find(c => `en/tools/${c.file}` === file);
  const learn = file.startsWith('en/learn/');
  const groups = site.categories.map(category => {
    const active = calculator?.category === category.id ? ' class="active" aria-current="true"' : '';
    const links = calculators.filter(c => c.category === category.id).map(c => `<a href="/en/tools/${c.file}">${escapeHtml(c.menuLabel)}</a>`).join('');
    return `<div class="nav-group"><a${active} href="/en/tools/#${category.id}">${category.label}</a><div class="nav-menu">${links}<a class="nav-menu-all" href="/en/tools/">All calculators →</a></div></div>`;
  }).join('');
  const chinese = zh || (file.startsWith('en/tools/') ? '/tools/' : learn ? '/learn/' : '/zh/');
  const back = learn ? (file === 'en/learn/index.html' ? ['/en/tools/', 'Calculators ↗'] : ['/en/learn/', 'All articles ↗']) : ['/en/tools/', 'All calculators ↗'];
  return `<header class="app-header">
    <a class="app-title" href="/en/" aria-label="${escapeHtml(site.name)} home"><span class="brand-mark">HV</span><span class="title-copy"><strong>${escapeHtml(site.name)}</strong><small>FREE FINANCE CALCULATORS</small></span></a>
    <nav class="header-nav en-nav" aria-label="Main navigation"><a class="nav-compact${file.startsWith('en/tools/') ? ' active' : ''}"${file.startsWith('en/tools/') ? ' aria-current="true"' : ''} href="/en/tools/">Calculators</a>${groups}<a${learn ? ' class="active" aria-current="page"' : ''} href="/en/learn/">Learn</a><a${file === 'en/about.html' ? ' class="active" aria-current="page"' : ''} href="/en/about.html">About</a></nav>
    <nav class="lang-switch" aria-label="Language / 语言"><a href="${escapeHtml(chinese)}" lang="zh-CN" hreflang="zh-CN">中文</a><span class="is-current" lang="en" aria-current="true">EN</span></nav>
    <a class="back-to-tools" href="${back[0]}">${back[1]}</a>
</header>`;
}

export function renderFooter(site, file) {
  const copy = file.startsWith('en/learn/') ? site.footerLegal.learn : ['en/tools/credit-card-payoff.html', 'en/tools/debt-snowball-avalanche.html'].includes(file) ? site.footerLegal.creditCard : site.footerLegal.default;
  return `<footer class="site-footer-bar">
    <div class="footer-links-group">${site.footerLinks.map(link => `<a href="${link.href}" class="footer-text-btn">${escapeHtml(link.label)}</a>`).join('')}</div>
    <p class="footer-legal-copy">${escapeHtml(copy)}</p>
</footer>`;
}

export function renderRelatedTools(site, calculators, currentFile) {
  const columns = site.categories.map(category => {
    const links = calculators.filter(c => c.category === category.id).map(c => c.file === currentFile
      ? `<li><a href="/en/tools/${c.file}" aria-current="page">${escapeHtml(c.relatedTitle)}</a></li>`
      : `<li><a href="/en/tools/${c.file}">${escapeHtml(c.relatedTitle)}</a></li>`).join('');
    return `        <div class="more-col"><h3>${category.label}</h3><ul>${links}</ul></div>`;
  }).join('\n');
  return `<nav class="more-tools" aria-labelledby="more-tools-title">
        <h2 id="more-tools-title">More calculators</h2>
        <div class="more-cols">
${columns}
        </div>
    </nav>`;
}

export function renderArticleCard(article, home = false, category = '') {
  const indent = home ? '                ' : '            ';
  return `<a class="learn-card" href="/en/learn/${article.slug}.html"${category ? ` data-cat="${category}"` : ''}>
${indent}<span class="learn-tag">${escapeHtml(article.tag)}</span>
${indent}<h2 id="${article.slug}">${escapeHtml(article.cardTitle || article.title)}</h2>
${indent}<p>${escapeHtml(article.cardDescription || article.description)}</p>
${indent}<small>${article.date} · ${article.readTime} min read</small>
${home ? '            ' : '        '}</a>`;
}

export function renderCalculatorCard(c) {
  return `<a class="tool-card" href="/en/tools/${c.file}">
            <span class="tool-card-icon">${c.icon}</span>
            <div><h2>${escapeHtml(c.cardTitle)}</h2><p>${escapeHtml(c.cardDescription)}</p></div>
            <span class="tool-card-go" aria-hidden="true">↗</span>
        </a>`;
}

export function renderCalculatorGroups(site, calculators, home = false) {
  return site.categories.map(category => {
    const items = calculators.filter(c => c.category === category.id);
    const cards = items.map(renderCalculatorCard);
    if (home) return `<section class="cat-panel" id="${category.id}" data-cat="${category.id}" aria-labelledby="${category.id}-h">
            <div class="cat-head"><h3 id="${category.id}-h">${category.label} <small>${items.length} tools</small></h3><p>${escapeHtml(category.blurb)}</p></div>
            <ul class="cat-list">
                ${items.map(c => `<li><a href="/en/tools/${c.file}"><span class="cat-icon">${c.icon}</span><span class="cat-text"><strong>${escapeHtml(c.cardTitle)}</strong><small>${escapeHtml(c.relatedDescription)}</small></span><span class="cat-go" aria-hidden="true">→</span></a></li>`).join('\n                ')}
            </ul>
        </section>`;
    return `<section class="tool-group" id="${category.id}" aria-labelledby="${category.id}-h">        <h2 class="tool-group-title" id="${category.id}-h">${category.label}</h2>        <div class="tool-cards">            ${cards.join('            ')}        </div>    </section>`;
  }).join(home ? '\n        ' : '    ');
}

export function renderGuides(articles) {
  if (!articles.length) return '';
  return `<section class="guide-section" aria-labelledby="guides-title">
        <div class="section-head"><span class="section-no">→</span><div><h2 id="guides-title">Guides</h2><p>Worked examples that use this calculator.</p></div></div>
        <ul>${articles.map(a => `<li><a href="/en/learn/${a.slug}.html">${escapeHtml(a.cardTitle || a.title)}</a></li>`).join('')}</ul>
    </section>`;
}

const pageText = html => decodeHtml(html.replace(/<\/(p|li|div)>/g, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

export function renderToolBreadcrumb(c) {
  const sep = '<span aria-hidden="true">/</span>';
  return `    <nav class="guide-eyebrow tool-crumbs" aria-label="Breadcrumb"><a href="/en/">Home</a>${sep}<a href="/en/tools/">Calculators</a>${sep}<span aria-current="page">${escapeHtml(c.cardTitle)}</span></nav>`;
}

// Structured data mirrors visible content: the breadcrumb above and the page's own FAQ section.
export function faqQuestions(html) {
  const faq = html.match(/<section class="[^"]*\bfaq\b[^"]*"[\s\S]*?<\/section>/)?.[0];
  const questions = faq ? [...faq.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)] : [];
  return questions.map(([, q, a]) => ({ '@type': 'Question', name: pageText(q), acceptedAnswer: { '@type': 'Answer', text: pageText(a) } }));
}

export function renderToolJsonLd(site, c, html) {
  const url = `${site.url}/en/tools/${c.file}`;
  const description = html.match(/<meta name="description" content="([^"]*)">/)?.[1];
  const questions = faqQuestions(html);
  if (!description || !questions.length) throw new Error(`en/tools/${c.file}: meta description and FAQ details are required for structured data`);
  const publisher = { '@type': 'Organization', name: site.name, url: `${site.url}/en/` };
  const data = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebApplication', '@id': `${url}#app`, name: c.cardTitle, url, description: decodeHtml(description), applicationCategory: 'FinanceApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, inLanguage: 'en', publisher },
    { '@type': 'BreadcrumbList', itemListElement: [['Home', `${site.url}/en/`], ['Calculators', `${site.url}/en/tools/`], [c.cardTitle, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    { '@type': 'FAQPage', '@id': `${url}#faq`, mainEntity: questions }
  ] };
  return `<script type="application/ld+json">\n${JSON.stringify(data).replace(/</g, '\\u003c')}\n</script>`;
}

export function renderLearnFilters(site, counts, total) {
  const chips = [`<button type="button" class="learn-chip" data-cat="" aria-pressed="true">All <span>${total}</span></button>`]
    .concat(site.categories.filter(c => counts[c.id]).map(c => `<button type="button" class="learn-chip" data-cat="${c.id}" aria-pressed="false">${c.label} <span>${counts[c.id]}</span></button>`));
  return `<div class="learn-filter" role="group" aria-label="Filter articles by topic">${chips.join('')}</div>`;
}
