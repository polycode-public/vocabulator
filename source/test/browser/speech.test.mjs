// The speaking step: the ways to listen, one after the other, our own model on the device, and the microphone.
// The real model is not in git, so these tests have a small stand-in for it. SPEECH=<folder with the files of the manifest, as large/try.mjs keeps them> and SPOKEN=<an MP3 or WAV of "Tot ziens, en bedankt!"> take the real one.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { make } from '../../app/strings.js';
import { serve } from '../../large/stand-in.mjs';
import { serve as plain } from '../../smoke/server.mjs';
import { answers, bigSite, device, en, ENGINES, fullSite, layoutFaults, lists, view } from './helper.mjs';

const { SPEECH, SPOKEN } = process.env, SENTENCE = 'Tot ziens, en bedankt!';
/* The stand-in has the three programs and the folder of a model. It says what its config.json tells it to say, and only when it got a sound of the right kind. */
const TRANSFORMERS = `export const env = { backends: { onnx: { wasm: {} } } };
export async function pipeline(task, model, options) {
  const get = async f => { const r = await env.fetch(env.localModelPath + model + '/' + f); if (!r.ok) throw Error('no ' + f); return r; }, { says } = await (await get('config.json')).json();
  await import(env.backends.onnx.wasm.wasmPaths.mjs); const weights = await (await get('onnx/model.onnx')).arrayBuffer(); if (weights.byteLength < 1e6 || env.backends.onnx.wasm.wasmBinary.byteLength !== 8) throw Error('the files are not whole');
  return async (audio, { language }) => { if (says === 'FAIL') throw Error('planted'); const seconds = audio.length / 16000, loud = Math.max(...audio.subarray(0, 48000)); return { text: audio instanceof Float32Array && seconds > .5 && seconds < 13 && loud > .05 && language === 'nl' ? says : '' }; }; }`;
const noise = Buffer.from(Array.from({ length: 1.2e6 }, (_, i) => createHash('sha256').update(String(i >> 5)).digest()[i & 31]));
function standIn(says) { const folder = mkdtempSync(join(tmpdir(), 'speech-')), list = [];
  for (const [name, bytes, gzip] of [['transformers.js', Buffer.from(TRANSFORMERS)], ['ort-wasm-simd-threaded.mjs', Buffer.from('export default 1;')], ['ort-wasm-simd-threaded.wasm', Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])], ['fake/config.json', Buffer.from(JSON.stringify({ says }))], ['fake/onnx/model.onnx', noise, true]]) {
    const at = join(folder, 'large/speech', name), body = gzip ? gzipSync(bytes) : bytes; mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, body); list.push({ name: `speech/${name}`, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), ...(gzip && { gzip: body.length }) }); }
  writeFileSync(join(folder, 'large.json'), JSON.stringify(list)); return folder; }
const names = ENGINES.map(([n]) => n), good = SPEECH ? fullSite(...names) : bigSite(() => standIn(SENTENCE), ...names), other = bigSite(() => standIn('Tot ziens, mijn hond!')), broken = bigSite(() => standIn('FAIL'));
if (SPEECH) test('the real files go to the site', () => cpSync(join(SPEECH, 'large'), join(good.folder, 'large'), { recursive: true }));

/** A pretended microphone that plays a sound one time. It counts how often the page asked, and keeps the tracks. */
const microphone = sound => `window.mic = { asked: 0, tracks: [] }; Object.defineProperty(Navigator.prototype, 'mediaDevices', { get: () => ({ getUserMedia: async () => { window.mic.asked++; const c = new AudioContext(), to = c.createMediaStreamDestination(); await Promise.race([c.resume(), new Promise(ok => setTimeout(ok, 1000))]); let from;
  if (${!!sound}) { from = c.createBufferSource(); from.buffer = await c.decodeAudioData(Uint8Array.from(atob('${sound ?? ''}'), x => x.charCodeAt(0)).buffer); } else { from = c.createOscillator(); from.frequency.value = 220; }
  from.connect(to); from.start(c.currentTime + .4); if (from.frequency) from.stop(c.currentTime + 1.6); window.mic.tracks.push(...to.stream.getTracks()); return to.stream; } }) });`;
