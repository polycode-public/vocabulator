// node source/infra/daily/report-issues.mjs     keeps one issue for each question that has open reports
// QUESTIONS holds what reports.mjs gave. GITHUB_TOKEN may write issues.
import { github } from './issue.mjs';

export const LABEL = 'learner-report', MOST = 20, SENT = 300, FLOOD = 'Reports: more questions than there are issues';
// The count gives at most SENT questions, those with the most reports. They travel in an environment variable, and Linux starts no program with one of 128 KB.
export const titleOf = question => `Reports: ${question}`;
const REASONS = { 'my-answer': 'My answer should be right', question: 'The question or its answer is wrong', other: 'Something else is wrong' };

/** An issue is public. It is made of a fixed text, the id of a question and numbers, and anything else stops the program. */
export function checked(questions) {
  const number = n => Number.isInteger(n) && n >= 0;
  if (!Array.isArray(questions) || !questions.every(q => Object.keys(q).sort().join() === 'count,question,reasons' && /^[a-z]{2,3}-[A-Z]{2}-[a-z]{2,3}-[A-Z]{2}\/[a-z]+-(passage|s\d{1,2}-(read|write))$/.test(q.question) && number(q.count) && Object.entries(q.reasons).every(([k, n]) => Object.hasOwn(REASONS, k) && number(n)))) throw Error('The counts of the reports have another form');
  return questions;
}
const bodyOf = q => `Learners reported this question, and ${q.count} ${q.count === 1 ? 'report has' : 'reports have'} no outcome yet.\n\n| Reason | Reports |\n|---|---|\n${Object.entries(REASONS).map(([k, name]) => `| ${name} | ${q.reasons[k] ?? 0} |`).join('\n')}\n\nWhat the learners typed is not here, because it can hold something private. \`source/pipeline/reports/README.md\` says how to read it and decide. This issue closes by itself when \`main\` holds an outcome for each report, or when the reports have expired.`;
const floodOf = (all, left) => `${all} questions have open reports, and at most ${MOST} have an issue of their own. ${left} ${left === 1 ? 'has' : 'have'} none. This can be a flood: compare with the alarm \`vocabulator-report-calls\`, in \`source/RUNBOOK.md\`. The studio shows every report.`;

/** `all` is the number of questions with open reports. When it is more than were given, a question that is missing here can still have reports, so its issue stays. */
export async function keepQuestions({ api, all, questions, run }) {
  const done = [], open = new Map((await api('GET', `/issues?state=open&labels=${LABEL}&per_page=100`)).filter(i => !i.pull_request).map(i => [i.title, i])), now = new Map(checked(questions).map(q => [titleOf(q.question), q]));
  const close = async (issue, why) => { await api('POST', `/issues/${issue.number}/comments`, { body: `${why} ${run}` }); await api('PATCH', `/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' }); done.push(`closed ${issue.number}`); };
  const say = async (issue, body) => { if (issue.body !== body) { await api('PATCH', `/issues/${issue.number}`, { body }); done.push(`changed ${issue.number}`); } };
  const make = async (title, body) => { const { number } = await api('POST', '/issues', { title, body, labels: [LABEL] }); done.push(`opened ${number}`); };
  if (!(Number.isInteger(all) && all >= questions.length)) throw Error('The counts of the reports have another form');
  if (all === questions.length) for (const [title, issue] of open) if (title !== FLOOD && !now.has(title)) { await close(issue, 'Each report has its outcome now, or has expired.'); open.delete(title); }
  for (const [title, issue] of open) if (now.has(title)) await say(issue, bodyOf(now.get(title)));
  // The questions with the most reports come first. An issue that is open stays, so that it does not come and go.
  const kept = [...open.keys()].filter(t => t !== FLOOD).length, room = Math.max(0, MOST - kept), fresh = [...now].filter(([title]) => !open.has(title)), flood = open.get(FLOOD), left = Math.max(0, all - kept - Math.min(room, fresh.length));
  // GitHub answers 422 when the label is there.
  if ((fresh.length && room > 0) || (left && !flood)) await api('POST', '/labels', { name: LABEL, color: '1f3fff', description: 'Opened and closed by daily.yml' }, [422]);
  for (const [title, q] of fresh.slice(0, room)) await make(title, bodyOf(q));
  if (left && flood) await say(flood, floodOf(all, left)); else if (left) await make(FLOOD, floodOf(all, left)); else if (flood) await close(flood, 'Each question with open reports has an issue of its own again.');
  return done.length ? done.join(', ') : 'Nothing changed';
}

if (import.meta.main) {
  const { GITHUB_API_URL: url, GITHUB_REPOSITORY: repository, GITHUB_SERVER_URL: server, GITHUB_RUN_ID: id, GITHUB_TOKEN: token, QUESTIONS } = process.env;
  try { console.log(await keepQuestions({ api: github({ url, repository, token }), ...JSON.parse(QUESTIONS), run: `${server}/${repository}/actions/runs/${id}` })); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
