// The permanent register of lists: lists.json holds, in the order of publication, each list's number and its steps.
// Links and QR codes hold a list's number and the place of a step, so an entry never changes, moves or goes. A new list goes at the end.
import { readFileSync } from 'node:fs'; import { isDeepStrictEqual } from 'node:util';
export const readRegister = (url = new URL('lists.json', import.meta.url)) => JSON.parse(readFileSync(url, 'utf8'));
const STEP = /^(s[1-9]\d*-(read|write|build|speak|listen)|passage-passage)$/;
export function checkRegister(now, published = []) {
  let last = 0; const ids = new Set();
  published.forEach((was, i) => { if (!isDeepStrictEqual(now[i], was)) throw Error(`lists.json: ${was.id} is published as entry ${i + 1}, and that entry has changed, moved or gone`); });
  for (const { id, n, steps } of now) {
    if (!/^[a-z]+$/.test(id) || ids.has(id)) throw Error(`lists.json: ${id} is used twice, or is not a name of small letters`); ids.add(id);
    if (!Number.isInteger(n) || n <= last) throw Error(`lists.json: ${id} has the number ${n}, and it must be more than ${last}`); last = n;
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 64 || new Set(steps).size !== steps.length || !steps.every(s => STEP.test(s))) throw Error(`lists.json: ${id} must have 1 to 64 different steps`); }
  return now;
}
export function published(list, register) {        // the register's entry for a list of the content; throws when the two differ
  const e = register.find(x => x.id === list.id); if (!e) throw Error(`${list.id} is not in lists.json. Add it at the end with the number ${Math.max(0, ...register.map(x => x.n)) + 1} and its steps`);
  if (!isDeepStrictEqual(e.steps, list.steps)) throw Error(`the steps of ${list.id} differ from the steps that lists.json holds. A published list never changes: make a new list`);
  const there = new Set(list.sents.map(s => s.id)); for (const s of e.steps) { const id = s.split('-')[0]; if (id === 'passage' ? !list.read : !there.has(id)) throw Error(`${list.id} has the step ${s} and no such exercise`); }
  return e;
}
