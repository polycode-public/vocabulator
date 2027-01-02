import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { around, checkAllotment, differs, readAllotment, recordOf, wordOf } from '../build/allotment.mjs';
import { known, lists, shape, teaches } from '../build/content.mjs';
import { checkCorrection, checkList } from '../build/records.mjs';
import { build, dataFolder } from './invented.mjs';

const a = readAllotment(), a2 = readAllotment('A2'), c = around(), K = known(), listOf = (x, id) => x.lists.find(l => l.id === id);
const seed = (change, text) => { const x = structuredClone(a); change(x); const faults = checkAllotment(x, c); assert.ok(faults.some(f => f.includes(text)), `${text}\n  got: ${faults.join('\n  ')}`); };

test('each word at A1 is in one list, is there by its parts, or is left out with a reason', () => {
  assert.deepEqual(checkAllotment(a, c), []);
  const taught = a.lists.flatMap(l => l.words).length, n = Object.values(c.levels).filter(w => w.level === 'A1').length;
  assert.equal(taught + Object.keys(a.parts).length + Object.keys(a.out).length, n + Object.keys(a.added).length); assert.equal(n, 569); assert.ok(Object.keys(a.out).length < 15); assert.equal(a.lists.length, 28); assert.equal(a.lists[0].n, 7);
});

test('each word at A2 is in one list, or has its reason, and the sets that A1 left open come first', () => {
  assert.deepEqual(checkAllotment(a2, c), []);
  const size = o => Object.keys(o).length, n = Object.values(c.levels).filter(w => w.level === 'A2').length; assert.equal(n, 1525);
  assert.equal(a2.lists.flatMap(l => l.words).length + size(a2.parts) + size(a2.earlier) + size(a2.out), n + size(a2.added)); assert.ok(size(a2.out) < 30); assert.equal(a2.lists[0].n, 35);
  const first = new Set(a2.lists.slice(0, 4).flatMap(l => l.words).map(wordOf));
  for (const w of ['januari', 'februari', 'maart', 'april', 'mei', 'juli', 'augustus', 'oktober', 'november', 'december', 'lente', 'herfst', 'groen', 'zwart', 'oranje', 'paars', 'roze', 'opa', 'jouw', 'onze']) assert.ok(first.has(w), w);
  for (const l of a2.lists) assert.ok(l.grammar, l.id);
});

test('a fault in the allotment of A2 names a word or a title that an earlier level has', () => {
  const wrong = (change, text) => { const x = structuredClone(a2); change(x); const faults = checkAllotment(x, c); assert.ok(faults.some(f => f.includes(text)), `${text}\n  got: ${faults.join('\n  ')}`); };
  wrong(x => { listOf(x, 'colours').title.en = 'New clothes'; }, 'colours: has the title “New clothes”, which another list has'); wrong(x => { listOf(x, 'colours').title.en = listOf(x, 'visit').title.en; }, 'visit: has the title');
  wrong(x => { x.added.nul = 'A reason.'; listOf(x, 'seasons').words[0].nl = 'nul'; }, '“nul” is in a list of an earlier level'); wrong(x => { x.earlier.januari = 'A reason.'; }, 'no list of an earlier level has “januari”'); wrong(x => { x.earlier.acht = ''; }, 'earlier: “acht” has no reason'); wrong(x => { delete x.earlier.acht; }, '“acht” is in no list, and nothing says why'); wrong(x => { x.parts['op tafel'] = ['op', 'stoeltje']; }, 'needs “stoeltje”');
});

test('the first lists give what each later sentence needs', () => {
  const early = new Set(a.lists.slice(0, 5).flatMap(l => l.words).map(wordOf));
  for (const w of ['ik', 'jij', 'hij', 'zij', 'zijn', 'hebben', 'de', 'het', 'een', 'geen', 'niet', 'en', 'of', 'maar', 'wie', 'wat', 'hoe', 'hoeveel', 'wanneer', 'twee', 'drie', 'vier', 'van', 'met', 'naar', 'op', 'gaan', 'kunnen', 'willen']) assert.ok(early.has(w), w);
});

