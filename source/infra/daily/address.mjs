// node source/infra/daily/address.mjs     checks the records and the certificate of the address, as a browser meets them
import { Resolver } from 'node:dns/promises';
import { request } from 'node:http';
import { connect } from 'node:tls';
import { ADDRESS } from '../lib/settings.mjs';
import { report } from './report.mjs';

/** AWS renews the certificate long before this, so fewer days mean that the renewal failed. */
const FEWEST_DAYS = 21;

export async function wrongAddress({ records, certificate, redirect }, now = new Date()) {
  const wrong = [];
  for (const type of ['A', 'AAAA']) if (!(await records(type)).length) wrong.push(`${ADDRESS} has no ${type} record`);
  try {
    const { valid_to: end } = await certificate(), days = Math.floor((Date.parse(end) - now) / 864e5);
    // The number of days is not in the line: it changes each day, and a new line would be a new comment on the issue.
    if (!(days >= FEWEST_DAYS)) wrong.push(`The certificate of ${ADDRESS} ends in less than ${FEWEST_DAYS} days`);
  } catch (error) { wrong.push(`A browser refuses the certificate of ${ADDRESS}: ${error.code ?? error.message}`); }
  const to = await redirect();
  if (to !== `https://${ADDRESS}/`) wrong.push(`http://${ADDRESS}/ does not lead to https: ${to ?? 'no address'}`);
  return wrong;
}

const resolver = new Resolver();
// Public resolvers, because the runner's own one can hold an old answer.
resolver.setServers(['1.1.1.1', '8.8.8.8']);
export const live = {
  records: type => resolver.resolve(ADDRESS, type).catch(error => { if (['ENODATA', 'ENOTFOUND'].includes(error.code)) return []; throw error; }),
  certificate: (at = { host: ADDRESS, port: 443 }) => new Promise((ok, no) => {
    // Node refuses what a browser refuses: another name, a date that has passed, a signer that nobody knows.
    const socket = connect({ ...at, servername: ADDRESS, minVersion: 'TLSv1.2', timeout: 15_000 }, () => { ok(socket.getPeerCertificate()); socket.end(); });
    socket.on('error', no).on('timeout', () => socket.destroy(Error('no answer in 15 seconds')));
  }),
  redirect: () => new Promise((ok, no) => { request({ host: ADDRESS, timeout: 15_000 }, r => { r.resume(); ok(r.headers.location); }).on('error', no).on('timeout', function () { this.destroy(Error('no answer in 15 seconds')); }).end(); }),
};
if (import.meta.main) await report(() => wrongAddress(live), `The records and the certificate of ${ADDRESS} are right`);
