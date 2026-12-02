import { Marked, Renderer } from 'marked';
import { escapeHtml, decodeHtml } from '../templates/shared.mjs';

const plainText = html => decodeHtml(html.replace(/<[^>]*>/g, ''));
export function renderMarkdown(body) {
  const tocLabels = new Map();
  const used = new Set(['article', 'article-title', 'on-this-page', 'related-calculators', 'related-articles']);
  const original = new Renderer();
  const md = new Marked({
    renderer: {
      heading(token) {
        if (token.depth !== 2) return original.heading.call(this, token);
        const metadata = token.text.match(/\s+\{(?:#([A-Za-z0-9_-][\w:.-]*))?(?:\s*toc="([^"]+)")?\}\s*$/);
        const text = metadata ? token.text.slice(0, metadata.index) : token.text;
        const inline = md.parseInline(text);
        const base = plainText(inline).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
        let id = metadata?.[1] || base;
        if (metadata?.[1] && used.has(id)) throw new Error(`Duplicate or reserved heading id: ${id}`);
        for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
        used.add(id); tocLabels.set(id, metadata?.[2] || plainText(inline));
        return `<h2 id="${id}">${inline}</h2>\n`;
      },
      table(token) { return `<div class="table-scroll-x">${original.table.call(this, token)}</div>\n`; }
    },
    extensions: [{
      name: 'container', level: 'block',
      start(src) { return src.match(/^:::(?:callout|formula)[ \t]*$/m)?.index; },
      tokenizer(src) {
        if (!/^:::(?:callout|formula)[ \t]*\n/.test(src)) return;
        const match = src.match(/^:::(callout|formula)[ \t]*\n([\s\S]*?)^:::[ \t]*(?:\n|$)/m);
        if (!match) throw new Error('Unclosed :::callout or :::formula container');
        return { type: 'container', raw: match[0], kind: match[1], tokens: this.lexer.blockTokens(match[2]) };
      },
      renderer(token) { return `<div class="${token.kind}">\n${this.parser.parse(token.tokens)}</div>\n`; },
      childTokens: ['tokens']
    }]
  });
  let html = md.parse(body);
  // Include raw HTML h2s in the TOC too, using the same automatic id rules.
  html = html.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g, (whole, attributes = '', text) => {
    if (/\bid=["']/.test(attributes)) return whole;
    const base = plainText(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
    let id = base; for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
    used.add(id); return `<h2 id="${id}"${attributes}>${text}</h2>`;
  });
  html = html.replace(/<p(\s[^>]*)?>/, (whole, attributes = '') => {
    if (/\bclass=["']/.test(attributes)) return whole.replace(/class=(["'])(.*?)\1/, (_, quote, classes) => `class=${quote}article-lead ${classes}${quote}`);
    return `<p class="article-lead"${attributes}>`;
  });
  const seen = new Set();
  const toc = [...html.matchAll(/<h2\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/h2>/g)].map(m => {
    if (seen.has(m[1]) || ['article', 'article-title', 'on-this-page', 'related-calculators', 'related-articles'].includes(m[1])) throw new Error(`Duplicate or reserved heading id: ${m[1]}`);
    seen.add(m[1]); return { id: m[1], label: tocLabels.get(m[1]) || plainText(m[2]) };
  });
  return { html, toc };
}

export const renderToc = toc => toc.map(item => `                <li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.label)}</a></li>`).join('\n');
