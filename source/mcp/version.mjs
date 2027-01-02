// Stops a release that cannot be made, before anything is written. Usage: node source/mcp/version.mjs <version>
import { readFileSync } from 'node:fs';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
/** Why this version cannot be released, or nothing. */
export async function refusal(version, { manifest = json('manifest.json'), own = json('package.json'), get = fetch } = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) return 'The version is three numbers with points, such as 0.1.0';
  for (const [file, { version: has }] of Object.entries({ 'package.json': own, 'manifest.json': manifest })) if (has !== version) return `source/mcp/${file} has the version ${has}. Change it on main first`;
  const { status } = await get(`https://registry.npmjs.org/${own.name}/${version}`);
  if (status === 200) return `npm has the version ${version} already, and a version can be used one time`;
  return status === 404 ? undefined : `npm answered ${status}, so nobody knows whether it has this version`;
}
if (import.meta.main) { const why = await refusal(process.argv[2]); if (why) { console.error(`::error::${why}`); process.exit(1); } console.log(`The version ${process.argv[2]} can be released`); }
