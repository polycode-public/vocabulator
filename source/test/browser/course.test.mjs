// The full course: what a new learner sees, what a learner of the preview finds again, and how fast it is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { make, UI } from '../../app/strings.js';
import * as C from '../../app/core.js';
import { answers, COURSE, device, en, ENGINES, layoutFaults, lists, site, view, tile } from './helper.mjs';

const full = site(...ENGINES.map(([n]) => n));
const catalogue = () => JSON.parse(readFileSync(join(full.folder, 'catalogue.json'), 'utf8')), course = () => catalogue().hasPart.filter(p => p.isPartOf), title = (p, g = 'en-GB') => (p.name.find(n => n['@language'] === g) ?? p.name[0])['@value'];
const plain = x => x.replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]);
/** The right answer of each question of a list, by the text that the page shows. */
function answersOf(id) {
  const part = catalogue().hasPart.find(p => p.identifier === id), pack = JSON.parse(readFileSync(join(full.folder, part.encoding.find(e => e.name === `items-${COURSE}-${id}`).contentUrl), 'utf8')), by = {};
  for (const [f, x] of Object.entries(pack.files)) {
    const right = plain(x.match(/<qti-correct-response>\s*<qti-value>([^<]*)/)[1].trim());
    if (f.endsWith('passage.xml')) by.passage = plain(x.match(new RegExp(`<qti-simple-choice identifier="${right}"[^>]*>([^<]*)`))[1].trim());
    else by[plain(x.match(/<qti-item-body>.*?<p[^>]*>([^<]*)/s)[1].trim())] = right;
  }
  return by;
}
async function answer(page, by) {
  await page.locator('.lesson #act').waitFor();
  if (await page.locator('.opts').count()) await page.locator('.opts').getByRole('button', { name: by.passage, exact: true }).click();
  else {
    const right = by[await page.locator('.say').first().innerText()];
    assert.ok(right, await page.locator('.say').first().innerText());
    if (await page.locator('#self').count()) { await page.locator('#self').click(); await page.locator('#y').click(); }
    else if (await page.locator('#pool').count()) for (const w of right.replace(/[¿?¡!.,]/g, '').split(/\s+/)) await page.locator('#pool').getByRole('button', { name: tile(w) }).first().click();
    else await page.locator('#ans').fill(right);
  }
  if (await page.locator('#ok').count()) await page.locator('#ok').click();
  await page.locator('.fb.ok').waitFor();
}
const go = async page => { await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); };
const idsOf = (page, css) => page.locator(css).evaluateAll(all => all.map(b => b.dataset.l));
const all = (id, res = 'ok') => lists.find(l => l.id === id).steps.map(s => [`${id}-${s}`, res]);

