// The texts for the voice, the judgement of the recogniser, the file, and the sound in the catalogue.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { partIn, readSound } from '../app/sound.js';
import { lists } from '../build/content.mjs';
import { faultsIn, siteName } from '../large/files.mjs';
import { join } from '../pipeline/audio/file.mjs';
import { forVoice, number, partsOf, spoken, staleSound, textHash, understood } from '../pipeline/audio/spoken.mjs';

const json = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8')), of = id => lists.find(l => l.id === id), heard = json('pipeline/audio/heard.json'), manifest = json('pipeline/audio/manifest.json');

test('figures, times, prices and numbers of a telephone are words for the voice', () => {
  for (const [text, want] of [['Om 14:30 uur.', 'Om half drie.'], ['Om 9.15 uur', 'Om kwart over negen.'], ['Het is 10:45', 'Het is kwart voor elf.'], ['Het is 1:00', 'Het is een uur.'], ['Om 13:20 uur komt hij', 'Om dertien uur twintig komt hij.'], ['€ 2,50', 'twee euro vijftig.'], ['Ik heb er 25', 'Ik heb er vijfentwintig.'], ['de 3e straat', 'de derde straat.'], ['de 21e dag', 'de eenentwintigste dag.'], ['nul 06 12', 'nul nul zes twaalf.'], ['gebouwd in 1250', 'gebouwd in twaalfhonderdvijftig.'], ['In 1390 was', 'In dertienhonderdnegentig was.'], ['1.250 mensen', 'duizend tweehonderdvijftig mensen.'],
    ['’s morgens', "'s morgens."], ['Mag ik een cola met ijs ?', 'Mag ik een cola met ijs?'], ['“Mooi, hè?” zei mijn zus.', 'Mooi, hè? zei mijn zus.'], ['het T-shirt', 'het T-shirt.']]) assert.equal(spoken(text), want);
  const own = json('app/languages/nl-NL.json').numbers.names.split(' '); for (let n = 2; n < own.length; n++) assert.ok(own[n].split(/[|/]/).includes(number(n)), `${n}: ${number(n)}`);
});
test('a word that the voice says wrong has another spelling for the voice alone', () => { assert.equal(forVoice('Het gele T-shirt'), 'Het gele tiesjurt.'); assert.equal(forVoice('Mijn zus is buschauffeur.'), 'Mijn zus is bus sjofeur.'); assert.equal(forVoice('De bal is van het duin gerold.'), 'De bal is van het, duin gerold.'); assert.equal(forVoice('bewaren'), 'buh waren.'); assert.equal(forVoice('verse vis'), '[[ vˈɛrsə ]] vis.'); assert.equal(forVoice('Ik wil het bewaren.'), 'Ik wil het bewaren.'); assert.equal(forVoice('De reus kijkt.'), 'De reuus kijkt.'); assert.ok(understood('koel', 'cool') && !understood('de reus', 'de reis', { isWord: () => true })); assert.equal(spoken('het T-shirt'), 'het T-shirt.'); assert.ok(!understood('het T-shirt', 'het tafelkleed')); });
test('what sounds the same in Dutch is understood, and a word that sounds like another one is not', () => {
  const words = { isWord: () => true };
  for (const [text, heard] of [['We vluchtten naar het bos.', 'We vluchten naar het bos.'], ['Hij verwoestte de brug.', 'Hij verwoeste de brug.'], ['peinzen', 'pijnzen'], ['Het ligt in de gang.', 'Het licht in de gang.'], ['Elke dag kookte ze soep.', 'Elke dag kookten ze soep.'], ['De jongens sleepten de kar.', 'De jongen sleepte de kar.'], ['De beer viste in de rivier.', 'De beervisten in de rivier.']]) assert.ok(understood(text, heard, words), text);
  for (const [text, heard] of [['de bomen', 'de bommen'], ['het dek', 'het tek'], ['het bord', 'het boord'], ['een man', 'een maan'], ['zij liepen', 'zij lopen'], ['De jongens lopen.', 'De jongen loopt.']]) assert.ok(!understood(text, heard, words), text);
  assert.equal(forVoice('het dorp'), 'het, dorp.');
});
test('the recogniser understood it when only the spelling or a figure differs, and not when it heard another word', () => {
  const rules = { isWord: w => ['ronden', 'stop', 'morgens', 'zes', 'beer', 'bier', 'mark'].includes(w), names: ['Ana', 'Marc'] };
  for (const [text, was, want] of [['Dit is mijn zus Ana.', 'Dit is mijn zus Anna.', true], ['Mijn broer Marc', 'Mijn broer Mark.', true], ['om half zes', 'Om half 6!', true], ['met nul zes', 'met 06', true], ['Mijn frisdrank', 'mijn fris drank', true], ['de caissière', 'de cassiere', true], ['Voor mij een thee, alsjeblieft.', 'Voor mij een T, alsjeblieft.', true], ['de bloes', 'de blouse', true], ['Ik eet ’s morgens brood.', 'Ik eet morgens brood.', true], ['Stopt deze bus?', 'Stop deze bus.', true], ['Neem tram twee', 'Neemt tram 2', true], ['tijdens het voetbal hard gevallen', 'tijdens het voetbalhart gevallen', true], ['O, mooi!', 'Oh, mooi!', true], ['zo’n', 'zoon', true], ['Je went eraan.', 'Je wendt eraan.', true], ['Zij is koud.', 'Zei is kout.', true], ['Er zit een roodborstje.', 'Er zit een rood borstje.', true], ['Dit is Roy.', 'Dit is Rooi.', true], ['Ze kende jouw weg in mei.', 'Ze kenden jou weg in mij.', true],
    ['naar Londen', 'naar Ronden', false], ['Ik drink geen bier.', 'Ik drink geen beer.', false], ['Zij is mijn zus.', 'Zij is mijn zes.', false], ['om half zes', 'om half 7', false], ['Hij stopt hier', 'Hij stop hier', false], ['Ik kom morgen.', 'Ik kom morgens.', false], ['Hoi', '', false]]) assert.equal(understood(text, was, rules), want, `${was} for ${text}`);
});
test('a list gives each word, each sentence and the text sentence by sentence, and the file has the place of each', () => {
  for (const l of lists.filter(l => l.title.nl)) { const parts = partsOf(l); assert.equal(new Set(parts.map(p => p.id)).size, parts.length, l.id); assert.equal(parts.filter(p => p.id.startsWith('w.')).length, l.words.length); assert.equal(parts.filter(p => /^s\d/.test(p.id)).length, l.sents.length); assert.equal(parts.filter(p => /^p\d/.test(p.id)).map(p => p.text).join(' '), l.read.t.nl.trim().replace(/\s+/g, ' '), l.id); for (const p of parts) assert.doesNotMatch(spoken(p.text), /[\d[\]{}|“”]/, p.text); }
  const file = join([['w.a', Buffer.from('one')], ['s1', Buffer.from('second')], ['p1', Buffer.from('x')], ['p2', Buffer.from('yz')]]), sound = readSound(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)), text = id => { const b = partIn(sound, id); return b && Buffer.from(b).toString(); };
  assert.deepEqual(['w.a', 's1', 'passage', 's2', 'toString'].map(text), ['one', 'second', 'xyz', null, null]);
  for (const bad of [Buffer.from('no tag in front of this file'), file.subarray(0, 30), Buffer.alloc(0)]) assert.equal(readSound(new Uint8Array(bad).buffer), null);
  assert.throws(() => join([['a', Buffer.alloc(1)], ['a', Buffer.alloc(1)]]), /two parts/);
});
test('the sounds that are made say the texts of their lists, and of each list at most one sentence is not understood', () => {
  assert.deepEqual(faultsIn(manifest), []);
  for (const e of manifest) { const id = e.name.match(/^audio\/nl-NL-(\w+)\.mp3$/)[1], h = heard[id]; assert.equal(h.sha256, e.sha256, id); assert.equal(h.text, textHash(partsOf(of(id))), id); assert.equal(e.licence, of(id).license ? 'CC-BY-NC-SA-4.0' : 'CC-BY-SA-4.0'); assert.ok(h.sentences[1] - h.sentences[0] <= 1, `${id}: ${h.sentences}`); assert.equal(h.doubts.length, h.sentences[1] - h.sentences[0] + h.words[1] - h.words[0]); }
  const sum = i => manifest.reduce((a, e) => a + heard[e.name.slice(12, -4)].sentences[i], 0); assert.ok(sum(0) / sum(1) >= .95, `${sum(0)} of ${sum(1)}`);
});

