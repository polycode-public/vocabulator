// The Dutch words that the content uses, as the app finds them for a tap.
import { expand } from '../app/core.js';
const find = text => Object.freeze((text.normalize('NFC').toLowerCase().match(/\p{L}[\p{L}’'-]*/gu) || []).map(w => w.replace(/['’-]+$/, '')));
/* The checks ask for the words of the same sentence again and again, so they are kept. They are frozen, because each caller gets the same array.
   The search for example sentences reads millions of texts one time each, so what is kept goes when it is a lot. */
const MOST = 200_000, kept = new Map();
export const wordsIn = text => { let words = kept.get(text); if (!words) { if (kept.size >= MOST) kept.clear(); kept.set(text, words = find(text)); } return words; };
export const textsOf = (l, g = 'nl') => l.title[g] ? [l.title[g], ...l.words.map(w => w.t[g]), ...l.sents.flatMap(s => [...s.t[g], ...Object.values(s.only || {}).flatMap(o => o[g] || [])].flatMap(expand)), ...(l.read ? [l.read.t[g], l.read.q[g], ...l.read.o[g]] : [])] : [];
export const headword = label => label.toLowerCase().replace(/^(de|het|een) /, '');
export const postTexts = posts => posts.flatMap(p => [...p.cite, ...p.lines.map(l => l[1]), ...p.examples.map(e => e[0]), ...p.body.flatMap(b => [...b.matchAll(/“([^”]+)”/g)].map(m => m[1]).filter(q => !p.english.includes(q))), ...p.cues.flatMap(c => (c.accept || []).flatMap(expand))]);
export const contentWords = (lists, posts) => new Set([...lists.flatMap(l => textsOf(l)), ...postTexts(posts)].flatMap(wordsIn));
export const headsOf = lists => lists.flatMap(l => l.words.filter(w => w.t.nl).map(w => ({ list: l.id, concept: w.id, word: headword(w.t.nl) })));
