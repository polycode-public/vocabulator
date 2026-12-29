import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, normalize } from 'node:path';
import { typeOf } from '../publish/types.mjs';

// Serves a folder on a free port, with the content types that a release gives its files.
export async function serve(root) {
  if (!(await stat(root).catch(() => null))?.isDirectory()) throw new Error(`${root} is not there. Build the site first, or set SITE_DIR`);
  const server = createServer(async (request, response) => {
    try {
      const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)), name = path.endsWith('/') ? path + 'index.html' : path;
      if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end();
      const body = await readFile(join(root, name));
      response.writeHead(200, { 'content-type': typeOf(name), 'cache-control': 'no-cache' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  return { url: `http://localhost:${server.address().port}/`, close: () => new Promise(done => { server.close(done); server.closeAllConnections(); }) };
}
