// Gives the texts of the app to a translator as XLIFF 2.1, and takes them back.
//   node source/text/xliff.mjs export <language tag> <file>    for example: export nl-NL dutch.xlf
//   node source/text/xliff.mjs import <file>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { XmlDocument, XsdValidator } from 'libxml2-wasm';
import { xmlRegisterFsInputProviders } from 'libxml2-wasm/lib/nodejs.mjs';
import { argsOf, ENGLISH, has, isPlain, problems, read, save } from './files.mjs';

const NS = 'urn:oasis:names:tc:xliff:document:2.0', x = { x: NS };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const codeOf = tag => tag.split('-')[0];
const PLURAL = 'The words in braces choose a form by the number. Keep the names before the commas, and translate the text inside the inner braces. Add or take away forms as your language needs. # is the number.';

/** What the schema of XLIFF 2.1 says against a file. Nothing is a good file. */
export function schemaFaults(text) {
  xmlRegisterFsInputProviders();
  const path = fileURLToPath(new URL('schema/xliff_core_2.0.xsd', import.meta.url));
  let schema, rules, doc;
  try {
    schema = XmlDocument.fromString(readFileSync(path, 'utf8'), { url: path });
    rules = XsdValidator.fromDoc(schema);
    doc = XmlDocument.fromString(text);
    rules.validate(doc);
    return [];
  } catch (e) { return (e.details ?? [{ message: e.message }]).map(d => `${d.line ? `line ${d.line}: ` : ''}${d.message.trim()}`); } finally { doc?.dispose(); rules?.dispose(); schema?.dispose(); }
}

/** A text as the content of <source> or <target>. A placeholder becomes an element that a translator can move and cannot break. */
function content(text, english) {
  if (!isPlain(text) || !isPlain(english)) return esc(text);
  const ids = [...argsOf(english)];
  return esc(text).replace(/\{(\w+)\}/g, (all, name) => `<ph id="${ids.indexOf(name) + 1}" equiv="${name}" disp="${all}"/>`);
}

export function toXliff(english, other, tag) {
  const units = Object.entries(english.text).filter(([, text]) => text).map(([key, text]) => {
    const target = other?.text[key];
    return `  <unit id="${key}">${isPlain(text) ? '' : `\n   <notes><note>${esc(PLURAL)}</note></notes>`}
   <segment state="${target ? 'translated' : 'initial'}">
    <source>${content(text, text)}</source>${target ? `\n    <target>${content(target, text)}</target>` : ''}
   </segment>
  </unit>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<xliff xmlns="${NS}" version="2.1" srcLang="${english.tag}" trgLang="${tag}">
 <file id="app" xml:space="preserve">
${units.join('\n')}
 </file>
</xliff>
`;
}

/** Reads a file of a translator. It gives { tag, text } or { faults }, and never half of the texts. */
export function fromXliff(file, english) {
  const wrong = schemaFaults(file);
  if (wrong.length) return { faults: wrong.map(f => `the file is not XLIFF 2.1: ${f}`) };
  const doc = XmlDocument.fromString(file), faults = [], text = {};
  try {
    const attr = (n, name) => n.attr(name)?.value, tag = attr(doc.root, 'trgLang'), keys = Object.keys(english.text);
    if (attr(doc.root, 'srcLang') !== english.tag) faults.push(`the file translates from ${attr(doc.root, 'srcLang')}, and the app's own text is ${english.tag}`);
    if (!tag) return { faults: [...faults, 'the file does not say its language (trgLang)'] };
    const flat = (node, key) => { let s = ''; for (let n = node.firstChild; n; n = n.next) { const name = n.name;
      if (name === undefined || name === 'text') s += n.content; else if (name === 'ph') s += `{${attr(n, 'equiv') ?? [...argsOf(english.text[key])][attr(n, 'id') - 1]}}`; else if (name === 'cp') s += String.fromCodePoint(parseInt(attr(n, 'hex'), 16)); else if (name === 'mrk') s += flat(n, key); else if (!['comment', 'sm', 'em'].includes(name)) faults.push(`${key}: the element <${name}> has no place in a text of the app`); } return s; };
    for (const unit of doc.find('//x:unit', x)) {
      const key = attr(unit, 'id');
      if (!english.text[key]) { faults.push(`${key}: the app has no text with this key`); continue; }
      if (key in text) { faults.push(`${key}: the key is there two times`); continue; }
      const all = what => unit.find(`x:segment/x:${what} | x:ignorable/x:${what}`, x).map(n => flat(n, key)).join('');
      if (all('source') !== english.text[key]) faults.push(`${key}: the English has changed since this file was made`);
      const open = unit.find('x:segment[not(x:target)]', x).length;
      text[key] = open ? '' : all('target');
      for (const p of problems(english.text[key], text[key], tag)) faults.push(`${key}: ${p}`);
    }
    for (const key of keys) if (english.text[key] && !(key in text)) faults.push(`${key}: the text is missing`);
    return faults.length ? { faults } : { tag, text: Object.fromEntries(keys.map(k => [k, text[k] ?? ''])) };
  } finally { doc.dispose(); }
}

const direction = tag => new Intl.Locale(tag).getTextInfo().direction;
if (import.meta.main) {
  const [what, ...rest] = process.argv.slice(2), english = read(ENGLISH), stop = m => { console.error(m); process.exit(1); };
  if (what === 'export' && rest.length === 2) {
    const [tag, file] = rest;
    if (!/^[a-z]{2,3}-[A-Z]{2}$/.test(tag)) stop(`${tag} is not a tag such as nl-NL`);
    writeFileSync(file, toXliff(english, has(codeOf(tag)) ? read(codeOf(tag)) : null, tag));
    console.log(`${file} has ${Object.values(english.text).filter(Boolean).length} texts for ${tag}`);
  } else if (what === 'import' && rest.length === 1) {
    const { tag, text, faults } = fromXliff(readFileSync(rest[0], 'utf8'), english);
    if (faults) stop(`Nothing was changed.\n${faults.join('\n')}`);
    if (tag === english.tag) stop('The English is the source, so it is changed in its own file.');
    save(codeOf(tag), { tag, dir: direction(tag), text });
    console.log(`source/app/text/${codeOf(tag)}.json has ${Object.values(text).filter(Boolean).length} texts. A new language also needs its code in UI of source/app/strings.js.`);
  } else stop('Usage: node source/text/xliff.mjs export <language tag> <file>\n       node source/text/xliff.mjs import <file>');
}
