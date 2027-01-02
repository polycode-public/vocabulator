// Writes dist/: everything that the address serves, and nothing else. Run the build first.
// For the tests alone: node build/site.mjs --drafts --out <folder> writes a site with the drafts of lists.json in it. Without a folder it stops, so dist/ never holds a draft.
import { createHash } from 'node:crypto'; import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { parseArgs } from 'node:util'; import { page } from './page.mjs';
const { values: arg } = parseArgs({ options: { out: { type: 'string' }, drafts: { type: 'boolean' } } });
if (arg.drafts && !arg.out) throw Error('--drafts needs --out <folder>: a draft never goes into dist/');
const here = p => new URL('../' + p, import.meta.url), dist = arg.out ? pathToFileURL(resolve(arg.out) + '/') : here('dist/'), to = p => new URL(p, dist);
if (arg.out && here('').href.startsWith(dist.href)) throw Error('--out must be a folder of its own, because its files go first');
if (arg.out && existsSync(dist) && readdirSync(dist).length && !existsSync(to('sw.js'))) throw Error(`${arg.out} holds something else than a site`);
rmSync(dist, { recursive: true, force: true }); mkdirSync(dist, { recursive: true });
const LEAVE = new Set(['preview']); // the grouped packs are for a review copy only
for (const f of readdirSync(here('app'))) if (!LEAVE.has(f) && !f.startsWith('.')) cpSync(here('app/' + f), to(f), { recursive: true });
if (arg.drafts) { execFileSync(process.execPath, [fileURLToPath(here('build/build.mjs')), '--drafts', '--out', fileURLToPath(dist)]); rmSync(to('preview'), { recursive: true }); }
// The operator's own page. The service worker leaves it out, so it is never one of the files that a learner's device stores.
const OWN = new Set(readdirSync(here('stats')));
for (const f of OWN) cpSync(here('stats/' + f), to(f));
cpSync(here('privacy/privacy.html'), to('privacy.html'));
writeFileSync(to('LICENSES.html'), page(readFileSync(here('../LICENSES.md'), 'utf8')));
writeFileSync(to('accessibility.html'), page(readFileSync(here('accessibility/statement.md'), 'utf8')));
// The service worker stores the app by this list. The lesson files are not in it: the page stores those that the learner opens.
const names = readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`.slice(fileURLToPath(dist).length).replace(/^\/+/, '')), hash = b => createHash('sha256').update(b).digest('hex');
const files = Object.fromEntries(names.filter(f => !f.startsWith('packs/') && f !== 'sw.js' && !OWN.has(f) && !f.endsWith('-OFL.txt')).sort().map(f => [f, hash(readFileSync(to(f)))]));
const sw = readFileSync(here('app/sw.js'), 'utf8'), empty = "const VERSION = 'none', FILES = {};"; if (sw.split(empty).length !== 2) throw Error('app/sw.js has no place for the list of files');
writeFileSync(to('sw.js'), sw.replace(empty, `const VERSION = '${hash(JSON.stringify(files)).slice(0, 16)}', FILES = ${JSON.stringify(files, null, 1)};`));
console.log(readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length, `files in ${arg.out ?? 'dist'}`);
