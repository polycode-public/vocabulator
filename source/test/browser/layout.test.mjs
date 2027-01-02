// The layout with a language that is 40% longer and runs from the right, on a small phone, a phone and a laptop.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../../app/core.js';
import { make, UI } from '../../app/strings.js';
import { read } from '../../text/files.mjs';
import { pseudo } from '../../text/pseudo.mjs';
import { answers, COURSE, device, layoutFaults, lists, site, view } from './helper.mjs';

const s = site(), long = pseudo(read('en')), SCREENS = [[320, 640], [390, 844], [1280, 800]];
const setup = context => context.route('**/text/en.json', r => r.fulfill({ json: long }));
const device2 = (t, width, height, more = {}) => device(t, s, { width, height, context: { serviceWorkers: 'block' }, ...more, setup: async c => { await setup(c); await more.setup?.(c); } });
const look = async (page, where) => assert.deepEqual(await layoutFaults(page), [], where);
const next = async page => { await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); await page.locator('.lesson #act, .lesson h1').first().waitFor(); };

for (const [width, height] of SCREENS) {
  const at = `${width}x${height}`;

  test(`${at}: each page of a new device`, async t => {
    const { page } = await device2(t, width, height);
    assert.deepEqual(await page.evaluate(() => [document.documentElement.dir, document.querySelector('#nav a').textContent.includes('\u202E')]), ['rtl', true]);
    await look(page, 'learn');
    for (const v of ['words', 'quirks', 'progress', 'share', 'storage', 'more', 'about']) { await view(page, v); if (v === 'words') await page.locator('.w').first().waitFor(); await look(page, v); }
    await page.locator('#cog').click();
    await page.locator('#sh').waitFor();
    await page.locator('#nav a').first().click();
    await page.locator('.book[data-l=market]').click();
    await page.locator('.use summary').click();
    await look(page, 'a list');
    await page.locator('.learnt .tw').nth(1).click();
    await page.locator('#sheet').waitFor();
    await look(page, 'a word');
  });

  test(`${at}: each page with progress, and the messages that come over a page`, async t => {
    const old = C.append([], '0a1b2c3d', C.answered({ item: `${COURSE}/market-s1-read/1`, res: 'ok', why: 'exact' }), Date.now() - 40 * 864e5).log;
    const log = C.learnFrom(C.merge(old, answers(['market-s2-build', 'ok'], ['market-s1-write', 'no', 'word'], ['market-s4-speak', 'ok', 'self'], ['market-passage-passage', 'no', 'choice'])), 'bbbbbbbb', { [`${COURSE}/late`]: lists.find(l => l.id === 'late').steps.map(() => 1) }, lists).log;
    const { page, context } = await device2(t, width, height, { log });
    await page.locator('#rem').waitFor();
    await look(page, 'learn, with the reminder');
    for (const v of ['progress', 'share', 'storage']) { await view(page, v); await look(page, v); }
    await view(page, 'share');
    await page.locator('#pa').fill(await C.snapshot(answers(['returns-s1-read', 'ok']), COURSE, lists));
    await page.locator('#ad').waitFor();
    await look(page, 'a link to add');
    await page.locator('#pa').fill('x');
    await page.locator('#pv .fb.no').waitFor();
    await look(page, 'a damaged link');
    await context.route('**/packs/**', r => r.abort());
    await view(page, 'storage');
    await page.locator('#ev').click();
    await page.locator('#job .js').waitFor();
    await look(page, 'a download that waits');
    await context.setOffline(true);
    await page.locator('#offl').waitFor();
    await look(page, 'no connection');
    await view(page, 'learn');
    await page.locator('.book[data-l=client]').click();
    await page.locator('.toast').waitFor();
    await look(page, 'a short message');
    await view(page, 'about');
    await look(page, 'about, with no connection');
  });

  test(`${at}: each kind of step, with a right, an almost right and a wrong answer`, async t => {
    const { page } = await device2(t, width, height, { voices: ['nl-NL'] }), seen = new Set();
    await page.locator('.book[data-l=market]').click();
    await page.locator('#go').click();
    await page.locator('#act').waitFor();
    for (let i = 0; i < 12 && !await page.locator('.lesson h1').count(); i++) {
      const kind = await page.evaluate(() => (document.querySelector('#pl') ? 'listen' : document.querySelector('#self') ? 'speak' : document.querySelector('#pool') ? 'build' : document.querySelector('.opts') ? 'passage' : document.querySelector('#ans').lang.startsWith('en') ? 'read' : 'write'));
      await look(page, kind);
      const first = !seen.has(kind);
      seen.add(kind);
      if (kind === 'speak') { await page.locator('#self').click(); await look(page, 'speak, with the answer'); await page.locator(first ? '#n' : '#y').click(); }
      else {
        if (kind === 'build') for (let k = 0; k < (first ? 3 : 7); k++) await page.locator('#pool button').first().click();
        else if (kind === 'passage') await page.locator('.opts button').first().click();
        else await page.locator('#ans').fill({ read: first ? 'How much is this?' : 'x', write: first ? 'Hoeveel kst dit?' : 'Een heel ander antwoord met veel woorden', listen: 'Ik wil grag een kilo tomaten, alstublieft' }[kind]);
        await look(page, `${kind}, answered`);
        await page.locator('#ok').click();
      }
      await page.locator('.fb').waitFor();
      seen.add(await page.locator('.fb').evaluate(e => e.className));
      await look(page, `${kind}, marked`);
      if (first) { await page.locator('#rp').click(); await page.locator('#rs').waitFor(); await look(page, `${kind}, with the report`); }
      await next(page);
    }
    await page.locator('.lesson h1').waitFor();
    await look(page, 'the end of a lesson');
    for (const k of ['read', 'build', 'write', 'listen', 'speak', 'passage', 'fb ok', 'fb near', 'fb no']) assert.ok(seen.has(k), `${k} was seen`);
  });

  test(`${at}: a quirk, its question and its mark`, async t => {
    const { page } = await device2(t, width, height, { path: '#quirks' });
    await page.locator('[data-q]').first().click();
    await page.locator('#pp').waitFor();
    await look(page, 'a quirk');
    await page.locator('#ps').evaluate(e => { e.value = 19; e.dispatchEvent(new Event('input')); });
    await page.locator('#pp').click();
    await page.locator('#qz #ok').waitFor();
    await look(page, 'its question');
    await page.locator('#qz .opts button').first().click();
    await page.locator('#qz #ok').click();
    await page.locator('#qz #nx').waitFor();
    await look(page, 'its mark');
  });
}

