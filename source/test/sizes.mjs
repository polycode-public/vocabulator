// Prints the table of sizes in source/README.md. Usage: node test/sizes.mjs
// The learner is made up: eight new steps a day, each review when it is due, one answer in eight a slip and about one in ten wrong.
import * as C from '../app/core.js';
const R = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, name = n => 'l' + [...String(n)].map(c => 'abcdefghij'[c]).join(''), course = 'en-GB-nl-NL', site = 'https://vocabulator.polycode.co.uk/#', END = 20600, show = n => n.toLocaleString('en-GB');
const rows = []; for (const [level, count] of [['A1, 28 lists', 28], ['A1 and A2, 100 lists', 100], ['A1 to C1, 233 lists', 233]]) for (const n of [12, 28]) {
  const r = R(5), lists = Array.from({ length: count }, (_, i) => ({ id: name(i + 1), n: i + 1, steps: Array.from({ length: n }, (_, k) => `s${k + 1}-write`) })), all = [], total = count * n;
  lists.forEach((l, i) => l.steps.forEach((step, k) => { const one = [{ id: l.id, n: 1, steps: [step] }]; let log = [], day = END - Math.ceil((total - i * n - k) / 8), seconds = 40000 + (i * n + k) % 8 * 300;
    while (day <= END) { const x = r(), res = x < .1 ? 'no' : x < .22 ? 'near' : 'ok', a = C.append(log, 'aaaaaaaa', C.answered({ item: `${course}/${l.id}-${step}/1`, res, why: res === 'ok' ? 'exact' : res === 'near' ? 'typo' : 'word', ms: 3000 + r() * 2e4 }), (day * 86400 + (seconds += 97)) * 1000); log = a.log; day = res === 'no' ? day : C.dueDay(C.fold(log, one).sections[`${course}/${l.id}`].steps[0], 0) + (r() < .3 ? r() * 4 | 0 : 0); } all.push(...log); }));
  let seq = 0; const log = all.sort((a, b) => C.clockOf(a) - C.clockOf(b)).map(e => C.statement({ dev: 'aaaaaaaa', seq: ++seq, at: C.clockOf(e), item: C.itemOf(e), res: C.resOf(e), why: C.whyOf(e), secs: C.secsOf(e) })), code = site + await C.bookmark(log, course, lists), link = site + await C.snapshot(log, course, lists);
  rows.push(`| ${level} | ${n} | ${show(log.length)} | ${show(code.length)} | ${show(link.length)} | ${(C.toLines(log).length / 1e6).toFixed(1)} MB |`); }
console.log(['| Course, finished | Steps in a list | Answers | Code, characters | Link, characters | File |', '|---|---|---|---|---|---|', ...rows].join('\n'));
