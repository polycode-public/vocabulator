// Makes what a release holds, in mcp/out/: the npm package, the bundle for Claude Desktop, and the SHA-256 of the bundle.
// Run "npm run build" in source/ and "npm ci" in this folder before it. Usage: node mcp/pack.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fill } from './texts.mjs';
import { zip } from './zip.mjs';

const here = p => new URL(p, import.meta.url), read = p => readFileSync(here(p)), json = p => JSON.parse(read(p));
/** What the server reads of the catalogue. It never reads the schemes. */
const UNREAD = new Set(['schemes']);
/** What a package of node_modules does not need to run. Its licence stays. */
const SPARE = /\.(d\.[cm]?ts|map|[cm]?ts|flow)$|\.(md|markdown)$/i, LICENCE = /(^|\/)(licen[cs]e|copying|notice)[^/]*$/i;

export const filesIn = folder => readdirSync(here(folder), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => relative(fileURLToPath(here(folder)), join(f.parentPath, f.name)).split(sep).join('/')).sort();
/** The files of the npm package, as [name, bytes]. */
export function packageFiles() {
  const catalogue = json('data/catalogue.json'), text = p => fill(read(p).toString(), catalogue);
  const data = filesIn('data/').filter(f => !catalogue.encoding.some(e => UNREAD.has(e.name) && e.contentUrl === f));
  return [['package.json', text('package.json')], ['README.md', text('README.md')],
    ...['server.mjs', 'store.mjs', 'texts.mjs', 'core.js', 'fsrs.js', 'guide.md', 'LICENSES.md'].map(f => [f, read(f)]),
    ...['LICENSE', 'LICENSE-CONTENT'].map(f => [f, read(`../../${f}`)]), ...data.map(f => [`data/${f}`, read(`data/${f}`)])].map(([f, b]) => [f, Buffer.from(b)]);
}
/** The files of the bundle: the package, its manifest and the packages that it needs, so that it runs with no connection. */
export function bundleFiles() {
  const needed = filesIn('node_modules/').filter(f => !/(^|\/)\.(bin|package-lock\.json)/.test(f) && (LICENCE.test(f) || !SPARE.test(f)));
  return [...packageFiles(), ['manifest.json', Buffer.from(fill(read('manifest.json').toString(), json('data/catalogue.json')))], ...needed.map(f => [`node_modules/${f}`, read(`node_modules/${f}`)])];
}

if (import.meta.main) {
  const { name, version } = json('package.json');
  rmSync(here('out/'), { recursive: true, force: true }); mkdirSync(here('out/package/'), { recursive: true });
  for (const [f, bytes] of packageFiles()) { mkdirSync(new URL('./', here(`out/package/${f}`)), { recursive: true }); writeFileSync(here(`out/package/${f}`), bytes); }
  execFileSync('npm', ['pack', '--ignore-scripts', '--silent', '--pack-destination', fileURLToPath(here('out/'))], { cwd: fileURLToPath(here('out/package/')) });
  const bundle = zip(bundleFiles()), sum = createHash('sha256').update(bundle).digest('hex');
  writeFileSync(here('out/vocabulator.mcpb'), bundle); writeFileSync(here('out/vocabulator.mcpb.sha256'), `${sum}  vocabulator.mcpb\n`);
  for (const f of [`${name}-${version}.tgz`, 'vocabulator.mcpb']) console.log(f, `${(readFileSync(here(`out/${f}`)).length / 1e6).toFixed(2)} MB`);
}
