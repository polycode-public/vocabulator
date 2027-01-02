// Where the lessons come from: the files in this package, or the live site when the person turned that on.
// The site is asked for files alone. No answer, no progress and no id goes to it.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export const SITE = 'https://vocabulator.polycode.co.uk/';
const here = new URL('./data/', import.meta.url), FORM = '2', PACK = /^packs\/[\w.-]+$/, REST = 60_000;
const local = f => readFile(new URL(f, here));
const right = (bytes, sha256) => createHash('sha256').update(bytes).digest('hex') === sha256;
const entries = cat => [cat, ...cat.hasPart].flatMap(p => p.encoding);

/** `wait` is how long the site may take for one file, in milliseconds. */
export async function openStore({ online = false, site = SITE, wait = 8000 } = {}) {
  const bundled = JSON.parse(await local('catalogue.json')), byUrl = new Map(entries(bundled).map(e => [e.contentUrl, e])), byName = new Map(entries(bundled).map(e => [e.name, e]));
  const read = new Map();
  let note = '', silent = 0;
  const get = async f => {
    if (Date.now() < silent) throw Error('the site did not answer a moment ago');
    try {
      const r = await fetch(new URL(f, site), { redirect: 'error', signal: AbortSignal.timeout(wait) });
      if (!r.ok) throw Error(`the site answered ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { silent = Date.now() + REST; throw e; } // one slow answer is enough, so the next lesson does not wait again
  };
  let cat = bundled;
  if (online) try {
    const now = JSON.parse(await get('catalogue.json'));
    // The sound of a list stands beside its lessons, in another folder. An assistant has no use for it.
    for (const p of [now, ...now.hasPart]) p.encoding = p.encoding.filter(e => PACK.test(e.contentUrl));
    if (now.version !== FORM || !now.hasPart.length || !entries(now).every(e => e.name && /^[0-9a-f]{64}$/.test(e.sha256))) throw Error('the catalogue has a form that this version does not know');
    cat = now;
  } catch { note = 'The live site did not give its lessons, so these are the lessons that came with this program. They can be older.'; }

  // The marking of this version goes with its own language files. A language that only the site has comes from there, or it is left out.
  const languages = new Map();
  for (const tag of cat.inLanguage) try { languages.set(tag, JSON.parse(await (bundled.inLanguage.includes(tag) ? local : get)(`languages/${tag}.json`))); } catch (e) { if (bundled.inLanguage.includes(tag)) throw e; }

  async function fromBundle(e) {
    const bytes = await local(e.contentUrl);
    if (!right(bytes, e.sha256)) throw Error(`${e.name} is damaged. Install this program again.`);
    return bytes;
  }
  async function load(e) {
    if (byUrl.has(e.contentUrl)) return fromBundle(byUrl.get(e.contentUrl)); // the name holds the hash, so this is the same file
    let why;
    try { const bytes = await get(e.contentUrl); if (right(bytes, e.sha256)) return bytes; why = 'The live site gave a damaged file'; } catch { why = 'The live site did not answer'; }
    if (!byName.has(e.name)) throw Error(`${why}, and this lesson did not come with this program. Try again later, or pick another lesson.`);
    note = `${why}, so some of this comes from the files that came with this program. It can be older.`;
    return fromBundle(byName.get(e.name));
  }
  return {
    catalogue: cat,
    /** The language files by their tag. */
    languages,
    /** The content of a file of the catalogue. It is read one time. */
    async pack(e) { if (!e) return null; if (!read.has(e.contentUrl)) read.set(e.contentUrl, JSON.parse(await load(e))); return read.get(e.contentUrl); },
    /** What the learner should know about where the lessons come from, or nothing. */
    note: () => note,
  };
}
