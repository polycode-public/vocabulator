// What the browser tests share: the built site on a local address, and a device that opens it.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before } from 'node:test';
import * as playwright from 'playwright';
import * as C from '../../app/core.js';
import { make } from '../../app/strings.js';
import { serve } from '../../smoke/server.mjs';

export const dist = new URL('../../dist/', import.meta.url), en = make('en'), COURSE = 'en-GB-nl-NL';
export const lists = JSON.parse(readFileSync(new URL('../../build/lists.json', import.meta.url), 'utf8'));
export const catalogue = () => JSON.parse(readFileSync(new URL('catalogue.json', dist), 'utf8'));
/** The engines on this machine. A test for each engine says which one is not there. */
export const ENGINES = ['chromium', 'firefox', 'webkit'].map(name => [name, existsSync(playwright[name].executablePath()) ? false : `${name} is not installed`]);

/** Starts the site and the engines for one test file. */
export function site(...names) {
  const s = { url: '', browsers: {} };
  let server;
  before(async () => {
    server = await serve(new URL('.', dist).pathname);
    s.url = server.url;
    for (const n of names.length ? names : ['chromium']) if (existsSync(playwright[n].executablePath())) s.browsers[n] = await playwright[n].launch();
  });
  after(async () => { for (const b of Object.values(s.browsers)) await b.close(); await server?.close(); });
  return s;
}

/** A log of answers. Each is [item, result, reason]. */
export const answers = (...list) => list.reduce((log, [item, res, why = 'exact'], i) => C.append(log, '0a1b2c3d', C.answered({ item: `${COURSE}/${item}/1`, res, why }), Date.now() - 36e5 + i * 1000).log, []);

/** Opens the app on a device of its own. `log` is there before the app starts. `voices` are the languages of pretended voices. */
export async function device(t, s, { engine = 'chromium', path = '', width = 390, height = 844, log, init, voices = [], context: more = {} } = {}) {
  const context = await s.browsers[engine].newContext({ locale: 'en-GB', viewport: { width, height }, ...more }), page = await context.newPage(), errors = [], asked = [];
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => asked.push(r.url().slice(s.url.length)));
  await context.route('**/signal/count', r => r.fulfill({ status: 204 }));
  await context.addInitScript(langs => {
    window.spoken = [];
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(text) { this.text = text; } } });
    Object.defineProperty(window, 'speechSynthesis', { value: Object.assign(new EventTarget(), { getVoices: () => langs.map(lang => ({ lang, name: lang })), cancel() {}, speak(u) { window.spoken.push({ text: u.text, voice: u.voice?.lang }); } }) });
  }, voices);
  if (init) await context.addInitScript(init);
  if (log) {
    await page.goto(s.url);
    await page.locator('.book').first().waitFor();
    await page.evaluate(es => new Promise((ok, no) => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const x = r.result.transaction('log', 'readwrite'); for (const e of es) x.objectStore('log').put(e, e.id); x.oncomplete = () => { r.result.close(); ok(); }; x.onerror = no; }; r.onerror = no; }), log);
    await page.goto('about:blank');
  }
  await page.goto(s.url + path);
  await page.locator('main h1').first().waitFor();
  return { page, context, errors, asked };
}
/** Goes to a view of the app and waits until it is there. */
export async function view(page, name) {
  await page.evaluate(v => { const h = document.querySelector('#main h1'); if (h) h.dataset.old = ''; if (location.hash === `#${v}`) location.hash = ''; location.hash = v; }, name);
  await page.locator('#main h1:not([data-old])').first().waitFor();
}