test('a fault in the allotment names the list and the word', () => {
  seed(x => listOf(x, 'hello').words.pop(), 'out: “ziens” is in no list, and nothing says why'); seed(x => listOf(x, 'room').words.push(listOf(x, 'hello').words[0]), 'room (hello): “hallo” stands in hello (hello): too');
  seed(x => { listOf(x, 'hello').words[0].nl = 'winnaar'; }, 'hello (hello): “winnaar” is not a word at A1'); seed(x => { listOf(x, 'cafe').n = 8; }, 'cafe: has the number 8, and 9 comes next'); seed(x => { listOf(x, 'cafe').id = 'hello'; }, 'hello: is used twice');
  seed(x => { listOf(x, 'cafe').id = 'market'; }, 'market: has the number 1 in build/lists.json'); seed(x => { listOf(x, 'cafe').topic = 'cars'; }, 'topics.json does not have'); seed(x => { listOf(x, 'cafe').channel = 'radio'; }, 'channels.json does not have'); seed(x => { delete listOf(x, 'cafe').can.nl; }, 'cafe: has no can in "nl"');
  seed(x => listOf(x, 'health').words.pop(), 'health: has 17 words, and a list has 18 to 24'); seed(x => { for (const w of listOf(x, 'house').words) w.pos = 'noun'; }, 'house: needs nouns, verbs and other words'); seed(x => { listOf(x, 'cafe').words[0].nl = 'café'; }, 'cafe (cafe): “café” is a noun with no article');
  seed(x => { const l = listOf(x, 'numbers'), i = l.words.findIndex(w => w.nl === 'dat'), m = listOf(x, 'clothes'); m.words.push(...l.words.splice(i, 1)); }, 'clothes: teaches “dat” and “deze”, which learners mix up');
  seed(x => { listOf(x, 'shopping').words.find(w => w.nl === 'de prijs').concept = 'cost-of-it'; }, '“de prijs” has the concept “price” in another list'); seed(x => { listOf(x, 'cafe').words[0].concept = 'name'; }, 'cafe (name): the concept is “naam” in hello');
  seed(x => { delete x.added.acht; }, 'numbers (eight): “acht” is not a word at A1'); seed(x => { x.added.vier = 'A reason.'; }, 'numbers (four): “vier” is at A1 already'); seed(x => { x.added.acht = ''; }, 'added: “acht” has no reason'); seed(x => { x.added.groen = 'A reason.'; }, 'added: “groen” is in no list'); seed(x => { x.added.groen = 'A reason.'; }, 'added: has 13 words, and 12 is the most');
  seed(x => { x.parts['drie uur'] = ['drie', 'klok']; }, '“drie uur” needs “klok”'); seed(x => { x.out.faust = ''; }, 'out: “faust” has no reason'); seed(x => { x.out.huis = 'A reason.'; }, 'out: “huis” stands in house (house): too');
});

