// The scan with axe-core. Every rule is on, and a rule or an element that is left out has its reason here.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const source = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
export const OFF = {
  'color-contrast-enhanced': 'It asks for 7 to 1, which is level AAA. The rule color-contrast asks for the 4.5 to 1 of level AA, and it is on.',
  'identical-links-same-purpose': 'Level AAA. Two words have a link "Wiktionary" each, and the word stands before the link, as 2.4.4 at level A asks.',
};
/** Elements that a rule gets wrong: the rule, the element or the form of its address, and the reason. */
export const KNOWN = [
  ['p-as-heading', '#fp', 'The check number is big because people read it aloud. It is no heading.'],
  ['p-as-heading', '.nl', 'A line of the episode is big like a subtitle. It is no heading.'],
  ['hidden-content', '#main', 'The stats page hides its figures until the key is right. test/browser/accessibility.test.mjs scans them with a key.'],
  ['hidden-content', /^details\[data-p="[a-z]+"\] > summary > \.names/, 'An open part of the course hides the line with the names of its lists, because the lists stand below it. The scan sees the line in the closed parts.'],
  ['hidden-content', '#ask', 'The same page hides the question for the key after that. The scan of the other pages sees it.'],
];
/** The screens of a scan: a phone of 320 pixels and a laptop, each in light and in dark. */
export const SCREENS = [[320, 640, 'light'], [320, 640, 'dark'], [1280, 800, 'light'], [1280, 800, 'dark']];

export const ready = context => context.addInitScript(source);
/** What is wrong with the page as it stands, on each screen. An answer "axe cannot tell" is a fault too, so that a person looks. */
export async function scan(page, screens = SCREENS) {
  const faults = new Map(), judged = new Set();
  for (const [width, height, colorScheme] of screens) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    const { found, good } = await page.evaluate(async off => {
      const r = await axe.run(document, { rules: Object.fromEntries(axe.getRules().map(x => [x.ruleId, { enabled: !off.includes(x.ruleId) }])) }), each = (k, f) => r[k].flatMap(v => v.nodes.map(n => f(v, n, n.target.join(' '))));
      return { found: ['violations', 'incomplete'].flatMap(k => each(k, (v, n, at) => ({ rule: v.id, at, open: k === 'incomplete', why: [...n.any, ...n.all, ...n.none][0]?.message ?? v.help }))), good: each('passes', (v, n, at) => `${v.id} ${at}`) };
    }, Object.keys(OFF));
    for (const g of good) judged.add(`${colorScheme} ${g}`);
    for (const f of found) { if (KNOWN.some(([rule, at]) => rule === f.rule && (at.test ? at.test(f.at) : at === f.at))) continue; const key = `${f.rule}${f.open ? ' (axe cannot tell)' : ''}: ${f.at} ${f.why}`; faults.set(key, [...faults.get(key) ?? [], [f, width, colorScheme]]); }
  }
  // A table that scrolls on a phone hides its far cells from axe. The same cell on the laptop, in the same colours, answers for it.
  for (const [key, all] of faults) { const left = all.filter(([f, , scheme]) => !f.open || !judged.has(`${scheme} ${f.rule} ${f.at}`)); if (left.length) faults.set(key, left); else faults.delete(key); }
  return [...faults].map(([f, where]) => `${f} [${where.map(([, w, c]) => `${w} ${c}`).join(', ')}]`);
}
