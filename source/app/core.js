// Marking, progress log and sharing rules. No DOM, no network: the same file runs in the browser and in Node tests.

/* ---------- accepted-answer patterns ----------
   [a|b]  one of these, the first is the one shown to the learner ([please|] makes it optional but shown)
   {a}    optional, left out of the shown answer                                             */
export function expand(p) {
  const m = p.match(/\[([^\][{}]*)\]|\{([^\][{}]*)\}/);
  if (!m) return [p.replace(/\s+/g, ' ').trim()];
  const opts = m[1] !== undefined ? m[1].split('|') : ['', ...m[2].split('|')];
  return opts.flatMap(o => expand(p.slice(0, m.index) + o + p.slice(m.index + m[0].length)));
}
export const canonical = patterns => expand(patterns[0])[0];

/* ---------- normalising ---------- */
const NOT = { "can't": 'can not', "won't": 'will not', cannot: 'can not' }, SHORT = { "'m": ' am', "'re": ' are', "'ll": ' will', "'ve": ' have', "'d": ' would', "'s": ' is' };
const BARE = { ive: 'i have', ill: 'i will', im: 'i am', dont: 'do not', cant: 'can not', isnt: 'is not', theres: 'there is', wheres: 'where is', youre: 'you are', hes: 'he is', shes: 'she is', theyre: 'they are', weve: 'we have', youve: 'you have', theyve: 'they have' };
const BEFORE_S = new Set("it that there where what who here how he she name".split(' ')); // after any other word, 's marks an owner
const long = w => { if (NOT[w] || BARE[w]) return NOT[w] || BARE[w]; if (/n't$/.test(w)) return w.slice(0, -3) + ' not'; const m = w.match(/^(\w+)('m|'re|'ll|'ve|'d|'s)$/); return m && (m[2] !== "'s" || BEFORE_S.has(m[1])) ? m[1] + SHORT[m[2]] : w; };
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
// The words of each language. In names and ordinals a word stands at its number: "-" is a hyphen or a space, "|" parts two spellings of
// one form, and "/" parts forms that differ in grammar. "alone": a multiple that needs no count before it. "one": an article that can also
// mean one. "real": words that are one slip away from a number. persons: subject/object/possessive.
const LANG = {
  en: { names: 'zero|nought one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one twenty-two twenty-three twenty-four twenty-five twenty-six twenty-seven twenty-eight twenty-nine thirty thirty-one thirty-two thirty-three thirty-four thirty-five thirty-six thirty-seven thirty-eight thirty-nine forty forty-one forty-two forty-three forty-four forty-five forty-six forty-seven forty-eight forty-nine fifty fifty-one fifty-two fifty-three fifty-four fifty-five fifty-six fifty-seven fifty-eight fifty-nine sixty sixty-one sixty-two sixty-three sixty-four sixty-five sixty-six sixty-seven sixty-eight sixty-nine seventy seventy-one seventy-two seventy-three seventy-four seventy-five seventy-six seventy-seven seventy-eight seventy-nine eighty eighty-one eighty-two eighty-three eighty-four eighty-five eighty-six eighty-seven eighty-eight eighty-nine ninety ninety-one ninety-two ninety-three ninety-four ninety-five ninety-six ninety-seven ninety-eight ninety-nine',
    ordinals: 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth twenty-first twenty-second twenty-third twenty-fourth twenty-fifth twenty-sixth twenty-seventh twenty-eighth twenty-ninth thirtieth thirty-first thirty-second thirty-third thirty-fourth thirty-fifth thirty-sixth thirty-seventh thirty-eighth thirty-ninth fortieth forty-first forty-second forty-third forty-fourth forty-fifth forty-sixth forty-seventh forty-eighth forty-ninth fiftieth fifty-first fifty-second fifty-third fifty-fourth fifty-fifth fifty-sixth fifty-seventh fifty-eighth fifty-ninth sixtieth sixty-first sixty-second sixty-third sixty-fourth sixty-fifth sixty-sixth sixty-seventh sixty-eighth sixty-ninth seventieth seventy-first seventy-second seventy-third seventy-fourth seventy-fifth seventy-sixth seventy-seventh seventy-eighth seventy-ninth eightieth eighty-first eighty-second eighty-third eighty-fourth eighty-fifth eighty-sixth eighty-seventh eighty-eighth eighty-ninth ninetieth ninety-first ninety-second ninety-third ninety-fourth ninety-fifth ninety-sixth ninety-seventh ninety-eighth ninety-ninth hundredth',
    times: { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 }, alone: '', and: 'and', article: 'a an', one: '', suffix: 'st nd rd th', parts: 'half quarter',
    small: 'a an the some please to of for that this these do does is are am be will would so just very there here',
    hard: 'no not never without nothing who what when where why how',
    real: 'live life give gives dive hive fire fine file mine line wine pine vine hour pour tour sour foul night right light sight fight weight height even severe then tent party month mouth',
    persons: { I: 'i/me myself/my mine', you: 'you/you yourself yourselves/your yours', he: 'he/him himself/his', she: 'she/her herself/her hers', it: 'it/it itself/its', we: 'we/us ourselves/our ours', they: 'they/them themselves/their theirs' },
    pointers: { it: 'this that', they: 'these those' }, be: 'is was are were', either: '', set: ['thank you'] },
  nl: { names: 'nul één twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien twintig eenentwintig tweeëntwintig drieëntwintig vierentwintig vijfentwintig zesentwintig zevenentwintig achtentwintig negenentwintig dertig eenendertig tweeëndertig drieëndertig vierendertig vijfendertig zesendertig zevenendertig achtendertig negenendertig veertig eenenveertig tweeënveertig drieënveertig vierenveertig vijfenveertig zesenveertig zevenenveertig achtenveertig negenenveertig vijftig eenenvijftig tweeënvijftig drieënvijftig vierenvijftig vijfenvijftig zesenvijftig zevenenvijftig achtenvijftig negenenvijftig zestig eenenzestig tweeënzestig drieënzestig vierenzestig vijfenzestig zesenzestig zevenenzestig achtenzestig negenenzestig zeventig eenenzeventig tweeënzeventig drieënzeventig vierenzeventig vijfenzeventig zesenzeventig zevenenzeventig achtenzeventig negenenzeventig tachtig eenentachtig tweeëntachtig drieëntachtig vierentachtig vijfentachtig zesentachtig zevenentachtig achtentachtig negenentachtig negentig eenennegentig tweeënnegentig drieënnegentig vierennegentig vijfennegentig zesennegentig zevenennegentig achtennegentig negenennegentig',
    ordinals: 'eerste tweede derde vierde vijfde zesde zevende achtste negende tiende elfde twaalfde dertiende veertiende vijftiende zestiende zeventiende achttiende negentiende twintigste eenentwintigste tweeëntwintigste drieëntwintigste vierentwintigste vijfentwintigste zesentwintigste zevenentwintigste achtentwintigste negenentwintigste dertigste eenendertigste tweeëndertigste drieëndertigste vierendertigste vijfendertigste zesendertigste zevenendertigste achtendertigste negenendertigste veertigste eenenveertigste tweeënveertigste drieënveertigste vierenveertigste vijfenveertigste zesenveertigste zevenenveertigste achtenveertigste negenenveertigste vijftigste eenenvijftigste tweeënvijftigste drieënvijftigste vierenvijftigste vijfenvijftigste zesenvijftigste zevenenvijftigste achtenvijftigste negenenvijftigste zestigste eenenzestigste tweeënzestigste drieënzestigste vierenzestigste vijfenzestigste zesenzestigste zevenenzestigste achtenzestigste negenenzestigste zeventigste eenenzeventigste tweeënzeventigste drieënzeventigste vierenzeventigste vijfenzeventigste zesenzeventigste zevenenzeventigste achtenzeventigste negenenzeventigste tachtigste eenentachtigste tweeëntachtigste drieëntachtigste vierentachtigste vijfentachtigste zesentachtigste zevenentachtigste achtentachtigste negenentachtigste negentigste eenennegentigste tweeënnegentigste drieënnegentigste vierennegentigste vijfennegentigste zesennegentigste zevenennegentigste achtennegentigste negenennegentigste honderdste',
    times: { honderd: 100, duizend: 1e3, miljoen: 1e6, miljard: 1e9 }, alone: 'honderd duizend', and: 'en', solid: true, article: 'een', one: 'een', suffix: 'e de ste', parts: 'half halve kwart',
    small: 'de het een er dit dat deze die is zijn ben bent alstublieft alsjeblieft graag maar om van op in',
    hard: 'niet geen nooit zonder niets wie wat wanneer waar waarom hoe hoeveel',
    real: 'hier bier dier lijf wijf vijg echt zacht nacht macht wacht zien dien leven geven even regen tegen wegen eigen',
    persons: { I: 'ik/me mij/mijn', you: 'je jij u jullie/je jou u jullie/je jouw uw jullie', he: 'hij/hem/zijn', she: 'ze zij/ze haar/haar', it: '', we: 'we wij/ons/ons onze', they: 'ze zij/ze hen hun/hun' },
    pointers: { it: 'het dit dat', they: 'deze die' }, be: 'is was kost zijn waren kosten', either: 'zijn', set: ['dank u', 'dank je'] },
  es: { names: 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno|veintiún/veintiuna veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve treinta treinta-y-uno|treinta-y-un/treinta-y-una treinta-y-dos treinta-y-tres treinta-y-cuatro treinta-y-cinco treinta-y-seis treinta-y-siete treinta-y-ocho treinta-y-nueve cuarenta cuarenta-y-uno|cuarenta-y-un/cuarenta-y-una cuarenta-y-dos cuarenta-y-tres cuarenta-y-cuatro cuarenta-y-cinco cuarenta-y-seis cuarenta-y-siete cuarenta-y-ocho cuarenta-y-nueve cincuenta cincuenta-y-uno|cincuenta-y-un/cincuenta-y-una cincuenta-y-dos cincuenta-y-tres cincuenta-y-cuatro cincuenta-y-cinco cincuenta-y-seis cincuenta-y-siete cincuenta-y-ocho cincuenta-y-nueve sesenta sesenta-y-uno|sesenta-y-un/sesenta-y-una sesenta-y-dos sesenta-y-tres sesenta-y-cuatro sesenta-y-cinco sesenta-y-seis sesenta-y-siete sesenta-y-ocho sesenta-y-nueve setenta setenta-y-uno|setenta-y-un/setenta-y-una setenta-y-dos setenta-y-tres setenta-y-cuatro setenta-y-cinco setenta-y-seis setenta-y-siete setenta-y-ocho setenta-y-nueve ochenta ochenta-y-uno|ochenta-y-un/ochenta-y-una ochenta-y-dos ochenta-y-tres ochenta-y-cuatro ochenta-y-cinco ochenta-y-seis ochenta-y-siete ochenta-y-ocho ochenta-y-nueve noventa noventa-y-uno|noventa-y-un/noventa-y-una noventa-y-dos noventa-y-tres noventa-y-cuatro noventa-y-cinco noventa-y-seis noventa-y-siete noventa-y-ocho noventa-y-nueve',
    more: { 100: 'cien|ciento', 200: 'doscientos/doscientas', 300: 'trescientos/trescientas', 400: 'cuatrocientos/cuatrocientas', 500: 'quinientos/quinientas', 600: 'seiscientos/seiscientas', 700: 'setecientos/setecientas', 800: 'ochocientos/ochocientas', 900: 'novecientos/novecientas' },
    ordinals: 'primero/primera/primer segundo/segunda tercero/tercera/tercer cuarto/cuarta quinto/quinta sexto/sexta séptimo/séptima octavo/octava noveno/novena décimo/décima',
    times: { mil: 1e3, millón: 1e6, millones: 1e6 }, alone: 'mil', and: '', article: 'un', one: 'un una', suffix: 'º ª', parts: 'medio media',
    small: 'el la los las un una unos unas por favor yo nosotros tu usted lo le les de del a al que es son esta estan mi se me', hard: 'no nunca jamas sin nada quien que cuando donde cuanto', real: 'dios tras eres' },
  fr: { names: 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt vingt-et-un/vingt-et-une vingt-deux vingt-trois vingt-quatre vingt-cinq vingt-six vingt-sept vingt-huit vingt-neuf trente trente-et-un/trente-et-une trente-deux trente-trois trente-quatre trente-cinq trente-six trente-sept trente-huit trente-neuf quarante quarante-et-un/quarante-et-une quarante-deux quarante-trois quarante-quatre quarante-cinq quarante-six quarante-sept quarante-huit quarante-neuf cinquante cinquante-et-un/cinquante-et-une cinquante-deux cinquante-trois cinquante-quatre cinquante-cinq cinquante-six cinquante-sept cinquante-huit cinquante-neuf soixante soixante-et-un/soixante-et-une soixante-deux soixante-trois soixante-quatre soixante-cinq soixante-six soixante-sept soixante-huit soixante-neuf soixante-dix soixante-et-onze soixante-douze soixante-treize soixante-quatorze soixante-quinze soixante-seize soixante-dix-sept soixante-dix-huit soixante-dix-neuf quatre-vingts|quatre-vingt quatre-vingt-un/quatre-vingt-une quatre-vingt-deux quatre-vingt-trois quatre-vingt-quatre quatre-vingt-cinq quatre-vingt-six quatre-vingt-sept quatre-vingt-huit quatre-vingt-neuf quatre-vingt-dix quatre-vingt-onze quatre-vingt-douze quatre-vingt-treize quatre-vingt-quatorze quatre-vingt-quinze quatre-vingt-seize quatre-vingt-dix-sept quatre-vingt-dix-huit quatre-vingt-dix-neuf',
    ordinals: 'premier/première deuxième|second/seconde troisième quatrième cinquième sixième septième huitième neuvième dixième',
    times: { cent: 100, cents: 100, mille: 1e3, million: 1e6, millions: 1e6 }, alone: 'cent mille', and: '', article: 'un', one: 'un une', suffix: 'er ère e ème', parts: 'demi demie quart',
    small: 'le la les l un une des du de d s il te vous plait je j on nous tu ce c ca est sont a au aux que qu mon ma se me', hard: 'ne n pas jamais sans rien plus quel qui quand ou combien', real: 'cette sent' } };
const wordsOf = s => (s || '').split(' ').filter(Boolean), strips = f => s => f ? strip(s) : s;
const lexicons = {};
function lexicon(lang, flat) {                     // flat: with the accents taken off
  return lexicons[lang + flat] ??= (() => { const L = LANG[lang] || {}, f = strips(flat), names = new Map(), ordinals = new Map(), one = new Set(wordsOf(L.one)), set = s => new Set(wordsOf(s).map(f));
    const put = (map, s, n) => s.split('/').forEach((forms, i) => forms.split('|').forEach(w => { w = f(w).replace(/-/g, ' '); if (!one.has(w)) map.set(w, { n, form: "'".repeat(i) }); }));
    wordsOf(L.names).forEach((s, n) => put(names, s, n)); for (const [n, s] of Object.entries(L.more || {})) put(names, s, +n); wordsOf(L.ordinals).forEach((s, i) => put(ordinals, s, i + 1));
    const persons = new Map(); for (const [who, s] of Object.entries(L.persons || {})) s.split('/').forEach((ws, role) => wordsOf(ws).forEach(w => { const p = persons.get(w) || { who: [], roles: [] }; persons.set(w, { who: [...new Set([...p.who, who])], roles: [...p.roles, who + role] }); }));
    return { L, names, ordinals, one, persons, times: new Map(Object.entries(L.times || {}).map(([w, n]) => [f(w), n])), alone: set(L.alone), article: set(L.article), and: set(L.and), parts: set(L.parts), suffix: set(L.suffix), small: set(L.small), hard: set(L.hard), be: set(L.be), either: set(L.either),
      pointers: new Map(Object.entries(L.pointers || {}).flatMap(([who, s]) => wordsOf(s).map(w => [w, who]))) }; })();
}
const phrase = (map, ws, i) => { for (let n = Math.min(4, ws.length - i); n > 0; n--) { const v = map.get(ws.slice(i, i + n).join(' ').replace(/-/g, ' ')); if (v) return { ...v, len: n }; } return null; };
function solid(w, X) {                             // "tweehonderdvijftig" → twee, honderd, vijftig
  if (X.names.has(w) || X.times.has(w) || X.one.has(w)) return [w];
  for (const t of X.times.keys()) { const i = w.indexOf(t); if (i < 0) continue; const l = i ? solid(w.slice(0, i), X) : [], rest = w.slice(i + t.length); if (!l) continue;
    for (const r of [rest, ...[...X.and].filter(a => rest.startsWith(a) && rest !== a).map(a => rest.slice(a.length))]) { const s = r ? solid(r, X) : []; if (s) return [...l, t, ...s]; } }
  return null;
}
function readNumber(ws, i, X) {                    // the longest number that starts at word i: { key, len }
  const parts = [], ends = new Set(); for (let j = i; j < ws.length && j < i + 12; j++) { parts.push(...(X.L.solid && solid(ws[j], X) || [ws[j]])); ends.add(parts.length); }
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
  const said = new Set(want.map(t => t.w)), all = X.atoms ??= [...new Set([...X.names.keys(), ...X.ordinals.keys(), ...X.times.keys(), ...X.parts].flatMap(w => [w, w.replace(/ /g, '-'), ...w.split(' ')]))], spell = X.spell ??= Object.groupBy([...X.names].concat([...X.ordinals].map(([w, v]) => [w, { n: v.n + 'e', form: v.form }])), ([, v]) => `#${v.n}${v.form}`);
  const near = new Set(nums.flatMap(t => [t.w, ...(spell[t.k] || []).map(([w]) => w)]).flatMap(w => [w, w.replace(/ /g, '-'), ...w.split(/[ -]/)]).filter(w => w.length >= 4 && !/\d/.test(w)));
  let hit = false; const out = ws.map(w => { if (w.length < 4 || said.has(w) || /\d/.test(w) || known.has(strip(w)) || all.includes(w)) return w;
    const to = [...near].find(n => { const d = dist(strip(w), strip(n)); return d <= (n.length >= 8 ? 2 : 1) && Math.abs(w.length - n.length) <= 1 && all.every(o => strip(o) === strip(n) || dist(strip(w), strip(o)) > d); }); if (to) hit = true; return to || w; });
  if (!hit) return null; const g = tokens(out, lang); let i = 0; return g.map(t => { const n = t.w.split(' ').length, w = ws.slice(i, i + n).join(' '); i += n; return { w, k: t.k, slip: w !== t.w }; });
}
/* ---------- meaning, for the home language ---------- */
const loose = (text, lang) => { const ws = split(text).map(strip); return (lang === 'en' ? ws.map(long) : ws).join(' ').replace(/['-]/g, ' ').split(' ').filter(Boolean); };
function meaning(ts, X) {                          // the words that carry the meaning, and each person with its place among them
  const words = [], persons = []; ts.forEach((t, i) => { const next = ts[i + 1]?.k, k = t.k.replace(/^#x?/, '#').replace(/'+$/, '');
    if (X.pointers.has(t.k) && X.be.has(next)) persons.push({ who: [X.pointers.get(t.k)], roles: [X.pointers.get(t.k) + 0], at: words.length });
    else if (X.persons.has(t.k)) { if (!X.L.set?.some(p => { const [a, b] = p.split(' '); return b === t.k && i && dist(ts[i - 1].k, a) <= 1; })) persons.push({ ...X.persons.get(t.k), at: words.length, either: X.either.has(t.k) }); }
    else if (!X.small.has(t.k)) words.push({ k, hard: k[0] === '#' || X.hard.has(k) || X.parts.has(k) || /\d/.test(k) }); });
  return { words, persons }; }
// An article can stand for "one" before the same word, and the other way round.
function article(ts, want, X) { const is = k => X.article.has(k) || X.one.has(k), before = (list, test) => new Set(list.flatMap((t, i) => test(t.k) && list[i + 1] ? [list[i + 1].k] : []));
  const ones = before(want, k => k === '#1'), arts = before(want, is); return ts.filter((t, i) => { const n = ts[i + 1]?.k; return !(t.k === '#1' && arts.has(n) && !ones.has(n)); }).map((t, i, l) => is(t.k) && ones.has(l[i + 1]?.k) ? { ...t, k: '#1' } : t); }
/* A person left out is forgiven, and so is "my" for "the" beside "I". Any other difference says something about someone else.
   Someone who fills another place in the sentence is another person too: "you gave a book" for "he gave you a book". */
function samePersons(g, e, inOrder) { const meet = (a, b) => a.some(x => b.includes(x)); if (g.length === e.length && g.every((x, i) => meet(x.who, e[i].who))) return true;
  const own = x => x.either || x.who.includes('it') || (x.roles.some(r => r.endsWith('2')) && e.some(y => meet(x.who, y.who)));
  const walk = (i, j, extra, missed) => { if (extra && missed) return false; if (i === g.length) return !extra || e.slice(j).every(y => y.either);
    for (let k = j; k < e.length; k++) if (meet(g[i].roles, e[k].roles) && (!inOrder || g[i].at === e[k].at) && walk(i + 1, k + 1, extra, missed || e.slice(j, k).some(y => !y.either))) return true;
    return own(g[i]) && walk(i + 1, j, true, missed); };
  return walk(0, 0, false, false); }

export function mark(answer, patterns, { side, lang, words = [] }) {
  const X = lexicon(lang, false), F = lexicon(lang, true), hard = t => hardKey(t.k) || X.hard.has(side === 'h' ? strip(t.k) : t.k) || X.parts.has(t.k);
  const all = patterns.flatMap(expand), given = norm(answer), ws = split(answer);
  if (!given) return { res: 'no', why: 'empty', best: canonical(patterns), pairs: [] };
  const g = tokens(ws, lang), want = all.map(x => tokens(split(x), lang)), equal = (a, b, one) => a.length === b.length && a.every((t, i) => t.k === b[i].k || (one && b[i].k === '#1' && X.one.has(t.k)));
  const hit = all.find(x => norm(x) === given) ?? all.find((_, i) => equal(g, want[i]));
  if (hit) return { res: 'ok', why: 'exact', best: hit, pairs: [] };
  const flatOf = l => tokens(l.map(strip), lang, true), gf = flatOf(ws), flat = all.findIndex(x => equal(gf, flatOf(split(x)), true));
  if (flat >= 0) return { res: side === 'h' ? 'ok' : 'near', why: 'accent', best: all[flat], pairs: shown(align(g, want[flat]).pairs) };
  const known = new Set([...words.map(w => strip(norm(w))), ...F.small, ...F.hard, ...F.persons.keys(), ...F.pointers.keys(), ...wordsOf(F.L.real)]);
  let best = null;
  all.forEach((x, i) => { for (const t of [g, mend(ws, want[i], lang, known)]) if (t) { const r = align(t, want[i]); if (!best || r.cost < best.cost) best = { ...r, best: x }; } });
  const off = best.pairs.filter(p => !same(p)), out = (res, why) => ({ res, why, best: best.best, pairs: shown(best.pairs) });

  if (side === 'h') {
    const slip = (a, b) => a.k === b.k || (!a.hard && !b.hard && dist(a.k, b.k) <= (b.k.length >= 7 ? 2 : b.k.length >= 4 ? 1 : 0)), wrote = loose(answer, lang);
    for (const x of all) {
      const e = tokens(loose(x, lang), lang, true), E = meaning(e, F), who = e.map(t => t.k).filter(k => k.length >= 4 && F.persons.has(k)), typed = wrote.map(w => w.length < 3 || known.has(w) ? w : who.find(p => dist(w, p) <= 1) || w); // "yors" is "yours"
      for (const t of [tokens(typed, lang, true), mend(typed, e, lang, known)]) { if (!t) continue; const a = article(t, e, F), G = meaning(a, F), left = [...G.words];
        const every = E.words.every(w => { const i = left.findIndex(v => slip(v, w)); return i >= 0 && left.splice(i, 1); });
        const inOrder = G.words.length === E.words.length && G.words.every((w, i) => slip(w, E.words[i]));
        if (every && !left.length && (E.words.length || equal(a, e)) && samePersons(G.persons, E.persons, inOrder)) return { ...out('ok', 'meaning'), best: x }; }
    }
    return out('no', off.some(([a, b]) => !(a && b && a.k === b.k) && ((a && hard(a)) || (b && hard(b)))) ? 'sense' : 'meaning');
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
function uuid(text) {                              // 128-bit mix of the fields, laid out as a version 8 UUID (RFC 9562)
  let h = [1779033703, 3144134277, 1013904242, 2773480762]; const k = [597399067, 2869860233, 951274213, 2716044179];
  for (const c of text) { const v = c.codePointAt(0); h = h.map((x, i) => h[(i + 1) % 4] ^ Math.imul(x ^ v, k[i])); }
  for (let r = 0; r < 3; r++) h = h.map((x, i) => Math.imul(h[(i + 1) % 4] ^ (x >>> 17), k[i]) ^ h[(i + 2) % 4]);
  const x = h.map(n => (n >>> 0).toString(16).padStart(8, '0')).join(''); return `${x.slice(0, 8)}-${x.slice(8, 12)}-8${x.slice(13, 16)}-${'89ab'[parseInt(x[16], 16) & 3]}${x.slice(17, 20)}-${x.slice(20)}`;
}
const freeze = o => { Object.values(o).forEach(v => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };
export function statement({ dev, seq, at, item, res, why, secs, voids, section, steps }) {
  const base = { id: uuid([dev, seq, at, item, res, why, secs, voids, ...(section ? [section, JSON.stringify(steps)] : [])].join('|')), actor: { objectType: 'Agent', account: { homePage: NS, name: dev } } }, tail = { timestamp: new Date(at * 1000).toISOString(), version: '2.0.0' };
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
   A list is a straight line of steps in a fixed order that never changes. A step stands at a box (how well known), a count of answers and
   the day of the last one. All three export formats come from this, so a coarser one never contradicts a finer one. */
export const STEPS = ['s1-read', 's2-build', 's1-write', 's3-read', 's2-write', 's4-speak', 's3-write', 'passage-passage', 's2-read', 's4-read', 's3-build', 's4-write'];
const ALIAS = { 's2-listen': 's2-write', passage: 'passage-passage' }; // the same step, asked in the way the device allows
const GAP = [0, 1, 3, 7, 16, 35, 80];              // days until the next review; stands in for FSRS
export const dayOf = secs => Math.floor(secs / DAY), today = () => dayOf(Date.now() / 1000);
export function where(item) { const m = item.match(/^([a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2})\/([a-z]+)-(.+)\/\d+$/), i = m ? STEPS.indexOf(ALIAS[m[3]] || m[3]) : -1; return i < 0 ? null : { section: `${m[1]}/${m[2]}`, step: i }; }
const next = (s, a) => ({ box: a.res === 'ok' ? Math.min(s.box + 1, 6) : a.res === 'near' ? Math.max(1, s.box) : 0, seen: s.seen + 1, day: a.day });
export const newer = (a, b) => !b || b.seed || (a.day - b.day || a.seen - b.seen || b.box - a.box) > 0; // later day, then more answers, then the more cautious box
export const dueDay = (s, i) => s.seed ? s.day + 1 + i % 7 : s.day + GAP[s.box]; // steps known only as "reached" come back spread over a week
export function fold(log) {                        // progress is always worked out from the log
  const days = {}, all = merge(log), gone = new Set(all.filter(e => e.verb.id === VERB.voided).map(e => e.object.id)), S = {}, items = {}; let right = 0, known = 0, other = 0;
  const at = (k, i) => ((S[k] ??= STEPS.map(() => ({ answers: [], told: [] })))[i]);
  for (const e of all) { const day = dayOf(clockOf(e));
    if (e.verb.id === VERB.progressed) { e.result.extensions[STATE].forEach((x, i) => { if (x && i < STEPS.length) at(e.object.id.slice((NS + 'list/').length), i).told.push(x === 1 ? { seed: true, box: 1, seen: 0, day } : { box: x[0], seen: x[1], day: x[2] }); }); continue; }
    if (e.verb.id !== VERB.answered || gone.has(e.id)) continue;
    const res = resOf(e), item = itemOf(e), w = where(item); known++; if (res !== 'no') right++; days[e.timestamp.slice(0, 10)] = (days[e.timestamp.slice(0, 10)] || 0) + 1;
    items[item] = { last: res }; if (!w) other++; else if (whyOf(e) !== 'empty') at(w.section, w.step).answers.push({ res, day }); }
  const sections = {}; let total = other;
  for (const [k, steps] of Object.entries(S)) { const st = steps.map(({ answers, told }) => { let best = answers.length ? answers.reduce(next, { box: 0, seen: 0, day: 0 }) : null;
      for (const c of told) if (!c.seed) { const s = answers.filter(a => a.day > c.day).reduce(next, c); if (newer(s, best)) best = s; }
      return best || told.filter(c => c.seed).sort((a, b) => a.day - b.day)[0] || null; }); let mark = 0; while (st[mark]) mark++; sections[k] = { steps: st, mark }; total += st.reduce((a, x) => a + (x?.seen || 0), 0); }
  return { sections, items, days, right, known, total };
}
export const standing = log => Object.fromEntries(Object.entries(fold(log).sections).map(([k, v]) => [k, v.steps.map(s => s && (s.seed ? 1 : [s.box, s.seen, s.day]))]));
/* What an import adds: one "progressed" statement per list, holding only the steps that move this device forward. Nothing to add, nothing written. */
export function learnFrom(log, dev, found, now = Date.now()) { const mine = fold(log).sections, news = []; let moved = 0;
  for (const [section, steps] of Object.entries(found)) { const st = mine[section]?.steps || [], add = steps.map((x, i) => !x ? 0 : x === 1 ? (st[i] ? 0 : 1) : newer({ box: x[0], seen: x[1], day: x[2] }, st[i]) ? x : 0); const n = add.filter(Boolean).length; if (n) { moved += n; const r = append(log, dev, { section, steps: add }, now); log = r.log; news.push(r.event); } }
  return { log, news, moved, lists: news.length }; }
export function fingerprint(x) {                   // short stable hash for comparing two devices on screen
  const sort = v => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
  let h = 0x811c9dc5; for (const c of JSON.stringify(sort(x))) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/* ---------- first link format, still opened: every answer, so it grew without limit ----------
   Columns of small numbers, deflated, in URL-safe base64. It goes after the # of the address, which browsers never send to a server. */
const sum = b => { let h = 0x811c9dc5; for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
const MARK = 'p1.', MAXTEXT = 2e6, MAXBYTES = 8e6;
async function pipe(bytes, stream, cap = Infinity) { const w = stream.writable.getWriter(); w.write(bytes).catch(() => {}); w.close().catch(() => {}); const r = stream.readable.getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > cap) { r.cancel().catch(() => {}); throw Error('too big'); } out.push(value); } const all = new Uint8Array(n); n = 0; for (const p of out) { all.set(p, n); n += p.length; } return all; }
export async function pack(log) {
  const out = [], num = n => { while (n > 127) { out.push(n % 128 + 128); n = Math.floor(n / 128); } out.push(n); }, text = s => { const b = new TextEncoder().encode(s); num(b.length); for (const x of b) out.push(x); };
  const es = merge(log).filter(e => e.verb.id !== VERB.progressed), items = [...new Set(es.filter(e => e.result).map(itemOf))].sort(), devs = [...new Set(es.map(devOf))], hex = h => h.match(/../g).forEach(b => out.push(parseInt(b, 16)));
  text(items.join('\n')); num(devs.length);
  for (const d of devs) { const mine = es.filter(e => devOf(e) === d).sort((a, b) => seqOf(a) - seqOf(b)); let s = 0, t = 0; hex(d); num(mine.length);
    for (const e of mine) { num(seqOf(e) - s); s = seqOf(e); } for (const e of mine) { const x = clockOf(e) - t; num(x < 0 ? -x * 2 - 1 : x * 2); t = clockOf(e); }
    for (const e of mine) num(e.result ? items.indexOf(itemOf(e)) + 1 : 0); for (const e of mine) if (e.result) out.push(RES.indexOf(resOf(e)) * 16 + REASONS.indexOf(whyOf(e)), secsOf(e)); else hex(e.object.id.replace(/-/g, '')); }
  hex(sum(out)); const z = await pipe(new Uint8Array(out), new CompressionStream('deflate-raw')); let b = ''; for (const x of z) b += String.fromCharCode(x);
  return MARK + btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function unpack(link, now = Date.now()) { // throws on anything that is not a well-formed progress link
  const m = String(link).slice(0, MAXTEXT).match(/p1\.([A-Za-z0-9_-]+)/); if (!m) throw Error('no progress link');
  const all = await pipe(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), new DecompressionStream('deflate-raw'), MAXBYTES), b = all.slice(0, -4); let i = 0;
  if (all.length < 5 || [...all.slice(-4)].map(x => x.toString(16).padStart(2, '0')).join('') !== sum(b)) throw Error('damaged');
  const byte = () => { if (i >= b.length) throw Error('cut off'); return b[i++]; }, num = () => { let n = 0, k = 1, x; do { x = byte(); n += (x & 127) * k; k *= 128; if (k > 2 ** 49) throw Error('bad number'); } while (x > 127); return n; }, hex = n => Array.from({ length: n }, () => byte().toString(16).padStart(2, '0')).join('');
  const len = num(); if (i + len > b.length) throw Error('cut off'); const items = new TextDecoder().decode(b.slice(i, i += len)).split('\n'), log = [];
  if (items[0] && !items.every(x => /^[a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2}\/[a-z0-9-]{1,80}\/\d{1,4}$/.test(x))) throw Error('bad item');
  for (let d = num(); d > 0; d--) { const dev = hex(4), n = num(); if (n > b.length) throw Error('bad count'); let s = 0, t = 0; const seq = Array.from({ length: n }, () => s += num()), at = Array.from({ length: n }, () => { const x = num(); return t += x % 2 ? -(x + 1) / 2 : x / 2; }), it = Array.from({ length: n }, num);
    for (let j = 0; j < n; j++) { if (at[j] < 0 || at[j] > now / 1000 + DAY) throw Error('bad time');
      if (it[j]) { const x = byte(), secs = byte(), res = RES[x >> 4], why = REASONS[x & 15], item = items[it[j] - 1]; if (!res || !why || !item) throw Error('bad answer'); log.push(statement({ dev, seq: seq[j], at: at[j], item, res, why, secs })); }
      else { const h = hex(16); log.push(statement({ dev, seq: seq[j], at: at[j], voids: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` })); } } }
  if (i !== b.length) throw Error('left over'); return merge(log);
}
/* ---------- the two links, one per course ----------
   #b1.<course>.<data>  bookmark, for a QR code: one number per list, the furthest point.
   #s1.<course>.<data>  standing, for a message: box, answers and last day for every step.
   A checksum guards the contents. The compressed bytes themselves may differ between browsers.
   Both are bounded by the size of the course, never by how long someone has been learning. Lists go by their permanent number. */
const url64 = z => { let b = ''; for (const x of z) b += String.fromCharCode(x); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const check = (kind, course, bytes) => sum([...bytes, ...new TextEncoder().encode(kind + course)]).match(/../g).slice(0, kind === 'b1' ? 2 : 4).map(h => parseInt(h, 16));
const seal = async (kind, course, bytes) => { const c = check(kind, course, bytes); return `${kind}.${course}.${url64(await pipe(new Uint8Array([...c, ...bytes]), new CompressionStream('deflate-raw')))}`; };
const varint = (out, n) => { while (n > 127) { out.push(n % 128 + 128); n = Math.floor(n / 128); } out.push(n); };
// Both return null when there is nothing to hold yet.
export async function bookmark(log, course, lists) { const f = fold(log).sections, out = []; for (const l of lists) { const m = f[`${course}/${l.id}`]?.mark || 0; if (m) out[l.n] = m; } return out.length ? seal('b1', course, Array.from(out, x => x || 0)) : null; }
export async function snapshot(log, course, lists) { const f = fold(log).sections, use = lists.filter(l => f[`${course}/${l.id}`]?.steps.some(Boolean)).sort((a, b) => a.n - b.n), all = use.flatMap(l => f[`${course}/${l.id}`].steps), real = all.filter(s => s && !s.seed); if (!use.length) return null; const top = Math.max(0, ...real.map(s => s.day)), out = []; let p = 0;
  varint(out, top); varint(out, use.length); for (const l of use) { varint(out, l.n - p); p = l.n; } for (const s of all) out.push(!s ? 0 : s.seed ? 1 : s.box + 2); for (const s of real) varint(out, top - s.day); for (const s of real) varint(out, s.seen); return seal('s1', course, out); }
export async function open(text, lists, now = Date.now()) { // → { kind, course, found, unknown }; throws on damage
  const m = String(text).slice(0, 2e5).match(/(b1|s1)\.([a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2})\.([A-Za-z0-9_-]+)/); if (!m) throw Error('no link'); const [, kind, course, data] = m, raw = await pipe(un64(data), new DecompressionStream('deflate-raw'), 2e6), k = kind === 'b1' ? 2 : 4, b = raw.slice(k);
  if (raw.length <= k || check(kind, course, b).some((x, i) => x !== raw[i])) throw Error('damaged'); const byN = Object.fromEntries(lists.map(l => [l.n, l.id])), found = {}; let unknown = 0; const put = (n, steps) => { if (byN[n]) found[`${course}/${byN[n]}`] = steps; else unknown++; };
  if (kind === 'b1') { b.forEach((v, n) => { if (v) put(n, STEPS.map((_, i) => i < v ? 1 : 0)); }); return { kind, course, found, unknown }; }
  let i = 0; const num = () => { let n = 0, q = 1, x; do { if (i >= b.length || q > 2 ** 35) throw Error('cut off'); x = b[i++]; n += (x & 127) * q; q *= 128; } while (x > 127); return n; }, top = num(), count = num(); if (count > b.length || top > dayOf(now / 1000) + 1) throw Error('bad data');
  let p = 0; const ns = Array.from({ length: count }, () => p += num()), codes = Array.from({ length: count * STEPS.length }, () => { const c = b[i++]; if (!(c >= 0 && c <= 8)) throw Error('bad step'); return c; }), real = codes.filter(c => c > 1).length, ds = Array.from({ length: real }, () => { const d = top - num(); if (d < 0) throw Error('bad day'); return d; }), sn = Array.from({ length: real }, num); if (i !== b.length) throw Error('left over');
  let r = 0; ns.forEach((n, j) => put(n, codes.slice(j * STEPS.length, (j + 1) * STEPS.length).map(c => c < 2 ? c : [c - 2, sn[r], ds[r++]]))); return { kind, course, found, unknown };
}
/* ---------- progress in a file: one xAPI statement per line, or a saved link ---------- */
const tidy = a => { if (!Array.isArray(a) || a.length > 64 || !a.every(x => x === 0 || x === 1 || (Array.isArray(x) && x.length === 3 && x.every(n => Number.isInteger(n) && n >= 0) && x[0] < 7))) throw Error('bad steps'); return a; };
export const toLines = log => log.map(e => JSON.stringify(e)).join('\n');
export async function fromText(text) {             // a statement is rebuilt from its own fields and must come out with the same id
  if (/p1\.[A-Za-z0-9_-]/.test(text.slice(0, 200))) return unpack(text.trim());
  const log = text.split('\n').filter(l => l.trim()).map(l => { const e = JSON.parse(l), f = { dev: devOf(e), seq: seqOf(e), at: clockOf(e) };
    const s = statement(e.verb.id === VERB.progressed ? { ...f, section: e.object.id.slice((NS + 'list/').length), steps: tidy(e.result.extensions[STATE]) } : e.object.objectType === 'StatementRef' ? { ...f, voids: e.object.id } : { ...f, item: itemOf(e), res: resOf(e), why: whyOf(e), secs: secsOf(e) }); if (s.id !== e.id) throw Error('changed statement'); return s; });
  if (!log.length) throw Error('empty'); return merge(log);
}
