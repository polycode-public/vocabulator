// From an assistant to the app: the page that says how, and the link that a lesson of the MCP server ends with.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ready, scan } from '../../accessibility/axe.mjs';
import { targetFaults, widthFaults } from '../../accessibility/looks.mjs';
import { make, UI } from '../../app/strings.js';
import { assistantPage } from '../../mcp/install/page.mjs';
import { connect } from '../mcp-client.mjs';
import { device, ENGINES, site, view } from './helper.mjs';

const s = site(...ENGINES.map(([n]) => n));
for (const [engine, skip] of ENGINES) test(`${engine}: the link at the end of a lesson with an assistant opens in the app, and both show the same check number`, { skip }, async t => {
  const { call } = await connect(t, { server: new URL('../../mcp/server.mjs', import.meta.url).pathname, cut: true }), { value: lesson } = await call('get_lesson', { list: 'hello' });
  for (const [i, e] of lesson.exercises.entries()) await call('check_answer', { exercise: e.id, answer: i % 5 ? e.example_answer ?? 'A' : 'zzz' });
  const { value: p } = await call('progress'), [course] = Object.keys(p.links), { page } = await device(t, s, { engine, path: `#${p.links[course].split('#')[1]}` });
  await page.locator('#ad').click();
  await page.locator('#fp').waitFor();
  assert.equal(await page.locator('#fp').innerText(), p.check_numbers[course]);
  await view(page, 'learn');
  await page.locator('.nowl[data-l=hello] .st').waitFor();
});
test('Settings leads to the page on assistants, in the language of the app', async t => {
  const { page } = await device(t, s);
  for (const ui of UI) {
    await view(page, 'more'); await page.locator('#su').selectOption(ui);
    await page.getByRole('link', { name: make(ui)('as_link'), exact: true }).click();
    await page.getByRole('heading', { level: 1, name: make(ui)('as_link'), exact: true }).waitFor();
    await page.goBack(); await page.locator('#nav a').first().waitFor();
  }
});
test('the page of a release, with its file and its commands, passes the checks of accessibility and fits a phone', async t => {
  const { page } = await device(t, s, { setup: ready, context: { serviceWorkers: 'block' } });
  await page.route('**/assistant*.html', r => r.fulfill({ contentType: 'text/html', body: assistantPage(r.request().url().split('.').at(-2).length === 2 ? r.request().url().split('.').at(-2) : 'en', '1.2.3') }));
  for (const l of UI) { await page.goto(`${s.url}assistant${l === 'en' ? '' : `.${l}`}.html`); await page.locator('#install').waitFor(); assert.deepEqual(await scan(page), [], l); await page.setViewportSize({ width: 320, height: 640 }); assert.deepEqual([...await targetFaults(page), ...await widthFaults(page)], [], l); }
});
