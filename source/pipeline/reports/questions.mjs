// The questions of the published lists, as a report and a correction name them, with the answers that are right now.
import { readdirSync, readFileSync } from 'node:fs';
import { canonical, expand, learnLanguage, mark, norm, where } from '../../app/core.js';
import { answersOf, lists, readCorrections, written } from '../../build/content.mjs';
import { readRegister } from '../../build/lists.mjs';

const folder = new URL('../../app/languages/', import.meta.url), TAGS = readdirSync(folder).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
for (const tag of TAGS) learnLanguage(JSON.parse(readFileSync(new URL(`${tag}.json`, folder), 'utf8')));
// A test gives another folder.
export const CORRECTIONS = new URL(process.env.REPORTS_CORRECTIONS || '../../content/corrections/', import.meta.url);
export const register = readRegister(), COURSES = TAGS.flatMap(h => TAGS.filter(t => t !== h).map(t => `${h}-${t}`)), published = register.filter(e => !e.draft);
export const corrections = (dir = CORRECTIONS) => readCorrections({ register, courses: COURSES }, dir);
const code = tag => tag.split('-')[0];

/** The question of an item such as en-GB-nl-NL/market-s1-build/1, or null. A list can lack a language of the course, and the function that takes reports does not know that. The steps build, write, speak and listen of a sentence share one. */
export function questionOf(item, content = lists) {
  const at = typeof item === 'string' && /^[\w/-]+$/.test(item) ? where(item, published) : null;
  if (!at) return null;
  const [course, list] = at.section.split('/');
  if (!COURSES.includes(course)) return null;
  const { title } = content.find(l => l.id === list), languages = course.match(/^(\w+)-\w+-(\w+)-\w+$/).slice(1);
  if (!languages.every(g => title[g])) return null;
  const step = register.find(e => e.id === list).steps[at.step], [part] = step.split('-'), direction = part === 'passage' ? 'passage' : step.endsWith('-read') ? 'read' : 'write';
  return { list, step, course, direction, id: `${course}/${list}-${part}${part === 'passage' ? '' : `-${direction}`}` };
}

/** The same question of a correction. */
export const questionOfFix = c => questionOf(`${c.course}/${c.list}-${c.step}/1`);

/** What the app knows of a question: its text, the answers, and how it marks. `fixes` are the corrections that count already. */
export function textOf(question, fixes = []) {
  const l = lists.find(x => x.id === question.list), [, speakTag, learnTag] = question.course.match(/^(\w+-\w+)-(\w+-\w+)$/), [h, t] = [speakTag, learnTag].map(code), base = { title: l.title[h], speak: speakTag, learn: learnTag };
  if (question.direction === 'passage') return { ...base, prompt: l.read.q[h], passage: l.read.t[t], answers: [l.read.o[h][0]], others: l.read.o[h].slice(1), lang: speakTag };
  const sid = question.step.split('-')[0], read = question.direction === 'read', [from, to] = read ? [t, h] : [h, t];
  const added = id => fixes.filter(c => c.kind === 'accept' && questionOfFix(c).id === id).map(c => c.answer), idOf = s => `${question.course}/${question.list}-${s.id}-${question.direction}`;
  const of = s => [...answersOf(s, h, t, to), ...added(idOf(s))], words = [...l.words.flatMap(w => w.t[t].split(' ')), ...l.sents.flatMap(s => answersOf(s, h, t, t).flatMap(expand).flatMap(a => a.split(' ')))];
  const how = { side: read ? 'h' : 't', lang: to, words }, own = l.sents.find(s => s.id === sid);
  return { ...base, prompt: written(answersOf(own, h, t, from)[0])[0], answers: [...new Set(of(own).flatMap(p => written(p)))], patterns: of(own), how, lang: read ? speakTag : learnTag,
    // The other questions of the list that a learner can mix up with this one.
    near: l.sents.filter(s => s !== own).map(s => ({ id: idOf(s), prompt: canonical(answersOf(s, h, t, from)), patterns: of(s) })) };
}

const right = (answer, patterns, how) => mark(answer, patterns, how).res !== 'no';
/** What is wrong with accepting an answer (`faults` stop it), and what a person should look at twice (`warnings`). */
export function checkAnswer(question, answer, fixes = []) {
  const faults = [], warnings = [], q = textOf(question, fixes);
  if (question.direction === 'passage') return { faults: ['The answers of a passage are fixed, so none can be added.'], warnings };
  if (!answer || answer !== answer.trim() || /[\p{Cc}]/u.test(answer)) faults.push('Write one answer on one line, with no space at its ends.');
  if (/[[\]{}|]/.test(answer)) faults.push('Write the answer in plain words, with no [ ] { } or |.');
  if (/@|:\/\/|www\.|(?:\d[\s().-]*){6,}/i.test(answer)) faults.push('This looks like an address or a telephone number, and the answer becomes public.');
  if (faults.length) return { faults, warnings };
  const now = mark(answer, q.patterns, q.how);
  if (now.why === 'exact') faults.push('This answer is accepted already.');
  else if (now.res !== 'no') warnings.push(`The app marks this answer ${now.res === 'ok' ? 'right' : 'right, with a slip'} now.`);
  const patterns = [...q.patterns, answer], after = mark(answer, patterns, q.how);
  if (after.res !== 'ok') faults.push('The app would still not mark this answer as right.');
  for (const n of q.near) {
    if (right(answer, n.patterns, q.how)) faults.push(`It is a right answer to another question of the list too: “${n.prompt}”.`);
    else if (n.patterns.flatMap(expand).some(a => right(a, patterns, q.how) && !right(a, q.patterns, q.how))) faults.push(`An answer to another question of the list would then be right here too: “${n.prompt}”.`);
  }
  if (mark(answer, q.patterns, { ...q.how, side: 'h' }).firm) warnings.push('It differs in a number, a “not” or a question word from each accepted answer. Look twice.');
  return { faults: [...new Set(faults)], warnings };
}
export { norm };
