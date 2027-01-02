// Stands in for GitHub's API.
import { createServer } from 'node:http';

/** GitHub's API with issues and labels in memory. It refuses a call with no token, and one that it does not know. */
export async function gitHub(t) {
  const issues = [], labels = [], calls = [], server = createServer(async (q, r) => {
    let text = ''; for await (const part of q) text += part;
    const body = text && JSON.parse(text), url = new URL(q.url, 'http://x'), path = url.pathname.replace('/repos/polycode-public/vocabulator', ''), answer = (status, value) => r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (q.headers.authorization !== 'Bearer a-token') return answer(401, {});
    if (q.method !== 'GET') calls.push(`${q.method} ${path}`);
    const [, number, comments] = path.match(/^\/issues\/(\d+)(\/comments)?$/) ?? [], issue = issues[number - 1];
    if (q.method === 'GET' && path === '/issues') return answer(200, issues.filter(i => i.state === url.searchParams.get('state') && i.labels.includes(url.searchParams.get('labels'))));
    if (q.method === 'POST' && path === '/labels') { if (labels.includes(body.name)) return answer(422, {}); labels.push(body.name); return answer(201, {}); }
    if (q.method === 'POST' && path === '/issues') { issues.push({ number: issues.length + 1, state: 'open', comments: [], ...body }); return answer(201, issues.at(-1)); }
    if (issue && comments && q.method === 'GET') return answer(200, issue.comments);
    if (issue && comments && q.method === 'POST') { issue.comments.push(body); return answer(201, body); }
    if (issue && q.method === 'PATCH') { Object.assign(issue, body); return answer(200, issue); }
    answer(404, {});
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  return { issues, calls, url: `http://127.0.0.1:${server.address().port}` };
}
