// What a learner sends by hand: reports of a question, and requests for a language. They wait on the device and go out one time.
// An entry is { key, kind, text, state, after, lost, busy }. `text` is the message letter by letter, as the learner saw it. `state` is "wait", "sent" or "failed".
const MINUTE = 6e4, DAY = 864e5, TO = { report: '/signal/report', request: '/signal/request' };
/** 96 random bits as 16 characters. The number says nothing about the device or the learner. */
export const newId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g, '-').replace(/\//g, '_');
/** What an answer of the server means for an entry. No answer at all is a status of 0. */
export function after(entry, status, now = Date.now()) {
  if (status >= 200 && status < 300) return { ...entry, state: 'sent' };
  // The first 429 can come from the throttle of one second, so the entry is tried again soon. A second one in a row means that the day is full, and a new day begins at midnight UTC.
  if (status === 429) return { ...entry, after: entry.busy ? (Math.floor(now / DAY) + 1) * DAY : now + 5 * MINUTE, busy: !entry.busy, lost: false };
  if (status === 0) return { ...entry, after: now + .5 * MINUTE, lost: true };
  if (status >= 500) return { ...entry, after: now + 5 * MINUTE, lost: false };
  return { ...entry, state: 'failed' }; }
/** Sends what is due. `change` reads the stored entries, gives them to a function and stores what comes back. An entry that was taken away meanwhile stays away.
    `online` says that the connection is back or that the app has just opened, so what got no answer is tried at once. */
export async function sendAll(change, { fetch = globalThis.fetch, now = Date.now, online = false } = {}) { const tried = new Set();
  for (;;) { let next; await change(all => { next = all.find(e => e.state === 'wait' && !tried.has(e.key) && ((e.after || 0) <= now() || (online && e.lost))); return all; }); if (!next) break; tried.add(next.key); let status = 0;
    try { status = (await fetch(TO[next.kind], { method: 'POST', body: next.text, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' })).status; } catch {}
    await change(all => all.map(e => e.key === next.key ? after(e, status, now()) : e)); } }
/** When the next entry is due, or null. */
export const dueAt = all => { const t = all.filter(e => e.state === 'wait').map(e => e.after || 0); return t.length ? Math.min(...t) : null; };
