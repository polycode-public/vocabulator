// A course of 104 lists for the tests: the published ones, and lists of level A2 that are made here.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const json = p => JSON.parse(readFileSync(new URL('../../' + p, import.meta.url), 'utf8'));
export const COUNT = 104; // and the six short lists
/** Writes a folder for `build.mjs --data`. Each made list has 20 words of level A2, because the build
    works out the level of a list from its words, and meanings that no other list has, such as "the table 41-3". */
export function manyLists() {
  const folder = mkdtempSync(join(tmpdir(), 'many-')), register = json('build/lists.json'), full = readdirSync(new URL('../../content/lists/', import.meta.url)).map(f => json(`content/lists/${f}`)).filter(l => l.kind === 'full'), steps = json('content/kinds.json').full.steps, words = Object.entries(json('levels/nl-NL.json').words).filter(([w, e]) => e.level === 'A2' && /^\p{L}+$/u.test(w)).map(([w]) => w);
  mkdirSync(join(folder, 'lists'));
  for (let n = register.length + 1; n <= COUNT + 6; n++) {
    const from = full[n % full.length], id = 'made' + [...String(n)].map(d => 'abcdefghij'[d]).join('');
    writeFileSync(join(folder, 'lists', `${id}.json`), JSON.stringify({ ...from, id, level: 'A2', title: { en: `Made list ${n}`, nl: `Lijst ${n}` }, words: from.words.slice(0, 20).map((w, i) => ({ ...w, concept: `made-${n}-${i}`, nl: words[((n - 35) * 20 + i) % words.length], en: `the table ${n}-${i}` })) }));
    register.push({ id, n, steps, draft: true });
  }
  writeFileSync(join(folder, 'lists.json'), JSON.stringify(register));
  return folder;
}
