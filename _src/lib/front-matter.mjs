function scalar(raw) {
  const value = raw.trim();
  if (value.startsWith('"')) {
    try { return JSON.parse(value); } catch { throw new Error(`Invalid quoted string: ${value}`); }
  }
  if (value.startsWith("'")) {
    if (!value.endsWith("'")) throw new Error(`Unclosed quoted string: ${value}`);
    return value.slice(1, -1).replaceAll("''", "'");
  }
  if (value === 'true' || value === 'false') return value === 'true';
  if (value === 'null') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
  if (value.startsWith('[')) {
    if (!value.endsWith(']')) throw new Error(`Unclosed array: ${value}`);
    const items = []; let start = 1, quote = null;
    for (let i = 1; i < value.length - 1; i++) {
      const c = value[i];
      if (quote) {
        if (c === '\\' && quote === '"') i++;
        else if (c === quote) {
          if (quote === "'" && value[i + 1] === "'") i++;
          else quote = null;
        }
      } else if (c === '"' || c === "'") quote = c;
      else if (c === ',') { items.push(scalar(value.slice(start, i))); start = i + 1; }
    }
    if (quote) throw new Error(`Unclosed array string: ${value}`);
    const tail = value.slice(start, -1).trim();
    if (tail) items.push(scalar(tail));
    if (items.some(item => Array.isArray(item))) throw new Error('Nested arrays are unsupported');
    return items;
  }
  return value;
}

export function parseFrontMatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) throw new Error('Expected front matter between --- lines');
  const metadata = Object.create(null); let parent;
  for (const [index, line] of match[1].split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const field = line.match(/^( {2})?([A-Za-z][\w-]*):(?: (.*))?$/);
    if (!field) throw new Error(`Unsupported front matter at line ${index + 2}: ${line}`);
    const [, indent, key, value] = field;
    const target = indent ? metadata[parent] : metadata;
    if (!target || typeof target !== 'object' || Array.isArray(target)) throw new Error(`Unexpected nesting: ${line}`);
    if (Object.hasOwn(target, key)) throw new Error(`Duplicate front matter key: ${key}`);
    if (value === undefined || value === '') {
      if (indent) throw new Error(`Only one level of nesting is supported: ${line}`);
      target[key] = Object.create(null); parent = key;
    } else {
      target[key] = scalar(value);
      if (!indent) parent = undefined;
    }
  }
  return { metadata, body: source.slice(match[0].length) };
}
