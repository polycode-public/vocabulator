// Prints the studio's sample words that are missing from the OpenTaal list. Usage: node build/studio-spelling.mjs wordlist.txt
import { readFileSync } from 'node:fs'; import { items } from '../../studio/data.js';
const d = new Set(readFileSync(process.argv[2], 'utf8').split(/\r?\n/)); const bad = {};
for (const i of items) { const w = [...new Set(i.nl.flatMap(x => x.split(/[^\p{L}'-]+/u)).filter(Boolean))].filter(x => !d.has(x) && !d.has(x.toLowerCase()) && x !== 'Vries'); if (w.length) bad[i.id] = w; }
console.log(bad);
