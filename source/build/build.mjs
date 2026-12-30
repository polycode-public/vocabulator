// Publishes static packs in standard formats: OntoLex-Lemon JSON-LD for words, QTI 3.0 XML for exercises,
// schema.org JSON-LD for the catalogue. File names carry a content hash, so a published file never changes.
// Usage: node build/build.mjs [--out <folder>] [--data <folder>]. A data folder adds lists/*.json and languages/*.json, and its lists.json takes
// the place of the one here. A language or a list needs data files alone.
import { writeFileSync, readFileSync, readdirSync, existsSync, rmSync, mkdirSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { pathToFileURL } from 'node:url'; import { parseArgs } from 'node:util'; import { resolve } from 'node:path';
import { lists as written } from './source.mjs'; import { posts, vtt } from './posts.mjs'; import { expand, canonical } from '../app/core.js'; import { checkRegister, published, readRegister } from './lists.mjs';
const { values: arg } = parseArgs({ options: { out: { type: 'string' }, data: { type: 'string' } } }), folder = p => pathToFileURL(resolve(p) + '/'), app = new URL('../app/', import.meta.url), out = arg.out ? folder(arg.out) : app, data = arg.data && folder(arg.data);
const jsonIn = dir => existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))) : [];
const languages = [new URL('languages/', app), ...(data ? [new URL('languages/', data)] : [])].flatMap(jsonIn), lists = [...written, ...jsonIn(new URL('lists/', import.meta.url)), ...(data ? jsonIn(new URL('lists/', data)) : [])];
const own = data && new URL('lists.json', data), register = checkRegister(readRegister(own && existsSync(own) ? own : undefined), own ? readRegister() : []);
const LV = JSON.parse(readFileSync(new URL('levels.json', import.meta.url), 'utf8')), CEFR = ['A1', 'A2', 'B1', 'B2', 'C1'];
const TAG = Object.fromEntries(languages.map(l => [l.tag.split('-')[0], l.tag])), ARTICLES = Object.fromEntries(languages.map(l => [l.tag.split('-')[0], l.articles || {}])), NS = 'https://vocabulator.polycode.co.uk/';
if (Object.keys(TAG).length !== languages.length) throw Error('two language files share a language');
const L = Object.keys(TAG), writtenIn = l => L.filter(g => l.title[g] && l.words.every(w => w.t[g]) && l.sents.every(s => s.t[g]) && (!l.read || (l.read.t[g] && l.read.q[g] && l.read.o[g]))); // the languages that have the whole list
const x = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
rmSync(new URL('packs', out), { recursive: true, force: true }); mkdirSync(new URL('packs', out), { recursive: true });
if (out.href !== app.href) { mkdirSync(new URL('languages', out), { recursive: true }); for (const l of languages) writeFileSync(new URL(`languages/${l.tag}.json`, out), JSON.stringify(l)); }
const BYSA = 'https://creativecommons.org/licenses/by-sa/4.0/', NCSA = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';
const media = []; const put = (key, ext, type, text, extra) => { const h = createHash('sha256').update(text).digest('hex'), file = `packs/${key}.${h.slice(0, 10)}.${ext}`;
  writeFileSync(new URL(file, out), text); const m = { '@type': 'MediaObject', name: key, contentUrl: file, encodingFormat: type, contentSize: Buffer.byteLength(text), sha256: h, ...extra }; media.push(m); return m; };

