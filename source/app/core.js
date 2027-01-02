// Marking, progress log and sharing rules. No DOM, no network: the same file runs in the browser and in Node tests.
import { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS, FSRS6_MODEL_BOUNDS, Rating } from './fsrs.js';

/* ---------- accepted-answer patterns ----------
   [a|b]  one of these, the first is the one shown to the learner ([please|] makes it optional but shown)
   {a}    optional, left out of the shown answer                                             */
const GROUP = /\[([^\][{}]*)\]|\{([^\][{}]*)\}/, tight = s => s.replace(/\s+/g, ' ').trim(), expanded = new Map();
function forms(p) {
  const parts = p.split(new RegExp(GROUP, 'g')); if (parts.length === 1) return [tight(p)]; // [text, one of these, may, text, …]
  if (parts.some((x, i) => i % 3 === 0 && /[\][{}]/.test(x))) { const m = p.match(GROUP); return (m[1] !== undefined ? m[1].split('|') : ['', ...m[2].split('|')]).flatMap(o => forms(p.slice(0, m.index) + o + p.slice(m.index + m[0].length))); } // a group in a group
  let out = [parts[0]]; for (let i = 1; i < parts.length; i += 3) { const ways = parts[i] !== undefined ? parts[i].split('|') : ['', ...parts[i + 1].split('|')]; out = out.flatMap(x => ways.map(w => x + w + parts[i + 2])); }
  return out.map(tight);
}
/** All the forms of a pattern, in the order of its parts. A check asks for the same pattern many times, so the forms are kept. */
export function expand(p) { let out = expanded.get(p); if (!out) { if (expanded.size > 20000) expanded.clear(); expanded.set(p, out = forms(p)); } return [...out]; }
export const canonical = patterns => expand(patterns[0])[0];

