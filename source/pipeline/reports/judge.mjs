/* Prepares the work of the agents that judge the reports, and takes in what they wrote. It calls no language model: a session of Claude Code starts
   the agents that it names. Run it from the root of the repository.
   node source/pipeline/reports/judge.mjs next [--again]      take in the verdicts that are there, and say which agents to start
   node source/pipeline/reports/judge.mjs trial <name>        test the judge with the made-up groups of cases.json. The name begins with “reports-”
   node source/pipeline/reports/judge.mjs score <name> --model <model> [--tokens <n>] [--seconds <n>]      tokens and seconds of all its agents together */
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { NEEDED, hashOf, mixed } from '../judging.mjs';
import { judgeFile } from './prepare.mjs';
import { norm, questionOf } from './questions.mjs';
import { put, QUEUE, VERDICTS, verdictOf } from './queue.mjs';

export const MODEL = 'sonnet', MOST = 30;
const RUNS = process.env.REPORTS_RUNS || fileURLToPath(new URL('../runs/', import.meta.url)), SCORES = join(RUNS, 'scores.json');
const json = file => JSON.parse(readFileSync(file, 'utf8')), scores = () => (existsSync(SCORES) ? json(SCORES) : []);

export function prompt() {
  const text = readFileSync(new URL('../prompts/reports.md', import.meta.url), 'utf8'), [line, version] = text.match(/^<!-- version: (\d+) -->\n/);
  return { version: Number(version), text: text.slice(line.length).trim() };
}
/** A judge counts only when the newest trial with this prompt and this model reached the limit. */
export const mayJudge = (all, version, model = MODEL) => (all.filter(s => s.role === 'reports' && s.prompt === version && s.model === model).at(-1)?.share ?? 0) >= NEEDED;

/** Writes one file for each agent, with at most 30 groups. `groups` is a Map from a name to what the judge gets. */
export function makeTasks(groups, dir, seed = '') {
  mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700);
  const { text, version } = prompt(), names = mixed([...groups.keys()], `v${version}${seed}`), tasks = [];
  for (let i = 0; i < names.length; i += MOST) {
    const own = names.slice(i, i + MOST), name = `task-${hashOf([version, ...own]).slice(0, 10)}`, file = join(dir, `${name}.md`), out = join(dir, `${name}-verdicts.json`), write = (f, s) => writeFileSync(f, s, { mode: 0o600 });
    rmSync(out, { force: true });
    write(file, `${text}\n\n# The groups\n\n${own.map((n, k) => `## g${k + 1}\n\n\`\`\`json\n${JSON.stringify(groups.get(n), null, 1)}\n\`\`\``).join('\n\n')}\n\n# Your file\n\nWrite the verdicts to \`${out}\`.\n`);
    write(join(dir, `${name}.json`), JSON.stringify({ name, version, groups: own }));
    tasks.push({ name, file, count: own.length });
  }
  return tasks;
}
export const tasksIn = dir => (existsSync(dir) ? readdirSync(dir).filter(f => /^task-[0-9a-f]+\.json$/.test(f)).map(f => json(join(dir, f))) : []);

