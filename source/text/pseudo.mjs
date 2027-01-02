// A pretended language for the tests: the English, 40% longer and right to left. It shows a text that is cut, a layout that knows one direction only,
// and a text that is not in the files. The app never offers it, and no file of it is kept.
import { parse } from '../app/strings.js';

const LONGER = 0.4;
/** Each word grows by 40%, and not the sentence by a few words more, because a long word is what breaks a narrow screen. */
const grow = word => { const extra = Math.ceil(word.length * LONGER); return [...word].map((c, i) => c.repeat(1 + Math.floor((i + 1) * extra / word.length) - Math.floor(i * extra / word.length))).join(''); };
// U+202E turns the letters of a word round until U+202C, so that it reads from the right, as Hebrew and Arabic do.
const turn = s => s.replace(/[\p{L}\p{M}’-]+/gu, w => `\u202E${grow(w)}\u202C`);
const write = parts => parts.map(p => (typeof p === 'string' ? turn(p) : p.hash ? '#' : !p.type ? `{${p.arg}}` : `{${p.arg}, ${p.type}, ${Object.entries(p.forms).map(([k, f]) => `${k} {${write(f)}}`).join(' ')}}`)).join('');

export const pseudo = english => ({ tag: english.tag, dir: 'rtl', text: Object.fromEntries(Object.entries(english.text).map(([k, s]) => [k, write(parse(s))])) });
