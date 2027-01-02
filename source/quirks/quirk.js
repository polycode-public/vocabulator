// Makes the list of scenes of a quirk page into an episode that plays, and stores the app, so that the page opens again with no connection.
// With no script the page stays as it is: the scenes and the questions are in its text.
import { ownClock, run } from '../episode.js';
import { learnLanguage, mark } from '../core.js';

const $ = s => document.querySelector(s), data = JSON.parse($('#data').textContent), scenes = [...document.querySelectorAll('#scenes li')].map(li => ({ at: +li.dataset.at, li }));
const time = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`, isTime = x => /^[\d:]+$/.test(x), element = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
// The marking of an answer needs the words of both languages. Without them it compares letters alone.
const languages = Promise.all(['en-GB', 'nl-NL'].map(async tag => learnLanguage(await (await fetch(`../languages/${tag}.json`)).json()))).catch(() => {});

const list = $('#scenes'), asked = $('#asked'), text = document.createElement('details'); text.append(element('<summary>The episode as text</summary>'));
list.before(element(`<div class="stage"><div id="scene"></div></div><div class="row ctl"><button class="btn go" id="pp">Play</button><input type="range" id="ps" min="0" step="0.1" value="0" aria-label="Position in the episode"><span id="pt">0:00</span></div><div id="qz"><p class="note">The episode pauses for a question.</p></div>`));
list.before(text); text.append(list, asked);

const clock = ownClock(data.seconds), box = $('#qz'), play = $('#pp'), slider = $('#ps'), questions = [...asked.querySelectorAll('.q')]; slider.max = data.seconds;
let shown = null;
function show(x) {
  const s = scenes.findLast(s => x >= s.at) ?? scenes[0]; if (s === shown) return; shown = s;
  $('#scene').replaceChildren(...[...s.li.children].slice(1).map(e => e.cloneNode(true)));
  const line = $('#scene .line'); if (line) line.className = 'nl';
}
function tick(x, on) {
  if (on || x) show(x);
  $('#pt').textContent = time(x); if (on || document.activeElement !== slider) slider.value = x;
  play.textContent = on ? 'Pause' : 'Play'; if (x >= data.seconds) clock.pause();
}
function ask(i, go) {
  const c = data.cues[i]; let picked = null; play.disabled = true;
  box.replaceChildren(element(`<h3 tabindex="-1"></h3>${c.options ? '<div class="opts"></div>' : '<textarea id="ans" rows="1" lang="nl-NL" spellcheck="false" aria-label="Your answer in Dutch"></textarea>'}<div class="row"><button class="btn go" id="ok">Check</button></div>`));
  box.querySelector('h3').append(...[...questions[i].childNodes].map(n => n.cloneNode(true)));
  for (const x of [...c.options ?? []].sort()) { const b = document.createElement('button'); b.textContent = x; if (!isTime(x)) b.lang = 'nl-NL'; b.setAttribute('aria-pressed', false); b.onclick = () => { picked = x; for (const z of b.parentElement.children) z.setAttribute('aria-pressed', z === b); }; box.querySelector('.opts').append(b); }
  box.querySelector('h3').focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' });
  $('#ok').onclick = async () => {
    if (c.options && !picked) return box.querySelector('.opts button').focus(); const answer = picked ?? $('#ans').value; await languages;
    const r = c.options ? { res: picked === c.options[0] ? 'ok' : 'no', best: c.options[0] } : mark(answer, c.accept, { side: 't', lang: 'nl' });
    box.replaceChildren(element(`<div class="fb" role="status"><h3></h3><p><b></b></p><div><button class="btn go" id="nx">Continue</button></div></div>`));
    box.firstElementChild.classList.add(r.res); box.querySelector('h3').textContent = { ok: 'Right', near: 'Right, with a slip' }[r.res] ?? 'Not yet';
    const b = box.querySelector('b'); b.textContent = r.best; if (!isTime(r.best)) b.lang = 'nl-NL';
    $('#nx').focus({ preventScroll: true }); $('#nx').onclick = () => { box.replaceChildren(); play.disabled = false; play.focus({ preventScroll: true }); go(); };
  };
}
const episode = run(clock, data.cues, { onTick: tick, onCue: ask });
play.onclick = () => { if (clock.on) return clock.pause(); if (clock.time() >= data.seconds) episode.forget(); clock.play(); };
slider.oninput = () => { clock.pause(); clock.seek(+slider.value); show(+slider.value); };
show(scenes.find(s => s.li.querySelector('.line')).at);
navigator.serviceWorker?.register('../sw.js', { updateViaCache: 'none' }).catch(() => {});
