// What axe-core does not see: the keyboard, the focus, the size of a target, 400% zoom, text spacing, motion, what a screen reader is told, and the
// language of each text. The walk finds new pages, lists and kinds of step by itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { ready, scan } from '../../accessibility/axe.mjs';
import { focusFaults, hear, heard, languageFaults, motionFaults, targetFaults, widthFaults } from '../../accessibility/looks.mjs';
import { kindOf, lessons, LISTS, next, openList, PAGES, reach, sendings, shelves, start, used, VIEWS, walk } from '../../accessibility/walk.mjs';
import { device, en, fullSite, view } from './helper.mjs';

const s = fullSite();
const open = (t, more = {}) => device(t, s, { voices: ['nl-NL'], log: used(), ...more, context: { serviceWorkers: 'block', ...more.context } });
// A person who needs more room between letters and lines sets these with a style of their own (WCAG 1.4.12).
const SPACED = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';

/* ---------- each state one time, with every look at it ---------- */
describe('each state of the app', () => {
  const found = { target: new Map(), zoom: new Map(), spacing: new Map(), language: new Map(), motion: new Map() }, states = [];
  const add = (kind, where, faults) => { for (const f of faults) found[kind].set(f, [...found[kind].get(f) ?? [], where]); };
  const say = kind => [...found[kind]].map(([f, where]) => `${f}\n    in: ${[...new Set(where)].slice(0, 3).join('; ')}${where.length > 3 ? ` and ${where.length - 3} more` : ''}`);
  async function look(page, where) {
    states.push(where);
    await page.setViewportSize({ width: 320, height: 640 });
    add('target', where, await targetFaults(page));
    if (!PAGES.includes(where)) add('language', where, await languageFaults(page));
    await page.evaluate(css => { const e = document.createElement('style'); e.id = 'spaced'; e.textContent = css; document.head.append(e); }, SPACED);
    add('spacing', where, await widthFaults(page));
    await page.evaluate(() => document.querySelector('#spaced').remove());
    await page.setViewportSize({ width: 320, height: 256 }); // 1280 by 1024 at 400%
    add('zoom', where, await widthFaults(page));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    add('motion', where, await motionFaults(page));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  test('the walk goes through the whole app', { timeout: 240000 }, async t => {
    await Promise.all([walk, lessons, sendings, ...[0, 1, 2].map(k => (page, look) => shelves(page, look, LISTS.filter((_, i) => i % 3 === k)))].map(async go => { const { page } = await open(t); await go(page, where => look(page, where)); }));
    const { page } = await open(t);
    for (const f of PAGES) { await page.goto(s.url + f); await page.locator('h1').waitFor(); await look(page, f); }
    for (const x of [...VIEWS, ...PAGES, ...LISTS.map(id => `the list ${id}`)]) assert.ok(states.includes(x), x);
  });
  test('each target has 24 by 24 pixels, and each main one is 44 high', () => assert.deepEqual(say('target'), []));
  test('at 400% nothing needs a scroll from side to side, and nothing is cut', () => assert.deepEqual(say('zoom'), []));
  test('with more room between letters, words and lines, nothing is cut', () => assert.deepEqual(say('spacing'), []));
  test('the Dutch is marked as Dutch wherever it stands', () => assert.deepEqual(say('language'), []));
  test('nothing moves on a device that asks for less motion', () => assert.deepEqual(say('motion'), []));
});

/* ---------- the keyboard ---------- */
const focused = (page, selector) => page.evaluate(q => !!document.activeElement?.matches(q), selector);
/** Goes to a control with the Tab key alone. Each stop on the way must be seen. */
async function tabTo(page, selector, { back = false, most = 60 } = {}) {
  for (let i = 0; i < most; i++) { if (await focused(page, selector)) return i; await page.keyboard.press(back ? 'Shift+Tab' : 'Tab'); assert.deepEqual(await focusFaults(page), [], `on the way to ${selector}`); }
  assert.fail(`the Tab key does not reach ${selector}`);
}
const at = page => page.evaluate(() => { const e = document.activeElement; return e.id || e.tagName.toLowerCase(); });

test('a whole lesson goes with the keyboard alone, and the focus is in its place after each step', { timeout: 120000 }, async t => {
  const { page } = await device(t, s, { voices: ['nl-NL'] }), kinds = new Set();
  await tabTo(page, '.book[data-l=market]');
  await page.keyboard.press('Enter');
  await page.locator('#go').waitFor();
  await page.waitForFunction(() => document.activeElement.tagName === 'H1');
  await tabTo(page, '#go');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 12; i++) {
    await page.locator('.lesson #act').waitFor();
    const kind = await kindOf(page);
    kinds.add(kind);
    // A field to write in takes the focus. Every other step begins at its heading.
    await page.waitForFunction(k => document.activeElement.matches(k), ['read', 'write', 'listen'].includes(kind) ? '#ans' : '.lesson h2');
    if (['read', 'write', 'listen'].includes(kind)) { await page.keyboard.type('iets'); await page.keyboard.press('Enter'); }
    else if (kind === 'build') {
      await tabTo(page, '#pool button');
      const words = await page.locator('#pool button').count();
      for (let k = words; k > 0; k--) { await page.keyboard.press('Enter'); if (k > 1) { assert.ok(await focused(page, '#pool button'), 'the next word has the focus'); assert.deepEqual(await focusFaults(page), []); } }
      assert.equal(await at(page), 'ok');
      await tabTo(page, '#in button', { back: true });
      const last = await page.locator('#in button').last().innerText();
      await page.keyboard.press('Enter');
      assert.ok(await focused(page, '#in button'), 'the sentence keeps the focus');
      assert.ok((await page.locator('#pool button').allInnerTexts()).includes(last));
      await tabTo(page, '#ok');
      await page.keyboard.press('Enter');
    } else if (kind === 'speak') { await tabTo(page, '#self'); await page.keyboard.press('Enter'); assert.equal(await at(page), 'y'); await page.keyboard.press('Enter'); }
    else { await tabTo(page, '#ok'); await page.keyboard.press('Enter'); await page.locator('.toast').getByText(en('w_pick')).waitFor(); await tabTo(page, '.opts button', { back: true }); await page.keyboard.press('Space'); await tabTo(page, '#ok'); await page.keyboard.press('Enter'); }
    await page.locator('.fb').waitFor();
    assert.equal(await at(page), 'nx', kind);
    assert.deepEqual(await focusFaults(page), [], kind);
    await page.keyboard.press('Enter');
    await page.locator('.fb').waitFor({ state: 'detached' });
    await page.locator('.lesson #act, .lesson h1').first().waitFor();
    if (await page.locator('.lesson h1').count()) { await page.waitForFunction(() => document.activeElement.matches('.lesson h1')); await tabTo(page, '#a'); break; }
  }
  for (const k of ['read', 'write', 'build', 'speak', 'passage']) assert.ok(kinds.has(k), k);
});