test('the Dutch keeps its own language and direction inside a page that runs from the right', async t => {
  const { page } = await device2(t, 390, 844), of = l => page.locator(l).first().evaluate(e => [e.lang, e.dir, getComputedStyle(e).direction]);
  await page.locator('.book[data-l=market]').click();
  assert.deepEqual(await of('.learnt b'), ['nl-NL', 'ltr', 'ltr']);
  await page.locator('#go').click();
  assert.deepEqual(await of('.say'), ['nl-NL', 'ltr', 'ltr']);
  assert.deepEqual(await of('#ans'), ['en-GB', 'ltr', 'ltr']);
  assert.equal(await page.locator('.lesson h2').evaluate(e => getComputedStyle(e).direction), 'rtl');
});

test('the page names its language and direction in each app language, and nothing overflows at 320 pixels', async t => {
  const { page } = await device(t, s, { width: 320, height: 640 });
  for (const g of UI) {
    await view(page, 'more');
    await page.locator('#su').selectOption(g);
    await page.getByRole('heading', { name: make(g)('settings'), exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]), [read(g).tag, 'ltr']);
    for (const v of ['learn', 'words', 'quirks', 'progress', 'share', 'storage', 'more', 'about']) { await view(page, v); await look(page, `${g} ${v}`); }
  }
});

test('the layout check finds a text that is cut, covered or off the screen', async t => {
  const { page } = await device(t, s);
  for (const [css, what] of [['.brand{width:60px;overflow:hidden;white-space:nowrap}', /^cut/], ['main h1{position:relative;inset-inline-start:200px;white-space:nowrap}', /^off the screen|^the page is too wide/], ['.book b{margin-top:-60px;position:relative;z-index:-1}', /^covered/]]) {
    const tag = await page.addStyleTag({ content: css }), found = await layoutFaults(page);
    assert.ok(found.some(f => what.test(f)), `${css}\n${found.join('\n')}`);
    await tag.evaluate(e => e.remove());
  }
  assert.deepEqual(await layoutFaults(page), []);
});
