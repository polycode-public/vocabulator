// What the tests of the MCP server share: a client, a server with its network cut, and a reader of zip files.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';

const sdk = p => import(new URL(`../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/${p}.js`, import.meta.url));
// Each way out of Node ends in a socket or a search for an address. With both gone, a server that tries one stops.
const CUT = `data:text/javascript,${encodeURIComponent("import net from 'node:net'; import dns from 'node:dns'; const no = () => { process.stderr.write('the server used the network'); process.exit(9); }; net.Socket.prototype.connect = no; dns.lookup = no;")}`;
/** Starts a server and gives a function that calls its tools. The last part of an answer is its value, and `said` holds the parts before it. */
export async function connect(t, { server, cwd, env = {}, cut = false }) {
  const { Client } = await sdk('index'), { StdioClientTransport } = await sdk('stdio'), client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [...(cut ? ['--import', CUT] : []), server], cwd, env: { PATH: process.env.PATH, ...env } }));
  t.after(() => client.close());
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }), parts = r.content.map(c => c.text), last = parts.at(-1); return { error: !!r.isError, value: /^[[{]/.test(last) ? JSON.parse(last) : last, said: parts.slice(0, -1) }; };
  return { client, call };
}
/** The files of a zip, as a map of bytes. Each one is checked against its sum. */
export function unzip(zip) {
  const files = new Map(), end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1'), count = zip.readUInt16LE(end + 10);
  for (let i = 0, at = zip.readUInt32LE(end + 16); i < count; i++) {
    const [packed, length, name, extra, note] = [[20, 4], [24, 4], [28, 2], [30, 2], [32, 2]].map(([o, n]) => zip.readUIntLE(at + o, n)), from = zip.readUInt32LE(at + 42), path = zip.toString('utf8', at + 46, at + 46 + name), start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28), bytes = inflateRawSync(zip.subarray(start, start + packed));
    if (bytes.length !== length || crc32(bytes) !== zip.readUInt32LE(at + 16)) throw Error(`${path} is damaged`);
    files.set(path, bytes); at += 46 + name + extra + note;
  }
  return files;
}
export function write(files, folder) { for (const [path, bytes] of files) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), bytes); } }
