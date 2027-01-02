// The text files of the app: every language is whole, every text is in a file, and a translator's file comes back whole or not at all.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { make, parse, UI } from '../app/strings.js';
import { argsOf, problems, read } from '../text/files.mjs';
import { pseudo } from '../text/pseudo.mjs';
import { fromXliff, schemaFaults, toXliff } from '../text/xliff.mjs';

const app = f => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8'), code = app('app.js'), english = read('en');

/* ---------- the files ---------- */
/** What is wrong with the texts of one language. */
function faults(data) {
  const out = [], keys = Object.keys(english.text);
  for (const k of keys) out.push(...problems(english.text[k], data.text[k], data.tag).filter(() => english.text[k] !== '').map(p => `${k}: ${p}`));
  for (const k of Object.keys(data.text)) if (!keys.includes(k)) out.push(`${k}: the English has no such text`);
  return out;
}
test('each app language has every text, with the placeholders and the plural forms that it needs', () => {
  assert.deepEqual(readdirSync(new URL('../app/text/', import.meta.url)).sort(), UI.map(l => `${l}.json`).sort());
  for (const l of UI) assert.deepEqual(faults(read(l)), [], l);
});
test('a lost text, a strange key, another placeholder and a lost plural form are each found', () => {
  const broken = change => { const d = read('nl'); change(d.text); return faults(d); };
  assert.deepEqual(broken(x => { delete x.learn; }), ['learn: the text is missing']);
  assert.deepEqual(broken(x => { x.learn = ' '; }), ['learn: the text is missing']);
  assert.deepEqual(broken(x => { x.extra = 'x'; }), ['extra: the English has no such text']);
  assert.deepEqual(broken(x => { x.due = '{m} te herhalen'; }), ['due: the placeholder {n} is missing', 'due: the placeholder {m} is not in the English']);
  assert.deepEqual(broken(x => { x.itemsn = '{n, plural, other {#}}'; }), ['itemsn: the plural form "one" is missing, and nl-NL needs it']);
  assert.match(broken(x => { x.due = '{n te herhalen'; })[0], /^due: the text cannot be read/);
});

/* ---------- the message format ---------- */
test('a number chooses the form of its language', () => {
  const say = (l, k, v) => make(l)(k, v);
  assert.deepEqual([1, 2, 1234].map(n => say('en', 'itemsn', { n })), ['1 exercise', '2 exercises', '1,234 exercises']);
  assert.deepEqual([0, 1, 2].map(n => say('fr', 'itemsn', { n })), ['0 exercice', '1 exercice', '2 exercices']);
  assert.equal(say('nl', 'itemsn', { n: 1234 }), '1.234 oefeningen');
  assert.equal(say('en', 'no such key'), 'no such key');
});
test('the reader knows exact numbers, choices, quotes and nesting, and refuses what it does not know', () => {
  assert.deepEqual(parse("It''s '{'{x}'}'"), ["It's {", { arg: 'x' }, '}']);
  const p = parse("{n, plural, =0 {none} one {{who} has '#'#} other {{k, select, a {A} other {#}}}}")[0];
  assert.deepEqual(Object.keys(p.forms), ['=0', 'one', 'other']);
  assert.deepEqual(p.forms.one, [{ arg: 'who' }, ' has #', { hash: 'n' }]);
  assert.deepEqual([...argsOf("{n, plural, one {{who}} other {{k, select, other {}}}}")], ['n', 'who', 'k']);
  for (const bad of ['{', '{x', '}', '{}', '{n, number}', '{n, plural, one {x}}', '{n, plural, other {x}', "'{x"]) assert.throws(() => parse(bad), SyntaxError, bad);
});

