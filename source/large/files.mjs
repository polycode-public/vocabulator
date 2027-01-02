// The files that are too large for git. manifest.json names each one, and the deploy takes it from its address.
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { typeOf } from '../publish/types.mjs';

export const LICENCES = ['Apache-2.0', 'MIT', 'CC-BY-SA-4.0', 'CC-BY-NC-SA-4.0', 'CC0-1.0'];
// An address that can change its bytes would stop a later deploy, so each one names a version: a commit, a package version, a tag or a release.
const PINNED = [
  /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\//,
  /^https:\/\/cdn\.jsdelivr\.net\/npm\/(@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+\//,
  /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/(v\d+\.\d+\.\d+|[0-9a-f]{40})\//,
  /^https:\/\/github\.com\/polycode-public\/vocabulator\/releases\/download\/[\w.-]+\//,
];
const FIELDS = ['name', 'type', 'size', 'sha256', 'licence', 'from'];

/** The name on the site. It carries the hash of the file as its author made it, also when the site holds it packed with gzip. */
export function siteName({ name, sha256, gzip }) {
  const ext = extname(name);
  return `large/${name.slice(0, name.length - ext.length)}.${sha256.slice(0, 10)}${ext}${gzip ? '.gz' : ''}`;
}

export function faultsIn(entries) {
  const faults = [], seen = new Set();
  for (const e of entries) {
    const fault = text => faults.push(`${e.name ?? 'an entry with no name'}: ${text}`), missing = FIELDS.filter(f => !e[f]), extra = Object.keys(e).filter(k => ![...FIELDS, 'gzip'].includes(k));
    if (missing.length) { fault(`it has no ${missing.join(', ')}`); continue; }
    if (extra.length) fault(`${extra.join(', ')} is not a field of the manifest`);
    if (!/^[\w-]+(\.[\w-]+)*(\/[\w-]+(\.[\w-]+)*)*$/.test(e.name)) fault('the name can have letters, digits, points, hyphens and folders');
    else try { if (typeOf(e.name) !== e.type) fault(`its type is ${typeOf(e.name)}`); } catch (error) { fault(error.message); }
    if (!Number.isSafeInteger(e.size) || e.size < 1) fault('the size is a whole number of bytes');
    if (!/^[0-9a-f]{64}$/.test(e.sha256)) fault('the SHA-256 is 64 hexadecimal digits');
    if (!LICENCES.includes(e.licence)) fault(`${e.licence} is not a licence that a file here can have`);
    if (!PINNED.some(p => p.test(e.from))) fault(`${e.from} is not an address with a version in it`);
    if ('gzip' in e && !(Number.isSafeInteger(e.gzip) && e.gzip > 0 && e.gzip < e.size)) fault('gzip is the size after packing, and it is smaller than the size');
    if (seen.has(e.name)) fault('two entries have this name');
    seen.add(e.name);
  }
  return faults;
}

export async function readManifest(file = new URL('manifest.json', import.meta.url)) {
  const entries = JSON.parse(await readFile(file, 'utf8')), faults = faultsIn(entries);
  if (faults.length) throw new Error(`source/large/manifest.json: ${faults.join('. ')}`);
  return entries;
}
