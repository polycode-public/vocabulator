// The lists of this repository, read and checked. Loading this file throws when one of them has a fault. shapes.mjs has the functions.
import { readFileSync } from 'node:fs'; import { readLists } from './shapes.mjs'; export * from './shapes.mjs';
// The lists of this repository, in the order of their numbers.
const order = new Map(JSON.parse(readFileSync(new URL('lists.json', import.meta.url), 'utf8')).map(e => [e.id, e.n]));
export const lists = readLists().sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9));
