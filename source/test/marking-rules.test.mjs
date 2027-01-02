// The forms of a pattern, the small words that count, and the tiles of a word order step: over every list and course.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { answered, append, canonical, expand, fold, learnFrom, learnLanguage, mark, merge, snapshot, open, standing, tilesOf } from '../app/core.js';
import { answersOf, readLists, teaches } from '../build/shapes.mjs';

const json = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8')), TAG = { en: 'en-GB', nl: 'nl-NL', es: 'es-ES', fr: 'fr-FR' };
for (const tag of Object.values(TAG)) learnLanguage(json(`app/languages/${tag}.json`));
const lists = readLists(), courses = lists.flatMap(l => Object.keys(TAG).flatMap(h => Object.keys(TAG).filter(t => teaches(l, h, t)).map(t => [l, h, t])));
const res = (a, p, side, lang) => mark(a, [].concat(p), { side, lang }).res;

/** The meaning of a pattern in its shortest form: the first group of the text is opened first. */
const slow = p => { const m = p.match(/\[([^\][{}]*)\]|\{([^\][{}]*)\}/); return m ? (m[1] !== undefined ? m[1].split('|') : ['', ...m[2].split('|')]).flatMap(o => slow(p.slice(0, m.index) + o + p.slice(m.index + m[0].length))) : [p.replace(/\s+/g, ' ').trim()]; };
test('a pattern gives the same forms in the same order, for each answer of each list, and for groups in groups', () => {
  const all = [...new Set(lists.flatMap(l => l.sents.flatMap(s => [...Object.values(s.t).flat(), ...Object.values(s.only || {}).flatMap(o => Object.values(o).flat())])))];
  assert.ok(all.length > 900);
  for (const p of [...all, '[a|b [c|d]] {e}', '{x {y}} z', 'a ] b', '[|a] b', '[a', '{}', '[] q', 'a  b', '', '[a{b}c|d]']) assert.deepEqual(expand(p), slow(p), p);
  const mine = expand('[a|b] c'); mine.push('x');
  assert.deepEqual(expand('[a|b] c'), ['a c', 'b c'], 'a reader that changes its forms changes them for nobody else');
});
test('each accepted answer of each list and course is right', () => {
  let n = 0;
  for (const [l, h, t] of courses) for (const s of l.sents) for (const [side, g] of [['h', h], ['t', t]]) { const ps = answersOf(s, h, t, g); for (const v of ps.flatMap(expand)) { n++; if (mark(v, ps, { side, lang: g }).res !== 'ok') assert.fail(`${l.id} ${s.id} ${g}: ${v}`); } }
  assert.ok(n > 10000, String(n));
});

