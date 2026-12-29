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
const CONTRACT = { "i'm": 'i am', "i'd": 'i would', "i've": 'i have', "i'll": 'i will', "it's": 'it is', "that's": 'that is',
  "there's": 'there is', "where's": 'where is', "isn't": 'is not', "don't": 'do not', "can't": 'can not', cannot: 'can not',
  "you'll": 'you will', "we're": 'we are', "name's": 'name is',
  ive: 'i have', ill: 'i will', im: 'i am', dont: 'do not', cant: 'can not', isnt: 'is not', theres: 'there is', wheres: 'where is' };
export const norm = s => s.normalize('NFC').toLowerCase().replace(/[’‘`´]/g, "'").replace(/œ/g, 'oe')
  .replace(/[¿?¡!.,;:«»"“”()…]/g, ' ').replace(/\s+/g, ' ').trim();
const strip = s => s.normalize('NFD').replace(/\p{M}/gu, '');
const loose = s => strip(norm(s)).split(' ').map(w => CONTRACT[w] || w).join(' ').replace(/['-]/g, ' ').split(' ').filter(Boolean);
export function dist(a, b) {                       // edit distance with adjacent swaps
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function align(a, b) {                             // word alignment: [typed, expected] pairs, null = missing or extra
  const c = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  const sub = (x, y) => x === y ? 0 : dist(x, y) <= Math.max(1, y.length / 3) ? .6 : 1.2;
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

/* ---------- marking ----------
   side 't': the language being learned. Any legal form in the patterns is right; accents and slips get a note;
             a real but different word, an ending or a missing word is wrong.
   side 'h': the home language. Meaning is what counts: articles, politeness, typos and order are forgiven;
             negation, numbers and question words are not.                                                       */
const SMALL = { en: 'a an the some please i we you it to of for my our that this these do does is are am be will would so just very there your here',
  nl: 'de het een er u je jij ik we wij jullie mijn onze uw jouw me mij dit dat deze die is zijn ben bent alstublieft alsjeblieft graag maar om van op in',
  es: 'el la los las un una unos unas por favor yo nosotros tu usted lo le les de del a al que es son esta estan mi se me',
  fr: 'le la les l un une des du de d s il te vous plait je j on nous tu ce c ca est sont a au aux que qu mon ma se me' };
const HARD = { en: 'no not never without nothing one two nine ten who what when where why how',
  nl: 'niet geen nooit zonder niets twee negen tien wie wat wanneer waar waarom hoe hoeveel',
  es: 'no nunca jamas sin nada uno dos nueve diez quien que cuando donde cuanto',
  fr: 'ne n pas jamais sans rien plus deux neuf dix qui quand ou combien quel' };
const setOf = (o, l) => new Set((o[l] || '').split(' '));

export function mark(answer, patterns, { side, lang, words = [] }) {
  const hard = setOf(HARD, lang), isHard = w => hard.has(w) || /\d/.test(w);
  const all = patterns.flatMap(expand), given = norm(answer);
  if (!given) return { res: 'no', why: 'empty', best: canonical(patterns), pairs: [] };
  const hit = all.find(x => norm(x) === given);
  if (hit) return { res: 'ok', why: 'exact', best: hit, pairs: [] };
  const flat = all.find(x => strip(norm(x)) === strip(given));
  if (flat) return { res: side === 'h' ? 'ok' : 'near', why: 'accent', best: flat, pairs: align(given.split(' '), norm(flat).split(' ')).pairs };
  let best = null;
  for (const x of all) { const r = align(given.split(' '), norm(x).split(' ')); if (!best || r.cost < best.cost) best = { ...r, best: x }; }
  const off = best.pairs.filter(([a, b]) => a !== b), out = (res, why) => ({ res, why, best: best.best, pairs: best.pairs });

  if (side === 'h') {
    const small = setOf(SMALL, lang), g = loose(answer);
    const slip = (a, b) => a === b || (!isHard(a) && !isHard(b) && dist(a, b) <= (b.length >= 7 ? 2 : b.length >= 4 ? 1 : 0));
    for (const x of all) {
      const want = loose(x), need = want.filter(w => !small.has(w) || isHard(w)), left = g.filter(w => !small.has(w) || isHard(w));
      const every = need.every(w => { const i = left.findIndex(v => slip(v, w)); return i >= 0 && left.splice(i, 1); });
      if (need.length && every && !left.length) return { ...out('ok', 'meaning'), best: x };
    }
    return out('no', off.some(([a, b]) => (a && isHard(a)) || (b && isHard(b))) ? 'sense' : 'meaning');
  }
  const sorted = s => strip(norm(s)).split(' ').sort().join(' ');
  if (all.some(x => sorted(x) === sorted(answer))) return out('no', 'order');
  const known = new Set(words.map(w => strip(norm(w))));
  const typo = ([a, b]) => {
    if (!a || !b || isHard(b)) return false;
    const p = strip(a), q = strip(b); if (p === q) return true;
    let n = 0; while (n < Math.min(p.length, q.length) && p[n] === q[n]) n++;
    const swapped = [...p].sort().join('') === [...q].sort().join('');
    if (n >= 3 && n >= q.length - 3 && !swapped) return false;        // the slip is in the ending: grammar, so it counts
    return q.length >= 4 && !known.has(p) && dist(p, q) <= (q.length >= 8 ? 2 : 1) && Math.abs(p.length - q.length) <= 1;
  };
  if (off.length <= 2 && off.every(typo)) return out('near', 'typo');
  if (off.length === 1) {
    const [a, b] = off[0];
    if (!a) return out('no', 'missing'); if (!b) return out('no', 'extra');
    const p = strip(a), q = strip(b); let n = 0; while (n < Math.min(p.length, q.length) && p[n] === q[n]) n++;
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
