// What the browser tests share: the built site on a local address, and a device that opens it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { after, before } from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
export const site = (...names) => start(() => fileURLToPath(dist), names);
/** The same with the drafts of lists.json in it, in a folder that goes after the tests. */
export const fullSite = (...names) => madeSite(() => [], names);
/** A site with the lists of a data folder too. `data` makes the folder. */
export const bigSite = (data, ...names) => madeSite(() => ['--data', data()], names);
function madeSite(more, names) {
  const folder = mkdtempSync(join(tmpdir(), 'full-'));
  after(() => rmSync(folder, { recursive: true, force: true }));
  return start(() => { execFileSync(process.execPath, [fileURLToPath(new URL('../../build/site.mjs', import.meta.url)), '--drafts', ...more(), '--out', folder]); return folder; }, names);
}
function start(made, names) {
  const s = { url: '', folder: '', browsers: {} };
  let server;
  before(async () => {
    s.folder = made();
    server = await serve(s.folder);
    s.url = server.url;
    for (const n of names.length ? names : ['chromium']) if (existsSync(playwright[n].executablePath())) s.browsers[n] = await playwright[n].launch();
  });
  after(async () => { for (const b of Object.values(s.browsers)) await b.close(); await server?.close(); });
  return s;
}

/** A word among the tiles. The first word of a sentence stands there with no capital. */
export const tile = w => new RegExp(`^${RegExp.escape(w)}$`, 'i');
/** A log of answers. Each is [item, result, reason]. */
export const answers = (...list) => list.reduce((log, [item, res, why = 'exact'], i) => C.append(log, '0a1b2c3d', C.answered({ item: `${COURSE}/${item}/1`, res, why }), Date.now() - 36e5 + i * 1000).log, []);

/** Opens the app on a device of its own. `log` is there before the app starts. `voices` are the languages of pretended voices. `setup` runs on the browser context before the first page. */
export async function device(t, s, { engine = 'chromium', path = '', width = 390, height = 844, log, init, voices = [], context: more = {}, setup } = {}) {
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
  await setup?.(context);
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

/** Opens each closed level and part of Learn, because what is in them is drawn then. Gives a function that closes the same ones again. */
export async function unfold(page) {
  const keys = await page.evaluate(() => { const opened = []; for (let d; d = document.querySelector('#parts details:not([open])');) { d.querySelector(':scope > summary').click(); opened.push(d.dataset.p); } return opened; });
  return () => page.evaluate(all => { for (const k of all.reverse()) document.querySelector(`#parts details[data-p="${k}"] > summary`).click(); }, keys);
}

/** How long Learn takes to draw on a slow phone, in milliseconds and as a share of a piece of work that is always the same: 2,000 elements with text, put on the page and measured.
    A limit in milliseconds says how fast the machine of the test is. GitHub's machine needs about four times as long as a new laptop, and both have to find a slower Learn. So the two are
    measured one after the other in each round, and the share is judged. Learn takes about 1.0, and it took 2.0 when it drew each closed part too. So 1.6 finds that again. */
export async function timeOfLearn(t, page, context, rounds = 9) {
  const cdp = await context.newCDPSession(page), all = [], middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (let i = 0; i < rounds; i++) {
    await view(page, 'about');
    all.push(await page.evaluate(async () => {
      const box = document.createElement('div'), t0 = performance.now(); box.innerHTML = Array.from({ length: 500 }, (_, i) => `<p><b>${i}</b> <i>a word</i> <span>and a few more words of text</span></p>`).join(''); document.body.append(box); box.getBoundingClientRect(); const same = performance.now() - t0; box.remove();
      return [same, await new Promise(ok => { const t0 = performance.now(), see = new MutationObserver(() => { if (document.querySelector('#parts')) { see.disconnect(); document.body.getBoundingClientRect(); ok(performance.now() - t0); } }); see.observe(document.querySelector('#main'), { childList: true }); location.hash = 'learn'; })];
    }));
  }
  const same = middle(all.map(x => x[0])), learn = middle(all.map(x => x[1]));
  t.diagnostic(`Learn ${Math.round(learn)} ms, the same work ${Math.round(same)} ms, share ${(learn / same).toFixed(2)}`);
  return { learn, same, share: learn / same };
}

/** What is wrong with the layout of the page as it stands: text that is cut, covered or off the screen. */
export const layoutFaults = page => page.evaluate(() => {
  const W = document.documentElement.clientWidth, faults = new Set(), say = (what, e, more = '') => faults.add(`${what}: <${e.tagName.toLowerCase()}${e.id ? ` #${e.id}` : ''}${e.className?.baseVal ?? (e.className ? ` .${e.className}` : '')}> ${(e.innerText ?? e.textContent ?? '').replace(/[\u202C\u202E\s]+/g, ' ').trim().slice(0, 40)} ${more}`.trim());
  if (document.documentElement.scrollWidth > W) say('the page is too wide', document.body, `${document.documentElement.scrollWidth} in ${W}`);
  for (const e of document.querySelectorAll('body *')) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (!r.width || !r.height || s.visibility === 'hidden' || e.closest('.sr, svg, script') || e.matches('.sr') || !e.checkVisibility()) continue;
    if (r.left < -1 || r.right > W + 1) say('off the screen', e, `${Math.round(r.left)} to ${Math.round(r.right)}`);
    if (s.display !== 'inline' && !e.matches('textarea, input, select, .stage, .meter, .bar, .mk') && (e.scrollWidth > e.clientWidth + 1 || (e.scrollHeight > e.clientHeight + 3 && s.overflowY !== 'visible' && s.overflowY !== 'auto'))) say('cut', e, `${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`);
  }
  // Each line of text is on top at its middle. A dialog and a short message lie over the page on purpose.
  const over = document.querySelector('#sheet'), walk = document.createTreeWalker(over ?? document.body, NodeFilter.SHOW_TEXT), range = document.createRange(), y = scrollY;
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || !e || e.closest('.sr, svg, script, option, textarea, .toast') || !e.checkVisibility({ visibilityProperty: true })) continue;
    range.selectNodeContents(n);
    for (const line of range.getClientRects()) {
      if (line.width < 2) continue;
      if (line.top < 0 || line.bottom > innerHeight) scrollTo(0, scrollY + line.top - innerHeight / 2);
      const now = [...range.getClientRects()].find(r => Math.abs(r.width - line.width) < 1 && Math.abs(r.left - line.left) < 1 && r.top >= 0 && r.bottom <= innerHeight);
      if (!now) continue;
      const top = document.elementFromPoint(now.left + now.width / 2, now.top + now.height / 2);
      if (top && !top.closest('.toast') && !e.contains(top) && !top.contains(e)) say('covered', e, `by <${top.tagName.toLowerCase()} .${top.className}>`);
    }
  }
  scrollTo(0, y);
  return [...faults];
});
