// The questions that the maintainer has decided on, as cases for the trials of the judges of lists.
// They are worked out from content/corrections/ and the published lists, which are both public. So no other file can hold what a learner typed.
import { readFileSync } from 'node:fs';
import { questions } from '../judging.mjs';
import { corrections, questionOfFix } from './questions.mjs';

const COMMON = 3, record = id => JSON.parse(readFileSync(new URL(`../../content/lists/${id}.json`, import.meta.url), 'utf8')), pair = course => course.match(/^(\w+)-\w+-(\w+)-\w+$/).slice(1);

/** → [{ id, outcome, of, question, answer, key }]. `key` is there when a judge has to name a fault, and it has the marks that can name it.
    The judges of lists read English and Dutch, so a correction of another course is no case. */
export function labelled(fixes = corrections()) {
  const ours = fixes.filter(c => pair(c.course).every(g => ['en', 'nl'].includes(g)) && questionOfFix(c)), withdrawn = new Set(ours.filter(c => c.kind === 'withdraw').map(c => questionOfFix(c).id)), seen = new Set(), out = [];
  for (const c of ours) {
    const { id } = questionOfFix(c), part = c.step.split('-')[0], of = `${c.list}/${part}`, base = structuredClone(questions(record(c.list)).get(part)), [home, target] = pair(c.course), side = c.direction === 'read' ? home : target;
    if (withdrawn.has(id)) { if (c.kind !== 'withdraw' || seen.has(id)) continue; seen.add(id); out.push({ id: c.id, outcome: 'withdraw', of, question: base, key: { kind: 'a question that was withdrawn', marks: [1, 2, 3, 4, 5] } }); continue; }
    if (c.kind === 'none') { if (!seen.has(id)) out.push({ id: c.id, outcome: 'none', of, question: base }); seen.add(id); continue; }
    // Many learners gave it, so the question without it lacks a common answer. One learner is no proof of that, and then the answer stands in the question, which is right.
    const many = c.reports.length >= COMMON;
    out.push({ id: c.id, outcome: 'accept', of, question: many ? base : { ...base, [side]: [...base[side], c.answer] }, answer: c.answer, ...(many ? { key: { kind: 'a common answer that is missing', marks: [5] } } : {}) });
  }
  // Two courses can share a question, such as English to Dutch and Dutch to English. A judge reads both languages at once, so it is one case.
  const same = x => JSON.stringify([x.outcome, x.question, x.key]);
  return out.filter((x, i) => out.findIndex(y => same(y) === same(x)) === i);
}
