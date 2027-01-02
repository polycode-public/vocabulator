// node source/large/try.mjs <folder of recordings> [engines]     npm --prefix source ci comes first
// Runs the speech model of the manifest in real browsers, under the policy of the site, and prints what it needs and what it hears.
// The folder has x.wav (one channel, 16,000 samples a second, 16 bits) and x.txt with the words that were said.
// The files of the manifest are taken one time and stay in source/large/.site/, which is not in git.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium, firefox, webkit } from 'playwright';
import { CONTENT_SECURITY_POLICY } from '../infra/lib/headers.mjs';
import { download, whole } from './download.js';
import { readManifest, siteName } from './files.mjs';
import { serve } from './stand-in.mjs';

const [folder, names = 'chromium,firefox,webkit'] = process.argv.slice(2), here = f => fileURLToPath(new URL(f, import.meta.url));
if (!folder) throw new Error('Give the folder of the recordings');
const files = (await readManifest()).filter(e => e.name.startsWith('speech/')).map(e => ({ ...e, path: siteName(e) }));
for (const e of files) {
  const at = join(here('.site'), e.path);
  if (await readFile(at).catch(() => null)) continue;
  const bytes = await whole(await download(e.from), { ...e, gzip: undefined });
  await mkdir(dirname(at), { recursive: true }); await writeFile(at, e.gzip ? gzipSync(bytes, { level: 9 }) : bytes);
}
const OWN = ['download.js', 'speech-worker.js'];
const site = await serve(name => name === 'index.html' ? '<!DOCTYPE html><title>Speech</title>' : readFile(OWN.includes(name) ? here(name) : join(here('.site'), name)).catch(() => null), { headers: { 'content-security-policy': CONTENT_SECURITY_POLICY } });

const plain = s => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/);
/** How many words must change to make the one sentence from the other. */
function changes(a, b) { let row = b.map((_, i) => i + 1); row.unshift(0); for (const [i, x] of a.entries()) { const next = [i + 1]; for (const [j, y] of b.entries()) next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + (x === y ? 0 : 1))); row = next; } return row.at(-1); }
async function memory(root) { // the share of each process of the browser, in MB. Linux alone has it
  const of = async p => Number(/^Pss:\s+(\d+)/m.exec(await readFile(`/proc/${p}/smaps_rollup`, 'utf8').catch(() => ''))?.[1] ?? 0), under = new Map();
  for (const p of (await readdir('/proc').catch(() => [])).filter(n => /^\d+$/.test(n))) { const s = await readFile(`/proc/${p}/stat`, 'utf8').catch(() => ''), parent = s.slice(s.lastIndexOf(')') + 2).split(' ')[1]; under.set(parent, [...(under.get(parent) ?? []), p]); }
  const all = p => [p, ...(under.get(p) ?? []).flatMap(all)];
  return (await Promise.all((under.get(String(root)) ?? []).flatMap(all).map(of))).reduce((a, b) => a + b, 0) / 1024;
}

const said = (await readdir(folder)).filter(f => f.endsWith('.wav')).sort(), middle = a => a.toSorted((x, y) => x - y)[a.length >> 1];
for (const name of names.split(',')) {
  const browser = await { chromium, firefox, webkit }[name].launch(), page = await browser.newPage(), faults = [];
  page.on('console', m => { if (m.type() === 'error') faults.push(m.text()); });
  await page.goto(`${site.url}index.html`);
  const before = await memory(process.pid); let most = 0;
  const look = setInterval(async () => { most = Math.max(most, await memory(process.pid)); }, 200);
  const ask = message => page.evaluate(m => new Promise(ok => {
    self.worker ??= new Worker('/speech-worker.js', { type: 'module' });
    const t = performance.now(); worker.onmessage = e => { if (!('got' in e.data)) ok({ ...e.data, seconds: (performance.now() - t) / 1000 }); }; worker.onerror = e => ok({ error: e.message });
    worker.postMessage(m.wav ? { audio: Float32Array.from(new Int16Array(Uint8Array.from(atob(m.wav), c => c.charCodeAt(0)).buffer), x => x / 32768) } : m);
  }), message);
  const start = await ask({ files }), results = [];
  if (start.error) { console.log(name, start.error, faults); process.exitCode = 1; }
  else for (const f of said) { const text = (await readFile(join(folder, f.replace(/wav$/, 'txt')), 'utf8')).trim(), wav = await readFile(join(folder, f)), r = await ask({ wav: wav.subarray(44).toString('base64') }); results.push({ text, heard: r.text ?? r.error, seconds: r.seconds, wrong: changes(plain(text), plain(r.text ?? '')) }); }
  clearInterval(look);
  for (const r of results) console.log(`  ${r.text}  =>  ${r.heard}`);
  if (results.length) console.log(`${name}: ready in ${start.seconds.toFixed(1)} s, ${middle(results.map(r => r.seconds)).toFixed(1)} s for a sentence, ${Math.round(most - before)} MB more memory at most, ${results.filter(r => !r.wrong).length} of ${results.length} sentences whole, ${Math.round(100 * results.reduce((n, r) => n + r.wrong, 0) / results.reduce((n, r) => n + plain(r.text).length, 0))}% of the words wrong. Console: ${faults.join(' | ') || 'nothing'}`);
  await browser.close();
}
await site.close();
