// Visitor counts without an identifier. The device remembers when it last visited and says only "first time today / this week / this month / ever".
// Adding those up gives daily, weekly and monthly visitors. Nothing here can link two messages to one person.
export const day = (d = new Date()) => d.toISOString().slice(0, 10), month = d => d.slice(0, 7);
export function week(d) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); const y = t.getUTCFullYear(); return `${y}-W${String(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`; }
// The one switch for counting. No server function answers /signal yet, so the app keeps no tally and sends nothing.
export const COUNTS_ON = false;
export const EVENTS = ['lesson', 'download', 'quirk', 'share', 'report'];
export const start = () => ({ last: null, queue: {} });
const slot = (s, d) => s.queue[d] ??= { d, n: {} };
export function visit(s, about, d = day()) { if (s.last === d || (s.last && s.last > d)) return s; const q = slot(s, d); q.visit = { new: !s.last, week: !s.last || week(s.last) !== week(d), month: !s.last || month(s.last) !== month(d), ...about }; s.last = d; return s; }
export function event(s, name, d = day()) { if (EVENTS.includes(name)) { const n = slot(s, d).n; n[name] = Math.min(50, (n[name] || 0) + 1); } return s; }
export async function flush(s, send) { for (const d of Object.keys(s.queue).sort()) { await send(s.queue[d]); delete s.queue[d]; } return s; } // send throws while offline, and the rest waits
// The only place that names the address. A 5xx answer throws, so flush keeps the message for later.
export async function deliver(s, { on = COUNTS_ON, fetch = globalThis.fetch } = {}) { if (!on) return s; return flush(s, async m => { const r = await fetch('/signal/count', { method: 'POST', body: JSON.stringify(m), keepalive: true, credentials: 'omit' }); if (r.status >= 500) throw Error('later'); }); }
