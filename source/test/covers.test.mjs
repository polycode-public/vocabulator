// The covers of the lists, and the site with drafts that the browser tests use.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { COLOURS, colours, picture } from '../app/covers.js';

const json = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8')), out = new Set(json('build/lists.json').filter(e => !e.draft).map(e => json(`content/lists/${e.id}.json`).topic)), topics = Object.keys(json('content/topics.json').concepts).filter(t => out.has(t)), of = topic => ({ id: 'x', topic });
const light = hex => { const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex, [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

// A topic can come before its picture, with the plan of a level. It needs one before a list of it is published.
test('each topic of a published list has a picture and a colour of its own, and a new topic gets the plain cover', () => {
  const plain = picture(of('volcanoes')), ground = colours(of('volcanoes'));
  assert.ok(plain.includes('<path'));
  assert.equal(new Set([plain, ...topics.map(t => picture(of(t)))]).size, topics.length + 1);
  assert.equal(new Set([ground, ...topics.map(t => colours(of(t)))].map(([c]) => c)).size, topics.length + 1);
  for (const odd of ['constructor', 'toString']) assert.equal(picture({ id: odd, topic: odd }), plain);
});
test('the topics of the second level have a picture and a colour of their own, and no colour is near another one', () => {
  const plain = of('volcanoes'), all = Object.keys(COLOURS), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), far = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  for (const t of ['work', 'feelings', 'society', 'nature', 'tales']) {
    assert.ok(all.includes(t) && picture(of(t)) !== picture(plain), t);
    assert.doesNotMatch(picture(of(t)), /<text|<image|href/, `${t}: a picture holds no word`);
    for (const o of [...all.filter(o => o !== t).map(o => [o, COLOURS[o][0]]), ['none', colours(plain)[0]]]) assert.ok(far(COLOURS[t][0], o[1]) > 45, `${t} and ${o[0]}: ${far(COLOURS[t][0], o[1]).toFixed()}`);
  }
  assert.equal(new Set(all.map(t => picture(of(t)))).size, all.length);
  // In a partner's look each topic has one of its two colours.
  assert.deepEqual([...new Set(all.map(t => colours(of(t), true)[0]))].sort(), ['var(--pink)', 'var(--plum)']);
});
/** The crosses of a drawing that are red: a closed shape of twelve sides with right angles. */
const redCrosses = svg => [...svg.matchAll(/<path\b[^>]*>/g)].map(m => m[0]).filter(p => { const fill = p.match(/fill="#([0-9a-f]{6})"/)?.[1], [r, g, b] = [0, 2, 4].map(i => parseInt(fill?.slice(i, i + 2), 16)); return r > 150 && g < 100 && b < 100 && p.match(/ d="([^"]+)"/)[1].split(/(?=M)/).some(s => /^M[\d .-]+(?:[hv][\d.-]+){11,12}z?$/i.test(s)); });
test('no picture has a red cross, because that is the emblem of the Red Cross', () => {
  for (const id of ['market', 'groceries', 'firstday', 'client', 'returns', 'late']) assert.deepEqual(redCrosses(picture({ id, topic: 'shopping' })), [], id);
  for (const t of Object.keys(COLOURS)) assert.deepEqual(redCrosses(picture(of(t))), [], t);
  assert.equal(redCrosses(picture(of('health')).replaceAll('fill="#fff"', 'fill="#e0341d"')).length, 1, 'the check knows a red cross');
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
  assert.deepEqual([...here].sort(), register.filter(e => existsSync(new URL(`../content/lists/${e.id}.json`, import.meta.url))).map(e => e.id).sort());
  assert.deepEqual(register.filter(e => e.draft && live.has(e.id)), []);
});
