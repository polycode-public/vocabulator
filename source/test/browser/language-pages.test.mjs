// What a learner meets in Dutch, Spanish and French: the pages on privacy and accessibility, quotes in notes, and a page Share with no code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { make, UI } from '../../app/strings.js';
import { answers, device, en, site, view } from './helper.mjs';

const s = site('chromium');
const speak = async (page, { home, target, ui }) => { await view(page, 'more'); for (const [css, v] of [['#sh', home], ['#st', target], ['#su', ui]]) if (v) { await page.locator(css).selectOption(v); await page.waitForFunction(([c, x]) => document.querySelector(c)?.value === x, [css, v]); } };

test('the links to the privacy page and the accessibility page open them in the language of the app, also with no connection', async t => {
  const { page, context } = await device(t, s);
  await page.evaluate(async () => { const { active } = await navigator.serviceWorker.ready; if (active.state !== 'activated') await new Promise(ok => active.addEventListener('statechange', ok, { once: true })); });
  await page.reload(); await page.locator('#nav a').first().waitFor();
  const titles = { privacy: { en: 'Your privacy', nl: 'Je privacy', es: 'Tu privacidad', fr: 'Votre vie privée' }, acc: { en: 'Accessibility', nl: 'Toegankelijkheid', es: 'Accesibilidad', fr: 'Accessibilité' } };
  for (const ui of UI) {
    await context.setOffline(false);
    await page.goto(s.url); await page.locator('#nav a').first().waitFor();
    await speak(page, { ui });
    await context.setOffline(true);
    for (const from of ['about', 'more']) for (const what of ['privacy', 'acc']) {
      await view(page, from);
      await page.locator('main').getByRole('link', { name: make(ui)(what), exact: true }).first().click();
      await page.getByRole('heading', { name: titles[what][ui], level: 1, exact: true }).waitFor();
      assert.equal(await page.locator('#counts').count(), ui === 'en' ? 0 : 1);
      await page.goBack(); await page.locator('#nav a').first().waitFor();
    }
  }
});

test('a note quotes Spanish and French in their own language, and the words of the learner’s language stay in theirs', async t => {
  const marked = async (home, target, list, sid) => {
    const { page } = await device(t, s);
    await speak(page, { home, target });
    await view(page, 'learn');
    await page.evaluate(([l, h, g, q]) => new Promise((ok, no) => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const x = r.result.transaction('kv', 'readwrite'); x.objectStore('kv').put({ l, h, g, i: 0, ok: 0, n: 0, t0: 0, again: 3, q }, 'lesson'); x.oncomplete = () => { r.result.close(); ok(); }; x.onerror = no; }; r.onerror = no; }), [list, home, target, [[sid, 'write'], [sid, 'write']]]);
    await page.locator(`.book[data-l=${list}]`).click(); await page.locator('#go').waitFor();
    await page.goto(`${s.url}?#lesson`); await page.reload();
    await page.locator('#sk').click();
    await page.locator('.tip').waitFor();
    return page.locator('.tip bdi').evaluateAll(all => all.map(b => [b.lang, b.textContent]));
  };
  assert.deepEqual(await marked('en', 'es', 'groceries', 's2'), [['es-ES', 'nosotros']], '“we” is English');
  assert.deepEqual(await marked('en', 'fr', 'groceries', 's2'), [['fr-FR', 'avoir besoin de'], ['fr-FR', 'de']], '“have need of” is English');
  assert.deepEqual(await marked('es', 'fr', 'returns', 's2'), [['fr-FR', 'Chaussures'], ['fr-FR', 'petites']], '«zapatos» is Spanish');
  assert.deepEqual(await marked('fr', 'es', 'late', 's1'), [['es-ES', 'llego tarde'], ['es-ES', 'soy tarde']]);
});

test('Share has no heading for a code when there is no code, and its other ways stay', async t => {
  const second = answers(['market-s2-build', 'ok']), { page } = await device(t, s, { log: second });
  await view(page, 'share');
  await page.locator('#sf').waitFor();
  assert.equal(await page.getByRole('heading', { name: en('sh_qrh'), exact: true }).count(), 0);
  assert.equal(await page.locator('.wayqr .qr').count(), 0);
  assert.equal(await page.locator('#lk').count(), 1);
  assert.match(await page.locator('main').innerText(), /Two ways, from quickest/);
  const { page: skipped } = await device(t, s, { log: answers(['market-s1-read', 'no', 'empty']) });
  await view(skipped, 'share');
  await skipped.locator('#sf').waitFor();
  assert.equal(await skipped.getByRole('heading', { name: en('sh_lkh'), exact: true }).count(), 0, 'a skipped step gives nothing to send but the file');
  const { page: first } = await device(t, s, { log: answers(['market-s1-read', 'ok']) });
  await view(first, 'share');
  await first.getByRole('heading', { name: en('sh_qrh'), exact: true }).waitFor();
  assert.equal(await first.locator('.wayqr .qr').count(), 1);
});

test('at 320 pixels the tables of the pages fit in each language, with hyphens in long words', async t => {
  const { page } = await device(t, s, { width: 320 });
  for (const name of ['privacy', 'accessibility']) for (const l of UI) {
    await page.goto(`${s.url}${l === 'en' ? name : `${name}.${l}`}.html`);
    assert.deepEqual(await page.locator('.scroll').evaluateAll(all => all.map(d => d.scrollWidth - d.clientWidth).filter(Boolean)), [], `${name} ${l}`);
  }
});
