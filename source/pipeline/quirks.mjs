/* Two judges check each quirk of build/posts.mjs against the pages that it names as its sources.
   node pipeline/quirks.mjs ask <folder> [<id> …]   writes a prompt for each judge. The folder holds the text of each page as <id>-<number>.txt. We keep no copy
                                                    of these pages, because most of them have an owner.
   node pipeline/quirks.mjs take <folder>           reads both files of verdicts into quirks.json, and names each part with an “n”.
   node pipeline/quirks.mjs ask <folder> --planted  the same with the faults of PLANTED in the text, to test the judges. “take” then says how many they named. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { hashOf, JUDGES, mixed } from './judging.mjs'; import { posts } from '../build/posts.mjs';
const FILE = new URL('quirks.json', import.meta.url), PROMPT = new URL('prompts/quirks.md', import.meta.url), json = f => JSON.parse(readFileSync(f, 'utf8')), save = (f, x) => writeFileSync(f, JSON.stringify(x, null, 1) + '\n');
/** The parts of a post that a judge reads. A verdict belongs to the exact text of a part, and to the sources that the part rests on. */
export function parts(p) {
  const on = text => p.sources.flatMap((s, i) => s.backs.filter(b => text.includes(b)).map(b => `\n  rests on source ${i + 1}: ${b}`)).join('');
  return new Map([['title', `Title: ${p.title}\nFirst line: ${p.hook}${on(p.title + '\n' + p.hook)}`], ...p.body.map((b, i) => [`text-${i + 1}`, `${b}${on(b)}`]),
    ['examples', `Examples:\n${p.examples.map(([a, b]) => `  - ${a} = ${b}`).join('\n')}`], ['episode', `The lines of a short film:\n${p.lines.map(([t, nl, en, c]) => `  - ${nl || '(no Dutch)'} = ${en}${c ? ` [the picture is a clock at ${c}]` : ''}`).join('\n')}`],
    ...p.cues.map((c, i) => [`question-${i + 1}`, c.options ? `Question: ${c.q}\n  right: ${c.options[0]}\n  wrong: ${c.options[1]}\n  wrong: ${c.options[2]}` : `Task: ${c.q}\n  accepted, where [a|b] is one of these and {a} can be left out:\n${c.accept.map(a => `  - ${a}`).join('\n')}`]),
    ...p.sources.map((s, i) => [`source-${i + 1}`, `Source ${i + 1}: ${s.by}, ${s.title}\n  says: ${s.says}`])]); }
/** What is not ready: a part with no two yeses for its present text. */
export function open(post, kept) { return [...parts(post)].filter(([id, text]) => !JUDGES.every(j => kept.verdicts[`${post.id}/${id}`]?.[hashOf(text)]?.[j]?.marks === 'yyy')).map(([id]) => id); }
/** Faults that a judge must see: [post, part, what stands there, what stands there instead]. */
export const PLANTED = [['half-tien', 'text-1', 'you mean 9:30', 'you mean 10:30'], ['half-tien', 'text-2', '9:35 is “vijf over half tien”', '9:40 is “vijf over half tien”'], ['nodig', 'text-3', 'In the north and north-east', 'In the south'], ['nodig', 'question-2', 'een [tas', 'het [tas'],
  ['tje', 'text-3', 'takes “het”', 'takes “de”'], ['tje', 'source-2', 'The sound of the last syllable decides', 'The meaning of the word decides'], ['pinnen', 'text-2', 'It covers contactless payment too, with a card, a phone or a watch', 'It does not cover contactless payment'], ['pinnen', 'examples', 'Kan ik pinnen?', 'Kan ik pint?'],
  ['appen', 'text-2', 'The double p stays in each form', 'The past has one p'], ['appen', 'text-3', 'In a formal letter, write “een bericht sturen”', 'In a formal letter, write “appen” too'], ['u-of-je', 'text-2', 'Both “u hebt” and “u heeft” are correct', 'Only “u hebt” is correct'], ['u-of-je', 'examples', 'Bedankt voor je antwoord', 'Bedankt voor jij antwoord']];
const versionOf = text => +text.match(/^<!-- version: (\d+) -->/)[1];
export function read(text, ids) { const out = new Map(JSON.parse(text).verdicts.map(v => [v.id, v])); for (const id of ids) { const v = out.get(id); if (!/^[yn]{3}$/.test(v?.marks ?? '') || (v.marks !== 'yyy' && !v.reason?.trim())) throw Error(`no good verdict for ${id}`); } return out; }

