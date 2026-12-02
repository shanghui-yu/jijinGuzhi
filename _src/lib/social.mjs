import { readFileSync } from 'node:fs';
import { marker, replaceRegion } from './regions.mjs';
import { decodeHtml, escapeHtml } from '../templates/shared.mjs';

const defaultImage = {
  url: '/assets/og-default.png', width: 1200, height: 630,
  alt: 'Holdings Vista — Free finance calculators with the math shown'
};

export function addSocialHead(html, site, { article, image = article?.image } = {}) {
  const head = html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0];
  const title = head?.match(/<title>([\s\S]*?)<\/title>/)?.[1];
  const description = head?.match(/<meta name="description" content="([^"]*)">/)?.[1];
  const canonical = head?.match(/<link rel="canonical" href="([^"]*)">/)?.[1];
  if (!title || !description || !canonical) throw new Error('Social metadata requires a title, meta description, and canonical');
  const suffix = ` - ${site.name}`;
  const plainTitle = decodeHtml(title);
  const socialTitle = plainTitle.endsWith(suffix) ? plainTitle.slice(0, -suffix.length) : plainTitle;
  const chosenImage = typeof image === 'string' ? { url: image } : image || defaultImage;
  const imageUrl = new URL(chosenImage.url, site.url);
  let { width, height } = chosenImage;
  // String overrides can use a local PNG; other formats provide explicit dimensions.
  if (!width || !height) {
    const png = readFileSync(new URL(`../../${imageUrl.pathname.slice(1)}`, import.meta.url));
    if (!png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw new Error('Social images other than PNG require width and height');
    width = png.readUInt32BE(16); height = png.readUInt32BE(20);
  }
  const og = (name, value) => `<meta property="${name}" content="${escapeHtml(value)}">`;
  const twitter = (name, value) => `<meta name="twitter:${name}" content="${escapeHtml(value)}">`;
  const tags = [
    og('og:type', article ? 'article' : 'website'),
    og('og:title', socialTitle), og('og:description', decodeHtml(description)), og('og:url', decodeHtml(canonical)),
    og('og:site_name', site.name), og('og:locale', 'en_US')
  ];
  if (article) tags.push(
    og('article:published_time', new Date(article.date).toISOString()),
    og('article:modified_time', new Date(article.updated).toISOString()),
    og('article:author', site.author.name)
  );
  tags.push(
    og('og:image', imageUrl.href), og('og:image:width', width), og('og:image:height', height),
    og('og:image:alt', chosenImage.alt || socialTitle),
    twitter('card', 'summary_large_image'), twitter('title', socialTitle),
    twitter('description', decodeHtml(description)), twitter('image', imageUrl.href)
  );
  if (site.pinterestDomainVerify) tags.push(`<meta name="p:domain_verify" content="${escapeHtml(site.pinterestDomainVerify)}">`);
  const content = tags.join('\n');
  const updated = head.includes('<!--build:social-->')
    ? replaceRegion(head, 'social', content)
    : head.replace('</head>', () => marker('social', content) + '</head>');
  return html.replace(head, () => updated);
}
