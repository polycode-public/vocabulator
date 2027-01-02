// Writes dist/: everything that the address serves, and nothing else.
import { createHash } from 'node:crypto'; import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { page } from './page.mjs';
const here = p => new URL('../' + p, import.meta.url);
rmSync(here('dist'), { recursive: true, force: true }); mkdirSync(here('dist'));
const LEAVE = new Set(['preview']); // the grouped packs are for a review copy only
for (const f of readdirSync(here('app'))) if (!LEAVE.has(f) && !f.startsWith('.')) cpSync(here('app/' + f), here('dist/' + f), { recursive: true });
// The operator's own page. The service worker leaves it out, so it is never one of the files that a learner's device stores.
const OWN = new Set(readdirSync(here('stats')));
for (const f of OWN) cpSync(here('stats/' + f), here('dist/' + f));
cpSync(here('privacy/privacy.html'), here('dist/privacy.html'));
writeFileSync(here('dist/LICENSES.html'), page(readFileSync(here('../LICENSES.md'), 'utf8')));
// The service worker stores the app by this list. The lesson files are not in it: the page stores those that the learner opens.
const names = readdirSync(here('dist'), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`.slice(here('dist/').pathname.length).replace(/^\/+/, '')), hash = b => createHash('sha256').update(b).digest('hex');
const files = Object.fromEntries(names.filter(f => !f.startsWith('packs/') && f !== 'sw.js' && !OWN.has(f) && !f.endsWith('-OFL.txt')).sort().map(f => [f, hash(readFileSync(here('dist/' + f)))]));
const sw = readFileSync(here('app/sw.js'), 'utf8'), empty = "const VERSION = 'none', FILES = {};"; if (sw.split(empty).length !== 2) throw Error('app/sw.js has no place for the list of files');
writeFileSync(here('dist/sw.js'), sw.replace(empty, `const VERSION = '${hash(JSON.stringify(files)).slice(0, 16)}', FILES = ${JSON.stringify(files, null, 1)};`));
console.log(readdirSync(here('dist'), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length, 'files in dist');