for (const [engine, skip] of ENGINES) test(`${engine}: a new learner opens the address, starts “Hello”, does all 28 steps, and sees the next list`, { skip, timeout: 120_000 }, async t => {
  const { page, asked } = await device(t, full, { engine }), by = answersOf('hello'), [hello, second] = course();
  assert.equal(title(hello), 'Hello');
  await page.locator('#now h2').getByText(en('now_start'), { exact: true }).waitFor();
  assert.deepEqual(await idsOf(page, '.nowl'), ['hello']);
  const box = await page.locator('.nowl').boundingBox();
  assert.ok(box.y + box.height <= 844, 'the first list is on the first screen');
  assert.deepEqual(asked.filter(u => u.startsWith('packs/') && !u.startsWith('packs/corrections')), [], 'the first page needs no lesson file and no level file');
  await page.locator('.nowl').click();
  await page.locator('main').getByText(hello.teaches.find(x => x['@language'] === 'en-GB')['@value'], { exact: true }).waitFor();
  assert.equal(await page.locator('#qn').innerText(), en('lesson_n', { n: 8 }));
  const start = await page.locator('#go').boundingBox();
  assert.ok(start.y + start.height <= 844, 'the button is on the first screen');
  await page.locator('#go').click();
  let done = 0;
  for (const size of [8, 8, 8, 4]) {
    for (let i = 0; i < size; i++) {
      await page.locator('#xn').getByText(en('ex_of', { a: i + 1, b: size }), { exact: true }).waitFor();
      if (done === 3) { // the learner stops in the middle, closes the page, and goes on later at the same exercise
        await page.locator('#stop').click();
        await page.locator('#res').waitFor();
        await page.reload();
        await page.locator('.nowl .st').getByText(en('stepsn', { a: 3, b: 28 })).waitFor();
        assert.deepEqual(await idsOf(page, '.nowl'), ['hello']);
        await page.locator('#res').click();
        await page.locator('#xn').getByText(en('ex_of', { a: 4, b: 8 }), { exact: true }).waitFor();
      }
      await answer(page, by);
      await go(page);
      done++;
    }
    await page.getByRole('heading', { name: en('donehead'), exact: true }).waitFor();
    const text = await page.locator('main').innerText();
    assert.ok(text.includes(done < 28 ? en('left', { n: Math.ceil((28 - done) / 8) }) : en('stepdone', { b: 28 })), text);
    if (done < 28) { assert.equal(await page.locator('#a').innerText(), en('fin_on', { x: 'Hello' })); await page.locator('#a').click(); }
  }
  assert.equal(await page.locator('#a').innerText(), en('fin_next', { x: title(second) }));
  await page.locator('#b').click();
  await page.locator('#parts').waitFor();
  assert.deepEqual(await idsOf(page, '.nowl'), [second.identifier]);
  assert.equal(await page.locator('#parts .book.done').getAttribute('data-l'), 'hello');
  assert.equal(await page.locator('#parts .tag').count(), 1);
  assert.match(await page.locator('.part .cnt').first().innerText(), /^1 of/);
});

test('the course stands in the order of its numbers, in parts of seven, and the short lists come after it', async t => {
  const { page } = await device(t, full), want = course().map(p => p.identifier);
  assert.ok(want.length > 10);
  assert.deepEqual(await idsOf(page, '#parts .book'), want);
  assert.deepEqual(await idsOf(page, '#short .book'), lists.slice(0, 6).map(l => l.id));
  assert.ok((await page.locator('#parts').boundingBox()).y < (await page.locator('#short').boundingBox()).y);
  for (const n of await page.locator('.part').evaluateAll(all => all.map(d => d.querySelectorAll('.book').length))) assert.ok(n >= 1 && n <= 7);
  assert.equal(await page.locator('.part[open]').count(), 1, 'the part to learn now is open');
  // A part that the learner opened is open after a look at a list, at the same place.
  await page.locator('.level > summary').last().click();
  await page.locator('.part').last().locator('summary').click();
  const last = page.locator('.part').last().locator('.book').last();
  await last.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await last.click();
  await page.locator('#bk').click();
  await last.waitFor();
  assert.equal(await page.evaluate(() => scrollY), before);
});

test('a course without full lists keeps its shelves by level', async t => {
  const { page } = await device(t, full);
  await view(page, 'more');
  await page.locator('#sh').selectOption('nl');
  await page.locator('#st').selectOption('en');
  await view(page, 'learn');
  await page.locator('.shelf .book').first().waitFor();
  assert.equal(await page.locator('#parts, #now, #short').count(), 0);
  assert.equal((await idsOf(page, '.book')).length, 6);
});

test('a learner of the preview with progress in “At the market” finds it again at the top, with the same standing', async t => {
  const log = answers(...all('market').slice(0, 8)), { page } = await device(t, full, { log }), was = en('stepsn', { a: 8, b: 12 });
  assert.deepEqual(await idsOf(page, '.nowl'), ['market', 'hello']);
  assert.equal(await page.locator('#now h2').innerText(), en('now_on'));
  for (const css of ['.nowl', '.book']) assert.equal(await page.locator(`${css}[data-l=market] .st`).innerText(), was);
  await page.locator('.nowl[data-l=market]').click();
  assert.equal(await page.locator('#qn').innerText(), en('lesson_n', { n: 4 }));
  await view(page, 'share');
  const before = String(parseInt(C.fingerprint(C.standing(log, lists.slice(0, 6))), 16) % 1e6).padStart(6, '0'); // worked out with the six lists of the preview alone
  assert.equal((await page.locator('#fp').innerText()).replace(' ', ''), before, 'the check number is the same');
});

