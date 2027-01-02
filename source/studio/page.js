// The page of the studio. What a learner typed is always put in as text, and never as HTML.
const $ = s => document.querySelector(s), el = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); for (const [k, v] of Object.entries(more.set ?? {})) e.setAttribute(k, v); e.append(...inside.filter(x => x !== null && x !== undefined)); return e; };
const REASONS = { 'my-answer': 'my answer should be right', question: 'the question or its answer is wrong', other: 'something else is wrong' }, VERDICT = { accept: 'Accept the answer', withdraw: 'Withdraw the question', none: 'No change', unsure: 'The judge is not sure' }, WAY = { read: 'The learner writes the meaning', write: 'The learner writes the sentence', passage: 'The learner picks an answer about a text' };
let groups = [], open = null;

async function call(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), value = await r.json();
  if (!r.ok) throw Error(value.error);
  return value;
}
const say = text => { $('#live').textContent = text; };
async function load(next) {
  try { groups = await call('/api/groups'); } catch (error) { $('#sum').textContent = error.message; $('#main').replaceChildren(); return; }
  open = groups.find(g => g.id === next)?.id ?? groups[0]?.id ?? null;
  draw();
}

function draw() {
  const reports = groups.reduce((n, g) => n + g.count, 0);
  $('#sum').textContent = groups.length ? `${reports} ${reports === 1 ? 'report' : 'reports'} in ${groups.length} ${groups.length === 1 ? 'group' : 'groups'} wait for a decision. Nothing on this page leaves the laptop until you commit a record.` : 'Nothing waits for a decision.';
  const g = groups.find(x => x.id === open);
  if (!g) return $('#main').replaceChildren();
  const list = el('section', {}, ...groups.map(x => el('button', { className: 'q', onclick: () => { open = x.id; draw(); }, set: { 'aria-pressed': x.id === open, 'data-group': x.id } }, el('b', { textContent: x.answer || '(no answer)' }), el('span', { textContent: x.count, title: 'reports' }), el('small', { textContent: `${x.text.prompt} · ${x.text.title}${x.later ? ' · later' : ''}` }))));
  $('#main').replaceChildren(el('div', { className: 'two' }, list, card(g)));
}

function card(g) {
  const { text, question, verdict } = g, result = el('div', { hidden: true }), input = el('input', { type: 'text', id: 'answer', value: verdict?.answer ?? g.answer, lang: text.lang, spellcheck: false, maxLength: 200, oninput: () => { result.hidden = true; } });
  const show = async kind => {
    const answer = input.value;
    let p;
    try { p = await call('/api/preview', { group: g.id, kind, answer }); } catch (error) { return say(error.message); }
    const bad = p.faults.length > 0;
    result.className = 'say'; result.toggleAttribute('data-bad', bad); result.hidden = false;
    result.replaceChildren(el('h3', { textContent: bad ? 'This cannot be written' : 'This will change' }), ...(bad ? [el('ul', {}, ...p.faults.map(f => el('li', { textContent: f })))] : [
      el('p', { textContent: p.changes[0] }), p.publicText === null ? null : el('div', {}, el('p', { className: 'public', id: 'public', textContent: p.publicText, lang: text.lang }), el('p', { className: 'note', textContent: 'This exact text becomes public, in the repository and in the app.' })), el('p', { textContent: p.changes[1] }),
      p.warnings.length ? el('ul', { className: 'bad' }, ...p.warnings.map(w => el('li', { textContent: w }))) : null, el('p', { className: 'note', textContent: `The record: source/content/corrections/${p.name}.json` }),
      el('div', { className: 'btns' }, el('button', { className: 'btn go', id: 'write', textContent: 'Write the record', onclick: async e => { e.target.disabled = true; try { await call('/api/decide', { group: g.id, kind, answer, seen: p.seen }); say(`Written: ${p.name}.json`); const i = groups.findIndex(x => x.id === g.id); await load((groups[i + 1] ?? groups[i - 1])?.id); } catch (error) { say(error.message); result.hidden = true; } } }))]).filter(Boolean));
    result.scrollIntoView({ block: 'nearest' });
  };
  const choice = (kind, name, first) => el('button', { className: `btn${first ? ' go' : ''}`, textContent: name, onclick: () => show(kind), set: { 'data-choice': kind } });
  return el('section', { className: 'card' },
    el('div', {}, el('h2', { textContent: text.prompt }), el('p', { className: 'note', textContent: `${text.title}, ${question.step}. ${WAY[question.direction]}. ${question.course}` })),
    text.passage ? el('p', { textContent: text.passage, lang: text.learn }) : null,
    el('div', {}, el('h3', { textContent: 'Accepted now' }), el('ul', { className: 'ans', lang: text.lang, id: 'accepted' }, ...text.answers.map(a => el('li', { textContent: a })))),
    el('div', {}, el('h3', { textContent: 'Learners wrote' }), el('p', { className: 'wrote', id: 'wrote', textContent: g.answer || '(nothing)', lang: text.lang })),
    el('div', {}, el('h3', { textContent: 'Why they reported it' }), el('ul', { id: 'reasons' }, ...Object.entries(g.reasons).filter(([, n]) => n).map(([k, n]) => el('li', { textContent: `${n} × ${REASONS[k]}` })))),
    verdict ? el('div', { id: 'verdict' }, el('h3', { textContent: `Draft verdict: ${VERDICT[verdict.verdict]}` }), el('p', { textContent: verdict.why })) : el('p', { className: 'note', textContent: 'No judge has looked at this yet.' }),
    question.direction === 'passage' ? null : el('label', {}, 'The answer, as it becomes public. Correct a typing slip here.', input),
    el('div', { className: 'btns' }, question.direction === 'passage' ? null : choice('accept', 'Accept the answer', true), choice('withdraw', 'Withdraw the question'), choice('none', 'No change'), el('button', { className: 'btn', textContent: 'Later', onclick: async () => { const i = groups.findIndex(x => x.id === g.id), next = (groups[i + 1] ?? groups[0]).id; try { await call('/api/later', { group: g.id }); await load(next); } catch (error) { say(error.message); } }, set: { 'data-choice': 'later' } })), result);
}
load();
