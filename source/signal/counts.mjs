// Turns one message into additions to totals. The message itself is never stored, so its parts can't be joined up again.
import brands from '../app/brands/brands.json' with { type: 'json' };
import { day, EVENTS, month, week } from '../app/count.js';
import { UI } from '../app/strings.js';

// Each value is one of a known list. A free value would let anybody fill the day's item in the table, and then nothing more counts.
const ABOUT = {
  course: v => { const [home, target, ...more] = v.split('-'); return !more.length && home !== target && UI.includes(home) && UI.includes(target); },
  app: v => UI.includes(v),
  brand: v => brands.some(b => b.id === v),
  from: v => ['home', 'browser', 'embed'].includes(v),
};
const isDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && day(new Date(d)) === d;

/** The additions as [item, name, number]. A message that is not right throws. */
export function additions(m, now = new Date()) {
  if (!isDay(m?.d)) throw Error('bad message');
  const age = (Date.parse(day(now)) - Date.parse(m.d)) / 864e5;
  if (age < -1 || age > 31) throw Error('bad day'); // offline visits may arrive up to a month late
  const D = `D#${m.d}`, W = `W#${week(m.d)}`, M = `M#${month(m.d)}`, out = [], add = (pk, k, n = 1) => out.push([pk, k, n]);
  if (m.visit) {
    add(D, 'visitors');
    if (m.visit.new === true) add(D, 'new');
    if (m.visit.week === true) add(W, 'visitors');
    if (m.visit.month === true) { add(M, 'visitors'); if (m.visit.new === true) add(M, 'new'); }
    for (const [k, known] of Object.entries(ABOUT)) if (typeof m.visit[k] === 'string' && known(m.visit[k])) add(D, `${k}:${m.visit[k]}`);
  }
  for (const e of EVENTS) { const n = m.n?.[e]; if (Number.isInteger(n) && n > 0 && n <= 50) add(D, e, n); }
  if (!out.length) throw Error('nothing to count');
  return out;
}

/** A table in memory, for tests and for the sample figures. */
export function memory(t = {}) {
  const add = async (pk, k, n) => { (t[pk] ??= {})[k] = (t[pk][k] || 0) + n; };
  return { t, add, addAll: async list => { for (const x of list) await add(...x); } };
}
