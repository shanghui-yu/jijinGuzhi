// One-time migration acceptance against recorded original hashes; later content edits may differ.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { sourceRoot, projectRoot, buildInMemory } from './build.mjs';
import { stripMarkers } from './lib/regions.mjs';

const baseline = JSON.parse(await readFile(`${sourceRoot}/data/migration-baseline.json`, 'utf8'));
const { outputs } = await buildInMemory({ warn: () => {} });
let failures = 0;
for (const [file, originalHash] of Object.entries(baseline.pages)) {
  const disk = await readFile(`${projectRoot}/${file}`, 'utf8');
  const identical = createHash('sha256').update(stripMarkers(disk)).digest('hex') === originalHash;
  const generated = outputs.get(file) === disk;
  console.log(`${identical && generated ? 'IDENTICAL' : 'DIFF'} ${file} (marker-stripped original: ${identical}; generated equals disk: ${generated})`);
  if (!identical || !generated) failures++;
}
const entries = [...outputs.get('sitemap.xml').matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => Object.fromEntries([...m[1].matchAll(/<(loc|lastmod|changefreq|priority)>(.*?)<\/\1>/g)].map(x => [x[1], x[2]])));
const tuples = list => list.map(e => JSON.stringify(['loc', 'lastmod', 'changefreq', 'priority'].map(k => e[k] ?? null))).sort();
const sitemapIdentical = JSON.stringify(tuples(entries)) === JSON.stringify(tuples(baseline.sitemap));
const sitemapOnDisk = outputs.get('sitemap.xml') === await readFile(`${projectRoot}/sitemap.xml`, 'utf8');
console.log(`Sitemap: ${entries.length} tuples; identical set: ${sitemapIdentical}; generated equals disk: ${sitemapOnDisk}`);
if (!sitemapIdentical || !sitemapOnDisk) failures++;
console.log(`Migration verification: ${Object.keys(baseline.pages).length} English pages, ${failures} failures.`);
process.exitCode = failures ? 1 : 0;
