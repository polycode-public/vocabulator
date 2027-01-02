// Word levels from the CEFRLex family. Run by hand: node pipeline/preview-levels.mjs <folder with the downloaded files>
// Output is adapted material under CC BY-NC-SA 4.0 and stays in its own file. Changes made: word classes added together, one level picked per word.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2], L = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const SRC = { nl: ['nl.tsv', l => 'U@' + l, 'NT2Lex 1.0', 'https://github.com/anaistack/NT2Lex'], en: ['EFLLex.tsv', l => 'level_freq@' + l.toLowerCase(), 'EFLLex', 'https://cental.uclouvain.be/cefrlex/efllex/'],
  es: ['ELELex.tsv', l => 'level_freq@' + l.toLowerCase(), 'ELELex', 'https://cental.uclouvain.be/cefrlex/elelex/'], fr: ['F_FleLex_CRF.csv', l => 'freq_' + l.toLowerCase(), 'FLELex (CRF)', 'https://cental.uclouvain.be/cefrlex/flelex/'] };
const ids = 'price buy bag expensive kilo tomato need now shop bread milk egg name work office computer meeting colleague customer reply confirm invoice delivery attach size shoes exchange broken receipt refund start wait late minute train sorry'.split(' ');
const lemma = { nl: 'prijs kopen tas duur kilo tomaat nodig nu winkel brood melk ei naam werken kantoor computer vergadering collega klant antwoord bevestigen factuur levering bijvoegen maat schoen ruilen kapot bon terugbetaling beginnen wachten laat minuut trein sorry',
  en: 'price buy bag expensive kilo tomato need now shop bread milk egg name work office computer meeting colleague customer reply confirm invoice delivery attach size shoe exchange broken receipt refund start wait late minute train sorry',
  es: 'precio comprar bolsa caro kilo tomate necesitar ahora tienda pan leche huevo nombre trabajar oficina ordenador reunión compañero cliente respuesta confirmar factura entrega adjuntar talla zapato cambiar roto recibo reembolso empezar esperar tarde minuto tren perdón',
  fr: 'prix acheter sac cher kilo tomate besoin maintenant magasin pain lait oeuf nom travailler bureau ordinateur réunion collègue client réponse confirmer facture livraison joindre taille chaussure échanger cassé reçu remboursement commencer attendre retard minute train désolé' };
const out = {};
for (const [g, [f, col, name, url]] of Object.entries(SRC)) { const rows = readFileSync(`${dir}/${f}`, 'utf8').split(/\r?\n/).filter(Boolean).map(r => r.split('\t').map(x => x.replace(/^"|"$/g, ''))), h = rows.shift(), k = L.map(l => h.indexOf(col(l))); if (k.includes(-1)) throw Error(g);
  const all = new Map(); for (const r of rows) { const w = r[0].toLowerCase().replace('œ', 'oe'), v = all.get(w) || [0, 0, 0, 0, 0]; k.forEach((c, i) => v[i] += +r[c] || 0); all.set(w, v); }
  const level = v => L.find((l, i) => v && v[i] >= 5) || null, count = {}; for (const v of all.values()) { const l = level(v); if (l) count[l] = (count[l] || 0) + 1; }
  out[g] = { name, url, count, words: Object.fromEntries(ids.map((id, i) => { const w = lemma[g].split(' ')[i], v = all.get(w); return [id, { lemma: w, perMillion: v ? v.map(x => +x.toFixed(1)) : null, level: level(v) }]; })) }; }
writeFileSync(new URL('../levels/preview.json', import.meta.url), JSON.stringify(out, null, 1));
for (const g in out) console.log(g, out[g].count, 'no level:', Object.entries(out[g].words).filter(([, v]) => !v.level).map(([k]) => k).join(' '));
