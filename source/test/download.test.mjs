// The queue behind "Download all", with pretended files.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fault, fetchAll } from '../app/download.js';

const files = n => Array.from({ length: n }, (_, i) => `f${i}`), pause = async () => {};

test('a few files are fetched at a time, and each one once', async () => {
  let now = 0, most = 0; const asked = [];
  const r = await fetchAll(files(30), { pause, pull: async p => { asked.push(p); most = Math.max(most, ++now); await new Promise(setImmediate); now--; } });
  assert.equal(most, 4); assert.deepEqual(asked.sort(), files(30).sort()); assert.equal(r.came.length, 30);
});
test('a lost connection is waited out for as long as it takes, and the wait grows to half a minute', async () => {
  let left = 12; const waits = [], told = [], r = await fetchAll(['a'], { pause: async ms => { waits.push(ms); }, tell: s => told.push(s), pull: async () => { if (left-- > 0) throw TypeError('Failed to fetch'); } });
  assert.deepEqual(r.came, ['a']); assert.deepEqual(waits.slice(0, 7), [1000, 2000, 4000, 8000, 16000, 30000, 30000]); assert.deepEqual([told[0], told.at(-1)], ['wait', 'run']);
});
test('a file that is refused three times is left out, and the others arrive', async () => {
  let tries = 0; const r = await fetchAll(files(9), { pause, pull: async p => { if (p === 'f2') { tries++; throw fault('refused', 404); } } });
  assert.equal(tries, 3); assert.deepEqual(r.refused, ['f2']); assert.equal(r.came.length, 8);
});
test('a full store ends the download at once', async () => {
  let n = 0; const r = await fetchAll(files(50), { pause, pull: async () => { if (++n > 5) throw fault('full'); } });
  assert.equal(r.full, true); assert.ok(n < 12, `${n} files were asked for`);
});
test('a stop ends the download, also in the middle of a wait', async () => {
  const stop = new AbortController(), r = fetchAll(files(50), { signal: stop.signal, pull: async () => { throw fault('net'); } });
  setTimeout(() => stop.abort(), 20); const t0 = Date.now(); assert.deepEqual((await r).came, []); assert.ok(Date.now() - t0 < 500);
});
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; // Node has no window