test('each control of each page is reached with the Tab key, in the order of the page, and its focus is seen', { timeout: 120000 }, async t => {
  for (const [width, height, colorScheme] of [[320, 640, 'light'], [1280, 800, 'dark']]) {
    const { page } = await open(t, { width, height, context: { colorScheme } });
    const all = async where => {
      await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); scrollTo(0, 0); }); // the next Tab starts at the top
      const want = await page.evaluate(() => { const es = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter(e => !e.disabled && e.tabIndex >= 0 && e.checkVisibility()); es.forEach((e, i) => { e.dataset.stop = i; }); return es.length; }), seen = [];
      for (let i = 0; i < want + 1 && seen.at(-1) !== want - 1; i++) { await page.keyboard.press('Tab'); const n = await page.evaluate(() => Number(document.activeElement.dataset.stop ?? -1)); if (n < 0) continue; seen.push(n); assert.deepEqual(await focusFaults(page), [], `${where} ${width}`); }
      assert.deepEqual(seen, [...Array(want).keys()], `${where} ${width}`);
    };
    for (const v of VIEWS) { await view(page, v); if (v === 'words') await page.locator('.w').first().waitFor(); await all(v); }
    await openList(page, 'market'); await all('a short list'); await openList(page, 'hello'); await all('a list of the course');
    for (const f of PAGES) { await page.goto(s.url + f); await page.locator('h1').waitFor(); await all(f); }
  }
});