/* ---------- the code ---------- */
/** The pieces of text in a program: each string and each template, with a mark in the place of an expression. */
function pieces(js) {
  const out = []; let i = 0;
  const skip = until => { while (i < js.length && !js.startsWith(until, i)) i += js[i] === '\\' ? 2 : 1; i += until.length; };
  function run(end) { let before = '';
    while (i < js.length) { const c = js[i];
      if (c === end) { i++; return; }
      if (js.startsWith('//', i)) skip('\n'); else if (js.startsWith('/*', i)) skip('*/');
      else if (c === "'" || c === '"') { const from = ++i; skip(c); out.push(js.slice(from, i - 1)); before = 'x'; }
      else if (c === '`') { i++; let s = ''; while (js[i] !== '`') { if (js.startsWith('${', i)) { i += 2; run('}'); s += '\u0000'; } else if (js[i] === '\\') { s += js.slice(i, i + 2); i += 2; } else s += js[i++]; } i++; out.push(s); before = 'x'; }
      else if (c === '/' && /[(,=:[!&|?{};>\n]|^$/.test(before)) { i++; for (let set = false; js[i] !== '/' || set; i++) { if (js[i] === '\\') i++; else if (js[i] === '[') set = true; else if (js[i] === ']') set = false; } i++; before = 'x'; }
      else if (c === '{') { i++; run('}'); before = '}'; }
      else { if (!/\s/.test(c)) before = c; i++; } } }
  run(null); return out;
}
// Names stay as they are in each language.
const NAMES = ['Polycode Limited', 'Tack, François, Desmet and Fairon (2018), NT2Lex', 'CEFRLex', 'CC BY-NC-SA 4.0', 'OpenTaal'];
/** Each text that a learner would see and that is written in the program. */
function written(js) {
  const words = s => /\p{L}{2}/u.test(s), found = [];
  for (const s of pieces(js).filter(s => /<\/?[a-z]/.test(s))) {
    for (const [, x] of s.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]*)"/g)) if (words(x)) found.push(x);
    for (const x of s.replace(/<(?:"[^"]*"|[^>"])*>/g, '\u0001').split(/[\u0000\u0001]/)) { const y = x.replace(/&\w+;/g, '').trim(); if (words(y) && !NAMES.includes(y.replace(/^, /, ''))) found.push(y); }
  }
  for (const [x] of js.matchAll(/(?:\btoast\(|\.(?:textContent|ariaLabel|placeholder|title) = )(?:'[^']+'|`[^`]+`)/g)) { const y = x.replace(/^\S+ = |\$\{(?:[^{}]|\{[^{}]*\})*\}/g, ''); if (words(y) && !y.includes('{')) found.push(x); }
  return found;
}
test('no text that a learner sees is written in the program', () => {
  assert.deepEqual(written(code), []);
  for (const [fault, seen] of [["main.innerHTML = `<p>Hello ${x}</p>`;", ['Hello']], ["a = b ? '<b>Well done</b>' : '';", ['Well done']], ['e.innerHTML = `<i aria-label="Close it">${t("x")}</i>`;', ['Close it']], ["toast('Saved');", ["toast('Saved'"]]]) assert.deepEqual(written(`${code}\n${fault}`), seen);
});
test('the page before the program starts has only texts of the English file', () => {
  const html = app('index.html').replace(/<svg.*?<\/svg>/gs, ''), known = new Set([...Object.values(english.text), 'Polycode Vocabulator']), unseen = ['title', 'style', 'script'];
  const shown = [...html.matchAll(/<(\/?[\w-]+)[^<>]*>([^<>]*\p{L}{2}[^<>]*)(?=<)/gu)].filter(([, tag]) => !unseen.includes(tag)).map(m => m[2]);
  const seen = [...shown, ...[...html.matchAll(/aria-label="([^"]+)"/g)].map(m => m[1])].map(x => x.trim());
  assert.ok(seen.length >= 3);
  for (const s of seen) assert.ok(known.has(s), s);
});
/** The keys that the program asks for: whole ones, and the starts of those that it puts together. */
function asked(js) {
  const calls = [...js.matchAll(/\b(?:t|en|make\(set\.ui\))\(((?:[^()']|'[^']*'|\([^()]*\))*)/g)].map(m => m[1].replace(/\{.*$/s, ''));
  return { whole: calls.flatMap(c => [...c.matchAll(/'(\w+)'(?!\s*\+)/g)].filter(m => !/[=!]==?\s*$/.test(c.slice(0, m.index))).map(m => m[1])), starts: calls.flatMap(c => [...c.matchAll(/'(\w+_)'\s*\+/g)].map(m => m[1])) };
}
test('each key that the program asks for is in the files, and no text is left over', () => {
  const { whole, starts } = asked(code), keys = Object.keys(english.text);
  assert.ok(whole.length > 100 && starts.length > 5);
  assert.deepEqual(whole.filter(k => !keys.includes(k)), []);
  for (const s of starts) assert.ok(keys.some(k => k.startsWith(s)), s);
  assert.deepEqual(asked("x = t('no_such');").whole, ['no_such']);
  // A key can also come from a list in the program, or from the topic or the channel of a list, also of a list that is still a draft.
  const lists = ['topics', 'channels'].flatMap(f => Object.keys(JSON.parse(readFileSync(new URL(`../content/${f}.json`, import.meta.url), 'utf8')).concepts));
  assert.deepEqual(keys.filter(k => !code.includes(`'${k}'`) && !starts.some(s => k.startsWith(s)) && !lists.includes(k) && !UI.includes(k)), []);
});
test('the layout names no left and no right', () => {
  const sides = css => css.match(/(?:margin|padding|border|inset)-(?:left|right)|[;{]\s*(?:left|right)\s*:|text-align:\s*(?:left|right)|border-(?:top|bottom)-(?:left|right)-radius|float:/g) ?? [];
  const four = css => [...css.matchAll(/(padding|margin|inset|border-radius):([^;}]+)/g)].map(m => [m[1], m[2].replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '()').trim().split(/\s+/)]).filter(([what, v]) => v.length === 4 && (what === 'border-radius' ? v[0] !== v[1] || v[2] !== v[3] : v[1] !== v[3]));
  for (const css of [app('style.css'), app('theme.css'), ...[...code.matchAll(/style="([^"]*)"/g)].map(m => m[1])]) { assert.deepEqual(sides(css), []); assert.deepEqual(four(css), []); }
  assert.equal(sides('a{margin-left:1px}b{text-align:right}').length, 2); assert.equal(four('a{padding:1px 2px 3px 4px}').length, 1);
});

/* ---------- the way to a translator and back ---------- */
test('the file for a translator is valid XLIFF 2.1, and comes back as it was', () => {
  for (const l of UI.slice(1)) {
    const other = read(l), file = toXliff(english, other, other.tag);
    assert.deepEqual(schemaFaults(file), []);
    assert.deepEqual(fromXliff(file, english), { tag: other.tag, text: other.text });
  }
  const fresh = toXliff(english, null, 'de-DE');
  assert.deepEqual(schemaFaults(fresh), []);
  assert.doesNotMatch(fresh, /<target>/);
  assert.notDeepEqual(schemaFaults(fresh.replace('<segment state="initial">', '<segment state="done">')), []);
});
test('a file with a fault is refused with a message that names the text', () => {
  const nl = read('nl'), file = toXliff(english, nl, 'nl-NL'), faultsOf = (from, to) => { assert.ok(file.includes(from), from); const r = fromXliff(file.replace(from, to), english); assert.equal(r.text, undefined); return r.faults.join('\n'); };
  assert.match(faultsOf('<target>Leren</target>', ''), /^learn: the text is missing$/);
  assert.match(faultsOf('<target>Leren</target>', '<target> </target>'), /^learn: the text is missing$/);
  assert.match(faultsOf('<unit id="learn">', '<unit id="learned">'), /learned: the app has no text with this key\nlearn: the text is missing/);
  assert.match(faultsOf('<target>Volgende herhaling <ph id="1" equiv="x" disp="{x}"/></target>', '<target>Volgende herhaling</target>'), /^nextrev: the placeholder \{x\} is missing$/);
  assert.match(faultsOf('{# stap}', '{# stap'), /^stepsn: the text cannot be read/);
  assert.match(faultsOf('<source>Learn</source>', '<source>Study</source>'), /^learn: the English has changed/);
  assert.match(faultsOf('</file>', ''), /^the file is not XLIFF 2\.1/);
  assert.match(faultsOf('version="2.1"', 'version="2.1" wrong="1"'), /^the file is not XLIFF 2\.1/);
});
test('a file that a translation program has rewritten is read', () => {
  const nl = read('nl'), file = toXliff(english, nl, 'nl-NL').replace('<target>Leren</target>', '<target><mrk id="m1" type="comment" value="check">Le</mrk><![CDATA[ren]]></target>').replace('<target>Volgende herhaling <ph id="1" equiv="x" disp="{x}"/></target>', '<target>Volgende herhaling <ph disp="x" id="1"/></target>');
  assert.deepEqual(fromXliff(file, english).text, nl.text);
});

/* ---------- the pretended language ---------- */
test('the pretended language has every text, is at least 40% longer, runs from the right, and is not on the site', () => {
  const p = pseudo(english), length = s => s.replace(/[\u202C\u202E]/g, '').length;
  assert.equal(p.dir, 'rtl'); assert.deepEqual(faults(p), []);
  for (const k of ['learn', 'ab_dev', 'is_note']) assert.ok(length(p.text[k]) >= length(english.text[k]) * 1.25 && p.text[k].includes('\u202E'), k);
  for (const w of ['Progress', 'lessons', 'a']) assert.ok(length(pseudo({ tag: 'en-GB', text: { w } }).text.w) >= w.length * 1.4, w);
  const dist = new URL('../dist/', import.meta.url);
  for (const f of readdirSync(dist, { recursive: true }).filter(f => /\.(js|json|html)$/.test(f) && !f.startsWith('packs'))) assert.doesNotMatch(readFileSync(new URL(f, dist), 'utf8'), /\u202E|pseudo/, f);
});
