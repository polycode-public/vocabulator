// Writes dist/: everything that the address serves, and nothing else.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { page } from './page.mjs';
const here = p => new URL('../' + p, import.meta.url);
rmSync(here('dist'), { recursive: true, force: true }); mkdirSync(here('dist'));
const LEAVE = new Set(['preview']); // the grouped packs are for a review copy only
for (const f of readdirSync(here('app'))) if (!LEAVE.has(f) && !f.startsWith('.')) cpSync(here('app/' + f), here('dist/' + f), { recursive: true });
writeFileSync(here('dist/LICENSES.html'), page(readFileSync(here('../LICENSES.md'), 'utf8')));
console.log(readdirSync(here('dist'), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length, 'files in dist');
