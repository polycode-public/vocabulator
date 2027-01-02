// Which lists one pair of judges reads together. Most tokens of an agent are its fixed start, so one agent reads the questions of several lists.
export const LISTS = 3, MOST = 100; // the trials of the judges had 66 and 97 questions
/* ready: [{ id, open }]. → groups, each with at most three lists and 100 questions. A list that alone has more stands by itself. */
export function group(ready) { const out = []; for (const r of [...ready].sort((a, b) => b.open.length - a.open.length)) { const g = out.find(x => x.length < LISTS && x.reduce((n, y) => n + y.open.length, r.open.length) <= MOST); if (g) g.push(r); else out.push([r]); } return out; }