/** A record of a list, with the words of the allotment and sentences that only have the right form. */
const recordFrom = (id, more = {}) => { const l = listOf(a, id); return { id, kind: 'full', level: 'A1', topic: l.topic, channel: l.channel, courses: a.courses, license: a.license, credit: a.credit, title: l.title, can: l.can, words: l.words.map(({ from, ...w }) => w), pairs: Array.from({ length: 10 }, (_, i) => ({ id: `s${i + 1}`, en: [`Sentence ${i}`], nl: [`Zin ${i}`] })), passage: { text: { en: 'A text.', nl: 'Een tekst.' }, question: { en: 'What?', nl: 'Wat?' }, options: { en: ['a', 'b', 'c'], nl: ['a', 'b', 'c'] } }, ...more }; };
test('a written list has the words of its allotment, and a difference gives a message', () => {
  const r = recordFrom('cafe'); assert.deepEqual([checkList(r, K), differs(r, a)], [[], []]); assert.deepEqual(differs({ id: 'market' }, a), []);
  const wrong = (change, text) => { const x = structuredClone(r); change(x); assert.ok(differs(x, a).some(f => f.includes(text)), text); };
  wrong(x => x.words.pop(), 'cafe.json: has no word ["still"'); wrong(x => { x.words[0].nl = 'het cafe'; }, 'which the allotment does not give it'); wrong(x => { delete x.courses; }, 'courses must be ["en-nl"]'); wrong(x => { delete x.license; }, 'license must be'); wrong(x => { x.credit = 'Us'; }, 'credit must be'); wrong(x => { x.topic = 'city'; }, 'topic is “city”'); wrong(x => { x.title.nl = 'Het café'; }, 'title.nl differs');
  for (const l of a.lists) { const there = recordOf(l.id); if (there) assert.deepEqual(differs(there, a), [], l.id); }
});

test('a list names its courses, and with no name it is in every course of its languages', () => {
  const r = recordFrom('cafe'), l = shape(r), free = shape(recordFrom('cafe', { courses: undefined })); assert.deepEqual([teaches(l, 'en', 'nl'), teaches(l, 'nl', 'en'), teaches(l, 'en', 'fr'), teaches(l, 'en', 'en')], [true, false, false, false]); assert.ok(teaches(free, 'nl', 'en')); assert.ok(lists.slice(0, 6).every(x => x.courses === undefined && teaches(x, 'fr', 'es')));
  for (const courses of [[], ['nl'], ['en-fr'], ['en-nl', 'en-nl'], 'en-nl', ['en-en']]) assert.match(checkList({ ...r, courses }, K).join('\n'), /courses must be different courses of this list/, JSON.stringify(courses));
  for (const more of [{ credit: undefined }, { license: undefined }, { license: 'https://creativecommons.org/licenses/by-sa/4.0/' }]) assert.match(checkList(JSON.parse(JSON.stringify({ ...r, ...more })), K).join('\n'), /license must be .*by-nc-sa.*, with the source in "credit"/);
  const tip = structuredClone(r); tip.pairs[0].tips = { 'nl-en': 'x' }; assert.match(checkList(tip, K).join('\n'), /tips "nl-en" is not one of its "courses"/);
  const fix = { list: 'market', step: 's1-write', course: 'nl-NL-en-GB', direction: 'write', kind: 'none', reports: ['q3Zx0_-9AbCdEfGh'] }, at = { register: c.register, courses: ['nl-NL-en-GB'] }; assert.deepEqual(checkCorrection(fix, at, 'x'), []); assert.match(checkCorrection(fix, { ...at, taught: () => false }, 'x').join(), /course "nl-NL-en-GB" does not have market/);
});

test('the build makes the questions of the named courses alone, and the words of both languages', () => {
  const made = (more = {}) => { const out = build(dataFolder({ change: l => ({ ...l, ...more }) })); return { files: readdirSync(join(out, 'packs')).filter(f => /-harbour\./.test(f)).map(f => f.replace(/-harbour\..*/, '')).sort(), list: JSON.parse(readFileSync(join(out, 'catalogue.json'), 'utf8')).hasPart.find(p => p.identifier === 'harbour') }; };
  const one = made({ courses: ['en-qaa'] }), all = made(); assert.deepEqual(one.files, ['items-en-GB-qaa-ZZ', 'lexicon-en-GB', 'lexicon-qaa-ZZ']); assert.deepEqual(all.files, ['items-en-GB-qaa-ZZ', 'items-qaa-ZZ-en-GB', 'lexicon-en-GB', 'lexicon-qaa-ZZ']);
  assert.deepEqual(one.list.encoding.filter(e => e.about).map(e => [e.inLanguage, e.about.alternateName]), [['en-GB', 'qaa-ZZ']]);
});
