// Turns the items of the table into groups: one for each question and answer, with the count of each reason.
import { createHash } from 'node:crypto';
import { REASONS, isReportId } from '../../signal/reports.mjs';
import { norm, questionOf } from './questions.mjs';

/** The reports of a scan. An item that counts a day has no question, and an item can outlive its last day for some time. */
export function reportsOf(items, now = new Date()) {
  const value = (i, k) => i[k]?.S;
  return items.filter(i => Number(i.expires?.N) * 1000 > now.getTime()).map(i => ({ id: value(i, 'id'), item: value(i, 'item'), answer: value(i, 'answer'), reason: value(i, 'reason'), day: value(i, 'day'), expires: Number(i.expires.N) }))
    .filter(r => isReportId(r.id) && typeof r.answer === 'string' && REASONS.includes(r.reason) && questionOf(r.item));
}

/** The reports with no outcome yet: no correction names them, and they have not expired. */
export function openReports(reports, corrections, now = new Date()) {
  const done = new Set(corrections.flatMap(c => c.reports));
  return reports.filter(r => !done.has(r.id) && r.expires * 1000 > now.getTime());
}

const reasonsOf = list => Object.fromEntries(REASONS.map(k => [k, list.filter(r => r.reason === k).length]));
const most = list => { const n = Map.groupBy(list, r => r.answer.trim()); return [...n].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0][0]; };

/** Two spellings of one answer that the app marks alike, such as with a capital, are one group. */
export function groupsOf(open) {
  const of = Map.groupBy(open, r => `${questionOf(r.item).id}\n${norm(r.answer)}`);
  return [...of].map(([key, list]) => ({
    id: createHash('sha256').update(key).digest('hex').slice(0, 12), question: questionOf(list.toSorted((a, b) => (a.id < b.id ? -1 : 1))[0].item), answer: most(list), reasons: reasonsOf(list), count: list.length, reports: list.map(r => r.id).sort(),
  })).sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
}

/** For an issue: each question with its counts, and nothing that a learner typed. */
export const questionsOf = open => [...Map.groupBy(open, r => questionOf(r.item).id)].map(([question, list]) => ({ question, count: list.length, reasons: reasonsOf(list) })).sort((a, b) => b.count - a.count || (a.question < b.question ? -1 : 1));
