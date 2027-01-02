/* The allotment says which words each list of a level gets, and its topic, channel and title. It is the one place that knows the form of that file:
   a list of { n, id, title, topic, channel, can, words: [{ nl, pos, en, concept }] }, in a file with the name of its level, such as a1.json. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const PLACES = ['../content/allotment/', '../levels/allotment/']; // the licence of the word levels can want the second one
export function readAllotment(places = PLACES.map(p => new URL(p, import.meta.url))) { const out = [], ids = new Set();
  for (const dir of places) if (existsSync(dir)) for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) { const d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')), level = f.slice(0, -5).toUpperCase();
    for (const e of Array.isArray(d) ? d : d.lists) { if (!/^[a-z]+$/.test(e.id || '') || ids.has(e.id)) throw Error(`${f}: ${e.id} is there twice, or is not a name of small letters`); ids.add(e.id); if (!Array.isArray(e.words) || !e.words.every(w => w.nl)) throw Error(`${f}: ${e.id} has a word with no "nl"`);
      const { title, can } = e; out.push({ id: e.id, n: e.n, plan: { kind: e.kind || 'full', level: e.level || level, topic: e.topic, channel: e.channel, ...(title ? { title } : {}), ...(can ? { can } : {}), words: e.words.map(({ nl, pos, en, concept }) => ({ nl, ...(pos ? { pos } : {}), ...(en ? { en } : {}), ...(concept ? { concept } : {}) })) } }); } }
  return out.sort((a, b) => a.n - b.n); }