test('a control that the page writes again keeps the focus, and a new page puts it on the heading', async t => {
  const { page, context } = await open(t), enter = async selector => { await page.locator(selector).first().focus(); await page.keyboard.press('Enter'); };
  for (const v of ['words', 'quirks', 'progress', 'share', 'storage', 'learn']) { await enter(`#nav a[href="#${v}"]`); await page.waitForFunction(v => location.hash === `#${v}` && document.activeElement.matches('main h1'), v); }
  await enter('#nav a[href="#words"]'); await page.locator('.w').first().waitFor();
  await enter('[data-v=speech]'); await page.waitForFunction(() => document.activeElement.matches('[data-v=speech][aria-pressed=true]'));
  await context.setOffline(true); await page.locator('#offl').waitFor(); await page.waitForFunction(() => document.activeElement.matches('[data-v=speech]')); await context.setOffline(false);
  await view(page, 'more'); await page.locator('#su').focus(); await page.locator('#su').selectOption('nl'); await page.getByText('Instellingen').waitFor(); await page.waitForFunction(() => document.activeElement.matches('#su')); await page.locator('#su').selectOption('en');
  await page.getByRole('heading', { name: en('settings') }).waitFor();
  await view(page, 'progress'); await enter('[data-u]'); await page.getByText(en('undone')).waitFor(); assert.ok(await focused(page, 'main h1'));
  await view(page, 'storage'); const [all] = [await page.locator('[data-d]').count()]; if (all) { await enter('[data-d]'); await page.waitForFunction(n => document.querySelectorAll('[data-d]').length < n, all); assert.ok(await focused(page, 'main h1')); }
});

test('the definition of a word is a dialog: the keyboard stays in it, Escape closes it, and the focus goes back to the word', async t => {
  const { page } = await open(t); await openList(page, 'market'); await page.locator('.learnt .tw').first().waitFor();
  const word = page.locator('.learnt .tw').nth(1); await word.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.getByRole('dialog').getAttribute('aria-labelledby'), 'sh'); assert.equal(await at(page), 'sx');
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#sheet'))); }
  await page.keyboard.press('Escape'); await page.locator('#sheet').waitFor({ state: 'detached' }); assert.ok(await word.evaluate(e => e === document.activeElement));
});

test('an episode goes with the keyboard, and its question takes the focus', async t => {
  const { page } = await open(t); await view(page, 'quirks'); await page.locator('[data-q]').first().focus(); await page.keyboard.press('Enter'); await page.locator('#pp').waitFor();
  await page.locator('#ps').evaluate(e => { e.value = 19; e.dispatchEvent(new Event('input')); }); await page.locator('#pp').focus(); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.matches('#qz h2')); await tabTo(page, '#qz .opts button'); await page.keyboard.press('Space'); await tabTo(page, '#ok'); await page.keyboard.press('Enter'); await page.locator('#qz #nx').waitFor(); assert.equal(await at(page), 'nx');
  await page.keyboard.press('Enter'); assert.equal(await at(page), 'pp');
});