/* Firefox starts no sound on a machine without a sound card, as in CI. There the page gets the samples from this in place of the sound graph, and the rest is the same. SOUND_CARD=1 says that the machine has one. */
const noCard = sound => `{ window.mic = { asked: 0, tracks: [] }; Object.defineProperty(Navigator.prototype, 'mediaDevices', { get: () => ({ getUserMedia: async () => { window.mic.asked++; const track = { readyState: 'live', stop() { this.readyState = 'ended'; }, addEventListener() {} }; window.mic.tracks.push(track); return { getTracks: () => [track] }; } }) });
  const samples = (async () => { if (!${!!sound}) return Float32Array.from({ length: 48000 * 4 }, (_, i) => i > 19200 && i < 76800 ? .5 * Math.sin(i / 35) : 0); const b = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(Uint8Array.from(atob('${sound ?? ''}'), x => x.charCodeAt(0)).buffer), out = new Float32Array(b.length + 48000 * 3); out.set(b.getChannelData(0), 19200); return out; })();
  window.AudioContext = class { constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = {}; this.audioWorklet = { addModule: async () => {} }; } async resume() {} async close() {} createMediaStreamSource() { return { connect: n => n.feed(), disconnect() {} }; } };
  window.AudioWorkletNode = class { constructor() { this.port = {}; } connect() {} async feed() { const all = await samples; for (let i = 0; i < all.length; i += 4800) { await new Promise(ok => setTimeout(ok, 20)); this.port.onmessage?.({ data: all.slice(i, i + 4800) }); } } }; }`;
const SOUND = SPOKEN && readFileSync(SPOKEN).toString('base64'), refused = `window.mic = { asked: 0, tracks: [] }; Object.defineProperty(Navigator.prototype, 'mediaDevices', { get: () => ({ getUserMedia: async () => { window.mic.asked++; throw new DOMException('no', 'NotAllowedError'); } }) });`;
/** A pretended recogniser of the browser. `how` is what it does: a text, or the name of an error. */
const recogniser = how => `window.started = []; window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.started.push(!!this.processLocally); const how = ${JSON.stringify(how)}; setTimeout(() => how.error ? this.onerror({ error: how.error }) : this.onresult({ results: [[{ transcript: how.text }]] }), 20); } };`;
const none = 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition;', log = () => answers(...lists.find(l => l.id === 'hello').steps.slice(0, 4).map(x => [`hello-${x}`, 'ok'])); // the next step is to speak the second sentence
const speakStep = async page => { await page.locator('.book[data-l=hello]').click(); await page.locator('#go').click(); await page.locator('.lesson h2').getByText(en('q_speak'), { exact: true }).waitFor(); };
async function getModel(page) { await page.locator('#sp summary').click(); await page.locator('[data-m=get]').click(); await page.locator('#mic').waitFor({ timeout: 60_000 }); }
const LONG = { timeout: 90_000 };

for (const [engine, skip] of ENGINES) test(`${engine}: a Dutch sentence is recognised with the network off, the microphone is off after it, and no request holds the sound`, { skip, timeout: 240_000 }, async t => {
  const web = await plain(good.folder); t.after(() => web.close().catch(() => {}));
  const { page, context, asked } = await device(t, { ...good, url: web.url }, { engine, init: none + (engine === 'firefox' && !process.env.SOUND_CARD ? noCard : microphone)(SOUND), log: log() }), sent = []; page.on('request', r => { if (r.method() !== 'GET' || r.postData()) sent.push(`${r.method()} ${r.url()}`); });
  await page.evaluate(async () => { const { active } = await navigator.serviceWorker.ready; if (active.state !== 'activated') await new Promise(ok => active.addEventListener('statechange', ok, { once: true })); });
  await page.reload(); await page.locator('.book').first().waitFor();
  await speakStep(page);
  assert.deepEqual(asked.filter(u => u.startsWith('large/speech/')), [], 'nothing of the model comes before the learner asks');
  assert.match(await page.locator('#sp').textContent(), /download of [\d.]+ [kM]B.*1 GB of free memory/);
  await getModel(page);
  // With no network the server is gone. Firefox under test refuses each request of a page that is told to be offline, those to the service worker too.
  await web.close(); if (engine !== 'firefox') await context.setOffline(true);
  assert.equal(await page.evaluate(() => window.mic.asked), 0, 'the microphone is asked for at the first tap');
  const before = asked.length; await page.locator('#mic').click();
  await page.locator('#match').waitFor(LONG);
  assert.equal(await page.locator('#match').innerText(), SENTENCE);
  assert.ok((await page.locator('#mark').innerText()).includes(en('sp_all')));
  assert.deepEqual(await page.evaluate(() => [window.mic.asked, window.mic.tracks.map(t => t.readyState)]), [1, ['ended']]);
  assert.equal(await page.locator('.fb').count(), 0, 'the learner gives the mark');
  await page.locator('#y').click(); await page.locator('.fb.ok').waitFor();
  assert.deepEqual(asked.slice(before).filter(u => !u.startsWith('speech/') && !u.startsWith('large/speech/') && !u.startsWith('mic.js') && !u.startsWith('packs/') && !/[\da-f]{8}-[\da-f]{4}-/.test(u)), []); // the last is the address of a sound in memory
  assert.deepEqual(sent.filter(x => !/signal\/count$/.test(x)), []);
});

