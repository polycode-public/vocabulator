import { test as base, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { serve } from './server.mjs';

export const LOCAL = process.env.LOCAL === '1';
export const SITE_DIR = process.env.SITE_DIR || fileURLToPath(new URL('../dist', import.meta.url));
// The prototype has no "Preview" mark, no noindex and no plain packs.
export const PROTOTYPE = process.env.SMOKE_PROTOTYPE === '1';

export const test = base.extend({
  site: [async ({}, use) => {
    if (!LOCAL) {
      if (!process.env.SITE_URL) throw new Error('Set SITE_URL to an address, or LOCAL=1 to test a folder');
      return use(new URL('/', process.env.SITE_URL).href);
    }
    const server = await serve(SITE_DIR);
    await use(server.url);
    await server.close();
  }, { scope: 'worker' }],
  // Each address that the browser asked for. The test fails when a request or a script went wrong.
  requests: [async ({ context }, use) => {
    const asked = [], wrong = [];
    // A test is no visitor. With this the app counts nothing and sends nothing.
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
    context.on('request', r => asked.push(r.url()));
    context.on('requestfailed', r => wrong.push(`request failed: ${r.url()} ${r.failure()?.errorText}`));
    // The sound of the lists is not in git, so a folder of the build has none. On the real address it must be there.
    const absent = url => LOCAL && new URL(url).pathname.startsWith('/large/audio/');
    context.on('response', r => { if (r.status() >= 400 && !absent(r.url())) wrong.push(`status ${r.status()}: ${r.url()}`); });
    context.on('console', m => { if (m.type() === 'error' && !(m.location().url && absent(m.location().url))) wrong.push(`console error: ${m.text()} ${m.location().url}`); });
    context.on('weberror', e => wrong.push(`script error: ${e.error()}`));
    await use(asked);
    expect(wrong, 'errors in the browser').toEqual([]);
    expect(asked.filter(u => new URL(u).pathname.startsWith('/signal')), 'requests that count a visitor').toEqual([]);
  }, { auto: true }],
});

export async function checkPage(page) {
  const text = `${await page.title()}\n${await page.locator('body').innerText()}`;
  expect(text, `text of ${page.url()}`).not.toMatch(/\bundefined\b/);
  if (!PROTOTYPE) await expect(page.getByText(/\b(Preview|Versión preliminar|Préversion)\b/).filter({ visible: true }).first(), `"Preview" mark on ${page.url()}`).toBeVisible();
}
export { expect };
