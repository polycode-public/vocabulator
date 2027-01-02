// The private stats page. It asks /signal/stats for the totals with the key, and works out every figure here.
import { day, month, week } from './count.js';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const number = new Intl.NumberFormat('en-GB'), names = new Intl.DisplayNames(['en-GB'], { type: 'language' }), n = x => number.format(x || 0);
const EVENTS = { lesson: 'Lessons finished', download: 'Lists downloaded', quirk: 'Quirks opened', share: 'Progress shared', report: 'Questions reported' };
const FROM = { browser: 'Browser', home: 'Home Screen app', embed: 'Partner’s page' };
const KEY = 'stats-key', nice = (d, o = { day: 'numeric', month: 'short' }) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', o), add = (d, k) => day(new Date(Date.parse(d) + k * 864e5));
// A language of the app carries the region of its course, and the name is clear without it.
const language = tag => { try { return names.of(tag.replace(/-(GB|NL|ES|FR)$/, '')); } catch { return tag; } };
let totals, brands = [], span = 30;

const bars = rows => { const most = Math.max(1, ...rows.map(r => r[1])); return rows.map(([name, count, share]) => `<div class="r"><span>${esc(name)}</span><div><i style="width:${count / most * 100}%"></i></div><span>${n(count)}${share ? `, ${share}` : ''}</span></div>`).join('') || '<p>Nothing yet.</p>'; };