/* ---------- what a screen reader is told ---------- */
test('each change that matters is told one time, and the Dutch in it is marked', { timeout: 120000 }, async t => {
  const { page, context } = await open(t, { setup: hear }), once = async (what, ...want) => { const all = await heard(page); assert.equal(all.length, 1, `${what}: ${JSON.stringify(all)}`); assert.ok(!all[0].late, `${what}: the region came with its text`); for (const w of want) assert.ok(w instanceof RegExp ? w.test(all[0].text) : all[0].text.includes(w), `${what}: ${JSON.stringify(all[0])}`); return all[0]; };
  await heard(page);
  for (const v of VIEWS) { await view(page, v); if (v === 'words') await page.locator('.w').first().waitFor(); assert.deepEqual(await heard(page), [], `${v} says nothing by itself`); }
  const seen = new Set(); await start(page);
  for (let i = 0; i < 24 && seen.size < 6; i++) {
    if (await page.locator('.lesson h1').count()) await start(page, 'groceries');
    const kind = await kindOf(page), typed = ['read', 'write'].includes(kind);
    if (typed) { const x = await once(`${kind}: the sentence`); assert.equal(!!x.dutch, kind === 'read', `${kind}: ${JSON.stringify(x)}`); } else assert.deepEqual(await heard(page), [], kind);
    if (seen.has(kind)) await page.locator('#sk').click();
    else if (kind === 'build') { const w = await page.locator('#pool button').first().innerText(); await page.locator('#pool button').first().click(); assert.equal((await once('a word', w)).dutch, w); await page.locator('#in button').first().click(); await once('no words', en('ti_none')); await page.locator('#ok').click(); }
    else if (kind === 'passage') { await page.locator('#ok').click(); await once('no choice', en('w_pick')); await page.locator('.opts button').first().click(); await page.locator('#ok').click(); }
    else if (kind === 'speak') { await page.locator('#self').click(); assert.ok((await once('the answer')).dutch); await page.locator('#n').click(); }
    else { await page.locator('#ans').fill('x y z'); await page.locator('#ok').click(); }
    await page.locator('.fb').waitFor(); const x = await once(`${kind}: the mark`, /^(Right|Not yet)/); if (['write', 'build', 'speak', 'listen'].includes(kind)) assert.ok(x.dutch, kind);
    seen.add(kind); await next(page);
  }
  assert.equal(seen.size, 6, [...seen].join()); await heard(page);
  await context.setOffline(true); await once('no connection', en('offline')); await view(page, 'progress'); await view(page, 'share'); assert.deepEqual(await heard(page), [], 'it is not said again on each page'); await context.setOffline(false); await heard(page);
  await page.locator('#pa').fill('x'); await once('a damaged link', en('sh_other'));
  await view(page, 'storage'); await heard(page); await page.locator('#er').click(); await once('erase', en('erasesure'));
  await context.route('**/packs/**', r => r.abort()); await page.locator('#ev').click(); await once('a download that waits', en('dl_wait')); await page.waitForTimeout(2500); assert.deepEqual(await heard(page), [], 'and then it is quiet');
});

/* ---------- no meaning by colour alone ---------- */
test('a choice, the page that is open and a mark differ by more than their colour', async t => {
  const { page } = await open(t), shape = q => page.locator(q).first().evaluate(e => { const c = getComputedStyle(e); return [c.textDecorationLine, c.boxShadow === 'none' ? 'none' : 'bar', c.fontWeight].join(); });
  assert.notEqual(await shape('#nav a[aria-current]'), await shape('#nav a:not([aria-current])'));
  await reach(page, 'passage');
  await page.locator('.opts button').first().click(); assert.notEqual(await shape('.opts [aria-pressed=true]'), await shape('.opts [aria-pressed=false]'));
  await page.locator('#ok').click(); assert.match(await page.locator('.fb h2').innerText(), /^(Right|Not yet)/);
  await view(page, 'about'); for (const a of await page.locator('main a').all()) assert.match(await a.evaluate(e => getComputedStyle(e).textDecorationLine), /underline/);
  await view(page, 'storage'); assert.equal(await page.locator('.meter i').count(), await page.locator('.parts span').count(), 'each part of the bar has its name and its size beside it');
});

