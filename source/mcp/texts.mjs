// The numbers of the lists in the texts of this package come from the catalogue, so that no text is wrong when a level joins.
/** {course} is "28 lists at level A1", {short} is the count of the short lists, and {numbers} is "7 to 34", the lists whose choice of words comes from NT2Lex. */
export function facts(catalogue) {
  const course = catalogue.hasPart.filter(l => l.isPartOf), levels = new Map();
  for (const l of course) levels.set(l.educationalLevel, (levels.get(l.educationalLevel) ?? 0) + 1);
  const parts = [...levels].map(([level, n]) => `${n} ${n === 1 ? 'list' : 'lists'} at level ${level}`), numbers = course.map(l => l.position);
  return { course: [parts.slice(0, -1).join(', '), parts.at(-1)].filter(Boolean).join(' and '), short: String(catalogue.hasPart.length - course.length), numbers: `${Math.min(...numbers)} to ${Math.max(...numbers)}` };
}
/** Puts the facts in a text. A name in braces that is no fact stops the build. */
export function fill(text, catalogue) {
  for (const [name, value] of Object.entries(facts(catalogue))) text = text.split(`{{${name}}}`).join(value);
  const left = text.match(/\{\{\w+\}\}/);
  if (left) throw Error(`no fact is called ${left[0]}`);
  return text;
}
