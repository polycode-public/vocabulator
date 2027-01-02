// The privacy page and the accessibility page say the same in the four languages of the app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { make, UI } from '../app/strings.js';
import { PAGES, fileOf } from '../privacy/languages.mjs';

const read = f => readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8'), main = html => html.slice(html.indexOf('<h1>'), html.indexOf('</main>'));
/** What a translation cannot change: the order of the blocks, the addresses, the numbers and the names. */
const bones = html => ({ tags: [...main(html).matchAll(/<(h[1-3]|p|ul|li|table|tr|t[hd]|b|a|code)[ >]/g)].map(m => m[1]), links: [...main(html).matchAll(/href="([^"]+)"/g)].map(m => m[1]), numbers: [...main(html).split(/<[^>]*>/).join(' ').matchAll(/\d+([.,]\d+)*/g)].map(m => m[0].replace(/[.,]$/, '')).sort(),
  names: ['Polycode Limited', 'Anthropic', 'Claude', 'Amazon Web Services', 'YouTube', 'Google', 'GitHub', 'Global Privacy Control', 'Do Not Track', 'axe-core', 'WCAG', 'VoiceOver', 'TalkBack', 'NVDA'].map(n => `${n} ${main(html).split(n).length - 1}`) });

for (const page of ['privacy', 'accessibility']) test(`the ${page} page has the same parts, addresses, numbers and names in each language`, () => {
  const english = bones(read(fileOf(page, 'en')));
  assert.ok(english.tags.length > 50 && english.numbers.length >= 4 && english.links.length);
  for (const l of UI.slice(1)) { const own = bones(read(fileOf(page, l))); for (const k of ['tags', 'links', 'numbers']) assert.deepEqual(own[k], english[k], `${l} ${k}`); for (const [i, n] of english.names.entries()) assert.equal(/ 0$/.test(own.names[i]), / 0$/.test(n), `${l} ${n}`); }
});
test('each page names its language, leads to the other three, and a translation says that the English text counts', () => {
  assert.deepEqual(Object.keys(PAGES), UI);
  for (const page of ['privacy', 'accessibility']) for (const l of UI) { const html = read(fileOf(page, l));
    assert.ok(html.includes(`<html lang="${PAGES[l].tag}">`), l);
    assert.deepEqual([...html.matchAll(/hreflang="([^"]+)"/g)].map(m => m[1]), UI.filter(x => x !== l).map(x => PAGES[x].tag));
    assert.equal(html.includes('id="counts"'), l !== 'en', `${page} ${l}`);
    assert.ok(html.includes(`<span class="preview">${make(l)('preview')}</span>`), `${page} ${l}: the mark of the preview is that of the app`);
    assert.equal(html.includes(`<title>${html.slice(html.indexOf('<h1>') + 4, html.indexOf('</h1>'))}: Polycode Vocabulator</title>`), true, `${page} ${l}`); }
});
test('the privacy page names the buttons and the pages of the app as the app does, in each language', () => {
  for (const l of UI) { const t = make(l), text = main(read(fileOf('privacy', l))).split(/<[^>]*>/).join('');
    for (const k of ['erase', 'removeall', 'settings', 'storage', 'rec']) assert.ok(text.includes(t(k)), `${l} ${k}: ${t(k)}`);
    for (const k of ['ct_t', 'dlall']) { const name = t(k, { s: '' }).split(/\s?[:(]/)[0].trim(); assert.ok(text.includes(name), `${l} ${k}: ${name}`); } }
});
