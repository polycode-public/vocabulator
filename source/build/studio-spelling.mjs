import { readFileSync, writeFileSync } from 'node:fs'; import { items } from '../../studio/data.js';
const d = new Set(readFileSync(process.argv[2], 'utf8').split(/\r?\n/)); const bad = {};
for (const i of items) { const w = [...new Set(i.nl.flatMap(x => x.split(/[^\p{L}'-]+/u)).filter(Boolean))].filter(x => !d.has(x) && !d.has(x.toLowerCase()) && x !== 'Vries'); if (w.length) bad[i.id] = w; }
writeFileSync(new URL('../../studio/spelling.js', import.meta.url), '// Written by studio-spelling.mjs: words missing from the OpenTaal list.\nexport const spelling = ' + JSON.stringify(bad) + ';\n'); console.log(bad);