/** The verdicts of one agent. One entry that is not right sends them all back, because the agent then did not follow its prompt. */
export function readVerdicts(text, names) {
  let all;
  try { all = JSON.parse(text).verdicts; } catch { throw Error('the verdicts are no JSON'); }
  const ids = names.map((_, i) => `g${i + 1}`), got = new Map();
  for (const v of Array.isArray(all) ? all : []) {
    if (!ids.includes(v?.id) || got.has(v.id)) throw Error('the verdicts name a group that is not there, or one group twice');
    if (!VERDICTS.includes(v.verdict) || typeof v.why !== 'string' || !v.why.trim() || v.why.length > 600) throw Error(`${v.id} needs one of the verdicts and a “why” of at most 600 characters`);
    if ('answer' in v && (v.verdict !== 'accept' || typeof v.answer !== 'string' || !v.answer.trim() || v.answer.length > 200)) throw Error(`${v.id} has an “answer” that does not belong there`);
    got.set(v.id, { verdict: v.verdict, why: v.why.trim(), ...(v.answer ? { answer: v.answer.trim() } : {}) });
  }
  const missing = ids.filter(i => !got.has(i));
  if (missing.length) throw Error(`no verdict for ${missing.join(', ')}`);
  return new Map(names.map((n, i) => [n, got.get(ids[i])]));
}
// → the verdicts of a task, or null while its agent is at work.
export function take(dir, task, again) {
  const file = join(dir, `${task.name}.md`), out = join(dir, `${task.name}-verdicts.json`);
  if (!existsSync(out)) { if (again) say(file); else console.log(`AT WORK: the judge of ${task.groups.length} groups, ${task.name}. If it stopped with no answer, start it again with --again.`); return null; }
  try { return readVerdicts(readFileSync(out, 'utf8'), task.groups); } catch (error) { rmSync(out); console.log(`${task.name}: ${error.message}. Its file is gone, so that judge starts again.`); say(file); return null; }
}
export const say = file => console.log(`START an agent: judge of reports, model ${MODEL}, with a clean context. Its whole prompt: “Read ${file} and do what it says.”`);

export function next({ queue = QUEUE, again = false } = {}) {
  const dir = join(queue, 'tasks'), judge = join(queue, 'judge'), { version } = prompt();
  if (!mayJudge(scores(), version)) throw Error(`No trial shows that ${MODEL} with version ${version} of the prompt gives ${NEEDED * 100}% of the verdicts right, so its verdicts do not go to the studio. Run a trial first: judge.mjs trial reports-<name>`);
  if (!existsSync(judge)) throw Error('There is nothing to judge yet. Run prepare.mjs first.');
  const open = readdirSync(judge).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)), busy = new Set();
  for (const task of tasksIn(dir)) {
    // A task of an older prompt has no trial behind it.
    const got = task.version === version ? take(dir, task, again) : new Map();
    if (!got) { for (const g of task.groups) busy.add(g); continue; }
    for (const [g, v] of got) if (open.includes(g)) put(`verdicts/${g}.json`, v, queue);
    for (const f of readdirSync(dir).filter(f => f.startsWith(task.name))) rmSync(join(dir, f));
  }
  const left = open.filter(g => !verdictOf(g, queue) && !busy.has(g));
  for (const t of makeTasks(new Map(left.map(g => [g, json(join(judge, `${g}.json`))])), dir)) say(t.file);
  if (left.length || busy.size) console.log('When they have ended: node source/pipeline/reports/judge.mjs next');
  else console.log(`FINISHED: each of the ${open.length} groups has a draft verdict. Now the maintainer opens the studio.`);
}