test('a small word counts where it alone says what is, and nowhere else', () => {
  for (const [a, p, r] of [
    ['I’m so glad you’re!', 'I’m so glad you’re here!', 'no'], ['I’m so glad you’re here', 'I’m so glad you’re here!', 'ok'], ['I’m glad you’re here', 'I’m so glad you’re here!', 'ok'], ['I’m so glad you’re there', 'I’m so glad you’re here!', 'no'], ['im so glad youre here', 'I’m so glad you’re here!', 'ok'],
    ['the shop is', 'The shop is there.', 'no'], ['shop is there', 'The shop is there.', 'ok'], ['who is that', 'Who is that for?', 'no'], ['how much is', 'How much is this?', 'no'], ['how much is it', 'How much is this?', 'ok'], ['how much is that', 'How much is this?', 'ok'],
    ['is no bread', 'There is no bread', 'ok'], ['i am late', 'I am very late', 'ok'], ['there is a bus', 'There is a bus here', 'ok'], ['the shop is, thanks', 'The shop is here, thanks', 'no'], ['your bill is', 'Here is your bill', 'ok']]) assert.equal(res(a, p, 'h', 'en'), r, `${a} for ${p}`);
  for (const [a, p, r] of [['de melk is', 'De melk is op', 'no'], ['melk is op', 'De melk is op', 'ok'], ['hoeveel zijn', 'Hoeveel zijn er?', 'no'], ['ik ben te laat', 'Ik ben te laat', 'ok'], ['ik ben dorst', 'Ik ben om dorst', 'ok']]) assert.equal(res(a, p, 'h', 'nl'), r, `${a} for ${p}`);
});
test('no answer that is a whole sentence of the lists is right with its last needed word left out', () => {
  let n = 0;
  for (const [l, h, t] of courses) if (['en', 'nl'].includes(h)) for (const s of l.sents) for (const v of answersOf(s, h, t, h).flatMap(expand)) { const m = v.match(/^(.*\b(?:am|is|are|’m|'m|’re|'re|’s|'s)) (here|there)[.!?]?$/i); if (!m) continue; n++; assert.equal(res(m[1], answersOf(s, h, t, h), 'h', h), 'no', `${l.id} ${s.id}: ${m[1]}`); }
  assert.ok(n > 0);
});

const big = w => /^\P{L}*\p{Lu}/u.test(w);
test('no tile tells by its capital which word comes first, in each word order step of each list and course', () => {
  const kept = new Set(); let n = 0;
  for (const [l, h, t] of courses) for (const s of l.sents) { n++; const best = x => canonical(answersOf(x, h, t, t)), { base, noise } = tilesOf(best(s), l.sents.filter(x => x !== s).map(best), canonical(answersOf(s, h, t, h)), t);
    assert.equal(base.join(' ').toLowerCase(), best(s).replace(/[¿?¡!.,]/g, '').split(/\s+/).filter(Boolean).join(' ').toLowerCase());
    for (const w of [...base, ...noise]) if (big(w)) kept.add(`${t} ${w}`); }
  // “Sorry”, “Drink”, “Ha” and “Sport” begin the question too, in the same letters, as a name does. Nothing in the two sentences tells them from “Lisa”.
  const names = new Set(Object.keys(json('content/exceptions.json').names));
  assert.ok(n > 500);
  assert.deepEqual([...kept].filter(x => { const [g, w] = x.split(' '); return !names.has(w) && !/^I(['’]|$)/.test(w) && ![...'Amerikaanse Engels Engelse Franse Hollands Ierse Nederlands Nieuwjaar T-shirt B Sorry Drink Ha Sport'.split(' ').map(x => `nl ${x}`), 'en Sorry'].includes(`${g} ${w}`); }), []);
});
test('a name keeps its capital, and so does “I”', () => {
  assert.deepEqual(tilesOf('Lisa werkt hier.', ['Waar is de winkel?'], 'Lisa works here.', 'nl-NL').base, ['Lisa', 'werkt', 'hier']);
  assert.deepEqual(tilesOf('I’m late.', ['We have bread.'], 'Ik ben te laat.', 'en-GB'), { base: ['I’m', 'late'], noise: ['have', 'bread'] });
  assert.deepEqual(tilesOf('’s Nachts is het stil.', [], 'It is quiet at night.', 'nl-NL').base, ['’s', 'nachts', 'is', 'het', 'stil']);
  assert.deepEqual(tilesOf('’s Avonds kook ik.', ['’s Nachts regent het vaak.'], 'In the evening I cook.', 'nl-NL'), { base: ['’s', 'avonds', 'kook', 'ik'], noise: ['regent', 'het'] });
  assert.deepEqual(tilesOf('Jan wil betalen. Laat hem maar!', [], 'Jan wants to pay. Let him!', 'nl-NL').base, ['Jan', 'wil', 'betalen', 'laat', 'hem', 'maar']);
});

/* ---------- two devices whose clocks differ ---------- */
const register = json('build/lists.json'), COURSE = 'en-GB-nl-NL', step = (i, res = 'ok') => answered({ item: `${COURSE}/hello-${register.find(l => l.id === 'hello').steps[i]}/1`, res, why: res === 'no' ? 'word' : 'exact' });
const say = (log, dev, at, ...bodies) => bodies.reduce((l, b, i) => append(l, dev, b, at + i * 1000).log, log), seen = log => fold(log, register).sections[`${COURSE}/hello`].steps.map(s => s?.seen || 0);
test('an answer counts one time when a link and then a file bring it to a device whose clock is behind', async () => {
  const noon = Date.UTC(2027, 0, 5, 12), HOUR = 36e5;
  for (const behind of [-3 * HOUR, 0, 3 * HOUR, 11 * HOUR]) {
    const a = say([], 'aaaaaaaa', noon, step(0), step(0, 'no'), step(1)), link = await snapshot(a, COURSE, register), clock = noon + HOUR - behind;
    let b = learnFrom([], 'bbbbbbbb', (await open(link, register, { now: clock })).found, register, clock).log;
    assert.deepEqual(standing(b, register), standing(a, register));
    const both = merge(b, a);
    assert.deepEqual(seen(both).slice(0, 2), [2, 1], `${behind / HOUR} hours behind`);
    assert.deepEqual(standing(both, register), standing(a, register), 'and both devices know the same');
    assert.equal(fold(both, register).total, 3);
    // Each device goes on. The next file brings what the link could not hold, one time.
    b = say(both, 'bbbbbbbb', clock + 1e6, step(1)); const more = say(a, 'aaaaaaaa', noon + 2e6, step(0));
    assert.deepEqual(seen(merge(b, more)).slice(0, 2), [3, 2]);
    assert.deepEqual(standing(merge(b, more), register), standing(merge(more, b), register));
  }
});
test('a link that holds more than the answers in the log keeps its own count', async () => {
  const noon = Date.UTC(2027, 0, 5, 12), a = say([], 'aaaaaaaa', noon, step(0), step(0), step(0)), b = learnFrom([], 'bbbbbbbb', (await open(await snapshot(a, COURSE, register), register, { now: noon })).found, register, noon - 36e5).log;
  assert.deepEqual(seen(merge(b, a.slice(0, 1))).slice(0, 1), [3]);
  assert.deepEqual(seen(merge(b, a.slice(0, 1), say([], 'cccccccc', noon + 864e5, step(0)))).slice(0, 1), [4], 'an answer of a later day is new');
});
