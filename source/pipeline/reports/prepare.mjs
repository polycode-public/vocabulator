// node source/pipeline/reports/prepare.mjs     writes one file for each open group to queue/judge/, for a judge to read
import { corrections, textOf } from './questions.mjs';
import { openGroups, put, tidy, verdictOf } from './queue.mjs';

/** The question and the answers alone. A judge that knows how many people said it, or why, would follow them. */
export function judgeFile(group, fixes) {
  const q = textOf(group.question, fixes), { direction } = group.question;
  return { speak: q.speak, learn: q.learn, direction, list: q.title, ...(q.passage ? { passage: q.passage } : {}), prompt: q.prompt, accepted: q.answers, ...(q.others ? { wrong: q.others } : {}), answer: group.answer };
}
if (import.meta.main) try {
  const fixes = corrections(), groups = openGroups({ fixes });
  tidy(groups);
  for (const g of groups) put(`judge/${g.id}.json`, judgeFile(g, fixes));
  console.log(`${groups.length} files in queue/judge/, and ${groups.filter(g => verdictOf(g.id)).length} of them have a draft verdict`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
