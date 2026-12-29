// Every Dutch word in the content must be in the OpenTaal list. Usage: node build/spell.mjs wordlist.txt
import { readFileSync } from 'node:fs'; import { lists } from './source.mjs'; import { expand } from '../../prototype/core.js';
const dict = new Set(readFileSync(process.argv[2], 'utf8').split(/\r?\n/)), names = new Set('Ana Marc Martín Paul Roy Lucía'.split(' '));
const texts = lists.flatMap(l => [l.title.nl, ...l.words.map(w => w.t.nl), ...l.sents.flatMap(s => s.t.nl.flatMap(expand)), l.read.t.nl, l.read.q.nl, ...l.read.o.nl]);
const words = new Set(texts.flatMap(t => t.split(/[^\p{L}'-]+/u)).filter(Boolean)), bad = [...words].filter(w => !names.has(w) && !dict.has(w) && !dict.has(w.toLowerCase()));
console.log(words.size, 'distinct Dutch words checked; not in OpenTaal:', bad.length ? bad.join(', ') : 'none'); process.exitCode = bad.length ? 1 : 0;
