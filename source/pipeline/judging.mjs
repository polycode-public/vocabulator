/* The state of a list on its way from a writer past two judges. It is worked out from two files alone, the record and its run, so a run that stopped
   goes on from where it was. A verdict belongs to the exact text of a question: when the text changes, the verdict no longer counts. One change is free:
   a full stop at the end of a sentence, because code puts it there. A question mark or an exclamation mark says something, so a change of it is a change of the text. */
import { createHash } from 'node:crypto';
export const JUDGES = ['a', 'b'], NEEDED = .95, LIVES = 3; // a question that is dropped three times goes to a person
export const hashOf = o => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);
/* The name that a verdict has for a text. A new verdict takes the name of the text with no full stop at the end of each sentence. An older one has the
   name of the whole text, so it holds for that text, and for the same text when only full stops came to it. */
const noStop = q => q.kind === 'pair' ? { ...q, ...Object.fromEntries(['nl', 'en'].filter(g => Array.isArray(q[g])).map(g => [g, q[g].map(p => p.replace(/(?<!\.)\.$/, ''))])) } : q;
export const textOf = q => hashOf(noStop(q)), namesOf = q => [hashOf(q), textOf(q)];
// The questions of a record: each sentence pair, the passage and each word, with what a judge has to know to judge it.
export function questions(r) { const about = { level: r.level, channel: r.channel }, out = new Map(); for (const w of r.words) { const { concept, pos, ...text } = w; out.set(`w:${concept}`, { kind: 'word', ...about, pos, ...text }); } for (const p of r.pairs) { const { id, ...text } = p; out.set(id, { kind: 'pair', ...about, ...text }); } if (r.passage) out.set('passage', { kind: 'passage', ...about, ...r.passage }); return out; }
export const isYes = v => v?.marks === 'yyyyy';
// → for each question: 'judge', 'pass', 'correct', 'replace' or 'person'. Lives count the sentences that stood in one place.
// "decided" counts the tries that were there when a person decided. What comes after has its own three lives.
export function stateOf(question, item) {
  const all = item?.tries || [], from = item?.decided ?? 0, tries = all.slice(from), before = all[from - 1]?.life ?? 0, names = namesOf(question), t = all.find(x => names.includes(x.hash)), last = tries.at(-1), lost = life => life - before >= LIVES, noes = life => tries.filter(x => x.life === life && bad(x)).length;
  if (!t || !JUDGES.every(j => t.verdicts[j])) return last && lost(last.life) && noes(last.life) > 1 && !t ? 'person' : 'judge';
  return !bad(t) ? 'pass' : noes(t.life) < 2 ? 'correct' : lost(t.life) ? 'person' : 'replace';
}
/** A person has looked at a place that lost three questions and wrote a new one, so the judges go on. */
export function decide(item) { if (!item?.tries?.length) throw Error('no judge has read this place yet'); item.decided = item.tries.length; }
const bad = t => JUDGES.some(j => t.verdicts[j] && !isYes(t.verdicts[j]));
export function states(record, run) { return new Map([...questions(record)].map(([id, q]) => [id, stateOf(q, run.items?.[id])])); }
// Puts one judge's verdict beside the text that the judge read.
export function enter(run, id, question, judge, verdict) { const item = (run.items ??= {})[id] ??= { tries: [] }, hash = textOf(question), names = namesOf(question); let t = item.tries.find(x => names.includes(x.hash)); if (!t) { const last = item.tries.at(-1), dropped = last && (item.decided === item.tries.length || item.tries.filter(x => x.life === last.life && bad(x)).length > 1); item.tries.push(t = { hash, life: !last ? 1 : dropped ? last.life + 1 : last.life, verdicts: {} }); } t.verdicts[judge] = verdict; }
export function readVerdicts(text, ids) { let d; try { d = JSON.parse(text.replace(/^[^{]*```(?:json)?\s*|```\s*$/g, '')); } catch (e) { throw Error(`the verdicts are no JSON: ${e.message}`); } const out = new Map(); for (const v of d.verdicts || []) { if (!ids.includes(v.id)) throw Error(`the verdicts name ${v.id}, which is no question`); if (!/^[yn]{5}$/.test(v.marks || '')) throw Error(`${v.id} has the marks "${v.marks}", and it needs five times y or n`); if (v.marks !== 'yyyyy' && !String(v.reason || '').trim()) throw Error(`${v.id} has an n and no reason`); out.set(v.id, { marks: v.marks, ...(v.marks === 'yyyyy' ? {} : { reason: String(v.reason).trim() }) }); } const missing = ids.filter(i => !out.has(i)); if (missing.length) throw Error(`no verdict for ${missing.join(', ')}`); return out; }
// A mix that depends on the list, the judge and the round, so that the two judges read in different orders.
export const mixed = (ids, seed) => [...ids].map(id => [createHash('sha256').update(seed + id).digest('hex'), id]).sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => x[1]);

/* What a judge reads: the questions alone. */
const answers = (label, ps) => `${label}:\n${ps.map(p => `  - ${p}`).join('\n')}`;
export function show(q) { const top = `Level ${q.level}, channel ${q.channel}.`; if (q.kind === 'word') return `A word (${q.pos}). ${top}\nDutch: ${q.nl}\nEnglish: ${q.en}`; if (q.kind === 'pair') return `A sentence pair. ${top}\n${answers('Dutch', q.nl)}\n${answers('English', q.en)}${q.tips?.['en-nl'] ? `\nTip for the learner: ${q.tips['en-nl']}` : ''}`;
  const side = (g, name) => `${name} text:\n${q.text[g].split('\n').map(l => `  > ${l}`).join('\n')}\n${name} question: ${q.question[g]}\n${name} answers: right: “${q.options[g][0]}”; wrong: “${q.options[g][1]}”; wrong: “${q.options[g][2]}”`; return `A passage. ${top}\n${side('nl', 'Dutch')}\n${side('en', 'English')}`; }

/* Who may judge, and what a list needs before it can be published. */
export function scoreOf(verdicts, key) { const planted = Object.keys(key), good = [...verdicts.keys()].filter(id => !key[id]), named = planted.filter(id => key[id].marks.some(m => verdicts.get(id).marks[m - 1] === 'n')), refused = good.filter(id => !isYes(verdicts.get(id))); return { planted: planted.length, named: named.length, share: planted.length ? named.length / planted.length : 0, missed: planted.filter(id => !named.includes(id)), good: good.length, refused, refusedShare: good.length ? refused.length / good.length : 0 }; }
export function notReady(record, run, scores) { const out = []; if (!run) return [`${record.id} has no run in pipeline/runs/`]; for (const [id, s] of states(record, run)) if (s !== 'pass') out.push(`${record.id}: ${id} has no two yeses for its present text`); for (const j of JUDGES) { const model = run.models?.judge, best = scores.filter(s => !s.role && s.model === model && s.prompt === run.prompts?.judge); if (!best.some(s => s.share >= NEEDED)) { out.push(`${record.id}: no trial shows that the judge ${model} with prompt ${run.prompts?.judge} names ${NEEDED * 100}% of planted faults`); break; } } return out; }
