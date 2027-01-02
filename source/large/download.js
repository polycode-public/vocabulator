// Takes a large file in one or more parts. It runs in the browser and in Node, so the deploy and the app use the same code.

const wait = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
const final = text => Object.assign(new Error(text), { final: true });
/** Answers after `ms` without a part. A phone that loses its connection can leave a request open for ever. */
async function next(reader, ms) {
  let timer;
  try { return await Promise.race([reader.read(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('no data came')), ms); })]); } finally { clearTimeout(timer); }
}

/**
 * Answers the parts of the file, in order. After a cut it asks for the rest alone.
 *   have         the parts that an earlier visit kept
 *   keep(p, at)  gets each new part and its place. Place 0 means that the earlier parts are of no use
 *   tries        how many times in a row it asks with no new data before it gives up
 */
export async function download(url, { have = [], keep = () => {}, tries = 5, pause = 1000, idle = 30000, signal } = {}) {
  let parts = [...have], got = parts.reduce((n, p) => n + p.length, 0), left = tries;
  for (;;) {
    const stop = new AbortController(), end = () => stop.abort(signal.reason), before = got;
    signal?.throwIfAborted();
    signal?.addEventListener('abort', end, { once: true });
    try {
      const r = await fetch(url, { headers: got ? { Range: `bytes=${got}-` } : {}, signal: stop.signal }), range = /^bytes (?:(\d+)-\d+|\*)\/(\d+)$/.exec(r.headers.get('content-range') ?? '');
      if (r.status === 416 && Number(range?.[2]) === got) return parts;
      // A server that does not know parts sends the whole file, and a part that starts elsewhere is of no use.
      if (got && r.status !== 206 && (r.ok || r.status === 416)) { parts = []; got = 0; }
      if (r.status === 416) throw new Error(`${url} has no such part`);
      if (!r.ok) throw (r.status >= 500 || [408, 429].includes(r.status) ? Error : final)(`${url} answered ${r.status}`);
      if (r.status === 206 && Number(range?.[1]) !== got) throw final(`${url} sent another part than the one asked for`);
      // The length of a packed answer says nothing about the bytes that come out of it.
      const length = r.headers.get('content-encoding') ? 0 : Number(r.headers.get('content-length')), total = r.status === 206 ? Number(range[2]) : length;
      for (const reader = r.body.getReader(); ;) {
        const { done, value } = await next(reader, idle);
        if (done) break;
        await keep(value, got);
        parts.push(value); got += value.length;
      }
      if (total && got < total) throw new Error(`${url} stopped at ${got} of ${total} bytes`);
      if (total && got > total) throw final(`${url} sent more than ${total} bytes`);
      return parts;
    } catch (error) {
      stop.abort();
      if (error.final || signal?.aborted) throw error;
      left = got > before ? tries : left - 1;
      if (left <= 0) throw error;
      await wait(pause, signal);
    } finally { signal?.removeEventListener('abort', end); }
  }
}

/** The bytes of the file, unpacked when the site holds it packed, and only when they are the right ones. */
export async function whole(parts, { size, sha256, gzip }) {
  const blob = new Blob(parts), bytes = new Uint8Array(await (gzip ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))) : blob).arrayBuffer());
  if (bytes.length !== size) throw new Error(`it has ${bytes.length} bytes, and the manifest says ${size}`);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hash !== sha256) throw new Error(`its SHA-256 is ${hash}, and the manifest says ${sha256}`);
  return bytes;
}
