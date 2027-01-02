// The covers of the lists, and the site with drafts that the browser tests use.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { COLOURS, colours, picture } from '../app/covers.js';

const json = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8')), topics = Object.keys(json('content/topics.json').concepts), of = topic => ({ id: 'x', topic });
const light = hex => { const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex, [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('each topic has a picture and a colour of its own, and a new topic gets the plain cover', () => {
  const plain = picture(of('volcanoes')), ground = colours(of('volcanoes'));
  assert.ok(plain.includes('<path'));
  assert.equal(new Set([plain, ...topics.map(t => picture(of(t)))]).size, topics.length + 1);
  assert.equal(new Set([ground, ...topics.map(t => colours(of(t)))].map(([c]) => c)).size, topics.length + 1);
  for (const odd of ['constructor', 'toString']) assert.equal(picture({ id: odd, topic: odd }), plain);
});
test('the text on each cover has a contrast of 4.5 or more', () => {
  for (const [topic, [c, k]] of [...Object.entries(COLOURS), ['none', colours(of('none'))]]) assert.ok(contrast(c, k) >= 4.5, `${topic}: ${contrast(c, k).toFixed(2)}`);
  assert.ok(contrast('#fff', '#000') > 20.9);
});

const site = fileURLToPath(new URL('../build/site.mjs', import.meta.url)), run = (...args) => execFileSync(process.execPath, [site, ...args], { stdio: 'pipe' });
test('the site build takes drafts for a folder of its own alone, and empties no folder that is not a site', t => {
  const folder = mkdtempSync(join(tmpdir(), 'site-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  assert.throws(() => run('--drafts'), /--drafts needs --out/);
  assert.throws(() => run('--out', fileURLToPath(new URL('..', import.meta.url))), /a folder of its own/);
  writeFileSync(join(folder, 'letter.txt'), 'mine');
  assert.throws(() => run('--drafts', '--out', folder), /something else than a site/);
  assert.equal(readFileSync(join(folder, 'letter.txt'), 'utf8'), 'mine');
  rmSync(join(folder, 'letter.txt'));
  run('--drafts', '--out', folder);
  const register = json('build/lists.json'), ids = p => new Set(JSON.parse(readFileSync(p, 'utf8')).hasPart.map(l => l.identifier)), here = ids(join(folder, 'catalogue.json')), live = ids(new URL('../dist/catalogue.json', import.meta.url));
  assert.deepEqual([...here].sort(), register.map(e => e.id).sort());
  assert.deepEqual(register.filter(e => e.draft && live.has(e.id)), []);
});
