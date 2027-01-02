// A server for the tests, in place of CloudFront and of the address that a file comes from. It answers parts of a file, and it can cut an answer.
import { createServer } from 'node:http';
import { typeOf } from '../publish/types.mjs';

/**
 * `files` is an object of names and bytes, or a function from a name to its bytes.
 *   cuts     how many bytes each answer may have before the connection breaks, in order. After the last one nothing breaks
 *   ranges   false for a server that always sends the whole file
 */
export async function serve(files, { cuts = [], ranges = true, headers = {} } = {}) {
  const asked = [], breaks = [...cuts], take = typeof files === 'function' ? files : name => files[name];
  const server = createServer(async (q, r) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname.slice(1)), body = await take(name), from = ranges ? Number(/^bytes=(\d+)-$/.exec(q.headers.range ?? '')?.[1] ?? 0) : 0;
    asked.push({ name, range: q.headers.range });
    if (!body) return r.writeHead(404, headers).end();
    const all = Buffer.from(body), part = all.subarray(from), status = ranges && q.headers.range ? (from < all.length ? 206 : 416) : 200;
    r.writeHead(status, { 'content-type': typeOf(name), 'accept-ranges': 'bytes', ...headers, 'content-length': part.length, ...(status === 206 && { 'content-range': `bytes ${from}-${all.length - 1}/${all.length}` }), ...(status === 416 && { 'content-range': `bytes */${all.length}` }) });
    const cut = name.startsWith('large/') ? breaks.shift() : undefined;
    if (cut === undefined || cut >= part.length) return r.end(part);
    // The time lets the bytes reach the reader before the connection breaks.
    r.write(part.subarray(0, cut), () => setTimeout(() => r.destroy(), 50));
  });
  await new Promise(ok => { server.listen(0, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${server.address().port}/`, asked, close: () => new Promise(ok => { server.close(ok); server.closeAllConnections(); }) };
}
