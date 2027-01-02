// Speech on the device: the files of the model, the microphone, and the worker that turns a recording into text. The sound stays in memory, and nothing here sends or keeps it.
const STORE = 'vocabulator-speech', FLAG = 'speech', RATE = 16000, at = path => new URL(path, document.baseURI).href, PART = '.part', CHUNK = 3e5;
export const sizeOf = files => files.reduce((n, f) => n + (f.gzip ?? f.size), 0);

/** The files of the model on this device. They have a store of their own, so that a download that was cut goes on, and the service worker can answer with them. */
export function modelStore(files) {
  const open = () => caches.open(STORE), pieces = async (c, f) => (await c.keys()).map(r => r.url).filter(u => u.startsWith(at(f.path) + PART)).sort((a, b) => +a.slice(a.lastIndexOf(PART) + 5) - +b.slice(b.lastIndexOf(PART) + 5));
  const missing = async () => { const c = await open(), out = []; for (const f of files) if (!await c.match(at(f.path))) out.push(f); return out; };
  /** Bytes on the device, those of a download that is not complete too. */
  const held = async () => { try { if (!await caches.has(STORE)) return 0; const c = await open(); let n = 0; for (const r of await c.keys()) n += (await (await c.match(r)).blob()).size; return n; } catch { return 0; } };
  async function take(f, { signal, tell }) {
    const { download, whole } = await import('./speech/download.js'), c = await open();
    for (let round = 0; ; round++) {
      const names = await pieces(c, f), have = []; for (const u of names) have.push(new Uint8Array(await (await c.match(u)).arrayBuffer()));
      let count = names.length, wait = [], size = 0; const keep = async () => { if (!size) return; const b = new Blob(wait); wait = []; size = 0; await c.put(at(f.path) + PART + count++, new Response(b)); };
      tell(have.reduce((n, p) => n + p.length, 0));
      try {
        const parts = await download(at(f.path), { have, signal, pause: 2000, tries: 8, keep: async (p, from) => { if (!from && count) { for (const u of await pieces(c, f)) await c.delete(u); count = 0; } wait.push(p); size += p.length; tell(from + p.length); if (size > CHUNK) await keep(); } });
        await whole(parts, f); await c.put(at(f.path), new Response(new Blob(parts))); for (const u of await pieces(c, f)) await c.delete(u); return;
      } catch (e) { await keep(); if (signal?.aborted || round || !/SHA-256|bytes, and/.test(e.message)) throw e; for (const u of await pieces(c, f)) await c.delete(u); } // what was kept is damaged, so it starts again one time
    }
  }
  return { size: sizeOf(files), held, missing, here: async () => { try { return await caches.has(STORE) && !(await missing()).length; } catch { return false; } }, remove: () => caches.delete(STORE),
    async get({ signal, tell = () => {} } = {}) { const left = await missing(); let done = this.size - sizeOf(left); tell(done); for (const f of left) { await take(f, { signal, tell: n => tell(done + n) }); done += f.gzip ?? f.size; tell(done); } } };
}

/* ---------- the worker ----------
   A phone with little memory can close the page while the model works. It cannot say so, so a mark stands in the store as long as the worker lives, and a page that ends by itself takes
   it away. A page that finds the mark, with no other page at work, knows what happened. */
const flag = { get: () => { try { return localStorage[FLAG]; } catch {} }, set: x => { try { x ? localStorage[FLAG] = x : localStorage.removeItem(FLAG); } catch {} } };
export async function closedLastTime() { if (flag.get() === 'open') { const busy = (await navigator.locks?.query().catch(() => null))?.held.some(l => l.name === FLAG); if (!busy) flag.set('closed'); } return flag.get() === 'closed'; }
export const tryAgain = () => flag.set('');
let worker = null, free = null, ready = null;
export function rest() { worker?.terminate(); free?.(); if (flag.get() === 'open') flag.set(''); worker = free = ready = null; }
globalThis.addEventListener?.('pagehide', rest);
const ask = (w, message, move) => new Promise((ok, no) => { w.onmessage = ({ data }) => { if ('got' in data) return; data.error ? no(Error(data.error)) : ok(data); }; w.onerror = e => no(Error(e.message || 'the worker did not start')); w.postMessage(message, move); });
/** Starts the model, and answers when it can hear. */
export const wake = files => ready ??= (async () => { flag.set('open'); navigator.locks?.request(FLAG, { mode: 'shared' }, () => new Promise(ok => { free = ok; })).catch(() => {}); worker = new Worker(at('speech/speech-worker.js'), { type: 'module' }); await ask(worker, { files }); })().catch(e => { rest(); throw e; });
/** The words of a recording. */
export async function understand(files, audio) { await wake(files); return (await ask(worker, { audio }, [audio.buffer])).text; }

/* ---------- the microphone ---------- */
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && globalThis.AudioWorkletNode && globalThis.Worker);
/** Records one sentence. It ends by itself after a silence, or with `signal`. → a Float32Array of 16,000 samples a second, or null when nobody spoke. */
export async function record({ signal, quiet = 1.2, start = 6, most = 12 } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }), context = new AudioContext(), pieces = [];
  let source = null;
  try {
    // A device with no sound card, or a busy one, can leave this without an answer, and then the next way to listen has its turn.
    await Promise.race([context.resume(), new Promise((_, no) => setTimeout(() => no(Error('no sound starts')), 3000))]); await context.audioWorklet.addModule(at('mic.js')); source = context.createMediaStreamSource(stream); const node = new AudioWorkletNode(context, 'mic', { numberOfOutputs: 1 }); source.connect(node); node.connect(context.destination); // it puts out silence, and some browsers run only what is connected
    const spoke = await new Promise((ok, no) => { let time = 0, said = 0, still = 0, floor = .01; const end = () => ok(said > .15); signal?.addEventListener('abort', end, { once: true }); setTimeout(() => time || no(Error('no sound comes')), 3000); setTimeout(end, most * 1000 + 2000); for (const t of stream.getTracks()) t.addEventListener('ended', end);
      context.onstatechange = () => { if (context.state === 'closed') no(Error('the sound stopped')); };
      node.port.onmessage = ({ data }) => { pieces.push(data); const s = data.length / context.sampleRate, loud = Math.sqrt(data.reduce((a, x) => a + x * x, 0) / data.length); time += s; if (time < .3) floor = Math.max(.008, Math.min(.03, loud * 2)); if (loud > floor) { said += s; still = 0; } else still += s; if (time > most || (said > .15 && still > quiet) || (said <= .15 && time > start)) end(); }; });
    if (!spoke) return null;
  } finally { for (const t of stream.getTracks()) t.stop(); source?.disconnect(); context.onstatechange = null; context.close().catch(() => {}); }
  const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0)); let n = 0; for (const p of pieces) { all.set(p, n); n += p.length; }
  const off = new OfflineAudioContext(1, Math.ceil(all.length / context.sampleRate * RATE), RATE), buffer = off.createBuffer(1, all.length, context.sampleRate), play = off.createBufferSource(); buffer.copyToChannel(all, 0); play.buffer = buffer; play.connect(off.destination); play.start();
  return (await off.startRendering()).getChannelData(0).slice();
}