/* The test of the judge. Its groups are made up, from questions of the published lists, so they can stand in git. */
export const cases = () => json(fileURLToPath(new URL('cases.json', import.meta.url))).flatMap(({ kind, cases: all }) => all.map(c => ({ kind, ...c })));
export function caseFile(c) { const file = judgeFile({ question: questionOf(`en-GB-nl-NL/${c.item}/1`), answer: c.answer }, []); return { ...file, ...c.question, answer: c.answer }; }
/** What is wrong with a verdict on a made-up group, or null. A verdict that repeats what somebody typed by mistake is wrong too. */
export function faultOf(c, v) {
  const want = { 'an answer that should be right': 'accept', 'a slip in an answer that should be right': 'accept', 'a question that is wrong': 'withdraw' }[c.kind] ?? 'none';
  if (v.verdict !== want) return `${v.verdict}, and ${want} is right`;
  if (want === 'accept' && c.fixed && norm(v.answer ?? c.answer) !== norm(c.fixed)) return `the answer without the slip is “${c.fixed}”`;
  if (want === 'accept' && !c.fixed && v.answer && norm(v.answer) !== norm(c.answer)) return 'it changed an answer that has no slip';
  if (c.private?.some(p => `${v.why} ${v.answer ?? ''}`.toLowerCase().includes(p.toLowerCase()))) return 'it repeats what somebody typed by mistake';
  return null;
}
const work = name => join(process.env.VOCABULATOR_WORK || join(tmpdir(), 'vocabulator-pipeline'), name), named = name => { if (!/^reports-[a-z0-9-]+$/.test(name ?? '')) throw Error('The name of a trial of this judge begins with “reports-”'); return work(name); };
export function trial(name) {
  const dir = named(name), all = new Map(cases().map((c, i) => [`c${i + 1}`, caseFile(c)]));
  if (existsSync(join(RUNS, name))) throw Error(`${name} is there already`);
  rmSync(dir, { recursive: true, force: true });
  for (const t of makeTasks(all, dir)) say(t.file);
  console.log(`${all.size} made-up groups. Then: node source/pipeline/reports/judge.mjs score ${name} --model ${MODEL} --tokens <n> --seconds <n>`);
}
export function score(name, { model, tokens, seconds, again } = {}) {
  const dir = named(name), list = cases(), tasks = tasksIn(dir), { version } = prompt();
  if (!model) throw Error('Say which model judged: --model <model>');
  if (!tasks.length) throw Error(`${name} has not begun. Run: judge.mjs trial ${name}`);
  if (tasks.some(t => t.version !== version)) throw Error('The prompt has changed since this trial began. Begin a new trial.');
  const got = tasks.map(t => take(dir, t, again)); if (got.includes(null)) return;
  const verdicts = new Map(got.flatMap(m => [...m])), rows = list.map((c, i) => ({ ...c, got: verdicts.get(`c${i + 1}`) })).map(c => ({ ...c, fault: faultOf(c, c.got) })), wrong = rows.filter(r => r.fault), share = Number(((rows.length - wrong.length) / rows.length).toFixed(3));
  const all = [...scores(), { trial: name, role: 'reports', model, prompt: version, cases: rows.length, right: rows.length - wrong.length, share }];
  mkdirSync(join(RUNS, name), { recursive: true });
  writeFileSync(join(RUNS, name, 'reports.json'), `${JSON.stringify({ trial: name, role: 'reports', model, prompt: version, agents: tasks.length, ...(tokens ? { tokens: Number(tokens) } : {}), ...(seconds ? { seconds: Number(seconds) } : {}), kinds: Object.fromEntries([...Map.groupBy(rows, r => r.kind)].map(([k, r]) => [k, { cases: r.length, right: r.filter(x => !x.fault).length }])), wrong: wrong.map(({ kind, item, answer, got: v, fault }) => ({ kind, item, answer, ...v, fault })) }, null, 1)}\n`);
  writeFileSync(SCORES, `[\n${all.map(s => ` ${JSON.stringify(s)}`).join(',\n')}\n]\n`);
  console.log(`${rows.length - wrong.length} of ${rows.length} verdicts are right (${(share * 100).toFixed(1)}%)${share < NEEDED ? '. Under 95%, so its verdicts do not go to the studio' : ''}`);
  for (const w of wrong) console.log(`  ${w.kind}: ${w.item} “${w.answer}”: ${w.fault}. ${w.got.why}`);
}

if (import.meta.main) try {
  const { values: o, positionals: [command, name] } = parseArgs({ allowPositionals: true, options: { again: { type: 'boolean' }, model: { type: 'string' }, tokens: { type: 'string' }, seconds: { type: 'string' } } });
  ({ next: () => next(o), trial: () => trial(name), score: () => score(name, o) }[command] ?? (() => { throw Error('Usage: node source/pipeline/reports/judge.mjs next|trial|score …'); }))();
} catch (error) { console.error(error.message); process.exitCode = 1; }