function ask(folder, ids, planted) {
  const kept = json(FILE), all = new Map(), texts = new Map(), prompt = readFileSync(PROMPT, 'utf8'), key = [];
  for (const p of posts.filter(p => !ids.length || ids.includes(p.id))) { const todo = planted ? [...parts(p).keys()] : open(p, kept); if (!todo.length) continue; texts.set(p.id, p.sources.map((s, i) => readFileSync(join(folder, `${p.id}-${i + 1}.txt`), 'utf8').trim()));
    for (const [id, text] of parts(p)) { let t = text; if (planted) for (const [post, part, from, to] of PLANTED) if (post === p.id && part === id) { if (!t.includes(from)) throw Error(`${post}/${part} has no “${from}”`); t = t.replaceAll(from, () => to); key.push(`${post}/${part}`); } if (todo.includes(id)) all.set(`${p.id}/${id}`, t); } }
  if (!all.size) return console.log('Each part of each quirk has two yeses.');
  const ids2 = [...all.keys()], name = hashOf([...all]), batch = { planted: !!planted, version: versionOf(prompt), key, parts: Object.fromEntries(all), orders: {} };
  for (const j of JUDGES) { let n = 0; const order = batch.orders[j] = {}, of = mixed([...texts.keys()], name + j);
    const shown = of.map((id, a) => `# Article ${a + 1}\n\n${ids2.filter(x => x.startsWith(id + '/')).map(x => { order[`q${++n}`] = x; return `## q${n}\n\n${all.get(x)}`; }).join('\n\n')}\n\n${todoContext(id, ids2)}${texts.get(id).map((t, i) => `## The text of source ${i + 1} of article ${a + 1}\n\n${t.split('\n').map(l => `> ${l}`).join('\n')}`).join('\n\n')}`).join('\n\n');
    const out = join(folder, `judge-${j}.md`); writeFileSync(out, `${prompt.replace(/^<!--.*-->\n/, '').trim()}\n\n${shown}\n\n# Your file\n\nWrite the verdicts to \`${join(folder, `verdicts-${j}.json`)}\`.\n`); console.log(`START an agent: judge ${j}, model sonnet: “Read ${out} and do what it says.”`); }
  save(join(folder, 'batch.json'), batch); console.log(`${all.size} parts.`); }
// A part that changed is read beside the parts that did not.
const todoContext = (id, asked) => { const rest = [...parts(posts.find(p => p.id === id))].filter(([x]) => !asked.includes(`${id}/${x}`)); return rest.length ? `## The rest of this article, which needs no verdict\n\n${rest.map(([, t]) => t).join('\n\n')}\n\n` : ''; };
function take(folder) {
  const b = json(join(folder, 'batch.json')), kept = json(FILE), got = JUDGES.map(j => { const order = b.orders[j], v = read(readFileSync(join(folder, `verdicts-${j}.json`), 'utf8'), Object.keys(order)); return [j, new Map(Object.entries(order).map(([q, id]) => [id, v.get(q)]))]; });
  if (b.planted) { kept.trial = { version: b.version, model: 'sonnet', planted: b.key.length, parts: Object.keys(b.parts).length, ...Object.fromEntries(got.map(([j, v]) => [j, { named: b.key.filter(id => v.get(id).marks !== 'yyy').length, refused: Object.keys(b.parts).filter(id => !b.key.includes(id) && v.get(id).marks !== 'yyy').length }])) }; for (const [j, v] of got) for (const id of Object.keys(b.parts)) if (b.key.includes(id) ? v.get(id).marks === 'yyy' : v.get(id).marks !== 'yyy') console.log(`${j} ${id}: ${b.key.includes(id) ? 'the planted fault is missed' : v.get(id).reason}`); console.log(JSON.stringify(kept.trial)); return save(FILE, kept); }
  for (const [j, v] of got) for (const [id, { marks, reason }] of v) { ((kept.verdicts[id] ??= {})[hashOf(b.parts[id])] ??= {})[j] = { marks, ...(marks === 'yyy' ? {} : { reason }) }; if (marks !== 'yyy') console.log(`${j} ${id} ${marks}: ${reason}`); }
  kept.prompt = b.version; kept.model = 'sonnet'; save(FILE, kept); const left = posts.flatMap(p => open(p, kept).map(x => `${p.id}/${x}`)); console.log(left.length ? `${left.length} parts have no two yeses: ${left.join(', ')}` : 'Each part of each quirk has two yeses.'); }
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const [what, folder, ...rest] = process.argv.slice(2); if (!['ask', 'take'].includes(what) || !folder || !existsSync(folder)) { console.error('Usage: quirks.mjs ask <folder> [<id> …] [--planted], or quirks.mjs take <folder>'); process.exit(1); } if (what === 'ask') ask(resolve(folder), rest.filter(x => !x.startsWith('--')), rest.includes('--planted')); else take(resolve(folder)); }