test('a list with reviews comes to the top, and the next list of the course stays beside it', async t => {
  let log = []; for (const [i, [item]] of all('hello').entries()) log = C.append(log, '0a1b2c3d', C.answered({ item: `${COURSE}/${item}/1`, res: 'ok', why: 'exact' }), Date.now() - 40 * 864e5 + i * 1000).log;
  const { page } = await device(t, full, { log });
  assert.deepEqual(await idsOf(page, '.nowl'), ['hello', 'family']);
  assert.equal(await page.locator('.nowl .st').first().innerText(), en('due', { n: 28 }));
  assert.ok((await page.locator('.part .cnt').first().innerText()).endsWith(en('due', { n: 28 })));
});

test('the code, the link and the file carry progress in lists of both kinds', async t => {
  const log = answers(...all('hello').slice(0, 10), ...all('market').slice(0, 5), ...all('kingsday').slice(0, 2)), want = { hello: [10, 28], market: [5, 12], kingsday: [2, 28] };
  const there = async page => { await view(page, 'learn'); for (const [id, [a, b]] of Object.entries(want)) assert.equal(await page.locator(`.nowl[data-l=${id}] .st`).innerText(), en('stepsn', { a, b }), id); };
  for (const [what, link] of [['code', await C.bookmark(log, COURSE, lists)], ['link', await C.snapshot(log, COURSE, lists)]]) {
    const { page } = await device(t, full, { path: '#' + link });
    await page.locator('#ad').click();
    await page.locator('.toast').getByText(en('sh_done'), { exact: true }).waitFor();
    await there(page).catch(e => { e.message = `${what}: ${e.message}`; throw e; });
  }
  const from = (await device(t, full, { log, context: { acceptDownloads: true } })).page, to = (await device(t, full)).page;
  await view(from, 'share');
  const [file] = await Promise.all([from.waitForEvent('download'), from.locator('#sf').click()]);
  await view(to, 'share');
  await to.locator('#im').setInputFiles({ name: 'progress.txt', mimeType: 'text/plain', buffer: readFileSync(await file.path()) });
  await to.locator('#ad').click();
  await to.locator('.toast').getByText(en('sh_done'), { exact: true }).waitFor();
  await there(to);
  await view(from, 'share'); await view(to, 'share');
  assert.equal(await to.locator('#fp').innerText(), await from.locator('#fp').innerText());
});

test('the words page filters by each topic of the course, and the credits name the source of its words', async t => {
  const { page } = await device(t, full);
  await view(page, 'words');
  await page.waitForFunction(n => document.querySelectorAll('#wl .wl').length === n, catalogue().hasPart.length);
  assert.match(await page.locator('#wl summary b').first().innerText(), /^Hello/, 'the course goes before the short lists');
  await page.locator('#tp').selectOption('travel');
  const want = catalogue().hasPart.filter(p => p.keywords[0] === 'travel').map(p => title(p));
  await page.waitForFunction(n => document.querySelectorAll('#wl .wl').length === n, want.length);
  for (const w of want) assert.ok((await page.locator('#wl').innerText()).includes(w), w);
  await view(page, 'more');
  const text = await page.locator('#cred').innerText();
  for (const w of ['NT2Lex 1.0', `lists 7 to ${lists.length}`, 'CC BY-NC-SA 4.0', 'non-commercial']) assert.ok(text.includes(w), w);
});

test('a topic that is chosen while the first words still come stays chosen', async t => {
  let first = true;
  const { page } = await device(t, full, { setup: context => context.route('**/packs/lexicon-*', async r => { if (first) { first = false; await new Promise(ok => setTimeout(ok, 800)); } await r.continue(); }) });
  await view(page, 'words');
  await page.locator('#tp').selectOption('travel');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('#wl .wl').count(), catalogue().hasPart.filter(p => p.keywords[0] === 'travel').length);
  assert.equal(await page.locator('#tp').inputValue(), 'travel');
});

