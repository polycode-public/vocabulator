// What a learner reads wrong when the program writes it for English alone, and what a view says when its file is not here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answers, device, en, lists, site, view } from './helper.mjs';

const s = site(), course = (home, target, ui) => ({ setup: c => c.addInitScript(want => { const open = indexedDB.open.bind(indexedDB); indexedDB.open = (...a) => { const r = open(...a); r.addEventListener('success', () => { const kv = r.result.transaction('kv', 'readwrite').objectStore('kv'), g = kv.get('settings'); g.onsuccess = () => g.result?.set || kv.put({ ...g.result, ...want, set: 1 }, 'settings'); }, { once: true }); return r; }; }, { home, target, ui }) });

test('sizes, the name of the course and a colon follow the language of the app', async t => {
  for (const [ui, size, name] of [['fr', /\d,\d\sMo\b/, 'Néerlandais depuis l’anglais'], ['nl', /\d,\d\sMB\b/, 'Nederlands vanuit het Engels'], ['es', /\d,\d\sMB\b/, 'Neerlandés desde el inglés'], ['en', /\d\.\d\sMB\b/, 'Dutch from English']]) {
    const { page } = await device(t, s, course('en', 'nl', ui)); await page.reload(); await page.locator('#dl').waitFor();
    assert.equal(await page.locator('h1').innerText(), name); assert.match(await page.locator('#dl').innerText(), size);
    await page.locator('.book').first().click(); await page.locator('#go').waitFor(); await view(page, 'storage'); assert.match(await page.locator('.parts span').first().innerText(), ui === 'fr' ? /\S\u00a0: \d/ : /\S: \d/);
  }
});

test('the closest right answer has no space before its question mark', async t => {
  const { page } = await device(t, s, course('es', 'nl', 'es')); await page.reload(); await page.locator('.book[data-l=market]').click(); await page.locator('#go').click();
  await page.locator('#ans').fill('xx cuánto yy cuesta'); await page.locator('#ok').click(); await page.locator('.fb').waitFor();
  const text = await page.locator('.fb').innerText(); assert.match(text, /¿Cuánto cuesta\?/); assert.doesNotMatch(text, / \?/);
});

test('the numbers of a word say what they are before the first word, and a word that is used more has a higher bar', async t => {
  const { page } = await device(t, s, { log: answers(['hello-s1-read', 'ok']) }); await page.locator('.book[data-l=hello]').first().click(); await page.locator('.use summary').click(); await page.locator('.use .w').first().waitFor();
  const at = css => page.locator(css).first().evaluate(e => e.getBoundingClientRect().top); assert.ok(await page.getByText(`${en('permil')}.`).evaluate(e => e.getBoundingClientRect().top) < await at('.use .w'));
  const bars = await page.locator('.use .w').evaluateAll(ws => ws.map(w => [...w.querySelectorAll('.fq i')].map(i => [Number(i.textContent.replace(/\D/g, '')), i.querySelector('s').getBoundingClientRect().height]))); const all = bars.flat().filter(([n]) => n > 30).sort((a, b) => a[0] - b[0]);
  assert.ok(all.length > 20); for (let i = 1; i < all.length; i++) if (all[i][0] > all[i - 1][0] * 1.5) assert.ok(all[i][1] > all[i - 1][1], `${all[i - 1]} and ${all[i]}`);
});

test('a lesson says one time that a wrong answer comes back, where the number of exercises grows', async t => {
  const { page } = await device(t, s); await page.locator('.book[data-l=market]').first().click(); await page.locator('#go').click(); const count = async () => +(await page.locator('.way').innerText()).match(/of (\d+)/)[1], said = () => page.getByText(en('comes_back')).count();
  await page.locator('#ans').waitFor(); const start = await count(); assert.equal(await said(), 0);
  await page.locator('#sk').click(); await page.locator('#nx').waitFor(); assert.equal(await said(), 1); await page.locator('#nx').click(); await page.locator('#sk').waitFor(); assert.equal(await count(), start + 1);
  await page.locator('#sk').click(); await page.locator('#nx').waitFor(); assert.equal(await said(), 0, 'it does not say so again'); await page.locator('#nx').click(); await page.locator('#sk').waitFor(); assert.equal(await count(), start + 2);
});

test('the days of the progress page are written out', async t => {
  const { page } = await device(t, s, { log: answers(['hello-s1-read', 'ok']) }); await view(page, 'progress'); const text = await page.locator('main').innerText();
  assert.match(text, /\d{1,2} \p{Lu}\p{L}+ – \d{1,2} \p{Lu}\p{L}+/u); assert.doesNotMatch(text, /\d{4}-\d\d-\d\d/);
});

test('with no connection and no file of them, the quirks have their heading and say what they need', async t => {
  const { page, context } = await device(t, s); await page.evaluate(() => navigator.serviceWorker.ready); await context.setOffline(true); await page.reload(); await page.locator('.book').first().waitFor(); await view(page, 'quirks');
  const text = await page.locator('main').innerText(); assert.ok(text.includes(en('quirks')) && text.includes(en('needsnet'))); assert.ok(!text.includes(en('missing')));
});
