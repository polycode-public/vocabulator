// node source/infra/daily/reports.mjs     counts the open reports of each question, for the job that keeps the issues
// This job alone has the role. What leaves it is the question's id and numbers, and never what a learner typed.
import { appendFileSync } from 'node:fs';
import { openReports, questionsOf, reportsOf } from '../../pipeline/reports/groups.mjs';
import { corrections } from '../../pipeline/reports/questions.mjs';
import { scan } from '../../pipeline/reports/scan.mjs';
import { SENT } from './report-issues.mjs';
import { report } from './report.mjs';

await report(async () => {
  const questions = questionsOf(openReports(reportsOf(await scan()), corrections()));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `questions=${JSON.stringify({ all: questions.length, questions: questions.slice(0, SENT) })}\n`);
  console.log(`${questions.reduce((n, q) => n + q.count, 0)} open reports of ${questions.length} questions`);
  return [];
}, 'The reports were read');
