/* Fetches the open sources and makes the files that the repository holds, each in the folder of its licence. No test and no build needs this.
   Usage: node pipeline/fetch.mjs            fetch what is missing, check every hash, and make the files
          node pipeline/fetch.mjs pin        first pin the newest revision of each Wiktionary page that the course needs and that has no pin
          node pipeline/fetch.mjs pick       first choose the Tatoeba sentences anew */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { SOURCES, api, down, file, hash, here, pages, readPins, writePins } from './download.mjs'; import { doubts, readNT2Lex, LEVELS } from './levels.mjs'; import { contentWords, headsOf, headword } from '../build/words.mjs'; import { lists } from '../build/content.mjs'; import { posts } from '../build/posts.mjs'; import { plans } from '../build/allotment.mjs'; import { dutchOf, read } from './wiktionary.mjs'; import * as tatoeba from './tatoeba.mjs';
const job = process.argv[2], put = (p, text) => { writeFileSync(here(p), text); console.log('made', p.replace(/^\.\.\//, '')); }, sorted = ws => [...ws].sort((a, b) => a < b ? -1 : 1), cap = w => w[0].toUpperCase() + w.slice(1), NCSA = 'https://creativecommons.org/licenses/by-nc-sa/4.0/', BYSA = 'https://creativecommons.org/licenses/by-sa/4.0/';
const json = (head, key, rows) => `{\n${Object.entries(head).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('')} ${JSON.stringify(key)}: {\n${rows.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n }\n}\n`;
if (job && !['pin', 'pick'].includes(job)) { console.error('Usage: node pipeline/fetch.mjs [pin|pick]'); process.exit(1); }

/* levels */
const words = readNT2Lex((await file('nt2lex')).toString('utf8')), count = Object.fromEntries([...LEVELS, null].map(l => [l ?? 'none', [...words.values()].filter(e => e.level === l).length])), names = sorted(words.keys()), round = u => +u.toFixed(1), tsv = (head, rows) => head.map(h => `# ${h}\n`).join('') + rows.map(r => r.join('\t') + '\n').join('');
const from = `Adapted from NT2Lex 1.0 (Tack, François, Desmet and Fairon, 2018), https://aclanthology.org/W18-0514`;
const lived = JSON.parse(readFileSync(here('../levels/preview.json'), 'utf8')).nl.words; // the six first lists name some lemmas by hand, such as “nodig” for “nodig hebben”
mkdirSync(here('../levels/'), { recursive: true });
put('../levels/nl-NL.json', json({ source: 'NT2Lex 1.0', address: SOURCES.nt2lex.url, license: NCSA, changes: 'Word classes added together. A word takes the lowest level with at least 5 uses per million.', count }, 'words', names.filter(w => words.get(w).level).map(w => [w, { level: words.get(w).level, perMillion: words.get(w).use.map(round), classes: words.get(w).classes }])));
put('../levels/nl-NL-none.tsv', tsv([`${from}. CC BY-NC-SA 4.0, for non-commercial use only.`, 'Words with no level: under 5 uses per million at each level.', 'word\tword classes\thighest use per million\tthe level of that use'], names.filter(w => !words.get(w).level).map(w => { const u = words.get(w).use, top = Math.max(...u); return [w, words.get(w).classes.join(', '), round(top), LEVELS[u.indexOf(top)]]; })));
put('../levels/nl-NL-doubt.tsv', tsv([`${from}. CC BY-NC-SA 4.0, for non-commercial use only.`, 'Words at A1 that may be no lesson word, with the reason. None is written off: a person or a judge decides.', 'word\tword classes\treason'], doubts(words)));
put('../levels/nl-NL-judge.tsv', tsv([`${from}. CC BY-NC-SA 4.0, for non-commercial use only.`, 'Words of the lists with no level. The judges place them, and nothing here guesses.', 'word\tlist\treason'], headsOf(lists).filter(h => !words.get(h.word)?.level && !lived[h.concept]?.level).map(h => { const e = words.get(h.word); return [h.word, h.list, e ? `NT2Lex has under 5 uses per million at each level: ${e.use.map(round).join(', ')}` : 'NT2Lex does not have it']; })));

/* spelling */
mkdirSync(here('opentaal/'), { recursive: true }); const list = await file('opentaal'), gz = gzipSync(list, { level: 9 }); gz[9] = 255; put('opentaal/wordlist.txt.gz', gz); put('opentaal/LICENSE.txt', await file('opentaal-licence')); // byte 9 names the computer's system, so it is set to "unknown"

/* definitions */
const wanted = sorted(new Set([...names.filter(w => words.get(w).level === 'A1'), ...plans().flatMap(p => p.plan.words.map(w => headword(w.nl).replaceAll('’', "'"))), ...contentWords(lists, posts)]));
// The pins are written after each answer, so a run that stops goes on from there. The page with a capital is asked only for a word that has none with a small letter.
if (job === 'pin') {
  const pins = readPins(), had = t => pins.some(p => p.title === t), lower = new Set(pins.map(p => p.title.toLowerCase())), open = wanted.filter(w => !lower.has(w));
  for (const [name, ask] of [['words', open], ['words with a capital', open.map(cap)]]) {
    const left = [...new Set(ask)].filter(t => !had(t) && !(name !== 'words' && had(t[0].toLowerCase() + t.slice(1))));
    for (let i = 0; i < left.length; i += 50) { for (const g of await api({ titles: left.slice(i, i + 50).join('|') })) if (dutchOf(g.text) !== null) { pins.push({ title: g.title, rev: g.rev, sha256: hash(g.text) }); writeFileSync(down(`wiktionary/${g.rev}.txt`), g.text); } writePins(pins); console.log('asked', Math.min(i + 50, left.length), 'of', left.length, name); }
  }
}
// A plural that OpenTaal does not have is left out.
const spelled = new Set(list.toString('utf8').split('\n')), known = p => spelled.has(p.replaceAll('’', "'")), at = await pages(readPins()), made = [], none = [], unknown = new Set();
for (const w of wanted) { let found = null; for (const t of [w, cap(w)]) { const p = at.get(t); if (!p) continue; const r = read(p.text, t); r.unknown.forEach(u => unknown.add(u)); if (r.entries.length && !found) found = { title: t, rev: p.rev, entries: r.entries.map(({ plural, ...e }) => plural && known(plural) ? { ...e, plural } : e) }; } if (found) made.push([w, found]); else none.push(w); }
mkdirSync(here('../content/definitions/'), { recursive: true });
put('../content/definitions/nl-NL.json', json({ source: 'Wiktionary contributors, https://en.wiktionary.org', license: BYSA, changes: 'Shortened: up to three meanings a word. Old and rare meanings are left out, and the names of forms are in plain words.', address: 'https://en.wiktionary.org/w/index.php?oldid=<revision>', missing: none }, 'words', made.map(([w, f]) => [w, { ...(f.title !== w ? { page: f.title } : {}), revision: f.rev, entries: f.entries }])));
if (unknown.size) console.log('meanings left out, because of a template that the reader does not know:\n ' + [...unknown].join('\n '));

/* sentences */
mkdirSync(here('tatoeba/'), { recursive: true }); if (job === 'pick') console.log('picked', await tatoeba.pick(new Set(wanted)), 'sentence pairs'); const t = await tatoeba.check(); console.log(t.pairs, 'sentence pairs of Tatoeba,', t.changed, 'changed there since we pinned them');
console.log(names.length, 'words of NT2Lex:', JSON.stringify(count), '|', made.length, 'definitions,', none.length, 'words with none');
