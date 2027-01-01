// Fetches many files, a few at a time, and goes on after a break. It knows nothing of the page or of the store: app.js gives it `pull`.
/** What went wrong with one file: "net" can get better by itself, "refused" is the file's own fault, "full" is the device's. */
export const fault = (kind, detail = '') => Object.assign(Error(`${kind} ${detail}`.trim()), { kind });
const TRIES = 3, FIRST_WAIT = 1000, LONGEST_WAIT = 30000;
/** Waits, and comes back early when the connection does or when the learner stops. */
export const rest = (ms, signal) => new Promise(ok => { const end = () => { clearTimeout(timer); removeEventListener('online', end); signal?.removeEventListener('abort', end); ok(); }, timer = setTimeout(end, ms); addEventListener('online', end); signal?.addEventListener('abort', end); });
/** `tell` hears of each file that came and of each change between "run" and "wait". A file that is refused three times is left out, and the others go on. */
export async function fetchAll(files, { pull, tell = () => {}, signal, pause = rest, atOnce = 4 }) {
  const line = [...files], result = { came: [], refused: [], full: false }, over = () => signal?.aborted || result.full;
  async function one(p) { for (let tries = 0, wait = FIRST_WAIT; !over();) { try { await pull(p, signal); result.came.push(p); return tell('run', p); } catch (e) { if (over()) return; if (e.kind === 'full') { result.full = true; return; }
    if (e.kind === 'refused') { if (++tries === TRIES) { result.refused.push(p); return; } } else tell('wait'); await pause(wait, signal); wait = Math.min(wait * 2, LONGEST_WAIT); } } }
  await Promise.all(Array.from({ length: atOnce }, async () => { while (line.length && !over()) await one(line.shift()); })); return result; }
