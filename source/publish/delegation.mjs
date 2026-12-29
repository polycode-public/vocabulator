// Stops a deploy when polycode.co.uk does not point to the zone, because the certificate would then wait for a DNS answer that never comes.
import { Resolver } from 'node:dns/promises';
import { outputs, run } from './open.mjs';

const NAME = 'vocabulator.polycode.co.uk', PARENT = 'polycode.co.uk';
const tidy = names => names.map(n => n.trim().toLowerCase().replace(/\.$/, '')).filter(Boolean).sort();

export function missing(wanted, found) {
  const want = tidy(wanted), have = tidy(found);
  if (!want.length) throw new Error('the output NameServers of vocabulator-zone is empty');
  if (want.join() === have.join()) return null;
  return [`The public name servers of ${NAME} are ${have.join(', ') || 'not set'}. They must be the name servers of its zone.`,
    `Add this NS record in the zone ${PARENT}, in place of any other NS record of that name. Then run the deploy again.`, '',
    ...want.map(n => `${NAME}. 300 IN NS ${n}.`)].join('\n');
}

async function publicNameServers() {
  const resolver = new Resolver();
  // Public resolvers, because the runner's own one can hold an old answer.
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  try { return await resolver.resolveNs(NAME); } catch (e) { if (['ENODATA', 'ENOTFOUND', 'ESERVFAIL'].includes(e.code)) return []; throw e; }
}

if (import.meta.main) run(async () => {
  const { NameServers } = await outputs('vocabulator-zone'), problem = missing((NameServers ?? '').split(','), await publicNameServers());
  if (problem) throw new Error(problem);
  return `The public name servers of ${NAME} are those of its zone`;
});
