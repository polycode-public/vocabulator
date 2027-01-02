// node source/studio/studio.mjs [port]     opens the studio on this laptop alone
// It reads the queue that pipeline/reports/read.mjs wrote, and a choice writes a record in content/corrections/. It calls no language model.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { CORRECTIONS, corrections, textOf } from '../pipeline/reports/questions.mjs';
import { openGroups, put, QUEUE, verdictOf } from '../pipeline/reports/queue.mjs';
import { typeOf } from '../publish/types.mjs';
import { plan, write } from './record.mjs';

const here = name => new URL(name, import.meta.url), APP = here('../app/');
const FILES = { '/': here('studio.html'), '/page.js': here('page.js'), '/theme.css': new URL('theme.css', APP), '/favicon.svg': new URL('favicon.svg', APP), ...Object.fromEntries(['AtkinsonHyperlegible-Regular', 'AtkinsonHyperlegible-Bold', 'Gabarito-Bold'].map(f => [`/fonts/${f}.woff2`, new URL(`fonts/${f}.woff2`, APP)])) };
const HEADERS = { 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const LONGEST = 5000;
const problem = (status, message) => Object.assign(Error(message), { status });
// A choice names the hash of what the page showed, so that what is written is what the maintainer saw.
const seenOf = p => createHash('sha256').update(JSON.stringify([p.name, p.record])).digest('hex');

export function studio({ queue = QUEUE, dir = CORRECTIONS, now = () => new Date() } = {}) {
  const laterFile = join(queue, 'later.json'), later = () => (existsSync(laterFile) ? JSON.parse(readFileSync(laterFile, 'utf8')) : []);
  const state = () => { const fixes = corrections(dir); return { fixes, groups: openGroups({ queue, fixes, now: now() }) }; };
  const pick = (groups, id) => groups.find(g => g.id === id) ?? (() => { throw problem(404, 'This group is not open any more. Load the page again.'); })();
  const preview = ({ group, kind, answer }) => { const { fixes, groups } = state(), p = plan(pick(groups, group), kind, answer, fixes); return { ...p, seen: p.record ? seenOf(p) : null }; };
  return {
    'GET /api/groups': () => {
      const { fixes, groups } = state(), put_off = new Set(later());
      return groups.map(({ reports, ...g }) => { const { patterns, how, near, ...text } = textOf(g.question, fixes); return { ...g, text, verdict: verdictOf(g.id, queue), later: put_off.has(g.id) }; }).sort((a, b) => a.later - b.later);
    },
    'POST /api/preview': preview,
    'POST /api/decide': body => {
      const p = preview(body);
      if (p.faults.length) throw problem(400, p.faults.join(' '));
      if (p.seen !== body.seen) throw problem(409, 'Something changed since the page showed this. Look at it again.');
      write(p, dir);
      return { name: p.name };
    },
    'POST /api/later': ({ group }) => { const { groups } = state(), open = new Set(groups.map(g => g.id)); pick(groups, group); put('later.json', [...new Set([...later(), group])].filter(id => open.has(id)), queue); return {}; },
  };
}

/** Starts the page on 127.0.0.1. No other machine can reach it, and no other page in the browser can use it. */
export async function start({ port = 8207, ...options } = {}) {
  const routes = studio(options);
  const server = createServer(async (q, r) => {
    const answer = (status, type, body) => r.writeHead(status, { ...HEADERS, 'content-type': type }).end(body), json = (status, value) => answer(status, 'application/json', JSON.stringify(value));
    try {
      const own = server.address().port, hosts = [`127.0.0.1:${own}`, `localhost:${own}`], { host, origin } = q.headers, site = q.headers['sec-fetch-site'];
      // A page of another name that leads to this address has its own host name here. A page of another site has its own origin.
      if (!hosts.includes(host) || (origin !== undefined && origin !== `http://${host}`) || (site && !['same-origin', 'none'].includes(site))) throw problem(403, 'Only the page of the studio can use this address.');
      const path = new URL(q.url, `http://${host}`).pathname, file = q.method === 'GET' && Object.hasOwn(FILES, path) && FILES[path];
      if (file) return answer(200, typeOf(file.pathname), readFileSync(file));
      const route = Object.hasOwn(routes, `${q.method} ${path}`) && routes[`${q.method} ${path}`];
      if (!route) throw problem(404, 'There is nothing here.');
      let text = '';
      if (q.method === 'POST') {
        if (origin === undefined || q.headers['content-type'] !== 'application/json') throw problem(403, 'Only the page of the studio can use this address.');
        for await (const part of q) { text += part; if (text.length > LONGEST) throw problem(413, 'This is too long.'); }
      }
      let body;
      try { body = text ? JSON.parse(text) : {}; } catch { throw problem(400, 'This is not JSON.'); }
      json(200, route(body ?? {}));
    } catch (error) {
      // The page shows the message. Nothing goes to the terminal, because a message can name what a learner typed.
      json(error.status ?? 500, { error: error.message });
    }
  });
  await new Promise((ok, no) => { server.once('error', no).listen(port, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise(ok => { server.close(ok); server.closeAllConnections(); }) };
}

if (import.meta.main) try { console.log(`The studio is at ${(await start({ port: Number(process.argv[2] ?? 8207) })).url}. Press Ctrl+C to stop it.`); } catch (error) { console.error(error.message); process.exitCode = 1; }
