/* The permanent register of lists: lists.json holds each list's number and its steps, in the order of the numbers.
   Links and QR codes hold a list's number and the place of a step. So an entry that is published never changes, moves or goes, and its number and
   name are never used again. An entry with "draft": true is not on the site yet, and can change.
   A published entry has "published", its turn of publication, and "seal", a hash of what may not change.
   Usage: node build/lists.mjs publish <id> …      This makes a draft published, and nothing takes it back. */
import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync } from 'node:fs'; import { isDeepStrictEqual } from 'node:util'; import { STEP } from './records.mjs';
const file = new URL('lists.json', import.meta.url); export const readRegister = (url = file) => JSON.parse(readFileSync(url, 'utf8'));
export const sealOf = ({ published, id, n, steps }) => createHash('sha256').update(JSON.stringify([published, id, n, steps])).digest('hex').slice(0, 16), core = ({ id, n, steps }) => ({ id, n, steps });
export function checkRegister(now, published = []) { // published: entries that are known to be out
  for (const was of published.filter(e => !e.draft)) { const e = now.find(x => x.id === was.id); if (!e || e.draft || !isDeepStrictEqual(core(e), core(was))) throw Error(`lists.json: ${was.id} is published with the number ${was.n}, and that entry has changed, moved or gone`); }
  let last = 0; const ids = new Set(), turns = [];
  for (const e of now) { const { id, n, steps } = e;
    if (!/^[a-z]+$/.test(id) || ids.has(id)) throw Error(`lists.json: ${id} is used twice, or is not a name of small letters`); ids.add(id);
    if (!Number.isInteger(n) || n <= last || n > 4000) throw Error(`lists.json: ${id} has the number ${n}, and it must be more than ${last} and at most 4,000`); last = n;
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 64 || new Set(steps).size !== steps.length || !steps.every(s => STEP.test(s))) throw Error(`lists.json: ${id} must have 1 to 64 different steps`);
    if (e.draft === true ? 'seal' in e || 'published' in e : 'draft' in e || !Number.isInteger(e.published)) throw Error(`lists.json: ${id} must be a draft, or published by the command "publish"`);
    if (!e.draft) { if (e.seal !== sealOf(e)) throw Error(`lists.json: ${id} is published, and its number, its name or its steps have changed since`); turns.push(e.published); } }
  turns.sort((a, b) => a - b).forEach((t, i) => { if (t !== i + 1) throw Error(`lists.json: the list that was published in turn ${i + 1} has gone`); });
  return now;
}
export function entryOf(list, register) {          // the register's entry for a list of the content; throws when the two differ
  const e = register.find(x => x.id === list.id); if (!e) throw Error(`${list.id} is not in lists.json. Add it as a draft: {"id":"${list.id}","n":${Math.max(0, ...register.map(x => x.n)) + 1},"steps":[…],"draft":true}`);
  if (!isDeepStrictEqual(e.steps, list.steps)) throw Error(e.draft ? `the steps of ${list.id} differ from the steps that lists.json holds. It is a draft, so correct one of the two` : `the steps of ${list.id} differ from the steps that lists.json holds. A published list never changes: make a new list`);
  const there = new Set(list.sents.map(s => s.id)); for (const s of e.steps) { const id = s.split('-')[0]; if (id === 'passage' ? !list.read : !there.has(id)) throw Error(`${list.id} has the step ${s} and no such exercise`); }
  return e;
}
export function publish(register, ids) { const now = structuredClone(register); for (const id of ids) { const i = now.findIndex(e => e.id === id); if (i < 0) throw Error(`${id} is not in lists.json`); if (!now[i].draft) throw Error(`${id} is published already`); const e = { ...core(now[i]), published: now.filter(x => !x.draft).length + 1 }; now[i] = { ...e, seal: sealOf(e) }; } return checkRegister(now, register); }
export const write = (register, url = file) => writeFileSync(url, '[\n' + register.map(e => ' ' + JSON.stringify(e)).join(',\n') + '\n]\n');
if (import.meta.main) { const [command, ...ids] = process.argv.slice(2); if (command !== 'publish' || !ids.length) { console.error('Usage: node build/lists.mjs publish <id> …'); process.exit(1); } write(publish(checkRegister(readRegister()), ids)); console.log('published:', ids.join(', ')); }
