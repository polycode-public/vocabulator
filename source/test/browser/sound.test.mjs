// The recorded sound of a list. The real files are not in git, so these tests make a silent one. SOUND=<folder> takes real files, as pipeline/audio/make.mjs writes them.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readSound } from '../../app/sound.js';
import { lists as records } from '../../build/content.mjs';
import { join as fileOf } from '../../pipeline/audio/file.mjs';
import { partsOf } from '../../pipeline/audio/spoken.mjs';
import { CONTENT_SECURITY_POLICY } from '../../infra/lib/headers.mjs';
import { answers, bigSite, device, en, ENGINES, layoutFaults, lists, view } from './helper.mjs';

const hello = records.find(l => l.id === 'hello'), parts = partsOf(hello), REAL = process.env.SOUND;
// A frame of MPEG 2, layer 3, with 32 kbit/s in one channel at 22,050 samples a second. It lasts 576 samples, and all zeros after its head are silence.
const FRAME = Buffer.concat([Buffer.from([0xff, 0xf3, 0x40, 0xc0]), Buffer.alloc(100)]), frames = i => 12 + i * 2;
const LEFT_OUT = parts[3]; // the voice says this word wrong, so the file has no sound of it
const made = fileOf(parts.filter(p => p !== LEFT_OUT).map((p, i) => [p.id, Buffer.concat(Array(frames(i)).fill(FRAME))])), mp3 = REAL ? readFileSync(join(REAL, 'nl-NL-hello.mp3')) : made;
const NAME = 'audio/nl-NL-hello.mp3', file = { name: NAME, type: 'audio/mpeg', size: mp3.length, sha256: createHash('sha256').update(mp3).digest('hex'), licence: 'CC-BY-NC-SA-4.0', from: 'https://github.com/polycode-public/vocabulator/releases/download/audio-1/nl-NL-hello.mp3' };
function data() { const folder = mkdtempSync(join(tmpdir(), 'sound-')); mkdirSync(join(folder, 'large/audio'), { recursive: true }); writeFileSync(join(folder, 'large.json'), JSON.stringify([file])); if (REAL) copyFileSync(join(REAL, 'nl-NL-hello.mp3'), join(folder, 'large', NAME)); else writeFileSync(join(folder, 'large', NAME), mp3); return folder; }
const s = bigSite(data, ...ENGINES.map(([n]) => n)), sound = readSound(mp3);
/** How long a part lasts, in seconds: the file has the same number of bytes for each second. */
const lasts = id => Object.entries(sound.index).reduce((n, [k, [, length]]) => k === id || (id === 'passage' && /^p\d/.test(k)) ? n + length : n, 0) / (REAL ? 4000 : 104 * 22050 / 576);
/** Keeps what the page plays. */
const listen = () => { window.played = []; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { const one = { seconds: 0, ended: false }; window.played.push(one); this.addEventListener('ended', () => { one.ended = true; one.seconds = this.duration; }, { once: true }); return play.call(this); }; };
async function heard(page, id) { await page.waitForFunction(() => window.played.at(-1)?.ended, undefined, { timeout: 30_000 }); const { seconds } = await page.evaluate(() => window.played.at(-1)); assert.ok(Math.abs(seconds - lasts(id)) < .12, `${id}: ${seconds} s, and the part has ${lasts(id)} s`); }
const first = n => answers(...lists.find(l => l.id === 'hello').steps.slice(0, n).map(x => [`hello-${x}`, 'ok'])), open = async page => { await page.locator('.book[data-l=hello]').click(); await page.locator('#go').waitFor(); };
const ready = page => page.locator('.learnt .hear').first().waitFor();

for (const [engine, skip] of ENGINES) test(`${engine}: a lesson of “Hello” plays in Dutch with the network off, on a device with no Dutch voice`, { skip, timeout: 120_000 }, async t => {
  const { page, context } = await device(t, s, { engine, init: listen, log: first(8) });
  await open(page); await ready(page);
  await context.setOffline(true);
  await page.locator('.learnt .hear').nth(2).click();
  await heard(page, parts[2].id);
  await page.locator('#go').click();
  await page.locator('#pl').click(); // the step after the first eight is "write what you hear"
  await heard(page, 's2');
  await page.locator('#ans').fill(hello.sents[1].t.nl[0].replace(/\[([^|\]]*)[^\]]*\]/g, '$1').replace(/\{[^}]*\}/g, ''));
  await page.locator('#ok').click();
  await page.locator('#act .hear').click();
  await heard(page, 's2');
  await page.locator('#nx').click();
  await page.locator('.heard .hear').click(); // the next step is to read, and its Dutch sentence has a button
  await heard(page, await page.locator('.heard .hear').getAttribute('data-i'));
});