test('what the model heard is shown beside the sentence, and nothing is wrong until the learner says so', async t => {
  const { page } = await device(t, other, { init: none + microphone(), log: log() });
  await speakStep(page); await getModel(page); await page.locator('#mic').click(); await page.locator('#match').waitFor(LONG);
  assert.deepEqual(await page.locator('#match ins').allInnerTexts(), ['tot', 'ziens']);
  assert.ok((await page.locator('#mark').innerText()).includes(en('sp_some', { a: 2, b: 4 })));
  assert.deepEqual(await layoutFaults(page), []);
  await page.locator('#n').click(); await page.locator('.fb.no').waitFor();
});

test('each way to listen gives place to the next one when it fails, with no message, and the last is the learner alone', async t => {
  const local = `SpeechRecognition.available = async () => 'available'; Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ brands: [{ brand: 'Google Chrome' }] }) });`;
  const { page } = await device(t, broken, { init: recogniser({ error: 'network' }) + local + microphone(), log: log() });
  await view(page, 'more'); await page.locator('#on').check(); await page.locator('[data-m=get]').click(); await page.locator('#main').getByText(en('sp_ready'), { exact: true }).waitFor();
  await view(page, 'learn'); await speakStep(page); await page.locator('#mic').click(); await page.locator('#y').waitFor(LONG);
  assert.deepEqual(await page.evaluate(() => [window.started, window.mic.asked]), [[true, false], 1], 'on the device, then the model, then the service');
  assert.equal(await page.locator('#mark').innerText(), SENTENCE); assert.equal(await page.locator('.toast').count(), 0);
  // The next speaking step does not try them again.
  await page.locator('#n').click(); await page.locator('#nx').click();
  for (let i = 0; i < 9 && !await page.locator('#self').count(); i++) { await page.locator('#sk').click(); await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); }
  assert.equal(await page.locator('#mic').count(), 0); await page.locator('#self').click(); await page.locator('#y').waitFor();
});

test('a browser that recognises on the device marks as before, and a word that it did not understand is no fault', async t => {
  const local = `SpeechRecognition.available = async () => 'available'; Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ brands: [{ brand: 'Google Chrome' }] }) });`;
  const right = await device(t, good, { init: recogniser({ text: 'tot ziens en bedankt' }) + local, log: log() });
  await speakStep(right.page); await right.page.locator('#mic').click(); await right.page.locator('.fb.ok').waitFor();
  const wrong = await device(t, good, { init: recogniser({ text: 'tot ziens mijn hond' }) + local, log: log() });
  await speakStep(wrong.page); await wrong.page.locator('#mic').click(); await wrong.page.locator('#match').waitFor(); assert.equal(await wrong.page.locator('.fb').count(), 0);
});

test('the sound goes to a company only after a consent that says so, with its name when that is known, and Settings takes the consent back', async t => {
  for (const [brand, company] of [['Google Chrome', ', Google'], ['Microsoft Edge', ', Microsoft'], ['Some Browser', '']]) {
    const { page } = await device(t, good, { init: recogniser({ text: 'tot ziens en bedankt' }) + `Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ brands: [{ brand: '${brand}' }] }) });`, log: log() });
    await speakStep(page); assert.equal(await page.locator('#mic').count(), 0);
    await page.locator('#sp summary').click(); await page.getByText(en('sp_online', { c: company }), { exact: true }).waitFor();
    await page.locator('#allow').click(); await page.locator('#mic').waitFor(); assert.deepEqual(await page.evaluate(() => window.started), []);
    await view(page, 'more'); await page.getByText(en('allowonline', { c: company }), { exact: true }).waitFor(); await page.locator('#on').uncheck();
    await page.waitForTimeout(200); await page.reload(); await page.locator('#nav a').first().waitFor(); await page.evaluate(() => { location.hash = 'lesson'; }); await page.locator('#self').waitFor(); assert.equal(await page.locator('#mic').count(), 0);
  }
});

test('a refused microphone leads to the last way with one plain line', async t => {
  const { page } = await device(t, good, { init: none + refused, log: log() });
  await speakStep(page); await getModel(page); await page.locator('#mic').click(); await page.locator('#y').waitFor();
  assert.equal(await page.locator('#mark').innerText(), `${en('sp_nomic')}\n\n${SENTENCE}`);
});

test('silence is no failure: the learner can speak again', async t => {
  const { page } = await device(t, good, { init: none + microphone().replace('from.start(', 'from.frequency.value = 0; from.start('), log: log() });
  await speakStep(page); await getModel(page); await page.locator('#mic').click(); await page.waitForFunction(x => document.querySelector('#mic')?.textContent === x, en('sp_end')); await page.locator('#mic').click();
  await page.locator('#how').getByText(en('sp_none'), { exact: true }).waitFor(); assert.equal(await page.locator('#mic').innerText(), en('rec')); assert.ok(await page.locator('#mic').isEnabled());
});

