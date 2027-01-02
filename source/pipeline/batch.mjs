// Which lists one pair of judges reads together. Most tokens of an agent are its fixed start, so one agent reads the questions of several lists.
export const LISTS = 3, FEW = 30, MOST = 105; // three full lists of 24 words, ten pairs and a passage
/* ready: [{ id, open }]. → groups, each with at most three lists and 105 questions. Small looks at corrected questions go together whatever the number of
   their lists, up to 30 questions. A list that alone has more stands by itself. */
export function group(ready) { const out = []; for (const r of [...ready].sort((a, b) => b.open.length - a.open.length)) { const sum = x => x.reduce((n, y) => n + y.open.length, r.open.length), g = out.find(x => sum(x) <= (x.length < LISTS ? MOST : FEW)); if (g) g.push(r); else out.push([r]); } return out; }