/* words */
const CTX = { ontolex: 'http://www.w3.org/ns/lemon/ontolex#', lime: 'http://www.w3.org/ns/lemon/lime#', frac: 'http://www.w3.org/ns/lemon/frac#', lexinfo: 'http://www.lexinfo.net/ontology/3.0/lexinfo#',
  skos: 'http://www.w3.org/2004/02/skos/core#', dct: 'http://purl.org/dc/terms/', rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#', rdfs: 'http://www.w3.org/2000/01/rdf-schema#', cw: NS + 'ns#' };
const articleOf = (label, g) => { for (const [a, gender] of Object.entries(ARTICLES[g])) { const start = /\p{L}$/u.test(a) ? a + ' ' : a; if (label.startsWith(start)) return [start, gender]; } return ['', null]; };
const lexicon = (l, g) => JSON.stringify({ '@context': CTX, '@id': `${NS}lexicon/${TAG[g]}/${l.id}`, '@type': 'lime:Lexicon', 'lime:language': TAG[g], 'dct:subject': [{ '@id': 'cw:topic/' + l.topic }, { '@id': 'cw:channel/' + l.channel }], 'dct:license': { '@id': BYSA },
  'lime:entry': l.words.map(w => { const label = w.t[g], [art, gender] = w.pos === 'noun' || w.pos === 'verb' ? articleOf(label, g) : ['', null], gen = w.pos === 'noun' && gender;
    return { '@id': `cw:entry/${g}/${w.id}`, '@type': 'ontolex:LexicalEntry', 'rdfs:label': { '@value': label, '@language': TAG[g] }, 'lexinfo:partOfSpeech': { '@id': 'lexinfo:' + w.pos }, ...(gen ? { 'lexinfo:gender': { '@id': 'lexinfo:' + gen } } : {}),
      'ontolex:canonicalForm': { '@type': 'ontolex:Form', 'ontolex:writtenRep': { '@value': label.slice(art.length), '@language': TAG[g] } }, 'ontolex:evokes': { '@id': 'cw:concept/' + w.id, '@type': 'ontolex:LexicalConcept' } }; }) }, null, 1);

/* levels, in a file of their own because the source licence is CC BY-NC-SA: remove the file and the app still runs */
const listLevel = (l, g) => { const w = l.words.map(w => LV[g].words[w.id]?.level).filter(Boolean); return !w.length ? undefined : CEFR.find((_, i) => w.filter(x => CEFR.indexOf(x) <= i).length >= w.length * 2 / 3); };
const levels = g => JSON.stringify({ '@context': { ...CTX }, '@id': `${NS}levels/${TAG[g]}`, '@type': 'dct:Dataset', 'dct:license': { '@id': NCSA }, 'dct:source': { '@id': LV[g].url, 'rdfs:label': LV[g].name }, 'dct:description': 'Adapted: word classes added together; a word takes the lowest level with at least 5 uses per million.',
  'cw:list': Object.fromEntries(lists.map(l => [l.id, listLevel(l, g)])), '@graph': Object.entries(LV[g].words).map(([id, w]) => ({ '@id': `cw:entry/${g}/${id}`, 'cw:level': w.level, 'frac:frequency': w.perMillion?.map((v, i) => ({ '@type': 'frac:ObservableFrequency', 'rdf:value': v, 'frac:unit': { '@id': 'cw:perMillionWords' }, 'frac:observedIn': { '@id': `${LV[g].url}#${CEFR[i]}` } })) ?? [] })) });

/* exercises */
const writer = (files, h) => (id, title, decl, body, tip, tpl) => { files[id + '.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${id}" title="${x(title)}" adaptive="false" time-dependent="false" xml:lang="${TAG[h]}">
${decl}
<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"><qti-default-value><qti-value>0</qti-value></qti-default-value></qti-outcome-declaration>
<qti-outcome-declaration identifier="TIP" cardinality="single" base-type="identifier"/>
<qti-item-body>${body}</qti-item-body>
<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/${tpl}"/>${tip ? `
<qti-modal-feedback outcome-identifier="TIP" show-hide="show" identifier="TIP"><qti-content-body><p>${x(tip)}</p></qti-content-body></qti-modal-feedback>` : ''}
</qti-assessment-item>`; };
const CHOICE = `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"><qti-correct-response><qti-value>A</qti-value></qti-correct-response></qti-response-declaration>`;
const TEXT = all => `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
<qti-correct-response><qti-value>${x(all[0])}</qti-value></qti-correct-response>
<qti-mapping default-value="0">${all.map(v => `<qti-map-entry map-key="${x(v)}" mapped-value="1" case-sensitive="false"/>`).join('')}</qti-mapping>
</qti-response-declaration>`;
const pick = (q, opts) => `<qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1"><qti-prompt>${x(q)}</qti-prompt>${opts.map((o, i) => `<qti-simple-choice identifier="${'ABC'[i]}">${x(o)}</qti-simple-choice>`).join('')}</qti-choice-interaction>`;
const uniq = ps => { const seen = new Set(); return ps.flatMap(expand).filter(v => !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase())); };
const q = (h, t, l) => { const files = {}, base = `${TAG[h]}-${TAG[t]}`, item = writer(files, h);
  for (const s of l.sents) for (const [mode, from, to] of [['write', h, t], ['read', t, h]]) { const all = uniq(s.t[to]);
    item(`${l.id}-${s.id}-${mode}`, canonical(s.t[from]), TEXT(all), `<p xml:lang="${TAG[from]}">${x(canonical(s.t[from]))}</p><p><qti-text-entry-interaction response-identifier="RESPONSE" expected-length="${Math.ceil(all[0].length * 1.5)}"/></p>`, s.tip?.[t]?.[h], 'map_response'); }
  if (l.read) item(`${l.id}-passage`, l.title[h], CHOICE, `<div xml:lang="${TAG[t]}">${l.read.t[t].split('\n').map(p => `<p>${x(p)}</p>`).join('')}</div>${pick(l.read.q[h], l.read.o[h])}`, null, 'match_correct');
  return JSON.stringify({ id: `${base}/${l.id}`, rev: 1, license: BYSA, format: 'QTI 3.0, one qti-assessment-item per file', files }); };

/* quirk posts: schema.org article and video, WebVTT captions, QTI questions */
const postPack = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Blog', '@id': NS + 'quirks/en-GB-nl-NL', inLanguage: 'en-GB', license: BYSA, blogPost: posts.map(p => { const files = {}, item = writer(files, 'en');
  p.cues.forEach((c, i) => c.options ? item(`q-${p.id}-${i + 1}-watch`, c.q, CHOICE, pick(c.q, c.options), null, 'match_correct') : item(`q-${p.id}-${i + 1}-type`, c.q, TEXT(uniq(c.accept)), `<p>${x(c.q)}</p><p><qti-text-entry-interaction response-identifier="RESPONSE" expected-length="40"/></p>`, null, 'map_response'));
  return { '@type': 'BlogPosting', '@id': `${NS}#q.${p.id}`, identifier: p.id, headline: p.title, abstract: p.hook, articleBody: p.body, workExample: p.examples, about: p.cite, isPartOf: p.list,
    video: { '@type': 'VideoObject', name: p.title, duration: `PT${p.seconds}S`, embedUrl: p.youtube, captions: vtt(p), clock: p.lines.filter(l => l[3]).map(l => [l[0], l[3]]), hasPart: p.cues.map((c, i) => ({ '@type': 'Clip', startOffset: c.at, item: `q-${p.id}-${i + 1}-${c.options ? 'watch' : 'type'}` })) }, files }; }) });