test('data saver holds the model back', async t => {
  const { page, asked } = await device(t, good, { init: none + microphone() + `Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true }) });`, log: log() });
  await speakStep(page); await page.locator('#sp summary').click(); await page.getByText(en('sp_saver'), { exact: true }).waitFor();
  assert.equal(await page.locator('[data-m=get]').count(), 0); assert.deepEqual(asked.filter(u => u.startsWith('large/')), []);
});

test('a model that closed the page does not start by itself at the next visit, and the page says why', async t => {
  const { page } = await device(t, good, { init: none + microphone(), log: log() });
  await speakStep(page); await getModel(page);
  // A page that ends by itself takes its mark away. A page that is killed cannot.
  await page.locator('#mic').click(); await page.locator('#match').waitFor(LONG); assert.equal(await page.evaluate(() => localStorage.speech), 'open');
  await page.reload(); await page.locator('#nav a').first().waitFor(); assert.equal(await page.evaluate(() => localStorage.speech), undefined);
  await page.addInitScript(() => { if (!sessionStorage.killed) { sessionStorage.killed = 1; localStorage.speech = 'open'; } }); await page.reload(); await page.locator('#nav a').first().waitFor();
  await page.evaluate(() => { location.hash = 'lesson'; }); await page.getByText(en('sp_closed'), { exact: true }).waitFor(); assert.equal(await page.locator('#mic').count(), 0);
  await page.locator('[data-m=again]').click(); await page.locator('#mic').waitFor();
});

test('Storage shows the model and removes it, and the speaking step works without it', async t => {
  const { page } = await device(t, good, { init: none + microphone(), log: log() });
  await speakStep(page); await getModel(page); await view(page, 'storage');
  assert.match(await page.locator('.parts').innerText(), new RegExp(`${en('st_model')}: [\\d.]+ [kM]B`));
  await page.locator('[data-d="-model"]').click(); await page.locator('[data-d="-model"]').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => caches.has('vocabulator-speech')), false);
  await view(page, 'learn'); await page.locator('#res').click(); await page.locator('#self').waitFor(); assert.equal(await page.locator('#mic').count(), 0);
});

test('a download that is cut goes on where it was, also after the page was closed', async t => {
  const web = await serve(name => name ? readFile(join(other.folder, name)).catch(() => null) : null, { cuts: [1e9, 1e9, 1e9, 1e9, 400_000, 300_000] }), big = JSON.parse(readFileSync(join(other.folder, 'speech/files.json'), 'utf8')).at(-1).path; t.after(() => web.close());
  const s = { ...other, url: `${web.url}index.html` }, { page } = await device(t, s, { init: none + microphone(), log: log() }), ranges = () => web.asked.filter(a => a.name === big).map(a => a.range);
  await speakStep(page); await page.locator('#sp summary').click(); await page.locator('[data-m=get]').click();
  for (let i = 0; i < 100 && ranges().length < 1; i++) await page.waitForTimeout(50); await page.waitForTimeout(400);
  await page.reload(); await page.locator('#nav a').first().waitFor(); // the download goes on by itself
  for (let i = 0; i < 200 && !await page.evaluate(b => caches.open('vocabulator-speech').then(c => c.match(new URL(b, document.baseURI).href)).then(x => !!x), big); i++) await page.waitForTimeout(100);
  await page.evaluate(() => { location.hash = 'lesson'; }); await page.locator('#mic').waitFor();
  assert.equal(ranges()[0], undefined); assert.match(ranges()[1], /^bytes=[1-9]\d+-$/); assert.ok(ranges().length >= 3, ranges().join());
  assert.equal(await page.evaluate(() => caches.open('vocabulator-speech').then(c => c.keys()).then(ks => ks.filter(k => k.url.includes('.part')).length)), 0);
});

for (const ui of ['nl', 'es', 'fr']) test(`${ui}: the offer of the model fits on a small phone`, async t => {
  const { page } = await device(t, good, { width: 320, height: 640, init: recogniser({ text: 'x' }) + microphone(), log: log() }), words = make(ui);
  await view(page, 'more'); await page.locator('#su').selectOption(ui); await page.locator('h1').getByText(words('settings'), { exact: true }).waitFor(); assert.deepEqual(await layoutFaults(page), []);
  await view(page, 'learn'); await page.locator('.book[data-l=hello]').click(); await page.locator('#go').click(); await page.locator('#sp summary').click(); assert.deepEqual(await layoutFaults(page), []);
});
