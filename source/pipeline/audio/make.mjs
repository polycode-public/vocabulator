/* Makes the sound of lists, listens to it, and writes what a release needs.
   Usage: node pipeline/audio/make.mjs <list> …   It needs uv, and a connection the first time.
   The files go to pipeline/downloads/audio/, which git ignores. manifest.json gets their entries, in the form of source/large/manifest.json, and heard.json what the recogniser wrote. */
import { execFileSync, spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { readLists } from '../../build/shapes.mjs'; import { file, here as pipeline } from '../download.mjs'; import { join } from './file.mjs'; import { forVoice, partsOf, textHash, understood } from './spoken.mjs';
const here = p => new URL(p, import.meta.url), json = p => JSON.parse(readFileSync(p, 'utf8')), hash = b => createHash('sha256').update(b).digest('hex'), down = p => pipeline(`downloads/audio/${p}`), path = fileURLToPath, PINS = json(here('voices.json'));
const RELEASE = 'https://github.com/polycode-public/vocabulator/releases/download/audio-1/';
// A word or a sentence that is never understood is a fault of the voice. It stays out of the file, and the app then uses a voice of the device. The passage plays as one, so it keeps all its sentences.
// A part that is not understood is spoken again, slower or with a calmer voice. A word is spoken slowly from the start, and after a lead: see speak.py.
const SETTINGS = [{ slow: 1, noise: .5 }, { slow: 1.15, noise: .5 }, { slow: 1.1, noise: .3 }, { slow: 1.25, noise: .4 }, { slow: 1, noise: .2 }, { slow: 1.3, noise: .6 }], WORD = .1, LEAD = 'Het woord is:', isWord = p => p.id.startsWith('w.'), inPassage = p => /^p\d+$/.test(p.id), isShort = p => p.text.split(/\s+/).length < 3;

function python() { const env = path(down('env')), bin = `${env}/bin/python`, wants = path(here('requirements.txt')); if (!existsSync(bin)) execFileSync('uv', ['venv', '-q', '--python', '3.13', env], { stdio: 'inherit' }); execFileSync('uv', ['pip', 'sync', '-q', '--python', bin, wants], { stdio: 'inherit' }); return bin; }
const run = (bin, script, job) => new Promise((ok, no) => { const p = spawn(bin, [path(here(script))], { stdio: ['pipe', 'pipe', 'inherit'] }); let out = ''; p.stdout.on('data', d => out += d); p.on('close', code => code ? no(Error(`${script} ended with ${code}`)) : ok(out)); p.stdin.end(JSON.stringify(job)); });

async function make(ids) {
  for (const f of ['env', 'voice', 'listener', 'parts']) mkdirSync(down(f === 'env' ? '' : f), { recursive: true });
  const bin = python(); for (const [what, { files }] of Object.entries(PINS)) for (const [name, s] of Object.entries(files)) await file(name, s, down(`${what}/${name}`));
  const words = new Set(gunzipSync(readFileSync(pipeline('opentaal/wordlist.txt.gz'))).toString('utf8').split('\n').map(w => w.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())), rules = { isWord: w => words.has(w), names: Object.keys(json(pipeline('../content/exceptions.json')).names) };
  const lists = readLists().filter(l => ids.includes(l.id)), all = lists.flatMap(l => partsOf(l).map(p => ({ ...p, list: l, key: `${l.id}.${p.id}`, heard: [] }))); let left = all;
  for (const s of SETTINGS) { if (!left.length) break; const parts = down('parts/'), lead = p => isWord(p) || (p.heard.length && isShort(p)) ? LEAD : undefined, asked = new Map(left.map(p => [p, lead(p)]));
    await run(bin, 'speak.py', { voice: path(down(`voice/${PINS.voice.name}.onnx`)), out: path(parts), parts: left.map(p => ({ id: `${p.key}.${p.heard.length}`, text: forVoice(p.text), slow: s.slow + (isWord(p) ? WORD : 0), noise: s.noise, lead: asked.get(p) })) });
    const heard = JSON.parse(await run(bin, 'hear.py', { model: path(down('listener')), files: Object.fromEntries(left.map(p => [p.key, path(new URL(`${p.key}.${p.heard.length}.wav`, parts))])) }));
    for (const p of left) p.heard.push(heard[p.key]); left = left.filter(p => !(p.good = understood(asked.get(p) ? `${LEAD} ${p.text}` : p.text, p.heard.at(-1), rules))); console.log(`${all.length - left.length} of ${all.length} parts understood`); }
  const at = here('manifest.json'), log = here('heard.json'), manifest = existsSync(at) ? json(at) : [], report = existsSync(log) ? json(log) : {};
  for (const l of lists) { const mine = all.filter(p => p.list === l), bytes = join(mine.filter(p => p.good || inPassage(p)).map(p => [p.id, readFileSync(down(`parts/${p.key}.${p.good ? p.heard.length - 1 : 0}.mp3`))])), name = `nl-NL-${l.id}.mp3`, sentences = mine.filter(p => !isWord(p)); writeFileSync(down(name), bytes);
    const entry = { name: `audio/${name}`, type: 'audio/mpeg', size: bytes.length, sha256: hash(bytes), licence: l.license ? 'CC-BY-NC-SA-4.0' : 'CC-BY-SA-4.0', from: RELEASE + name }, i = manifest.findIndex(e => e.name === entry.name); if (i < 0) manifest.push(entry); else manifest[i] = entry;
    report[l.id] = { sha256: entry.sha256, text: textHash(mine), voice: PINS.voice.name, words: [mine.filter(p => isWord(p) && p.good).length, mine.length - sentences.length], sentences: [sentences.filter(p => p.good).length, sentences.length], doubts: mine.filter(p => !p.good).map(p => ({ part: p.id, text: p.text, heard: [...new Set(p.heard)] })) };
    console.log(`${name}: ${bytes.length} bytes, ${report[l.id].sentences.join(' of ')} sentences and ${report[l.id].words.join(' of ')} words understood`); }
  writeFileSync(at, JSON.stringify(manifest, null, 1) + '\n'); writeFileSync(log, JSON.stringify(report, null, 1) + '\n'); rmSync(down('parts'), { recursive: true });
}
if (import.meta.main) { const ids = process.argv.slice(2); if (!ids.length) throw Error('Name one or more lists'); await make(ids); }