const extra = [put('posts-en-GB-nl-NL', 'jsonld', 'application/ld+json', postPack, { license: BYSA }), put('definitions-nl-NL', 'json', 'application/json', readFileSync(new URL('defs/nl.json', import.meta.url), 'utf8'), { inLanguage: 'nl-NL', license: BYSA })];
const lv = L.filter(g => LV[g]).map(g => put(`levels-${TAG[g]}`, 'jsonld', 'application/ld+json', levels(g), { inLanguage: TAG[g], license: NCSA }));
const parts = lists.map(l => { const { n, steps } = published(l, register), here = writtenIn(l), lex = Object.fromEntries(here.map(g => [g, put(`lexicon-${TAG[g]}-${l.id}`, 'jsonld', 'application/ld+json', lexicon(l, g), { inLanguage: TAG[g], license: BYSA })])), pairs = [];
  for (const h of here) for (const t of here) if (h !== t) pairs.push(put(`items-${TAG[h]}-${TAG[t]}-${l.id}`, 'json', 'application/json', q(h, t, l), { inLanguage: TAG[h], about: { '@type': 'Language', alternateName: TAG[t] }, license: BYSA }));
  return { '@type': 'LearningResource', '@id': NS + 'list/' + l.id, identifier: l.id, position: n, steps, name: here.map(g => ({ '@value': l.title[g], '@language': TAG[g] })), keywords: [l.topic, l.channel], learningResourceType: 'vocabulary list with exercises',
    numberOfWords: l.words.length, numberOfItems: l.sents.length * 2 + (l.read ? 1 : 0), encoding: [...Object.values(lex), ...pairs] }; });
writeFileSync(new URL('catalogue.json', out), JSON.stringify({ '@context': ['https://schema.org', { numberOfWords: NS + 'ns#numberOfWords', steps: { '@id': NS + 'ns#steps', '@container': '@list' } }], '@type': 'LearningResource', '@id': NS + 'catalogue', name: 'Polycode Vocabulator sample catalogue', version: '2', license: BYSA, inLanguage: Object.values(TAG), encoding: [...lv, ...extra], hasPart: parts }));
// A review copy whose page has <meta name="packs" content="grouped"> fetches packs in 16 groups. The site serves each file on its own.
const groups = {}; for (const m of media) (groups[m.name.startsWith('levels') ? 'levels' : /^(posts|definitions)/.test(m.name) ? 'extras' : m.name.replace(/-[a-z]+$/, '')] ??= {})[m.contentUrl] = readFileSync(new URL(m.contentUrl, out), 'utf8');
rmSync(new URL('preview', out), { recursive: true, force: true }); mkdirSync(new URL('preview', out)); for (const [g, f] of Object.entries(groups)) writeFileSync(new URL(`preview/${g}.json`, out), JSON.stringify(f));
console.log(Object.keys(groups).length, 'preview groups;', media.length, 'packs', media.reduce((a, p) => a + p.contentSize, 0), 'bytes');