/* ---------- the stats page, which needs a key ---------- */
test('the stats page with its figures: axe-core, targets, zoom and the keyboard', async t => {
  const totals = JSON.parse(readFileSync(new URL('../fixtures/stats-sample.json', import.meta.url), 'utf8')), { page } = await open(t, { setup: async c => { await ready(c); await c.route('**/signal/stats', r => r.fulfill({ json: totals })); } });
  await page.clock.setFixedTime(Math.max(...Object.keys(totals).filter(k => k.startsWith('D#')).map(k => Date.parse(k.slice(2)))) + 432e5);
  await page.goto(`${s.url}stats.html`); await page.locator('#key').fill('key'); await page.keyboard.press('Enter'); await page.locator('#bars button').first().waitFor(); await page.locator('summary').click();
  assert.deepEqual(await scan(page), []); await page.setViewportSize({ width: 320, height: 256 }); assert.deepEqual([...await targetFaults(page), ...await widthFaults(page)], []);
  await page.setViewportSize({ width: 1280, height: 800 }); await page.locator('#bars button').last().focus(); await page.keyboard.press('ArrowLeft'); assert.equal(await page.locator('#bars button:focus').count(), 1); assert.deepEqual(await focusFaults(page), []);
});

test('each look finds a fault that is planted for it', async t => {
  const { page } = await open(t), plant = html => page.evaluate(h => { document.querySelector('#planted')?.remove(); const d = document.createElement('div'); d.id = 'planted'; d.innerHTML = h; document.querySelector('main').append(d); document.querySelector('#p')?.focus(); }, html);
  for (const [look, html, want] of [
    [languageFaults, '<p>Ik wil graag een kilo tomaten, alstublieft</p>', /ik wil graag/], [languageFaults, '<p aria-label="de bon">x</p>', /aria-label/], [languageFaults, '<b lang="nl-NL"><button>Ten</button> cents</b>', /ten cents.* is marked nl/i],
    [targetFaults, '<button style="width:20px;height:20px;padding:0">x</button>', /^20 by 20/], [targetFaults, '<button class="btn" style="min-height:30px;height:30px;padding:0">word</button>', /needs 44/],
    [widthFaults, '<div style="width:2000px">x</div>', /the page is/], [widthFaults, '<div style="width:50px;overflow:hidden;white-space:nowrap">a long word</div>', /^cut/],
    [motionFaults, '<div style="transition:color 1s">x</div>', /moves: <div>/],
    [focusFaults, '<button id="p" style="outline:none">x</button>', /no outline/], [focusFaults, '<button id="p" style="outline:3px solid #eee">x</button>', /pale outline/], [focusFaults, '<button id="p">x</button><div style="position:fixed;inset:0;background:#fff"></div>', /covered/],
  ]) { await plant(html); const found = await look(page); assert.ok(found.some(f => want.test(f)), `${look.name}: ${want}\n${found.join('\n')}`); }
});

/* ---------- the statement ---------- */
test('the statement is a page that the app links to, and it names the version of axe-core that the scan uses', async t => {
  const { page } = await open(t), { version } = JSON.parse(readFileSync(new URL('../../node_modules/axe-core/package.json', import.meta.url), 'utf8'));
  for (const v of ['about', 'more']) { await view(page, v); assert.equal(await page.getByRole('link', { name: en('acc'), exact: true }).getAttribute('href'), 'accessibility.html', v); }
  await page.getByRole('link', { name: en('acc'), exact: true }).click(); await page.getByRole('heading', { name: 'Accessibility', level: 1 }).waitFor();
  const text = await page.locator('main').innerText(); assert.ok(text.includes(`axe-core ${version}`));
  for (const check of ['VoiceOver on an iPhone', 'VoiceOver on a Mac', 'TalkBack on an Android phone']) assert.match(text, new RegExp(`${check}\\s+(Not done yet|Done on \\d)`));
  assert.ok(await page.locator('main a[href*="/issues/new"]').count());
});