const run = (...args) => execFileSync(process.execPath, [fileURLToPath(new URL('../build/build.mjs', import.meta.url)), ...args], { stdio: 'pipe' });
test('the build takes the sound from the manifest alone, with the licence of the list', t => {
  const folder = mkdtempSync(path(tmpdir(), 'large-')), data = path(folder, 'data'), out = path(folder, 'out'), bytes = Buffer.from('not a real sound'), entry = id => ({ ...manifest[0], name: `audio/nl-NL-${id}.mp3`, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }), put = all => writeFileSync(path(data, 'large.json'), JSON.stringify(all)); t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(path(data, 'large/audio'), { recursive: true }); writeFileSync(path(data, 'large/audio/nl-NL-market.mp3'), bytes); put([entry('market'), entry('hello')]); run('--data', data, '--out', out);
  const parts = JSON.parse(readFileSync(path(out, 'catalogue.json'), 'utf8')).hasPart, sound = id => parts.find(p => p.identifier === id).encoding.find(e => e.encodingFormat === 'audio/mpeg');
  assert.deepEqual([sound('market').license, sound('hello').license].map(x => /by-nc-sa/.test(x)), [false, true]); assert.match(sound('hello').creditText, /NT2Lex/); assert.equal(sound('market').contentUrl, siteName(entry('market'))); assert.equal(sound('market').inLanguage, 'nl-NL'); const real = manifest.find(e => e.name.includes('-family.')); assert.equal(sound('family').contentUrl, siteName(real), 'a list with no file for the test has the real entry');
  assert.ok(existsSync(path(out, sound('market').contentUrl))); assert.ok(!existsSync(path(out, sound('hello').contentUrl)), 'the file of a list is not needed for the build');
});
test('a sound that says other texts than its list is refused', () => {
  const e = manifest.find(e => e.name.includes('hello')), l = of('hello'), changed = { ...l, sents: l.sents.map((s, i) => i ? s : { ...s, t: { ...s.t, nl: ['Goedemorgen!'] } }) };
  assert.equal(staleSound(e, heard.hello, l), null); assert.match(staleSound(e, heard.hello, changed), /says other texts than hello\.json/); assert.equal(staleSound(e, undefined, l), null);
});
