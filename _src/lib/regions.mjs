export const marker = (name, content) => `<!--build:${name}-->\n${content}\n<!--/build:${name}-->\n`;
export const stripMarkers = html => html.replace(/<!--build:[a-z-]+-->\n/g, '').replace(/\n<!--\/build:[a-z-]+-->\n/g, '');

export function replaceRegion(html, name, content) {
  const pattern = new RegExp(`<!--build:${name}-->\\n[\\s\\S]*?\\n<!--/build:${name}-->\\n`, 'g');
  const matches = [...html.matchAll(pattern)];
  if (matches.length !== 1) throw new Error(`Expected exactly one build:${name} region; found ${matches.length}`);
  return html.replace(pattern, () => marker(name, content));
}

export function insertRegion(html, name, content) {
  if (html.includes(`<!--build:${name}-->`)) return html;
  if (!content || !html.includes(content)) throw new Error(`Cannot locate ${name} for migration`);
  // Consume no existing whitespace: stripping the two new comment lines restores the original bytes.
  return html.replace(content, () => marker(name, content));
}
