// Writes dist/: everything that the address serves, and nothing else. Run the build first.
// For the tests alone: node build/site.mjs --drafts --out <folder> writes a site with the drafts of lists.json in it, and --data <folder> adds the lists of a data folder,
// as build.mjs does. Without a folder for the site it stops, so dist/ never holds a draft or a list of a test.
import { createHash } from 'node:crypto'; import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { parseArgs } from 'node:util'; import { page } from './page.mjs'; import { readManifest, siteName } from '../large/files.mjs'; import { PAGES, fileOf, inLanguage } from '../privacy/languages.mjs'; import { assistantPage } from '../mcp/install/page.mjs';
import { fileOf as quirkFile, indexed, quirkPage, robots, SCRIPT, siteMap } from './quirks.mjs'; import { posts } from './posts.mjs'; import { lists } from './content.mjs'; import { ADDRESS, PREVIEW } from '../infra/lib/settings.mjs';
const { values: arg } = parseArgs({ options: { out: { type: 'string' }, drafts: { type: 'boolean' }, data: { type: 'string' } } });
if (arg.drafts && !arg.out) throw Error('--drafts needs --out <folder>: a draft never goes into dist/');
if (arg.data && !arg.out) throw Error('--data needs --out <folder>: a list of a test never goes into dist/');
const here = p => new URL('../' + p, import.meta.url), dist = arg.out ? pathToFileURL(resolve(arg.out) + '/') : here('dist/'), to = p => new URL(p, dist);
if (arg.out && here('').href.startsWith(dist.href)) throw Error('--out must be a folder of its own, because its files go first');
if (arg.out && existsSync(dist) && readdirSync(dist).length && !existsSync(to('sw.js'))) throw Error(`${arg.out} holds something else than a site`);
rmSync(dist, { recursive: true, force: true }); mkdirSync(dist, { recursive: true });
const LEAVE = new Set(['preview']); // the grouped packs are for a review copy only
for (const f of readdirSync(here('app'))) if (!LEAVE.has(f) && !f.startsWith('.')) cpSync(here('app/' + f), to(f), { recursive: true });
if (arg.drafts || arg.data) { execFileSync(process.execPath, [fileURLToPath(here('build/build.mjs')), ...(arg.drafts ? ['--drafts'] : []), ...(arg.data ? ['--data', arg.data] : []), '--out', fileURLToPath(dist)]); rmSync(to('preview'), { recursive: true }); }
// The operator's own page. The service worker leaves it out, so it is never one of the files that a learner's device stores.
const OWN = new Set(readdirSync(here('stats')));
for (const f of OWN) cpSync(here('stats/' + f), to(f));
writeFileSync(to('LICENSES.html'), page(readFileSync(here('../LICENSES.md'), 'utf8')));
const text = p => readFileSync(here(p), 'utf8');
for (const l of Object.keys(PAGES)) { writeFileSync(to(fileOf('privacy', l)), inLanguage(text('privacy/privacy.html'), 'privacy', l, l === 'en' ? undefined : text(`privacy/privacy.${l}.html`))); writeFileSync(to(fileOf('assistant', l)), assistantPage(l)); writeFileSync(to(fileOf('accessibility', l)), inLanguage(page(text(l === 'en' ? 'accessibility/statement.md' : `accessibility/statement.${l}.md`)), 'accessibility', l)); }
// The quirks, a page for each. Their words have the meanings of the definitions file.
const json = f => JSON.parse(readFileSync(here(f), 'utf8')), defs = { ...json('content/definitions/own.json').words, ...json('content/definitions/nl-NL.json').words }, meaning = w => { const e = defs[w].entries; return (e.find(x => !x.formOf) ?? e[0]).gloss[0]; };
mkdirSync(to('quirks/')); cpSync(here('quirks/quirk.js'), to(SCRIPT));
for (const p of posts) writeFileSync(to(quirkFile(p)), quirkPage(p, { posts, lists, words: meaning, address: ADDRESS }));
writeFileSync(to('sitemap.xml'), siteMap(posts, ADDRESS)); const open = robots(PREVIEW, ADDRESS); if (open) writeFileSync(to('robots.txt'), open);
// PREVIEW decides for the headers, the pages and robots.txt together.
for (const f of readdirSync(dist, { recursive: true }).filter(f => f.endsWith('.html'))) writeFileSync(to(f), indexed(f, readFileSync(to(f), 'utf8'), PREVIEW));
// The speech model stays out of the release: the learner asks for it. The app gets the worker that runs it, and the list of its files, which a data folder can change for a test.
mkdirSync(to('speech')); for (const f of ['download.js', 'speech-worker.js']) cpSync(here('large/' + f), to('speech/' + f));
const more = arg.data && existsSync(pathToFileURL(resolve(arg.data, 'large.json'))) ? JSON.parse(readFileSync(resolve(arg.data, 'large.json'), 'utf8')) : [], spoken = list => list.filter(e => e.name.startsWith('speech/')), model = spoken(more).length ? spoken(more) : spoken(await readManifest());
for (const e of spoken(more)) { mkdirSync(new URL('.', to(siteName(e))), { recursive: true }); cpSync(resolve(arg.data, 'large', e.name), to(siteName(e))); }
writeFileSync(to('speech/files.json'), JSON.stringify(model.map(({ name, size, sha256, gzip }) => ({ name, path: siteName({ name, sha256, gzip }), size, sha256, gzip }))));
// The service worker stores the app by this list. The lesson files are not in it: the page stores those that the learner opens.
const names = readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`.slice(fileURLToPath(dist).length).replace(/^\/+/, '')), hash = b => createHash('sha256').update(b).digest('hex');
const files = Object.fromEntries(names.filter(f => !f.startsWith('packs/') && !f.startsWith('large/') && !['sw.js', 'robots.txt', 'sitemap.xml'].includes(f) && !OWN.has(f) && !f.endsWith('-OFL.txt')).sort().map(f => [f, hash(readFileSync(to(f)))]));
const sw = readFileSync(here('app/sw.js'), 'utf8'), empty = "const VERSION = 'none', FILES = {};"; if (sw.split(empty).length !== 2) throw Error('app/sw.js has no place for the list of files');
writeFileSync(to('sw.js'), sw.replace(empty, `const VERSION = '${hash(JSON.stringify(files)).slice(0, 16)}', FILES = ${JSON.stringify(files, null, 1)};`));
console.log(readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length, `files in ${arg.out ?? 'dist'}`);
