// Visitor counts without an identifier. The device remembers when it last visited and says only "first time today / this week / this month / ever".
// Adding those up gives daily, weekly and monthly visitors. Nothing here can link two messages to one person.
export const day = (d = new Date()) => d.toISOString().slice(0, 10), month = d => d.slice(0, 7);
export function week(d) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); const y = t.getUTCFullYear(); return `${y}-W${String(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`; }
// The one switch for counting. While it is false, the app keeps no tally, sends nothing to /signal and hides the setting.
export const COUNTS_ON = true;
export const EVENTS = ['lesson', 'download', 'quirk', 'share', 'report'];
export const start = () => ({ last: null, queue: {} });
const slot = (s, d) => s.queue[d] ??= { d, n: {} };
export function visit(s, about, d = day()) { if (s.last === d || (s.last && s.last > d)) return s; const q = slot(s, d); q.visit = { new: !s.last, week: !s.last || week(s.last) !== week(d), month: !s.last || month(s.last) !== month(d), ...about }; s.last = d; return s; }
export function event(s, name, d = day()) { if (EVENTS.includes(name)) { const n = slot(s, d).n; n[name] = Math.min(50, (n[name] || 0) + 1); } return s; }
/** Takes the oldest day out of the queue, so that nothing else can send it too. */
export function take(s) { const d = Object.keys(s.queue).sort()[0]; if (!d) return; const m = s.queue[d]; delete s.queue[d]; return m; }
/** Puts back a day that did not arrive. Events of the same day can have come in meanwhile, so the two are added up. */
export function putBack(s, m) { const q = slot(s, m.d); if (m.visit) q.visit = m.visit; for (const [e, n] of Object.entries(m.n)) q.n[e] = Math.min(50, (q.n[e] || 0) + n); return s; }
/** Sends each waiting day one time. `tally` is a tally, or a function that changes the stored one. When `send` throws, that day and the later ones wait. */
export async function flush(tally, send) { const change = typeof tally === 'function' ? tally : async f => f(tally); for (let m; (m = await change(take));) { try { await send(m); } catch (e) { await change(s => { putBack(s, m); }); throw e; } } return tally; }
// The only place that names the address. An answer of 429 or 5xx throws, so the day waits. Any other refusal drops it: a server with no /signal must not make the queue grow.
export async function deliver(tally, { on = COUNTS_ON, fetch = globalThis.fetch } = {}) { if (!on) return tally; return flush(tally, async m => { const r = await fetch('/signal/count', { method: 'POST', body: JSON.stringify(m), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 429 || r.status >= 500) throw Error('later'); }); }
