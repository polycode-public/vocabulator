// Exercises as QTI 3.0 items, one XML text for each question. pipeline/qti.mjs proves the shapes against the official schema.
import { expand } from '../app/core.js'; import { answersOf, written } from './shapes.mjs';
export const x = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const writer = (files, tag) => (id, title, decl, body, tip, tpl) => { files[id + '.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${id}" title="${x(title)}" adaptive="false" time-dependent="false" xml:lang="${tag}">
${decl}
<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"><qti-default-value><qti-value>0</qti-value></qti-default-value></qti-outcome-declaration>
<qti-outcome-declaration identifier="TIP" cardinality="single" base-type="identifier"/>
<qti-item-body>${body}</qti-item-body>
<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/${tpl}"/>${tip ? `
<qti-modal-feedback outcome-identifier="TIP" show-hide="show" identifier="TIP"><qti-content-body><p>${x(tip)}</p></qti-content-body></qti-modal-feedback>` : ''}
</qti-assessment-item>`; };
export const CHOICE = `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"><qti-correct-response><qti-value>A</qti-value></qti-correct-response></qti-response-declaration>`;
export const TEXT = all => `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
<qti-correct-response><qti-value>${x(all[0])}</qti-value></qti-correct-response>
<qti-mapping default-value="0">${all.map(v => `<qti-map-entry map-key="${x(v)}" mapped-value="1" case-sensitive="false"/>`).join('')}</qti-mapping>
</qti-response-declaration>`;
export const pick = (q, opts) => `<qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1"><qti-prompt>${x(q)}</qti-prompt>${opts.map((o, i) => `<qti-simple-choice identifier="${'ABC'[i]}">${x(o)}</qti-simple-choice>`).join('')}</qti-choice-interaction>`;
export const uniq = (ps, forms = expand) => { const seen = new Set(); return ps.flatMap(p => forms(p)).filter(v => !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase())); };
// The questions of a list for one course. TAG gives the language tag of a code. The six lists that name no courses were published with the plain
// forms of their patterns, and a published file never changes.
export function itemsOf(l, h, t, TAG) { const forms = l.courses ? written : expand, files = {}, item = writer(files, TAG[h]);
  for (const s of l.sents) for (const [mode, from, to] of [['write', h, t], ['read', t, h]]) { const all = uniq(answersOf(s, h, t, to), forms), ask = forms(answersOf(s, h, t, from)[0])[0];
    item(`${l.id}-${s.id}-${mode}`, ask, TEXT(all), `<p xml:lang="${TAG[from]}">${x(ask)}</p><p><qti-text-entry-interaction response-identifier="RESPONSE" expected-length="${Math.ceil(all[0].length * 1.5)}"/></p>`, s.tip?.[t]?.[h], 'map_response'); }
  if (l.read) item(`${l.id}-passage`, l.title[h], CHOICE, `<div xml:lang="${TAG[t]}">${l.read.t[t].split('\n').map(p => `<p>${x(p)}</p>`).join('')}</div>${pick(l.read.q[h], l.read.o[h])}`, null, 'match_correct');
  return files; }