test('“Download all” names its size, and that is the size of the files that come', async t => {
  const { page, asked } = await device(t, full), c = catalogue(), size = new Map([c, ...c.hasPart].flatMap(p => p.encoding).map(e => [e.contentUrl, e.contentSize]));
  const said = await page.locator('#dl').innerText();
  await page.locator('#dl').click();
  await page.locator('#job').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 30_000 });
  const bytes = [...new Set(asked.filter(u => size.has(u)))].reduce((a, u) => a + size.get(u), 0);
  assert.equal(said, en('dlall', { s: `${(bytes / 1e6).toFixed(1)} MB` }));
});

test('Learn draws in under 200 ms on a slow phone, with the full course and a year of answers', async t => {
  let log = []; for (const p of course()) for (const s of p.steps) log = C.append(log, '0a1b2c3d', C.answered({ item: `${COURSE}/${p.identifier}-${s}/1`, res: 'ok', why: 'exact' }), Date.now() - 30 * 864e5 + log.length * 1000).log;
  const { page, context } = await device(t, full, { log }), cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times = [];
  for (let i = 0; i < 5; i++) {
    await view(page, 'about');
    times.push(await page.evaluate(() => new Promise(ok => { const t0 = performance.now(), see = new MutationObserver(() => { if (document.querySelector('#parts')) { see.disconnect(); document.body.getBoundingClientRect(); ok(performance.now() - t0); } }); see.observe(document.querySelector('#main'), { childList: true }); location.hash = 'learn'; })));
  }
  times.sort((a, b) => a - b);
  t.diagnostic(`${times.map(Math.round).join(', ')} ms`);
  assert.ok(times[2] < 200, `${times.map(Math.round)} ms`);
});

for (const ui of UI) test(`${ui}: the pages of the course fit on a phone and on a wide screen`, async t => {
  for (const [width, height] of [[320, 640], [1280, 800]]) {
    const log = answers(...all('hello'), ...all('family').slice(0, 9), ...all('late').slice(0, 2)), { page } = await device(t, full, { width, height, log }), look = async what => assert.deepEqual(await layoutFaults(page), [], `${what}, ${width}`);
    await view(page, 'more');
    await page.locator('#su').selectOption(ui);
    await page.locator('h1').getByText(make(ui)('settings'), { exact: true }).waitFor();
    await look('settings');
    await view(page, 'learn');
    await page.evaluate(() => document.querySelectorAll('.part:not([open]) summary').forEach(s => s.click()));
    await look('learn');
    for (const id of ['airport', 'office']) {
      await view(page, 'learn');
      await page.locator(`.book[data-l=${id}]`).click();
      await page.locator('#go').waitFor();
      await look(id);
      await page.locator('#go').click();
      await page.locator('.say').waitFor();
      await look(`a lesson of ${id}`);
      await page.locator('#stop').click();
      await page.locator('#parts').waitFor();
    }
    await view(page, 'words');
    await look('words');
  }
});

test('the first list brings the shared files of its own level alone, and a list of a later level brings those of that level', async t => {
  const { page, asked } = await device(t, full), shared = () => [...new Set(asked.filter(u => /\/(definitions|levels)-/.test(u)).map(u => u.replace(/.*\/([^/.]+)\..*/, '$1')))].sort();
  await page.locator('.nowl').first().click();
  await page.locator('#go').waitFor();
  await page.waitForTimeout(1000);
  assert.deepEqual(shared(), ['definitions-nl-NL', 'levels-nl-NL']);
  await page.locator('#bk').click();
  await page.locator('.level > summary').last().click();
  await page.locator('.level').last().locator('.part summary').first().click();
  await page.locator('.book[data-l=seasons]').click();
  await page.locator('#go').waitFor();
  await page.waitForTimeout(1000);
  assert.deepEqual(shared(), ['definitions-nl-NL', 'definitions-nl-NL-A2', 'levels-nl-NL', 'levels-nl-NL-A2']);
  await page.locator('.use summary').click();
  assert.match(await page.locator('#uw').innerText(), /\bA2\b/, 'its words have their level');
  await page.locator('.learnt .tw', { hasText: 'herfst' }).click();
  await page.locator('#sheet').getByText(/autumn/).first().waitFor();
});
