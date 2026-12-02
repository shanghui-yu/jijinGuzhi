import { marker } from '../lib/regions.mjs';
import { addSocialHead } from '../lib/social.mjs';
import { renderMarkdown, renderToc } from '../lib/markdown.mjs';
import { escapeHtml as e, renderHeader, renderFooter, faqQuestions, renderFeedLink } from './shared.mjs';

export function renderArticle(article, site, calculators, articles = []) {
  const file = `en/learn/${article.slug}.html`, canonical = `${site.url}/${file}`;
  const alternates = (article.zh ? `<link rel="alternate" hreflang="zh-CN" href="${e(site.url + article.zh)}">\n` : '') + `<link rel="alternate" hreflang="en" href="${canonical}">` + (article.zh ? `\n<link rel="alternate" hreflang="x-default" href="${canonical}">` : '');
  const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: article.title, datePublished: article.date, dateModified: article.updated, inLanguage: 'en', author: { '@type': 'Person', name: site.author.name, url: site.url + site.author.url }, publisher: { '@type': 'Organization', name: site.name }, mainEntityOfPage: canonical }).replaceAll('<', '\\u003c');
  const body = article.format === 'html' ? article.body.trimEnd() : renderMarkdownRegion(article, calculators, articles, site);
  const questions = faqQuestions(body);
  const faqSchema = questions.length ? `\n<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${canonical}#faq`, mainEntity: questions }).replaceAll('<', '\\u003c')}\n</script>` : '';
  const styles = ['/assets/fonts.css', '/toolsite.css', '/ui-refresh.css', '/guide.css', '/learn/learn.css'].map(href => `<link rel="stylesheet" href="${href}?v=${site.assets[href]}">`).join('\n');
  return addSocialHead(`<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f6f7f2">
<title>${e(article.seoTitle || `${article.title} - ${site.name}`)}</title>
<meta name="description" content="${e(article.description)}">
<link rel="canonical" href="${canonical}">
${alternates}
${renderFeedLink(site)}
<link rel="icon" href="${site.favicon}">
${styles}
<script type="application/ld+json">
${schema}
</script>${faqSchema}
</head><body class="guide-page learn-page">
<a class="skip-link" href="#article">Skip to article</a>
${marker('header', renderHeader(site, calculators, { file, zh: article.zh }))}

${body}

${marker('footer', renderFooter(site, file))}
<script src="/learn/article.js?v=${site.assets['/learn/article.js']}" defer></script>
<script type="module" src="/hero-3d.js?v=${site.assets['/hero-3d.js']}"></script>
</body></html>
`, site, { article });
}

function renderMarkdownRegion(article, calculators, articles, site) {
  const { html, toc } = renderMarkdown(article.body);
  const h1 = e(article.h1 || article.title).replace(/\*([^*]+)\*/g, '<span>$1</span>');
  const cta = { title: `Try ${article.tool.name}`, text: 'Change the inputs and explore your own assumptions.', href: article.tool.href, label: `Open ${article.tool.name} →`, ...article.cta };
  const calculatorLinks = (article.relatedCalculators || []).map(file => {
    const c = calculators.find(c => c.file === file);
    return `                <li><a href="/en/tools/${file}">${e(c.relatedTitle || c.cardTitle)}</a></li>`;
  }).join('\n');
  const articleLinks = (article.relatedArticles || []).map(slug => {
    const related = articles.find(a => a.slug === slug);
    return `                <li><a href="/en/learn/${slug}.html">${e(related.cardTitle || related.title)}</a></li>`;
  }).join('\n');
  return `<section class="guide-hero" aria-labelledby="article-title">
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <p class="breadcrumb"><a href="/en/tools/">Calculators</a> / <a href="/en/learn/">Learn</a> / ${e(article.tag)}</p>
    <h1 id="article-title">${h1}</h1>
    <div class="article-meta"><span>By <a href="${site.author.url}" rel="author">${e(site.author.name)}</a></span><span>Updated ${article.updated}</span><span>${article.readTime} min read</span><span>Related tool: ${e(article.tool.name)}</span></div>
</section>

<main class="guide-main">
    <div class="article-layout">
        <article class="article-body" id="article">
${html.trimEnd()}

            <div class="article-cta">
                <div><strong>${e(cta.title)}</strong><span>${e(cta.text)}</span></div>
                <a class="cta-btn" href="${e(cta.href)}">${e(cta.label)}</a>
            </div>
            <p class="article-note">${e(article.note || 'Educational estimate. Not investment advice.')}</p>
        </article>

        <aside class="article-aside" aria-label="Article contents and related calculators">
            <nav class="aside-card" aria-label="On this page"><h2 id="on-this-page">On this page</h2><ol>
${renderToc(toc)}
            </ol></nav>
            <div class="aside-card"><h2 id="related-calculators">Related calculators</h2><ul>
${calculatorLinks}
            </ul></div>
            <div class="aside-card"><h2 id="related-articles">Related articles</h2><ul>
${articleLinks}
            </ul></div>
        </aside>
    </div>
</main>`;
}
