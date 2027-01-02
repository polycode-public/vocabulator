// What a voice says for the Dutch texts of a list, and whether a recogniser understood it.
import { createHash } from 'node:crypto';
import { canonical, dist } from '../../app/core.js';
import { answersOf } from '../../build/shapes.mjs';

const LOW = 'nul een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien'.split(' '), TENS = 'twintig dertig veertig vijftig zestig zeventig tachtig negentig'.split(' ');
/** A whole number in Dutch words, up to a million. */
export function number(n) {
  if (n < 20) return n === 1 ? 'één' : LOW[n];
  if (n < 100) { const one = n % 10, ten = TENS[Math.floor(n / 10) - 2]; return one ? `${LOW[one]}${/e$/.test(LOW[one]) ? 'ën' : 'en'}${ten}` : ten; }
  const over = n < 1000 ? [100, 'honderd'] : [1000, 'duizend'], many = Math.floor(n / over[0]), rest = n % over[0];
  return `${many === 1 ? '' : number(many).replace('één', 'een')}${over[1]}${rest ? (n < 1000 ? '' : ' ') + number(rest).replace('één', 'een') : ''}`;
}
const ORDER = { 1: 'eerste', 3: 'derde', 8: 'achtste' }, nth = n => ORDER[n] ?? (n < 20 ? `${LOW[n]}de` : `${number(n)}ste`);
/** The words for a time, as people say it: 9:30 is half past nine, which Dutch counts from ten. */
function time(h, m) {
  const at = n => number((n + 11) % 12 + 1).replace('één', 'een');
  if (!m) return `${number(h).replace('één', 'een')} uur`;
  if (m === 15 || m === 45) return `kwart ${m === 15 ? 'over' : 'voor'} ${at(m === 15 ? h : h + 1)}`;
  return m === 30 ? `half ${at(h + 1)}` : `${number(h).replace('één', 'een')} uur ${number(m).replace('één', 'een')}`;
}
/** The text for the voice: figures as words, one kind of apostrophe, and a stop at the end, because the voice lets its tone fall there. */
export function spoken(text) {
  const s = text.normalize('NFC').replace(/[’‘`]/g, "'").replace(/[“”„"]/g, '').replace(/\s+([,.!?;:])/g, '$1')
    .replace(/(?<![\d.,€]|€ )\b(1[1-9])(\d\d)\b(?![.,:]\d)/g, (_, h, n) => `${number(+h)}honderd${+n ? number(+n).replace('één', 'een') : ''}`) // a year is said in hundreds
    .replace(/\b(\d{1,3}(?:\.\d{3})+)\b/g, n => n.replace(/\./g, '')).replace(/\b([01]?\d|2[0-3])(?::([0-5]\d)(?: uur)?|\.([0-5]\d) uur)\b/g, (_, h, m, n) => time(+h, +(m ?? n)))
    .replace(/€\s?(\d+)(?:,(\d\d))?/g, (_, e, c) => `${number(+e).replace('één', 'een')} euro${+c ? ` ${number(+c)}` : ''}`)
    .replace(/\b(\d{1,3})(?:e|ste|de)\b/g, (_, n) => nth(+n))
    .replace(/\b0\d+\b/g, d => [...d].map(x => number(+x)).join(' ')).replace(/\d+/g, n => +n < 1e6 ? number(+n) : [...n].map(x => number(+x)).join(' ')).replace(/%/g, ' procent').replace(/\s+/g, ' ').trim();
  return /[.!?…]$/.test(s) ? s : `${s.replace(/[,;:]$/, '')}.`;
}

// Words that the voice says wrong, in a spelling that it says right. Only the voice reads these. Between [[ and ]] stand sounds, in the alphabet of espeak.
const SAY = [[/\bT-shirt/gi, 'tiesjurt'], [/\bbuschauffeur/gi, 'bus sjofeur'], [/\bwonen\b/g, 'woonen'], [/\bGeachte\b/g, 'Ge-achte'], [/\bbrengt de\b/g, 'brengt, de'], [/\bpizza/gi, 'pietsa'], [/\bterminal\b/gi, 'turminnul'], [/\bgate\b/gi, 'keet'], [/\bvwo\b/gi, 'vee wee oo'], [/\bMartín\b/g, 'Martien'], [/\bpark\b/g, 'parrk'], [/^hun\.$/, 'hunn.'], [/^hen\.$/, 'henn.'],
  [/^bewaren\.$/, 'buh waren.'], [/^bereiken\.$/, 'be-reiken.'], [/^ophangen\.$/, 'ob hangen.'], [/^het bewijs\.$/, 'het buhwijs.'], [/^het dier\.$/, 'het dierr.'], [/\breus\b/g, 'reuus'], [/\bWacht alstublieft\b/g, 'Wacht als-tu-blieft'], [/\bhijgde\b/g, 'hijchde'], [/\bheks sloot\b/g, 'heks, sloot'], [/\beend duikt\b/g, 'eend, duikt'],
  [/\bgravin\b/g, 'gra-vin'], [/zakdoek/g, 'zak-doek'], [/\btong\b/g, 'tongg'], [/\bhonger\b/g, 'honnger'], [/^de erwtensoep/, 'de erwte-soep'], [/\berwtensoep/g, 'erwten-soep'], [/\bjus smaakt/g, 'jus, smaakt'], [/broekzak/g, 'broek-zak'], [/\bvocht dapper/g, 'vocht, dapper'],
  // A t or a p before it takes the voice out of a d or a b, and then “duin” is “tuin”. A short pause keeps them apart.
  [/\b([Hh]et|niet|mocht|op) (duin|deel|dubbel|dieven|blote)\b/g, '$1, $2'],
  [/\bverse\b/g, '[[ vˈɛrsə ]]'], [/\bAisha\b/g, 'A-iesja'], [/\bChidi\b/g, 'Tjiedi'], [/\bYoussef\b/g, 'Joessef'], [/\bhet (dek|deksel|dubbeltje|dorp)\b/g, 'het, $1'], [/\brookte pijp\b/g, 'rookte, pijp'], [/\bpoort drongen\b/g, 'poort, dronngen']];
export const forVoice = text => SAY.reduce((s, [from, to]) => s.replace(from, to), spoken(text));

/** The parts of a list, in the order of the file: each word, each sentence in the form that the app shows, and the passage sentence by sentence. */
export function partsOf(l, home = 'en') {
  return [...l.words.map(w => ({ id: `w.${w.id}`, text: w.t.nl })), ...l.sents.map(s => ({ id: s.id, text: canonical(answersOf(s, home, 'nl', 'nl')) })),
    ...(l.read ? l.read.t.nl.split(/(?<=[.!?…]['’”"]?)\s+|\n+/).filter(x => x.trim()).map((text, i) => ({ id: `p${i + 1}`, text: text.trim() })) : [])];
}

/** The same texts give the same hash, so the build sees a sound that says something else than its list. */
export const textHash = parts => createHash('sha256').update(JSON.stringify(parts.map(p => [p.id, p.text]))).digest('hex');
/** What is wrong with a sound for a list, or null. `made` is what heard.json keeps of the sound that it names. */
export const staleSound = (entry, made, l) => made?.sha256 === entry.sha256 && made.text !== textHash(partsOf(l)) ? `${entry.name} says other texts than ${l.id}.json. Run node pipeline/audio/make.mjs ${l.id}` : null;

const plain = s => spoken(s).replace(/\bzo'n\b/gi, 'zoon').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
// Two spellings of one sound. The "'s" of "'s morgens" melts into the word before it, and "morgens" alone is no other word.
const SAME = { t: 'thee', bloes: 'blouse', morgens: 'smorgens', avonds: 'savonds', middags: 'smiddags', s: '', oh: 'o', keet: 'gate', geet: 'gate', veeweeoo: 'vwo', cool: 'koel', ameer: 'amir', heigde: 'hijgde', julia: 'giulia' }, sound = w => (SAME[w] ?? w).replace(/dt$|d$/, 't').replace(/oy$/, 'ooi') // at the end of a word, d sounds like t
  .replace(/ei/g, 'ij').replace(/ouw/g, 'ou').replace(/ou/g, 'au').replace(/gt$/, 'cht').replace(/(?<=[^aeiou])([dt])\1/g, '$1'); // “peinzen” and “pijnzen”, “jouw” and “jou”, “ligt” and “licht”, “vluchtten” and “vluchten”
// Nobody hears the last n of “kookten”, and the s of “jongens” melts into “sleepten”.
const end = w => w.length > 4 ? w.replace(/(?<=[^aeiou])en$/, 'e') : w;

/**
 * Did the recogniser understand it? Figures and words are one, and so are two spellings of one sound: "Mark" for "Marc", or two words written as one.
 * A few words sound the same and are spelled in two ways, and nobody can hear the t of "stopt deze" or "neem tram", because the next word begins with the same sound.
 * Another Dutch word is a fault, however near it is, because then the learner hears that word too. `isWord` says what is a Dutch word, `names` are the people of the lists.
 */
export function understood(text, heard, { isWord = () => false, names = [] } = {}) {
  const soft = ws => ws.map((w, i) => /^[dt]/.test(ws[i + 1] ?? '') ? w.replace(/t$/, '') : /^s/.test(ws[i + 1] ?? '') ? w.replace(/(?<=en)s$/, '') : w).map(end), a = soft(plain(text).map(sound)), b = soft(plain(heard).map(sound)); if (a.join('') === b.join('') || plain(text).join('') === plain(heard).join('')) return true; for (const ws of [a, b]) for (let i = ws.length; i--;) if (!ws[i]) ws.splice(i, 1); if (a.length !== b.length) return false;
  const people = new Set(names.map(n => plain(n).join('')));
  return a.every((w, i) => w === b[i] || (w[0] === b[i][0] && dist(w, b[i]) <= (w.length > 7 ? 2 : 1) && (people.has(w) || (w.length > 3 && !isWord(b[i])))));
}
