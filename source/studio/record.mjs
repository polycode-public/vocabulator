// Turns a choice of the maintainer into a record of content/corrections/, and says in words what the record does.
import { readdirSync, writeFileSync } from 'node:fs';
import { checkCorrection } from '../build/records.mjs';
import { checkAnswer, COURSES, norm, questionOfFix, register } from '../pipeline/reports/questions.mjs';

export const CHOICES = ['accept', 'withdraw', 'none'];
const code = tag => tag.split('-')[0].toLowerCase();

/** A name for a new record. It holds the question and a number, and never a word of an answer. */
function freshName({ course, list, step, direction }, kind, taken) {
  const [, speak, learn] = course.match(/^(\w+-\w+)-(\w+-\w+)$/), part = step.split('-')[0];
  for (let n = 1; ; n++) { const name = [list, part, ...(part === 'passage' ? [] : [direction]), code(speak), code(learn), kind, n].join('-'); if (!taken.has(name)) return name; }
}

/** What a choice would write: { name, record, changes, faults, warnings }. With faults there is nothing to write. */
export function plan(group, kind, answer, fixes) {
  if (!CHOICES.includes(kind)) return { faults: ['This is not one of the choices.'], warnings: [] };
  const { question } = group, same = fixes.filter(c => questionOfFix(c)?.id === question.id), twin = same.find(c => c.kind === kind && (kind !== 'accept' || norm(c.answer) === norm(answer ?? '')));
  let { faults, warnings } = kind === 'accept' && !twin ? checkAnswer(question, answer, fixes) : { faults: [], warnings: [] };
  if (kind !== 'withdraw' && same.some(c => c.kind === 'withdraw')) warnings = [...warnings, 'This question is withdrawn already, so it no longer counts.'];
  // More reports with the same outcome join its record, so that one answer is one change.
  const { id, ...old } = twin ?? {}, name = id ?? freshName(question, kind, new Set(fixes.map(c => c.id)));
  const record = twin ? { ...old, reports: [...new Set([...old.reports, ...group.reports])].sort() }
    : { list: question.list, step: question.step, course: question.course, direction: question.direction, kind, ...(kind === 'accept' ? { answer } : {}), reports: group.reports };
  if (!faults.length) faults = checkCorrection(record, { register, courses: COURSES }, `${name}.json`);
  const n = group.reports.length, reports = `${n} ${n === 1 ? 'report gets' : 'reports get'}`;
  const changes = { accept: [twin ? `This answer is accepted already, by ${name}. Nothing new becomes public but the ids of the reports.` : 'This answer becomes right, in every step of this question:', `${reports} the outcome “accepted”.`], withdraw: [`The question no longer counts, for every learner of this course.`, `${reports} the outcome “withdrawn”.`], none: ['Nothing changes in the lessons.', `${reports} the outcome “no change”.`] }[kind];
  return { name, record, changes, publicText: kind === 'accept' ? record.answer : null, joins: !!twin, faults, warnings };
}

/** Writes the record. A new one never takes the place of a file that is there. */
export function write({ name, record, joins }, dir) {
  if (!joins && readdirSync(dir).includes(`${name}.json`)) throw Error(`${name}.json is there already`);
  writeFileSync(new URL(`${name}.json`, dir), `${JSON.stringify(record, null, 2)}\n`, { flag: joins ? 'w' : 'wx' });
}
