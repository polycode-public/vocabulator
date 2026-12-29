// Turns one message into additions to totals. The message itself is never stored, so its parts can't be joined up again.
import { week, month, day, EVENTS } from './count.js';
const ABOUT = { course: /^[a-z]{2}-[a-z]{2}$/, app: /^[a-z]{2}$/, brand: /^[a-z0-9-]{1,30}$/, from: /^(home|browser|embed)$/ };
export function additions(m, now = new Date()) { if (!m || typeof m !== 'object' || !/^\d{4}-\d\d-\d\d$/.test(m.d)) throw Error('bad message'); const age = (Date.parse(day(now)) - Date.parse(m.d)) / 864e5; if (!(age >= -1 && age <= 31)) throw Error('bad day'); // offline visits may arrive up to a month late
  const D = `D#${m.d}`, out = [], add = (pk, k, n = 1) => out.push([pk, k, n]);
  if (m.visit) { add(D, 'visitors'); if (m.visit.new === true) add(D, 'new'); if (m.visit.week === true) add(`W#${week(m.d)}`, 'visitors'); if (m.visit.month === true) { add(`M#${month(m.d)}`, 'visitors'); if (m.visit.new === true) add(`M#${month(m.d)}`, 'new'); } for (const [k, re] of Object.entries(ABOUT)) if (typeof m.visit[k] === 'string' && re.test(m.visit[k])) add(D, `${k}:${m.visit[k]}`); }
  for (const e of EVENTS) { const n = m.n?.[e]; if (Number.isInteger(n) && n > 0 && n <= 50) add(D, e, n); } if (!out.length) throw Error('nothing to count'); return out; }
export const memory = (t = {}) => ({ t, add: async (pk, k, n) => { (t[pk] ??= {})[k] = (t[pk][k] || 0) + n; }, read: async () => t });