/** Gives the page a policy, as CloudFront does, and keeps what the policy refuses. */
const under = policy => async c => {
  await c.addInitScript(() => { window.refused = []; addEventListener('securitypolicyviolation', e => window.refused.push(`${e.effectiveDirective} ${e.blockedURI}`)); });
  await c.route(u => u.pathname === '/', async r => { const response = await r.fetch(); await r.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy } }); });
};
for (const [engine, skip] of ENGINES) test(`${engine}: a part plays under the policy of the site, and the policy refuses nothing that the app does`, { skip, timeout: 60_000 }, async t => {
  const { page } = await device(t, s, { engine, init: listen, context: { serviceWorkers: 'block' }, setup: under(CONTENT_SECURITY_POLICY) });
  await open(page); await ready(page);
  await page.locator('.learnt .hear').nth(1).click();
  await heard(page, parts[1].id);
  assert.deepEqual(await page.evaluate(() => window.refused), []);
});
test('a policy with no blob for media is found, because the part does not play under it', async t => {
  const strict = CONTENT_SECURITY_POLICY.split('; ').map(d => d.startsWith('media-src') ? d.split(' ').filter(x => x !== 'blob:').join(' ') : d).join('; ');
  assert.notEqual(strict, CONTENT_SECURITY_POLICY);
  const { page } = await device(t, s, { init: listen, context: { serviceWorkers: 'block' }, setup: under(strict) });
  await open(page); await ready(page);
  await page.locator('.learnt .hear').nth(1).click();
  await page.waitForFunction(() => window.refused.some(x => x.startsWith('media-src')));
  assert.ok(!await page.evaluate(() => window.played.at(-1)?.ended));
});

test('the button beside the text plays all its sentences', async t => {
  const { page } = await device(t, s, { init: listen, log: first(17) });
  await open(page); await ready(page);
  await page.locator('#go').click();
  await page.locator('.opts').waitFor();
  await page.locator('.heard .hear').click();
  await heard(page, 'passage');
});

test('with no recording a voice of the device speaks, and with neither there is no button and the step is one to write', async t => {
  const voice = await device(t, s, { voices: ['nl-NL'], init: listen, log: first(8), setup: c => c.route('**/large/**', r => r.abort()) });
  await open(voice.page);
  await ready(voice.page);
  await voice.page.locator('.learnt .hear').first().click();
  assert.equal(await voice.page.evaluate(() => window.spoken.at(-1).text), hello.words[0].t.nl);
  await voice.page.locator('#go').click();
  await voice.page.locator('#pl').click();
  assert.deepEqual(await voice.page.evaluate(() => [window.spoken.length, window.played.length]), [2, 0]);
  const none = await device(t, s, { log: first(8), setup: c => c.route('**/large/**', r => r.abort()) });
  await open(none.page);
  await none.page.locator('#go').click();
  await none.page.locator('.lesson h2').getByText(en('q_write', { t: 'Dutch' }), { exact: true }).waitFor();
  assert.equal(await none.page.locator('#pl, .hear:not([hidden])').count(), 0);
});

test('data saver holds the sound back, and the text of the list works', async t => {
  const { page, asked } = await device(t, s, { init: () => Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true }) }) });
  await open(page);
  await page.waitForTimeout(400);
  assert.deepEqual(asked.filter(u => u.startsWith('large/')), []);
  assert.equal(await page.locator('.hear:not([hidden])').count(), 0);
});

test('Storage shows the sound and removes it, and a lesson that waited for it goes on as a step to write', async t => {
  const { page } = await device(t, s, { log: first(8) });
  await open(page); await ready(page);
  await page.locator('#go').click();
  await page.locator('#pl').waitFor();
  await view(page, 'storage');
  assert.match(await page.locator('.parts').innerText(), new RegExp(`${en('st_audio')}: \\d+ kB`));
  const kilobytes = text => [...text.matchAll(/(\d+) kB/g)].map(m => +m[1]), list = await page.locator('#kept .li').filter({ has: page.locator('[data-d=hello]') }).innerText(), [text, sound] = kilobytes(list);
  const files = JSON.parse(readFileSync(join(s.folder, 'catalogue.json'), 'utf8')).hasPart.find(l => l.identifier === 'hello').encoding, size = of => Math.round(of.reduce((n, e) => n + e.contentSize, 0) / 1e3), isText = e => /^lexicon-(en-GB|nl-NL)|^items-en-GB-nl-NL/.test(e.name);
  assert.equal(text, size(files.filter(isText)), 'the size of a list is that of its text'); assert.equal(sound, size(files.filter(e => e.name.startsWith('audio')))); assert.ok(list.includes(`${en('st_audio')} ${sound} kB`), list);
  assert.equal(await page.locator('#kept .li').filter({ hasText: en('st_audio') }).count(), 1, 'the sound stands there one time');
  const [whole] = (await page.locator('h1').innerText()).match(/[\d.]+ [kM]B/), parts = kilobytes((await page.locator('.parts').innerText())); assert.ok(Math.abs(parts.reduce((a, n) => a + n, 0) - (whole.endsWith('MB') ? parseFloat(whole) * 1e3 : parseFloat(whole))) <= (whole.endsWith('MB') ? 51 : 2), `${whole} and ${parts}`);
  await page.locator('[data-d="-audio"]').click();
  await page.locator('[data-d="-audio"]').waitFor({ state: 'detached' });
  await view(page, 'learn');
  await page.locator('#res').click();
  await page.locator('.lesson h2').getByText(en('q_write', { t: 'Dutch' }), { exact: true }).waitFor();
});

