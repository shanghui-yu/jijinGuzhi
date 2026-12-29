// Called only by deploy.sh --yes after rsync. Uses the exact same exclusion rules.
import { readdir, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const excludedDirectories = new Set(['.git', '_src', 'tests', 'output', 'scripts', 'diagnostics', 'deployment', 'extension', 'mcp', '.playwright-cli', '.claude']);
export const excludeFile = name => name === '.DS_Store' || name === '.gitignore' || name === '.env' || name.startsWith('.env.') || name === 'GEMINI.md' || name === 'README.md' || name.startsWith('._') || /^.*\.backup.*\.html$/.test(name);
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";

export async function siteManifest(root) {
  const files = [];
  async function visit(relative = '') {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      if (excludeFile(entry.name)) continue;
      const file = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) { if (!excludedDirectories.has(entry.name)) await visit(file); }
      else if (!excludeFile(entry.name)) {
        // rsync -l preserves symlinks; sha256sum and readFile both follow file symlinks.
        if (entry.isSymbolicLink() && (await stat(path.join(root, file))).isDirectory()) continue;
        files.push(file);
      }
    }
  }
  await visit();
  return Promise.all(files.sort().map(async file => ({ file, sha256: createHash('sha256').update(await readFile(path.join(root, file))).digest('hex') })));
}

export async function verifyRemote(server, remoteRoot, root) {
  const manifest = await siteManifest(root);
  let checked = 0;
  for (let offset = 0; offset < manifest.length; offset += 100) {
    const batch = manifest.slice(offset, offset + 100);
    const command = `cd ${quote(remoteRoot)} && sha256sum -- ${batch.map(item => quote(item.file)).join(' ')}`;
    const lines = execFileSync('ssh', ['-n', '-o', 'BatchMode=yes', server, command], { encoding: 'utf8', maxBuffer: 1024 * 1024 }).trimEnd().split('\n');
    if (lines.length !== batch.length) throw new Error('Remote checksum output has the wrong number of files');
    for (const [i, item] of batch.entries()) {
      const hash = lines[i].match(/^\\?([a-f0-9]{64})\s/)?.[1];
      if (hash !== item.sha256) throw new Error(`SHA-256 mismatch: ${item.file}`);
      checked++;
    }
  }
  console.log(`SHA-256: ${checked} uploaded site files checked; all identical.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4) throw new Error('Expected server and remote root arguments');
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    await verifyRemote(process.argv[2], process.argv[3], root);
  } catch (error) { console.error(`Deployment checksum verification failed: ${error.message}`); process.exitCode = 1; }
}