function draw() {
  const today = day(), days = Array.from({ length: span }, (_, i) => add(today, i - span + 1)), at = d => totals[`D#${d}`] ?? {}, sum = (list, k) => list.reduce((a, d) => a + (at(d)[k] || 0), 0);
  const thisMonth = totals[`M#${month(today)}`] ?? {}, before = month(add(`${month(today)}-01`, -1)), monthName = nice(today, { month: 'long' });
  $('#title').textContent = `${n(thisMonth.visitors)} ${thisMonth.visitors === 1 ? 'visitor' : 'visitors'} in ${monthName}`;
  $('#sub').textContent = `Totals up to ${nice(today)}, in UTC.`;
  $('#nums').innerHTML = [['today', at(today).visitors, 'today', `${n(at(today).new)} new`], ['week', totals[`W#${week(today)}`]?.visitors, 'this week', 'since Monday'], ['month', thisMonth.visitors, 'this month', `${n(totals[`M#${before}`]?.visitors)} in ${nice(`${before}-15`, { month: 'long' })}`],
    ['new', thisMonth.new, `new in ${monthName}`, 'first visit ever'], ['lessons', sum(days, 'lesson'), 'lessons finished', `last ${span} days, ${n(sum(days.map(d => add(d, -span)), 'lesson'))} in the ${span} before`]]
    .map(([id, value, name, more]) => `<div data-n="${id}"><b>${n(value)}</b><span>${name}<br><small>${more}</small></span></div>`).join('');
  $('#seg').innerHTML = [30, 90].map(k => `<button aria-pressed="${k === span}" data-span="${k}">${k} days</button>`).join('');
  document.querySelectorAll('[data-span]').forEach(b => { b.onclick = () => { span = Number(b.dataset.span); draw(); $(`[data-span="${span}"]`).focus(); }; });
  plot(days, days.map(d => at(d).visitors || 0));
  $('#table').innerHTML = `<tr><th>Day</th><th>Visitors</th><th>New</th><th>Lessons</th></tr>${[...days].reverse().map(d => `<tr><td>${nice(d)}</td>${['visitors', 'new', 'lesson'].map(k => `<td>${n(at(d)[k])}</td>`).join('')}</tr>`).join('')}`;
  const split = (group, name) => {
    const found = {};
    for (const d of days) for (const [k, count] of Object.entries(at(d))) if (k.startsWith(`${group}:`)) found[k.slice(group.length + 1)] = (found[k.slice(group.length + 1)] || 0) + count;
    const all = Object.values(found).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(found).sort((a, b) => b[1] - a[1]).map(([k, count]) => [name(k), count, count / all < .005 ? '&lt;1%' : `${Math.round(count / all * 100)}%`]);
  };
  const pair = (speak, learn) => `${language(learn)} from ${language(speak)}`;
  const asked = Object.entries(totals).filter(([k]) => k.startsWith('L#')).map(([k, v]) => [pair(...k.slice(2).split('>')), v.requests]).sort((a, b) => b[1] - a[1]);
  $('#cols').innerHTML = [['what', 'What people did', Object.entries(EVENTS).map(([k, name]) => [name, sum(days, k)])], ['course', 'Course, by visits', split('course', k => pair(...k.split('-')))], ['from', 'Opened from, by visits', split('from', k => FROM[k] ?? k)],
    ['brand', 'Look, by visits', split('brand', k => brands.find(b => b.id === k)?.name ?? k)], ['app', 'App language, by visits', split('app', language)], ['asked', 'Languages asked for, ever', asked]].map(([id, title, rows]) => `<div data-split="${id}"><h2>${title}</h2>${bars(rows)}</div>`).join('');
}

function plot(days, v) {
  const most = Math.max(1, ...v), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find(s => most / s <= 4) || Math.ceil(most / 4), top = Math.ceil(most / step) * step;
  $('#bars').innerHTML = Array.from({ length: top / step }, (_, i) => `<div class="grid" style="bottom:${(i + 1) * step / top * 100}%"><span>${n((i + 1) * step)}</span></div>`).join('') + days.map((d, i) => `<button aria-label="${nice(d)}: ${v[i]} ${v[i] === 1 ? 'visitor' : 'visitors'}" tabindex="${i === days.length - 1 ? 0 : -1}"><i style="height:${v[i] / top * 100}%"></i></button>`).join('');
  $('#x').innerHTML = [0, Math.floor(days.length / 2), days.length - 1].map(i => `<span>${nice(days[i])}</span>`).join('');
  const all = [...document.querySelectorAll('#bars button')], tip = $('#tip');
  tip.hidden = true;
  // The figure stays while the pointer is on the plot, and Escape takes it away (WCAG 1.4.13).
  $('.plot').onpointerleave = () => { tip.hidden = true; };
  document.onkeydown = e => { if (e.key === 'Escape') tip.hidden = true; };
  all.forEach((b, i) => {
    b.onpointerenter = b.onfocus = () => { tip.hidden = false; tip.innerHTML = `<b>${n(v[i])}</b> ${v[i] === 1 ? 'visitor' : 'visitors'}, ${nice(days[i], { weekday: 'short', day: 'numeric', month: 'short' })}`; const at = b.getBoundingClientRect(), p = $('.plot').getBoundingClientRect(); tip.style.left = `${Math.max(0, Math.min(p.width - tip.offsetWidth, at.left - p.left + at.width / 2 - tip.offsetWidth / 2))}px`; };
    b.onblur = () => { tip.hidden = true; };
    b.onkeydown = e => { const next = all[i + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0)]; if (next && next !== b) { next.tabIndex = 0; b.tabIndex = -1; next.focus(); } };
  });
}

const SAY = { 401: 'That key isn’t right.', 429: 'Too many tries at once. Wait a minute, and try again.' };
async function load(key) {
  const state = $('#state');
  state.textContent = 'Loading.';
  try {
    const r = await fetch('/signal/stats', { headers: { 'x-stats-key': key }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) { if (r.status === 401) sessionStorage.removeItem(KEY); state.textContent = SAY[r.status] ?? 'The numbers can’t be reached now. Try again later.'; return; }
    totals = await r.json();
  } catch { state.textContent = 'The numbers can’t be reached. Check the connection.'; return; }
  sessionStorage.setItem(KEY, key);
  brands = await fetch('brands/brands.json').then(r => r.json()).catch(() => []);
  for (const s of ['#nums', '#main']) $(s).hidden = false;
  $('#ask').hidden = true;
  draw();
}
// A key that is pasted from a terminal can carry a line end or a space.
$('#form').onsubmit = e => { e.preventDefault(); load($('#key').value.trim()); };
if (sessionStorage.getItem(KEY)) load(sessionStorage.getItem(KEY));
