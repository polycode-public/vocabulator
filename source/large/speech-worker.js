// A module worker that turns a recording into Dutch text, on the device. It takes each file from our own address and sends nothing.
//   in   { files }    the entries of the manifest under speech/, each with `path`, its name on the site
//        { audio }    a Float32Array, one channel, 16,000 samples a second, 30 seconds at most
//   out  { ready } | { text } | { error }, and { got, of } while the files come
import { download, whole } from './download.js';

const MODEL = 'whisper-base';
let hear;

async function start(files) {
  const entry = name => { const e = files.find(f => f.name === `speech/${name}`); if (!e) throw new Error(`no file ${name}`); return e; }, address = name => `${self.location.origin}/${entry(name).path}`;
  const of = files.filter(f => f.gzip).reduce((n, f) => n + f.gzip, 0);
  let got = 0;
  const take = async name => { const e = entry(name); return whole(await download(address(name), { keep: p => { if (e.gzip) postMessage({ got: got += p.length, of }); } }), e); };
  const { env, pipeline } = await import(address('transformers.js')), { wasm } = env.backends.onnx;
  env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = '/speech/'; // a whole address makes it skip its look at which files are there
  // Its own caches would keep a second copy of each file.
  env.useBrowserCache = false; env.useWasmCache = false;
  env.fetch = async url => {
    const name = new URL(url, self.location.origin).pathname.replace(/^\/speech\//, ''), e = files.find(f => f.name === `speech/${name}`);
    if (!e) return new Response(null, { status: 404 });
    return new Response(await take(name), { headers: { 'content-length': e.size } });
  };
  wasm.wasmPaths = { mjs: address('ort-wasm-simd-threaded.mjs') };
  wasm.wasmBinary = await take('ort-wasm-simd-threaded.wasm');
  // More threads need a page that is isolated from other origins, and the YouTube player cannot be in such a page.
  wasm.numThreads = 1;
  hear = await pipeline('automatic-speech-recognition', MODEL, { dtype: 'uint8', device: 'wasm' });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.files) { await start(data.files); postMessage({ ready: true }); }
    // The limit ends an answer that repeats itself. A sentence of the course has far fewer words.
    else postMessage({ text: (await hear(data.audio, { language: 'nl', task: 'transcribe', max_new_tokens: 60 })).text.trim() });
  } catch (error) { postMessage({ error: error.message }); }
};
