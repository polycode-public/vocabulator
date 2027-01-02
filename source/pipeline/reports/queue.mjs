// The folder of the queue, on the maintainer's laptop. Git ignores it, and only the maintainer's account can read it.
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupsOf, openReports } from './groups.mjs';
import { corrections } from './questions.mjs';

export const QUEUE = process.env.REPORTS_QUEUE || fileURLToPath(new URL('queue/', import.meta.url));
const json = file => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined);
export function put(name, value, queue = QUEUE) {
  mkdirSync(join(queue, name, '..'), { recursive: true, mode: 0o700 });
  chmodSync(queue, 0o700);
  writeFileSync(join(queue, name), `${JSON.stringify(value, null, 1)}\n`, { mode: 0o600 });
}
export const stored = (queue = QUEUE) => { const all = json(join(queue, 'reports.json')); if (!all) throw Error('There is no queue yet. Run read.mjs first.'); return all; };
export const openGroups = ({ queue = QUEUE, fixes = corrections(), now = new Date() } = {}) => groupsOf(openReports(stored(queue), fixes, now));

export const VERDICTS = ['accept', 'withdraw', 'none', 'unsure'];
/** The draft verdict of a group, or undefined when there is none or its form is not right. */
export function verdictOf(id, queue = QUEUE) {
  let v;
  try { v = json(join(queue, 'verdicts', `${id}.json`)); } catch { return undefined; }
  if (!v || !VERDICTS.includes(v.verdict) || typeof v.why !== 'string') return undefined;
  return { verdict: v.verdict, why: v.why.slice(0, 600), ...(typeof v.answer === 'string' ? { answer: v.answer.slice(0, 200) } : {}) };
}
/** Takes out the files of groups that are no longer open, because they hold what a learner typed. */
export function tidy(groups, queue = QUEUE) {
  const open = new Set(groups.map(g => `${g.id}.json`));
  // A task of a judge holds many groups. judge.mjs makes it again from the files that stay.
  rmSync(join(queue, 'tasks'), { recursive: true, force: true });
  for (const dir of ['judge', 'verdicts']) if (existsSync(join(queue, dir))) for (const f of readdirSync(join(queue, dir))) if (!open.has(f)) rmSync(join(queue, dir, f));
}
