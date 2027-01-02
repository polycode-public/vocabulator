// node source/infra/daily/issue.mjs     keeps one issue for the daily check: it opens it, leaves it, or closes it
// JOBS holds the jobs of the workflow as GitHub gives them (toJSON(needs)). GITHUB_TOKEN may write issues.
export const TITLE = 'The daily check of the site fails', LABEL = 'daily-check';
const NAMES = { smoke: 'The journey on the site', address: 'The address', alarms: 'The alarms', reports: 'The reports of learners', questions: 'The issues of the reports' };

/** What failed, one line for each. A job that did not finish has failed too. */
export const failures = jobs => Object.entries(jobs).filter(([, job]) => job.result !== 'success').flatMap(([name, job]) => {
  let wrong = [];
  try { wrong = JSON.parse(job.outputs?.wrong || '[]'); } catch { /* the line below says it */ }
  return wrong.length ? wrong.map(line => `${NAMES[name] ?? name}: ${line}`) : [`${NAMES[name] ?? name}: ${job.result}`];
});

/** `api(method, path, body)` calls GitHub for this repository. */
export async function keep({ api, jobs, run }) {
  const wrong = failures(jobs), list = wrong.map(line => `- ${line}`).join('\n');
  const open = (await api('GET', `/issues?state=open&labels=${LABEL}&per_page=100`)).find(i => i.title === TITLE && !i.pull_request);
  if (wrong.length && !open) {
    // GitHub answers 422 when the label is there.
    await api('POST', '/labels', { name: LABEL, color: 'b3260b', description: 'Opened and closed by daily.yml' }, [422]);
    const { number } = await api('POST', '/issues', { title: TITLE, labels: [LABEL], body: `${list}\n\nThe run: ${run}\n\n\`source/RUNBOOK.md\` says what each line means and what to do. This issue closes by itself when the check passes.` });
    return `Opened issue ${number}`;
  }
  if (!wrong.length && open) {
    await api('POST', `/issues/${open.number}/comments`, { body: `All is well again: ${run}` });
    await api('PATCH', `/issues/${open.number}`, { state: 'closed', state_reason: 'completed' });
    return `Closed issue ${open.number}`;
  }
  if (!wrong.length) return 'All is well, and no issue is open';
  // The same failure on the next day adds nothing. Another one gets one line, because the issue does not name it.
  const comments = await api('GET', `/issues/${open.number}/comments?per_page=100`), said = [open.body, ...comments.map(c => c.body)].join('\n'), news = wrong.filter(line => !said.includes(line));
  if (news.length) await api('POST', `/issues/${open.number}/comments`, { body: `Also: ${news.join('; ')}. ${run}` });
  return `Issue ${open.number} is open already`;
}

export const github = ({ url, repository, token }) => async (method, path, body, fine = []) => {
  const r = await fetch(`${url}/repos/${repository}${path}`, { method, headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' }, body: body && JSON.stringify(body) });
  if (!r.ok && !fine.includes(r.status)) throw Error(`GitHub answers ${r.status} to ${method} ${path}`);
  return r.json();
};

if (import.meta.main) {
  const { GITHUB_API_URL: url, GITHUB_REPOSITORY: repository, GITHUB_SERVER_URL: server, GITHUB_RUN_ID: id, GITHUB_TOKEN: token, JOBS } = process.env;
  try { console.log(await keep({ api: github({ url, repository, token }), jobs: JSON.parse(JOBS), run: `${server}/${repository}/actions/runs/${id}` })); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