test('the page of words plays a word of a list, also from a search', async t => {
  const { page } = await device(t, s, { init: listen });
  await open(page); await ready(page);
  await view(page, 'words');
  await page.locator('#fw').fill(hello.words[1].t.nl);
  await page.locator('.hit .hear').first().waitFor();
  const id = await page.locator('.hit .hear').first().getAttribute('data-i');
  await page.locator('.hit .hear').first().click();
  await heard(page, id);
});

test('the buttons fit beside the words and the sentences on a small phone', async t => {
  const { page } = await device(t, s, { width: 320, height: 640, log: first(8) }), look = async what => assert.deepEqual(await layoutFaults(page), [], what);
  await open(page); await ready(page);
  await look('the list');
  await page.locator('#go').click(); await page.locator('#pl').waitFor();
  await page.locator('#sk').click(); await page.locator('#act .hear').waitFor();
  await look('after an answer');
  await page.locator('#nx').click(); await page.locator('.heard .hear').waitFor();
  await look('a sentence to read');
  await view(page, 'words'); await page.locator('#wl .hear').first().waitFor();
  await look('words');
});

test('a word with no sound in the file has the button of the voice of the device, or no button', { skip: REAL && 'the real file is another one' }, async t => {
  for (const voices of [[], ['nl-NL']]) {
    const { page } = await device(t, s, { voices, init: listen }); await open(page); await ready(page);
    await page.waitForFunction(() => document.querySelectorAll('.learnt .hear:not([hidden])').length > 5);
    const button = page.locator(`.learnt .hear[data-i="${LEFT_OUT.id}"]`); assert.equal(await button.isVisible(), voices.length > 0);
    if (voices.length) { await button.click(); assert.deepEqual(await page.evaluate(() => [window.spoken.at(-1).text, window.played.length]), [LEFT_OUT.text, 0]); }
  }
});

// On a slow device the file of the sound comes while the page still reads the words, and it is opened after they stand there. The first look at the file only asks whether it is there.
const slow = () => { const match = Cache.prototype.match; let looks = 0; Cache.prototype.match = async function (...a) { const u = String(a[0]?.url ?? a[0]); await new Promise(ok => setTimeout(ok, /large\/audio/.test(u) ? looks++ && 1500 : /lexicon/.test(u) ? 500 : 0)); return match.apply(this, a); }; };
test('on a slow device a button waits until the file says that it has the word, and a word that it leaves out never gets one', { skip: REAL && 'the real file is another one' }, async t => {
  const { page } = await device(t, s, { init: slow }), left = () => page.locator(`.hear[data-i="${LEFT_OUT.id}"]:not([hidden])`).count(), shown = () => page.locator('.learnt .hear:not([hidden])').count();
  await page.evaluate(id => { window.early = 0; new MutationObserver(() => { const all = [...document.querySelectorAll('.hear:not([hidden])')]; if (all.some(b => b.dataset.i === id)) window.early++; }).observe(document.body, { childList: true, subtree: true, attributes: true }); }, LEFT_OUT.id);
  await open(page); await ready(page);
  assert.equal(await left(), 0); assert.equal(await shown(), hello.words.length - 1);
  await view(page, 'words'); await page.locator('#fw').fill(LEFT_OUT.text); await page.locator('.hit').first().waitFor();
  await page.waitForTimeout(1500); assert.equal(await left(), 0);
  await page.locator('#fw').fill(hello.words[0].t.nl); await page.locator('.hit .hear:not([hidden])').first().waitFor();
  assert.equal(await page.evaluate(() => window.early), 0);
});
