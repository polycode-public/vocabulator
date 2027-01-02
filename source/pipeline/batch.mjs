// Which lists one pair of judges reads together. Most tokens of an agent are its fixed start, so one agent reads the questions of several lists.
export const LISTS = 3, FEW = 60, MOST = 105; // three full lists of 24 words, ten pairs and a passage
/* ready: [{ id, open }]. → groups, each with at most 105 questions and three lists that are read in full. Corrected questions go with them, because they
   cost nearly nothing there and a whole agent alone. Without a list that is read in full, a group has up to 60 questions. A list that alone has more stands by itself. */
const FULL = 15;
export function group(ready) { const out = []; for (const r of [...ready].sort((a, b) => b.open.length - a.open.length)) { const sum = x => x.reduce((n, y) => n + y.open.length, r.open.length), full = x => x.filter(y => y.open.length > FULL).length, g = out.find(x => sum(x) <= (full(x) || x.length < LISTS ? MOST : FEW) && (r.open.length <= FULL || full(x) < LISTS)); if (g) g.push(r); else out.push([r]); } return out; }