/* ---------- normalising ---------- */
export const norm = s => s.normalize('NFC').toLowerCase().replace(/[’‘`´]/g, "'").replace(/œ/g, 'oe')
  .replace(/[¿?¡!.,;:«»"“”()…]/g, ' ').replace(/\s+/g, ' ').trim();
const strip = s => s.normalize('NFD').replace(/\p{M}/gu, '');
export function dist(a, b) {                       // edit distance with adjacent swaps
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const hardKey = k => /[#\d]/.test(k);
function align(a, b) {                          // word alignment: [typed, expected] pairs of tokens, null = missing or extra
  const c = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  const sub = (x, y) => x.k === y.k ? x.slip ? .6 : 0 : hardKey(x.k) || hardKey(y.k) ? 1.2 : dist(x.k, y.k) <= Math.max(1, y.k.length / 3) ? .6 : 1.2;
  for (let j = 1; j <= b.length; j++) c[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    c[i][j] = Math.min(c[i - 1][j] + 1, c[i][j - 1] + 1, c[i - 1][j - 1] + sub(a[i - 1], b[j - 1]));
  const out = []; let i = a.length, j = b.length;
  while (i || j) {
    if (i && j && Math.abs(c[i][j] - c[i - 1][j - 1] - sub(a[i - 1], b[j - 1])) < 1e-9) out.unshift([a[--i], b[--j]]);
    else if (i && Math.abs(c[i][j] - c[i - 1][j] - 1) < 1e-9) out.unshift([a[--i], null]);
    else out.unshift([null, b[--j]]);
  }
  return { cost: c[a.length][b.length], pairs: out };
}
const same = ([a, b]) => !!a && !!b && a.k === b.k && !a.slip, shown = pairs => pairs.map(p => same(p) ? [p[0].w, p[0].w] : [p[0]?.w ?? null, p[1]?.w ?? null]);

/* ---------- marking ----------
   side 't': the language being learned. Any legal form in the patterns is right; accents and slips get a note;
             a real but different word, an ending or a missing word is wrong.
   side 'h': the home language. Meaning is what counts: articles, politeness, typos and order are forgiven;
             negation, numbers, question words and persons are not. */
/* The words of a language are data, in languages/<tag>.json. learnLanguage takes the parsed file, so this file needs no fetch.
   small: words left out when meaning is compared. hard: words that always count. real: words that are one slip away from a number.
   needed: small words that count when they alone stand between a word of "after" and the end of a clause, because there they say what is: "you are here".
   capital: words that have a capital in each place.
   numbers.names and numbers.ordinals: a word stands at its number, from 0 and from 1. "-" is a hyphen or a space, "|" parts two spellings
     of one form, and "/" parts forms that differ in grammar. times: the multiples. alone: those that need no count before them.
     one: an article that can also mean one. parts: halves and quarters. solid: numbers are written as one word.
   persons: subject/object/possessive for "1s", "2", "3m", "3f", "3n", "1p" and "3p". pointers: words that are a person before a word in be.
     either: a word that is a person or a verb. idioms: two words of which the second is no person. fixed: whole phrases that say nothing of a person.
   verbs: for a language that leaves the subject out, so that the verb says who. persons: whole forms, by the persons that they can have. endings and stems:
     the regular ones, by class. after: a form that stands after one of these words is a noun, as in "el trabajo".
   contractions: whole words, endings, and the words that an ending has to follow. twin: a whole word that is another word too. */
const languages = {}, codeOf = tag => tag.split('-')[0];
export function learnLanguage(data) { const code = codeOf(data.tag); if (languages[code] && languages[code].tag !== data.tag) throw Error(`two languages for ${code}`); languages[code] = data; for (const f of [true, false]) delete lexicons[code + f]; }
const wordsOf = s => (s || '').split(' ').filter(Boolean), strips = f => s => f ? strip(s) : s;
const lexicons = {};
function lexicon(lang, flat) {                     // flat: with the accents taken off
  return lexicons[lang + flat] ??= (() => { const D = languages[codeOf(lang)]; if (!D) throw Error(`no language data for ${lang}`); const L = D.numbers || {}, C = D.contractions || {}, f = strips(flat), names = new Map(), ordinals = new Map(), one = new Set(wordsOf(L.one)), set = s => new Set(wordsOf(s).map(f));
    const put = (map, s, n) => s.split('/').forEach((forms, i) => forms.split('|').forEach(w => { w = f(w).replace(/-/g, ' '); if (!one.has(w)) map.set(w, { n, form: "'".repeat(i) }); }));
    wordsOf(L.names).forEach((s, n) => put(names, s, n)); for (const [n, s] of Object.entries(L.more || {})) put(names, s, +n); wordsOf(L.ordinals).forEach((s, i) => put(ordinals, s, i + 1));
    const persons = new Map(); for (const [who, s] of Object.entries(D.persons || {})) s.split('/').forEach((ws, role) => wordsOf(ws).forEach(w => { const p = persons.get(w) || { who: [], roles: [] }; persons.set(w, { who: [...new Set([...p.who, who])], roles: [...p.roles, who + role] }); }));
    const V = D.verbs, verbs = new Map(), form = (who, w) => { const old = verbs.get(w) || []; verbs.set(w, [...new Set([...old, ...who.split(' ')])]); };
    for (const [who, s] of Object.entries(V?.persons || {})) wordsOf(s).forEach(w => form(who, strip(w))); for (const [c, by] of Object.entries(V?.endings || {})) for (const [who, ends] of Object.entries(by)) for (const end of wordsOf(ends)) for (const stem of wordsOf(V.stems[c])) form(who, strip(stem + end));
    return { needed: set(D.needed?.words), link: set(D.needed?.after), capital: set(D.capital), verbs, nounAfter: set(V?.after), fixed: (D.fixed || []).map(p => p.split(' ')).sort((a, b) => b.length - a.length), solid: L.solid, idioms: (D.idioms || []).map(p => p.split(' ')), whole: C.whole || {}, twin: set(C.twin), endings: Object.entries(C.endings || {}).map(([e, w]) => [e, w, C.after?.[e] && new Set(wordsOf(C.after[e]))]), real: set(D.real), names, ordinals, one, persons, times: new Map(Object.entries(L.times || {}).map(([w, n]) => [f(w), n])), alone: set(L.alone), article: set(L.article), and: set(L.and), parts: set(L.parts), suffix: set(L.suffix), small: set(D.small), hard: set(D.hard), be: set(D.be), either: set(D.either),
      pointers: new Map(Object.entries(D.pointers || {}).flatMap(([who, s]) => wordsOf(s).map(w => [w, who]))) }; })();
}
const begins = new WeakMap(), firstWords = map => { let s = begins.get(map); if (!s) begins.set(map, s = new Set([...map.keys()].map(k => k.split(' ')[0]))); return s; }; // most words begin no number
const phrase = (map, ws, i) => { if (i >= ws.length || !firstWords(map).has(ws[i].split(/[ -]/)[0])) return null; for (let n = Math.min(4, ws.length - i); n > 0; n--) { const v = map.get(ws.slice(i, i + n).join(' ').replace(/-/g, ' ')); if (v) return { ...v, len: n }; } return null; };
function solid(w, X) {                             // "tweehonderdvijftig" → twee, honderd, vijftig
  if (X.names.has(w) || X.times.has(w) || X.one.has(w)) return [w];
  for (const t of X.times.keys()) { const i = w.indexOf(t); if (i < 0) continue; const l = i ? solid(w.slice(0, i), X) : [], rest = w.slice(i + t.length); if (!l) continue;
    for (const r of [rest, ...[...X.and].filter(a => rest.startsWith(a) && rest !== a).map(a => rest.slice(a.length))]) { const s = r ? solid(r, X) : []; if (s) return [...l, t, ...s]; } }
  return null;
}
function readNumber(ws, i, X) {                    // the longest number that starts at word i: { key, len }
  const parts = [], ends = new Set(); for (let j = i; j < ws.length && j < i + 12; j++) { parts.push(...(X.solid && solid(ws[j], X) || [ws[j]])); ends.add(parts.length); }
  let j = 0, total = 0, cur = null, big = Infinity, times = false, bare = false, form = '', done = null; const found = () => { if (ends.has(j)) done = { key: `#${bare ? 'x' : ''}${total + (cur ?? 0)}${form}`, len: [...ends].filter(e => e <= j).length }; };
  const name = k => /^\d+$/.test(parts[k] || '') ? { n: +parts[k], len: 1, digit: true, form: '' } : phrase(X.names, parts, k) || (times && X.one.has(parts[k]) ? { n: 1, len: 1, form: '' } : null);
  if (X.article.has(parts[0]) && X.times.has(parts[1])) { cur = 1; j = 1; }
  for (;;) { const t = X.times.get(parts[j]);
    if (t && (t === 100 ? cur === null || cur < 100 : t < big)) { if (!j && !X.alone.has(parts[j])) bare = true; if (t === 100) cur = (cur ?? 1) * 100; else { total += (cur ?? 1) * t; cur = null; big = t; } times = true; j++; found(); continue; }
    const and = times && X.and.has(parts[j]) ? 1 : 0, m = name(j + and);
    if (!m || (cur !== null && !(times && cur % 100 === 0 && m.n < 100)) || (total && cur === null && m.n >= big)) break;
    cur = (cur ?? 0) + m.n; form += m.form; times = !m.digit && m.n >= 100; j += and + m.len; found(); }
  const o = phrase(X.ordinals, ws, i); if (o && o.len >= (done?.len || 0)) return { key: `#${o.n}e${o.form}`, len: o.len };
  const d = ws[i].match(/^(\d+)(\D+)$/); return done || (d && X.suffix.has(d[2]) ? { key: `#${+d[1]}e`, len: 1 } : null);
}
// A token is { w: the word as typed, k: what it is compared by }. A number's k is "#" and its value, so "9" and "negen" are the same.
function tokens(ws, lang, flat = false) {
  const X = lexicon(lang, flat), out = []; for (let i = 0; i < ws.length;) { const n = readNumber(ws, i, X), len = n?.len || 1; out.push({ w: ws.slice(i, i + len).join(' '), k: n ? n.key : ws[i] }); i += len; } return out;
}
const split = s => norm(s.replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1')).split(' ').filter(Boolean); // 1.000 and 1,000 are one number
/* A slip in a number is forgiven when one number is clearly the nearest: "veertein" is 14, and "zestin" could be 16 or 60. */
function mend(ws, want, lang, known) {
  const X = lexicon(lang, false), nums = want.filter(t => t.k[0] === '#'); if (!nums.length) return null;
  const said = new Set(want.map(t => t.w)), all = X.atoms ??= [...new Set([...X.names.keys(), ...X.ordinals.keys(), ...X.times.keys(), ...X.parts].flatMap(w => [w, w.replace(/ /g, '-'), ...w.split(' ')]))], spell = X.spell ??= [...X.names].concat([...X.ordinals].map(([w, v]) => [w, { n: v.n + 'e', form: v.form }])).reduce((o, [w, v]) => ((o[`#${v.n}${v.form}`] ??= []).push(w), o), {});
  const near = new Set(nums.flatMap(t => [t.w, ...(spell[t.k] || [])]).flatMap(w => [w, w.replace(/ /g, '-'), ...w.split(/[ -]/)]).filter(w => w.length >= 4 && !/\d/.test(w)));
  let hit = false; const out = ws.map(w => { if (w.length < 4 || said.has(w) || /\d/.test(w) || known.has(strip(w)) || all.includes(w)) return w;
    const to = [...near].find(n => { const d = dist(strip(w), strip(n)); return d <= (n.length >= 8 ? 2 : 1) && Math.abs(w.length - n.length) <= 1 && all.every(o => strip(o) === strip(n) || dist(strip(w), strip(o)) > d); }); if (to) hit = true; return to || w; });
  if (!hit) return null; const g = tokens(out, lang); let i = 0; return g.map(t => { const n = t.w.split(' ').length, w = ws.slice(i, i + n).join(' '); i += n; return { w, k: t.k, slip: w !== t.w }; });
}
/* ---------- meaning, for the home language ---------- */
const long = (w, X) => { if (Object.hasOwn(X.whole, w)) return X.whole[w]; for (const [e, full, after] of X.endings) { const stem = w.slice(0, -e.length); if (stem && w.endsWith(e) && (!after || after.has(stem))) return `${stem} ${full}`; } return w; };
/* "ill" is a word, and it is "I'll" with no apostrophe. In an accepted answer it is the word. In what a learner typed it is the word as often as the
   accepted answer has it. */
const loose = (text, lang, model) => { const X = lexicon(lang, false), ws = split(text).map(strip), left = (model === undefined ? ws : split(model).map(strip)).filter(w => X.twin.has(w)); return ws.map(w => { const i = left.indexOf(w); if (i < 0) return long(w, X); left.splice(i, 1); return w; }).join(' ').replace(/['-]/g, ' ').split(' ').filter(Boolean); };
function meaning(ts, X, apart = new Set()) {       // the words that carry the meaning, and each person with its place among them. apart: words that a comma parts from the one before
  const words = [], persons = [], out = new Set(); ts.forEach((_, i) => { const p = X.fixed.find(p => p.every((w, j) => ts[i + j]?.k === w)); if (p && !out.has(i)) p.forEach((_, j) => out.add(i + j)); });
  const subject = p => p.roles.some(r => r.endsWith('0')), add = p => { const last = persons.at(-1), both = X.verbs.size && last && subject(last) && subject(p) && !last.verb !== !p.verb ? last.who.filter(w => p.who.includes(w)) : []; // "yo trabajo" and "trabaja usted" have one person
    if (both.length) persons[persons.length - 1] = { who: both, roles: both.map(w => w + 0), at: p.verb ? p.at : last.at, verb: true }; else persons.push(p); };
  ts.forEach((t, i) => { if (out.has(i)) return; const next = ts[i + 1]?.k, k = t.k.replace(/^#x?/, '#').replace(/'+$/, '');
    if (X.pointers.has(t.k) && X.be.has(next)) persons.push({ who: [X.pointers.get(t.k)], roles: [X.pointers.get(t.k) + 0], at: words.length });
    else if (X.persons.has(t.k)) { if (!X.idioms.some(([a, b]) => b === t.k && i && (ts[i - 1].k === a || (!apart.has(b) && dist(ts[i - 1].k, a) <= 1)))) add({ ...X.persons.get(t.k), at: words.length, either: X.either.has(t.k) }); }
    else { const who = X.verbs.get(t.k); if (who && !X.nounAfter.has(ts[i - 1]?.k)) add({ who, roles: who.map(w => w + 0), at: words.length, verb: true });
      if (!X.small.has(t.k)) words.push({ k, hard: k[0] === '#' || X.hard.has(k) || X.parts.has(k) || /\d/.test(k) }); } });
  return { words, persons }; }
// An article can stand for "one" before the same word, and the other way round.
function article(ts, want, X) { const is = k => X.article.has(k) || X.one.has(k), before = (list, test) => new Set(list.flatMap((t, i) => test(t.k) && list[i + 1] ? [list[i + 1].k] : []));
  const ones = before(want, k => k === '#1'), arts = before(want, is); return ts.filter((t, i) => { const n = ts[i + 1]?.k; return !(t.k === '#1' && arts.has(n) && !ones.has(n)); }).map((t, i, l) => is(t.k) && ones.has(l[i + 1]?.k) ? { ...t, k: '#1' } : t); }
/* A person left out is forgiven, and so is "my" for "the" beside "I". Any other difference says something about someone else.
   Someone who fills another place in the sentence is another person too: "you gave a book" for "he gave you a book". */
function samePersons(g, e, inOrder, free) { const meet = (a, b) => a.some(x => b.includes(x)); if (g.length === e.length && g.every((x, i) => meet(x.who, e[i].who))) return true;
  // Where the verb says who, a pronoun beside a verb that is not in the data is forgiven, unless another word says who it is.
  const subjects = free ? e.filter(y => y.roles.some(r => r.endsWith('0'))) : [], own = x => (free && !x.verb && x.roles.some(r => r.endsWith('0')) && (!subjects.length || subjects.some(y => meet(x.who, y.who)))) || x.either || x.who.includes('3n') || (x.roles.some(r => r.endsWith('2')) && e.some(y => meet(x.who, y.who)));
  const walk = (i, j, extra, missed) => { if (extra && missed) return false; if (i === g.length) return !extra || e.slice(j).every(y => y.either);
    for (let k = j; k < e.length; k++) if (meet(g[i].roles, e[k].roles) && (!inOrder || g[i].at === e[k].at) && walk(i + 1, k + 1, extra, missed || e.slice(j, k).some(y => !y.either))) return true;
    return own(g[i]) && walk(i + 1, j, true, missed); };
  return walk(0, 0, false, false); }

/* "You are here" says where, and "you are" says nothing. So in a clause that ends in a form of "be" and small words alone, the last small word counts.
   "This", "that" and "it" stand for one another, and "here" and "there" do not. */
function needs(x, lang, X) { return x.split(/[,.;:!?…]/).flatMap(c => { const ks = tokens(loose(c, lang), lang, true).map(t => t.k), b = ks.findLastIndex(k => X.link.has(k)), tail = ks.slice(b + 1).filter(k => !X.article.has(k)); return b >= 0 && tail.length && X.needed.has(tail.at(-1)) && tail.every(k => X.small.has(k) || X.persons.has(k) || X.pointers.has(k)) ? [tail.at(-1)] : []; }); }
const has = (ks, n, X) => ks.some(k => k === n || (n.length > 3 && k.length > 3 && !X.small.has(k) && dist(k, n) <= 1)) || (X.pointers.has(n) && ks.some(k => X.pointers.has(k) || X.persons.get(k)?.who.includes('3n')));

// Do the two say the same but for the hard words? One plain word may stand where a hard one is missing: "with" for "without".
function restFits(g, e, slip, free) { const left = [...g.words]; let shared = 0; const lost = e.words.filter(w => { const i = left.findIndex(v => slip(v, w)); if (i >= 0) { left.splice(i, 1); if (!w.hard) shared++; } return i < 0; }), plain = left.filter(w => !w.hard).length;
  return lost.every(w => w.hard) && (!plain || (shared > 0 && plain <= lost.length)) && samePersons(g.persons, e.persons, false, free); }

export function mark(answer, patterns, { side, lang, words = [] }) {
  const X = lexicon(lang, false), F = lexicon(lang, true), hard = t => hardKey(t.k) || X.hard.has(side === 'h' ? strip(t.k) : t.k) || X.parts.has(t.k);
  const all = patterns.flatMap(expand), given = norm(answer), ws = split(answer);
  if (!given) return { res: 'no', why: 'empty', best: canonical(patterns), pairs: [] };
  const g = tokens(ws, lang), want = all.map(x => tokens(split(x), lang)), equal = (a, b, one) => a.length === b.length && a.every((t, i) => t.k === b[i].k || (one && b[i].k === '#1' && X.one.has(t.k)));
  const hit = all.find(x => norm(x) === given) ?? all.find((_, i) => equal(g, want[i]));
  if (hit) return { res: 'ok', why: 'exact', best: hit, pairs: [] };
  const flatOf = l => tokens(l.map(strip), lang, true), gf = flatOf(ws), flat = all.findIndex(x => equal(gf, flatOf(split(x)), true));
  if (flat >= 0) return { res: side === 'h' ? 'ok' : 'near', why: 'accent', best: all[flat], pairs: shown(align(g, want[flat]).pairs) };
  const known = new Set([...words.map(w => strip(norm(w))), ...F.small, ...F.hard, ...F.persons.keys(), ...F.pointers.keys(), ...F.real]);
  let best = null;
  all.forEach((x, i) => { for (const t of [g, mend(ws, want[i], lang, known)]) if (t) { const r = align(t, want[i]); if (!best || r.cost < best.cost) best = { ...r, best: x }; } });
  const off = best.pairs.filter(p => !same(p)), out = (res, why, x = best.best) => ({ res, why, best: lang === 'fr' ? x : x.replace(/ (?=[.,;:!?])/g, ''), pairs: shown(best.pairs) });

  if (side === 'h') {
    const slip = (a, b) => a.k === b.k || (!a.hard && !b.hard && dist(a.k, b.k) <= (b.k.length >= 7 ? 2 : b.k.length >= 4 ? 1 : 0)), apart = new Set(F.idioms.map(p => p[1]).filter(b => new RegExp(`[,.;:!?]\\s*${b}(?!\\p{L})`, 'iu').test(answer))); let fits = false; // "thanks you" is a slip of "thank you", and "thanks, you" is not
    for (const x of all) {
      const wrote = loose(answer, lang, x), e = tokens(loose(x, lang), lang, true), E = meaning(e, F), need = needs(x, lang, F), who = e.map(t => t.k).filter(k => k.length >= 4 && F.persons.has(k)), typed = wrote.map(w => w.length < 3 || known.has(w) ? w : who.find(p => dist(w, p) <= 1) || w); // "yors" is "yours"
      for (const t of [tokens(typed, lang, true), mend(typed, e, lang, known)]) { if (!t) continue; const a = article(t, e, F), G = meaning(a, F, apart), left = [...G.words];
        const every = E.words.every(w => { const i = left.findIndex(v => slip(v, w)); return i >= 0 && left.splice(i, 1); });
        const inOrder = G.words.length === E.words.length && G.words.every((w, i) => slip(w, E.words[i]));
        if (every && !left.length && need.every(n => has(a.map(t => t.k), n, F)) && (E.words.length || equal(a, e)) && samePersons(G.persons, E.persons, inOrder, F.verbs.size > 0)) return out('ok', 'meaning', x);
        fits ||= restFits(G, E, slip, F.verbs.size > 0); }
    }
    // "firm" is for whoever may turn a no into a yes: a number, a negation or a question word differs, whatever the reason that the learner reads.
    const firm = off.some(([a, b]) => !(a && b && a.k === b.k) && ((a && hard(a)) || (b && hard(b)))); return { ...out('no', firm && fits ? 'sense' : 'meaning'), firm };
  }
  const sorted = l => l.map(t => t.k).sort().join(' '), mine = sorted(gf);
  if (all.some(x => sorted(flatOf(split(x))) === mine)) return out('no', 'order');
  const typo = ([a, b]) => {
    if (a?.slip && b && a.k === b.k) return true; if (!a || !b || hard(b) || hard(a)) return false;
    const p = strip(a.k), q = strip(b.k); if (p === q) return true;
    let n = 0; while (n < Math.min(p.length, q.length) && p[n] === q[n]) n++;
    const swapped = [...p].sort().join('') === [...q].sort().join('');
    if (n >= 3 && n >= q.length - 3 && !swapped) return false;        // the slip is in the ending: grammar, so it counts
    return q.length >= 4 && !known.has(p) && dist(p, q) <= (q.length >= 8 ? 2 : 1) && Math.abs(p.length - q.length) <= 1;
  };
  if (off.length <= 2 && off.every(typo)) return out('near', 'typo');
  if (off.length === 1) {
    const [a, b] = off[0];
    if (!a) return out('no', 'missing'); if (!b) return out('no', 'extra'); if (hard(a) || hard(b)) return out('no', 'word');
    const p = strip(a.k), q = strip(b.k); let n = 0; while (n < Math.min(p.length, q.length) && p[n] === q[n]) n++;
    if (n >= 3 && n >= q.length - 3) return out('no', 'ending');
  }
  return out('no', 'word');
}

/** Is a quoted text in the language to learn? A note is written in the home language and quotes both. The words of the list and the small words of the two
    languages say it, and a quote that neither knows is taken for the language to learn, because that is what a note is about. */
export function isTarget(q, { target, home, targetWords, homeWords }) { const own = (lang, ws) => { const X = lexicon(lang, true), all = new Set(ws.flatMap(w => norm(w).split(' ')).map(strip)); return w => [X.small, X.hard, X.persons, X.pointers, X.verbs, X.names, X.one].some(s => s.has(w)) || all.has(w) || (w.length > 4 && [...all].some(a => a.length > 4 && a.slice(0, Math.max(4, w.length - 2)) === w.slice(0, Math.max(4, w.length - 2)))); };
  const ws = norm(q).split(/[\s'-]+/).filter(Boolean).map(strip), count = f => ws.filter(f).length; return count(own(target, targetWords)) >= count(own(home, homeWords)); }

/* ---------- the tiles of a word order step ---------- */
const bare = s => s.replace(/[¿?¡!.,]/g, '').split(/\s+/).filter(Boolean), pieces = s => s.split(/(?<=[.?!])\s+/).map(bare).filter(p => p.length), isBig = w => /^\P{L}*\p{Lu}/u.test(w);
// Dutch writes “’s Nachts” at the start of a sentence, so its capital stands in the second word.
const firstOf = ws => ws.length > 1 && /^['’]\p{Ll}$/u.test(ws[0]) ? 1 : 0;
/** The words of a sentence and two words of other sentences. A capital would say which word comes first, so a word loses it, unless it has one in the middle
    of a sentence too, or the question has the same name. "texts" are sentences in the language of the tiles. */
export function tilesOf(best, texts, prompt, lang) { const X = lexicon(lang, true), all = [best, ...texts].map(pieces), inside = new Set(all.flat().flatMap(ws => ws.slice(firstOf(ws) + 1))), asked = new Set(bare(prompt)), plain = w => strip(w.toLowerCase());
  const name = w => X.capital.has(plain(w).split(/['’]/)[0]) || (inside.has(w) ? !inside.has(w.toLowerCase()) : asked.has(w) && !inside.has(w.toLowerCase()) && ![X.small, X.hard, X.persons, X.pointers, X.verbs].some(s => s.has(plain(w)))), show = ps => ps.flatMap(ws => ws.map((w, i) => i !== firstOf(ws) || !isBig(w) || name(w) ? w : w.replace(/\p{Lu}/u, c => c.toLowerCase())));
  const base = show(all[0]), noise = [...new Set(all.slice(1).flatMap(show))].filter(w => !base.some(b => b.toLowerCase() === w.toLowerCase())).slice(1, 3); return { base, noise }; }

/* ---------- progress log: xAPI statements (IEEE 9274.1.1) ----------
   A statement is never edited, and "voided" takes one back. Every field follows from a few small values
   (device, sequence number, second, item, result, reason, seconds taken), and so does the id. Two devices that hold those
   values hold the same statement, which is what lets an answer travel in a short link. Typed text stays out of the log. */
export const NS = 'https://vocabulator.polycode.co.uk/', VERB = { answered: 'http://adlnet.gov/expapi/verbs/answered', voided: 'http://adlnet.gov/expapi/verbs/voided', progressed: 'http://adlnet.gov/expapi/verbs/progressed' };
const SEQ = NS + 'xapi/ext/seq', WHY = NS + 'xapi/ext/mark', STATE = NS + 'xapi/ext/steps', DAY = 86400;
export const RES = ['ok', 'near', 'no'], REASONS = ['exact', 'accent', 'meaning', 'typo', 'sense', 'order', 'ending', 'missing', 'extra', 'word', 'empty', 'choice', 'self', 'judged'];
const KIND = { build: 'sequencing', speak: 'performance', passage: 'choice', watch: 'choice' };
export const clockOf = e => Date.parse(e.timestamp) / 1000, seqOf = e => e.context.extensions[SEQ], devOf = e => e.actor.account.name, whyOf = e => e.result?.extensions?.[WHY];
export const itemOf = e => e.object.id.slice((NS + 'item/').length), resOf = e => !e.result.success ? 'no' : e.result.score.scaled === 1 ? 'ok' : 'near', secsOf = e => +e.result.duration.slice(2, -1);
export const newDevice = () => [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
const K = [597399067, 2869860233, 951274213, 2716044179], turn = (x, n) => (x << n) | (x >>> (32 - n));
const layout = h => { const x = h.map(n => (n >>> 0).toString(16).padStart(8, '0')).join(''); return `${x.slice(0, 8)}-${x.slice(8, 12)}-8${x.slice(13, 16)}-${'89ab'[parseInt(x[16], 16) & 3]}${x.slice(17, 20)}-${x.slice(20)}`; };
function uuid(text) {                              // 128-bit mix of the fields, laid out as a version 8 UUID (RFC 9562)
  // Each turn can be undone, so two texts that differ early stay different however long the same ending is.
  let h = [1779033703, 3144134277, 1013904242, 2773480762]; for (const c of text) { const v = c.codePointAt(0); h = h.map((x, i) => turn(Math.imul(x ^ v, K[i]), 13 + i)); }
  const blend = () => { h[0] = h[0] + h[1] + h[2] + h[3] | 0; for (const i of [1, 2, 3]) h[i] = h[i] + h[0] | 0; }; blend();
  h = h.map(x => { x = Math.imul(x ^ x >>> 16, 0x85ebca6b); x = Math.imul(x ^ x >>> 13, 0xc2b2ae35); return x ^ x >>> 16; }); blend(); return layout(h);
}
function previewUuid(text) {                       // the ids that the preview gave: only for reading a file that it saved
  let h = [1779033703, 3144134277, 1013904242, 2773480762];
  for (const c of text) { const v = c.codePointAt(0); h = h.map((x, i) => h[(i + 1) % 4] ^ Math.imul(x ^ v, K[i])); }
  for (let r = 0; r < 3; r++) h = h.map((x, i) => Math.imul(h[(i + 1) % 4] ^ (x >>> 17), K[i]) ^ h[(i + 2) % 4]); return layout(h);
}
const freeze = o => { Object.values(o).forEach(v => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };
export function statement({ dev, seq, at, item, res, why, secs, voids, section, steps }, idOf = uuid) {
  const base = { id: idOf([dev, seq, at, item, res, why, secs, voids, ...(section ? [section, JSON.stringify(steps)] : [])].join('|')), actor: { objectType: 'Agent', account: { homePage: NS, name: dev } } }, tail = { timestamp: new Date(at * 1000).toISOString(), version: '2.0.0' };
  if (voids) return freeze({ ...base, verb: { id: VERB.voided }, object: { objectType: 'StatementRef', id: voids }, context: { extensions: { [SEQ]: seq } }, ...tail });
  if (section) return freeze({ ...base, verb: { id: VERB.progressed }, object: { objectType: 'Activity', id: NS + 'list/' + section, definition: { type: 'http://adlnet.gov/expapi/activities/module' } }, result: { extensions: { [STATE]: steps } }, context: { extensions: { [SEQ]: seq } }, ...tail });
  const [, home, target, mode] = item.match(/^(\w+-\w+)-(\w+-\w+)\/.*?(\w+)\/\d+$/);
  return freeze({ ...base, verb: { id: VERB.answered }, object: { objectType: 'Activity', id: NS + 'item/' + item, definition: { type: 'http://adlnet.gov/expapi/activities/cmi.interaction', interactionType: KIND[mode] || 'fill-in' } },
    result: { success: res !== 'no', score: { scaled: { ok: 1, near: .8, no: 0 }[res] }, duration: `PT${secs}S`, extensions: { [WHY]: why } }, context: { language: mode === 'read' || mode === 'passage' ? home : target, extensions: { [SEQ]: seq } }, ...tail });
}
export const answered = ({ item, res, why, ms = 0 }) => ({ item, res, why, secs: Math.min(255, Math.max(0, Math.round(ms / 1000))) });
export const voided = id => ({ voids: id });
export function append(log, dev, body, now = Date.now()) {
  now = Math.floor(now / 1000); let last = 0, seq = 0;
  for (const e of log) { const c = clockOf(e); if (c > last && c < now + DAY) last = c; if (devOf(e) === dev && seqOf(e) > seq) seq = seqOf(e); }
  const event = statement({ ...body, dev, seq: seq + 1, at: Math.max(now, last + 1) }); return { event, log: [...log, event] };
}
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export const order = (a, b) => cmp(a.timestamp, b.timestamp) || cmp(devOf(a), devOf(b)) || seqOf(a) - seqOf(b) || cmp(a.id, b.id);
export function merge(...logs) { const m = new Map(); for (const l of logs) for (const e of l) if (!m.has(e.id)) m.set(e.id, e); return [...m.values()].sort(order); }
export function gaps(log) {                        // each device numbers its answers from 1, so a hole means a link never arrived
  const by = {}; for (const e of log) (by[devOf(e)] ??= new Set()).add(seqOf(e));
  return Object.entries(by).map(([dev, s]) => ({ dev, missing: Math.max(...s) - s.size })).filter(g => g.missing > 0);
}
/* ---------- where the learner is ----------
   A list is a straight line of 1 to 64 steps in a fixed order that never changes. "lists" is always the lists of the catalogue,
   [{ id, n, steps }]: n is the permanent number, and a step is "<sentence>-<mode>".
   A step that was answered has a stability, a difficulty, a count of answers and the day of the last one. FSRS works the first two out
   from the answers. After each answer they are brought to whole codes, so a link carries exactly what the log gives, and the next review
   falls on the same day on each device. A step can also be only "reached": a QR code says that, and nothing more.
   All three export formats come from this, so a coarser one never contradicts a finer one. */
const byId = new WeakMap(), listOf = (lists, id) => { let m = byId.get(lists); if (!m) byId.set(lists, m = new Map(lists.map(l => [l.id, l]))); return m.get(id); };
/* A correction can take a question out of a list. Its steps keep their place, and they hold nothing, ask nothing and count for nothing. "withdrawn" of a
   list is { course: a set of places }. It comes with the release, and never with a link, a code or a file. */
const isOut = (lists, section, i) => { const [course, id] = section.split('/'); return !!listOf(lists, id)?.withdrawn?.[course]?.has(i); };
const alias = s => s === 'passage' ? 'passage-passage' : s.replace(/-listen$/, '-write'); // the same step, asked in the way the device allows
const fsrs = new FSRS6Algorithm([...FSRS6_DEFAULT_WEIGHTS], true, FSRS6_MODEL_BOUNDS), GRADE = { ok: Rating.Good, near: Rating.Hard, no: Rating.Again }, KNOWN = .9, LONGEST = 365; // the share still known at a review, and the longest wait in days
// Stability has 4,096 codes, even in its logarithm, from 0.01 to 4,000 days. Under half a day the wait is one day anyway, and from 365 days on
// it is 365, so both ends have room. Difficulty has 256 codes, even in the logarithm of 11 less the difficulty: that is what FSRS multiplies a
// gain by, so one code costs the same share of a gain everywhere.
const SLOW = .01, SMAX = 4095, SPAN = Math.log(4000 / SLOW), DMAX = 255, DSPAN = Math.log(10), code = (v, top) => Math.min(top, Math.max(0, Math.floor(v)));
export const stabilityOf = s => SLOW * Math.exp(s / SMAX * SPAN), difficultyOf = d => 11 - 10 * Math.exp(-d / DMAX * DSPAN); // days, and 1 to 10
/* Plain rounding would lose a gain that is smaller than half a code each time, and a step could stand still for good. So the point at which a
   code rounds up moves with the count of answers, evenly through the whole code: many small gains add up to the right sum, and the same
   answers still give the same codes on each device. */
export const codesOf = (stability, difficulty, seen) => { const turn = n => (seen % 65536 * 40503 + n) % 65536 / 65536; return { s: code(Math.log(stability / SLOW) / SPAN * SMAX + turn(0), SMAX), d: code(Math.log(10 / (11 - difficulty)) / DSPAN * DMAX + turn(32768), DMAX) }; };
export const dayOf = secs => Math.floor(secs / DAY), today = () => dayOf(Date.now() / 1000);
export function where(item, lists) { const m = item.match(/^([a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2})\/([a-z]+)-(.+)\/\d+$/), steps = m && listOf(lists, m[2])?.steps, i = !steps ? -1 : steps.includes(m[3]) ? steps.indexOf(m[3]) : steps.indexOf(alias(m[3])); return i < 0 ? null : { section: `${m[1]}/${m[2]}`, step: i }; }
export function nextState(st, res, day) { const old = st && !st.seed ? st : null, m = fsrs.next_state(old && { stability: stabilityOf(old.s), difficulty: difficultyOf(old.d) }, old ? Math.max(0, day - old.day) : 0, GRADE[res]);
  const seen = (old?.seen || 0) + 1; return { ...codesOf(m.stability, m.difficulty, seen), seen, day: Math.max(day, old?.day || 0) }; }
// Which of two results for a step wins: the later day, then more answers, then the more cautious one. "Reached" never replaces a result.
export const newer = (a, b) => !a.seed && (!b || b.seed || (a.day - b.day || a.seen - b.seen || b.s - a.s || a.d - b.d) > 0);
export const waitOf = st => Math.min(LONGEST, fsrs.next_interval(stabilityOf(st.s), KNOWN)), dueDay = (st, i) => st.day + (st.seed ? 1 + i % 7 : waitOf(st)); // reached steps come back spread over a week
export const strength = st => !st ? 0 : st.seed ? 1 : stabilityOf(st.s); // for "weakest first"
// One step of a "progressed" statement: 1 is reached, [s, d, seen, day] is a result. Three numbers are the form of the preview, read as reached.
const whole = (x, top) => Number.isInteger(x) && x >= 0 && x <= top, isStep = x => x === 0 || x === 1 || (Array.isArray(x) && (x.length === 3 ? x.every(n => whole(n, 2 ** 40)) : x.length === 4 && whole(x[0], SMAX) && whole(x[1], DMAX) && whole(x[2], 2 ** 40) && x[2] > 0 && whole(x[3], 2 ** 20)));
const stepIn = (x, day) => !x || !isStep(x) ? null : x.length === 4 ? { s: x[0], d: x[1], seen: x[2], day: x[3] } : { seed: true, seen: 0, day };
export function fold(log, lists) {                 // progress is always worked out from the log, in the order of time
  const days = {}, all = merge(log), gone = new Set(all.filter(e => e.verb.id === VERB.voided).map(e => e.object.id)), S = {}, items = {}; let right = 0, known = 0, total = 0;
  const stepsOf = k => listOf(lists, k.split('/')[1])?.steps || [], out = (k, i) => isOut(lists, k, i), at = k => (S[k] ??= stepsOf(k).map(() => null));
  /* What a link brought can hold answers that come later as answers of their own, in a file. Where the clock of this device is behind, they stand after the link
     in the log. So before a result from a link counts, the answers that it can hold go first, as many as it has more: then each counts one time. */
  const early = new Set(), later = new Map(), stepKey = w => `${w.section}/${w.step}`, whereOf = new Map(), put = (w, res, day) => { const st = at(w.section); st[w.step] = nextState(st[w.step], res, day); };
  if (all.some(e => e.verb.id === VERB.progressed)) all.forEach((e, n) => { if (e.verb.id !== VERB.answered || gone.has(e.id) || whyOf(e) === 'empty') return; const i = itemOf(e), w = whereOf.has(i) ? whereOf.get(i) : whereOf.set(i, where(i, lists)).get(i); if (w && !out(w.section, w.step)) { const k = stepKey(w); later.set(k, [...later.get(k) || [], { e, n, w }]); } });
  const catchUp = (k, i, told, p, n) => { let missing = told.seen - (S[k]?.[i]?.seen || 0); for (const x of later.get(`${k}/${i}`) || []) { if (missing <= 0) return; const day = dayOf(clockOf(x.e)); if (x.n > n && day <= told.day && devOf(x.e) !== devOf(p) && !early.has(x.e.id)) { early.add(x.e.id); put(x.w, resOf(x.e), day); missing--; } } };
  for (const [n, e] of all.entries()) { const day = dayOf(clockOf(e));
    if (e.verb.id === VERB.progressed) { const k = e.object.id.slice((NS + 'list/').length), size = stepsOf(k).length, told = e.result?.extensions?.[STATE]; if (Array.isArray(told)) told.slice(0, size).forEach((x, i) => { const st = !out(k, i) && stepIn(x, day); if (st && !st.seed && (!S[k]?.[i] || newer(st, S[k][i]))) catchUp(k, i, st, e, n); const old = S[k]?.[i]; if (st && (!old || newer(st, old))) at(k)[i] = st; }); continue; }
    if (e.verb.id !== VERB.answered || gone.has(e.id)) continue;
    const res = resOf(e), item = itemOf(e), w = where(item, lists); if (w && out(w.section, w.step)) continue; if (whyOf(e) !== 'empty') { known++; if (res !== 'no') right++; } days[e.timestamp.slice(0, 10)] = (days[e.timestamp.slice(0, 10)] || 0) + 1;
    items[item] = { last: res }; if (!w) total++; else if (whyOf(e) !== 'empty' && !early.has(e.id)) put(w, res, day); }
  const sections = {}; for (const [k, steps] of Object.entries(S)) { let mark = 0; while (steps[mark] || out(k, mark)) mark++; sections[k] = { steps, mark }; total += steps.reduce((a, x) => a + (x?.seen || 0), 0); }
  return { sections, items, days, right, known, total };
}
export const standing = (log, lists) => Object.fromEntries(Object.entries(fold(log, lists).sections).map(([k, v]) => [k, v.steps.map(s => s && (s.seed ? 1 : [s.s, s.d, s.seen, s.day]))]));
/* What an import adds: one "progressed" statement per list, holding only the steps that move this device forward. Nothing to add, nothing written. */
export function learnFrom(log, dev, found, lists, now = Date.now()) { const mine = fold(log, lists).sections, news = []; let moved = 0;
  for (const [section, steps] of Object.entries(found)) { const st = mine[section]?.steps || [], add = steps.map((x, i) => !x || !isStep(x) || isOut(lists, section, i) ? 0 : x === 1 ? (st[i] ? 0 : 1) : newer(stepIn(x), st[i]) ? x : 0); const n = add.filter(Boolean).length; if (n) { moved += n; const r = append(log, dev, { section, steps: add }, now); log = r.log; news.push(r.event); } }
  return { log, news, moved, lists: news.length }; }
export function fingerprint(x) {                   // short stable hash for comparing two devices on screen
  const sort = v => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
  let h = 0x811c9dc5; for (const c of JSON.stringify(sort(x))) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/* ---------- corrections: what the reports of learners changed in lists that are published ----------
   A change names a list, a step and a course. Build, write, speak and listen of one sentence are one question, and read is another.
   content/README.md describes the file. A reader that meets another format leaves the file alone. */
const questionOf = (course, list, step) => { const [sid, mode] = step.split('-'); return `${course}/${list}-${sid}-${sid === 'passage' ? 'passage' : mode === 'read' ? 'read' : 'write'}`; };
const questionOfItem = item => { const m = item.match(/^([a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2})\/([a-z]+)-(.+)\/\d+$/); return m && questionOf(m[1], m[2], m[3]); };
export const changesIn = file => file?.format === 1 && Array.isArray(file.changes) ? file.changes : [];
/** Puts the withdrawn steps on the lists. The same changes two times give the same lists. */
export function withdraw(lists, changes) { const out = new Set(changes.filter(c => c.kind === 'withdraw').map(c => questionOf(c.course, c.list, c.step)));
  for (const l of lists) { l.withdrawn = {}; for (const c of changes) if (c.kind === 'withdraw' && c.list === l.id) l.withdrawn[c.course] = new Set(l.steps.flatMap((s, i) => out.has(questionOf(c.course, l.id, s)) ? [i] : [])); } return lists; }
export const isWithdrawn = (changes, course, list, step) => changes.some(c => c.kind === 'withdraw' && questionOf(c.course, c.list, c.step) === questionOf(course, list, step));
/** The answers that the changes add to the question of a step. */
export const addedAnswers = (changes, course, list, step) => { const q = questionOf(course, list, step); return changes.filter(c => c.kind === 'accept' && questionOf(c.course, c.list, c.step) === q).map(c => c.answer); };
/* Marks the learner's own old answers again. "texts" has what was typed, by the id of the statement, and only the device where it was typed has it. A wrong
   answer that a change makes right is taken back, and a right one of today takes its place. A later day wins on each other device too, so a link, a code or a
   file from before the correction never brings the wrong one back. That is also why a step waits for tomorrow when it has an answer of today. */
export function markAgain(log, dev, texts, changes, lists, now = Date.now()) { const added = new Map(), news = []; for (const c of changes) if (c.kind === 'accept') { const q = questionOf(c.course, c.list, c.step); added.set(q, [...added.get(q) || [], c.answer]); } if (!added.size) return { log, news };
  const gone = new Set(log.filter(e => e.verb.id === VERB.voided).map(e => e.object.id)), { sections } = fold(log, lists), day = dayOf(now / 1000), old = log.filter(e => e.verb.id === VERB.answered && !gone.has(e.id) && resOf(e) !== 'ok' && texts[e.id]);
  for (const e of old) { const item = itemOf(e), q = questionOfItem(item), w = added.has(q) && where(item, lists); if (!w || isOut(lists, w.section, w.step) || sections[w.section]?.steps[w.step]?.day >= day) continue;
    const [, home, target] = item.match(/^([a-z]{2,3})-[A-Z]{2}-([a-z]{2,3})-/), read = q.endsWith('-read'), r = mark(texts[e.id], added.get(q), { side: read ? 'h' : 't', lang: read ? home : target }); if (r.res !== 'ok') continue;
    for (const body of [voided(e.id), answered({ item, res: 'ok', why: r.why, ms: secsOf(e) * 1000 })]) { const a = append(log, dev, body, now); log = a.log; news.push(a.event); } texts[news.at(-1).id] = texts[e.id]; }
  return { log, news }; }

/* ---------- the two links, one per course ----------
   b2.<course>.<data>  bookmark, for a QR code: the furthest point of each list.
   s2.<course>.<data>  standing, for a message: the four numbers of each step.
   Learners keep these for years, so the two forms never change: a new form gets a new mark. source/README.md describes them byte by byte.
   They go after the # of the address, which browsers never send to a server. A checksum guards the contents. The compressed bytes
   themselves may differ between browsers. A standing is laid out in columns, and each column is compressed on its own, because one kind of
   number compresses better alone. Both are bounded by the size of the course, never by how long someone has been learning. */
const MAXTEXT = 1.5e6, MAXSTEPS = 64, MAXLIST = 4000, LINK = /(?:^|[^A-Za-z0-9_-])(b2|s2)\.([A-Za-z0-9-]{1,60})\.([A-Za-z0-9_-]+)/, COURSE = /^[a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2}$/;
export const isLink = text => LINK.test(String(text).slice(0, 600));
async function pipe(bytes, stream, cap = Infinity) { const w = stream.writable.getWriter(); w.write(bytes).catch(() => {}); w.close().catch(() => {}); const r = stream.readable.getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > cap) { r.cancel().catch(() => {}); throw Error('too big'); } out.push(value); } const all = new Uint8Array(n); n = 0; for (const p of out) { all.set(p, n); n += p.length; } return all; }
const url64 = z => { let b = ''; for (const x of z) b += String.fromCharCode(x); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
function check(kind, course, bytes) { let h = 0x811c9dc5; for (const part of [bytes, new TextEncoder().encode(`${kind}.${course}`)]) for (const x of part) h = Math.imul(h ^ x, 0x01000193) >>> 0; return [h >>> 24, h >>> 16 & 255, h >>> 8 & 255, h & 255]; } // FNV-1a, 32 bits
const deflate = bytes => pipe(new Uint8Array(bytes), new CompressionStream('deflate-raw')), inflate = (bytes, cap) => pipe(bytes, new DecompressionStream('deflate-raw'), cap);
const varint = (out, n) => { while (n > 127) { out.push(n % 128 + 128); n = Math.floor(n / 128); } out.push(n); };
// Both return null when there is nothing to hold yet.
export async function bookmark(log, course, lists) { const f = fold(log, lists).sections, out = []; for (const l of lists) { const m = f[`${course}/${l.id}`]?.mark || 0; if (m) out[l.n - 1] = m; } const bytes = Array.from(out, x => x || 0); return bytes.length ? `b2.${course}.${url64(await deflate([...check('b2', course, bytes), ...bytes]))}` : null; }
export async function snapshot(log, course, lists) { const f = fold(log, lists).sections, stepsOf = l => f[`${course}/${l.id}`]?.steps, use = lists.filter(l => stepsOf(l)?.some(Boolean)).sort((a, b) => a.n - b.n); if (!use.length) return null;
  const steps = use.flatMap(stepsOf), real = steps.filter(s => s && !s.seed), top = real.reduce((a, s) => Math.max(a, s.day), 0), head = [], counts = [], back = [], low = []; let p = 0;
  varint(head, top); varint(head, use.length); for (const l of use) { varint(head, l.n - p); p = l.n; head.push(l.steps.length); }
  for (const s of steps) varint(counts, !s ? 0 : s.seed ? 1 : s.seen + 1); for (const s of real) varint(back, top - s.day); real.forEach((s, i) => { if (i % 2) low[i >> 1] |= s.s & 15; else low.push((s.s & 15) << 4); });
  const out = []; for (const column of [head, counts, back, real.map(s => s.s >> 4), low, real.map(s => s.d)]) { const z = column.length ? await deflate(column) : []; varint(out, z.length); for (const x of z) out.push(x); }
  return `s2.${course}.${url64([...check('s2', course, out), ...out])}`; }
/* → { kind, course, found, unknown }; throws on damage. unknown counts the lists that this app does not know: all of them when "courses" is
   given and does not hold the course. */
export async function open(text, lists, { now = Date.now(), courses } = {}) {
  text = String(text); const m = text.length <= MAXTEXT && text.match(LINK); if (!m) throw Error('no link'); const [, kind, course, data] = m, z = un64(data); if (url64(z) !== data) throw Error('damaged');
  const raw = kind === 'b2' ? await inflate(z, MAXLIST + 4) : z, b = raw.subarray(4); if (b.length < 1 || check(kind, course, b).some((x, i) => x !== raw[i])) throw Error('damaged');
  const byN = COURSE.test(course) && (!courses || courses.includes(course)) ? new Map(lists.map(l => [l.n, l])) : new Map(), found = {}; let unknown = 0;
  const put = (n, step) => { const l = byN.get(n); if (l) found[`${course}/${l.id}`] = l.steps.map((_, i) => step(i)); else unknown++; };
  if (kind === 'b2') { b.forEach((v, n) => { if (v > MAXSTEPS) throw Error('bad data'); if (v) put(n + 1, i => i < v ? 1 : 0); }); return { kind, course, found, unknown }; }
  const reader = b => { let i = 0; const byte = () => { if (i >= b.length) throw Error('cut off'); return b[i++]; }; return { byte, num() { let n = 0, q = 1, x; do { if (q > 2 ** 35) throw Error('bad number'); x = byte(); n += (x & 127) * q; q *= 128; } while (x > 127); return n; }, take(n) { if (n > b.length - i) throw Error('cut off'); return b.subarray(i, i += n); }, end() { if (i !== b.length) throw Error('left over'); } }; };
  const all = reader(b), column = async cap => { const n = all.num(); return n ? inflate(all.take(n), cap) : new Uint8Array(); }; // cap: the most bytes that the column can have, so a small link never unpacks to a large one
  const head = reader(await column(MAXLIST * 3 + 9)), top = head.num(), count = head.num(), rows = []; if (top > dayOf(now / 1000) + 1 || count < 1 || count > MAXLIST) throw Error('bad data'); let total = 0;
  for (let j = 0, n = 0; j < count; j++) { const gap = head.num(), k = head.byte(); n += gap; if (gap < 1 || n > MAXLIST || k < 1 || k > MAXSTEPS) throw Error('bad data'); rows.push([n, k]); total += k; } head.end();
  const a = reader(await column(total * 6)), counts = Array.from({ length: total }, a.num); a.end(); const real = counts.reduce((t, c) => t + (c > 1), 0);
  const days = reader(await column(real * 6)), back = Array.from({ length: real }, days.num); days.end(); const high = await column(real), low = await column(real + 1 >> 1), hard = await column(real); all.end();
  if (high.length !== real || low.length !== real + 1 >> 1 || hard.length !== real || back.some(x => x > top)) throw Error('bad data');
  let at = 0, r = 0; for (const [n, k] of rows) { const steps = counts.slice(at, at += k).map(c => c < 2 ? c : [high[r] * 16 + (r % 2 ? low[r >> 1] & 15 : low[r >> 1] >> 4), hard[r], c - 1, top - back[r++]]); put(n, i => steps[i] ?? 0); }
  return { kind, course, found, unknown };
}
/* ---------- progress in a file: one xAPI statement per line ---------- */
const tidy = a => { if (!Array.isArray(a) || a.length > MAXSTEPS || !a.every(isStep)) throw Error('bad steps'); return a; };
export const toLines = log => log.map(e => JSON.stringify(e)).join('\n');
export async function fromText(text) {             // a statement is rebuilt from its own fields and must come out with the same id
  const log = text.split('\n').filter(l => l.trim()).map(l => { const e = JSON.parse(l), f = { dev: devOf(e), seq: seqOf(e), at: clockOf(e) };
    const body = e.verb.id === VERB.progressed ? { ...f, section: e.object.id.slice((NS + 'list/').length), steps: tidy(e.result.extensions[STATE]) } : e.object.objectType === 'StatementRef' ? { ...f, voids: e.object.id } : { ...f, item: itemOf(e), res: resOf(e), why: whyOf(e), secs: secsOf(e) };
    const s = [uuid, previewUuid].map(id => statement(body, id)).find(s => s.id === e.id); if (!s) throw Error('changed statement'); return s; });
  if (!log.length) throw Error('empty'); return merge(log);
}
