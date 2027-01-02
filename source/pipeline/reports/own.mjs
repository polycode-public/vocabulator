/* The corrections of faults that Claude found. No learner reported them and no person chose them, so each one needs two judges that agree with it. This prepares their files and takes in what they wrote. It calls no language model: a session of Claude Code starts the agents that it names.
   node source/pipeline/reports/own.mjs [--again]      take in the verdicts that are there, and say which agents to start
   The verdicts stand in ../runs/corrections.json. A verdict belongs to the exact text of a correction and its question. */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashOf, JUDGES } from '../judging.mjs';
import { makeTasks, mayJudge, MODEL, prompt, say, take, tasksIn } from './judge.mjs';
import { judgeFile } from './prepare.mjs';
import { corrections, questionOfFix, textOf } from './questions.mjs';

const RUNS = process.env.REPORTS_RUNS || fileURLToPath(new URL('../runs/', import.meta.url)), FILE = join(RUNS, 'corrections.json');
const json = (file, none) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : none);
export const loadVerdicts = () => json(FILE, {});

/** The corrections that have to pass two judges. The maintainer chose each of the others, in the studio or by hand. */
export const ours = fixes => fixes.filter(c => c.foundBy === 'claude' && !c.reports.length);
/** What both judges read. A withdrawn passage has no answer of a learner, so its first wrong one stands there. The choice itself is not in the file, because a judge would follow it. */
export function fileOf(c) { const question = questionOfFix(c); return judgeFile({ question, answer: c.answer ?? textOf(question).others?.[0] ?? textOf(question).answers[0] }, []); }
const nameOf = c => hashOf([c.kind, fileOf(c)]);

/** What is missing before these corrections may be published, as messages. */
export function notJudged(fixes, all = loadVerdicts()) {
  return ours(fixes).flatMap(c => {
    const own = all[c.id];
    if (own?.hash !== nameOf(c) || !JUDGES.every(j => own.verdicts[j])) return [`${c.id} has no two verdicts for its present text. Run node source/pipeline/reports/own.mjs`];
    return JUDGES.filter(j => own.verdicts[j].verdict !== c.kind).map(j => `${c.id}: judge ${j} says “${own.verdicts[j].verdict}”. ${own.verdicts[j].why}`);
  });
}

export function next({ again = false, fixes = corrections() } = {}) {
  const { version } = prompt(), all = loadVerdicts(), need = new Map(ours(fixes).map(c => [c.id, c])), root = join(process.env.VOCABULATOR_WORK || join(tmpdir(), 'vocabulator-pipeline'), 'corrections');
  if (!mayJudge(json(join(RUNS, 'scores.json'), []), version)) throw Error(`No trial shows that ${MODEL} with version ${version} of the prompt gives enough verdicts right. Run a trial first: judge.mjs trial reports-<name>`);
  let busy = 0;
  for (const j of JUDGES) {
    const dir = join(root, j), sent = new Set(), isNew = ([id, c]) => all[id]?.hash !== nameOf(c) || !all[id].verdicts[j];
    for (const task of tasksIn(dir)) {
      const got = task.version === version && task.groups.every(g => need.has(g.split(' ')[0])) ? take(dir, task, again) : new Map();
      if (!got) { for (const g of task.groups) sent.add(g); continue; }
      for (const [g, verdict] of got) {
        const [id, hash] = g.split(' ');
        if (nameOf(need.get(id)) !== hash) continue;
        if (all[id]?.hash !== hash) all[id] = { hash, prompt: version, model: MODEL, verdicts: {} };
        all[id].verdicts[j] = verdict;
      }
      for (const f of readdirSync(dir).filter(f => f.startsWith(task.name))) rmSync(join(dir, f));
    }
    const left = [...need].filter(isNew).filter(([id, c]) => !sent.has(`${id} ${nameOf(c)}`));
    for (const t of makeTasks(new Map(left.map(([id, c]) => [`${id} ${nameOf(c)}`, fileOf(c)])), dir, j)) say(t.file);
    busy += left.length + sent.size;
  }
  writeFileSync(FILE, `${JSON.stringify(Object.fromEntries([...need.keys()].filter(id => all[id]).sort().map(id => [id, all[id]])), null, 1)}\n`);
  if (busy) { console.log('When they have ended: node source/pipeline/reports/own.mjs'); return; }
  const open = notJudged(fixes, all);
  console.log(open.length ? open.join('\n') : `FINISHED: two judges agree with each of the ${need.size} corrections that Claude found.`);
}

if (import.meta.main) try { next({ again: process.argv.includes('--again') }); } catch (error) { console.error(error.message); process.exitCode = 1; }
