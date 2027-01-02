// Writes a zip with the same bytes for the same files, so that anybody can build the bundle again and compare its SHA-256. An .mcpb file is a zip.
import { crc32, deflateRawSync } from 'node:zlib';

const DAY = 0x21, UTF8 = 0x800, DEFLATE = 8; // each file has the date 1 January 1980, the first one that a zip can hold
/** `files` is a list of [name, bytes]. Names have forward slashes. */
export function zip(files) {
  const parts = [], index = []; let at = 0;
  for (const [name, bytes] of [...files].sort(([a], [b]) => a < b ? -1 : 1)) {
    const path = Buffer.from(name), packed = deflateRawSync(bytes, { level: 9 }), about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0); about.writeUInt16LE(UTF8, 2); about.writeUInt16LE(DEFLATE, 4); about.writeUInt16LE(DAY, 8);
    about.writeUInt32LE(crc32(bytes), 10); about.writeUInt32LE(packed.length, 14); about.writeUInt32LE(bytes.length, 18); about.writeUInt16LE(path.length, 22);
    const head = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), about, path]), tail = Buffer.alloc(14);
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6); tail.writeUInt32LE(at, 10); // a plain file that everybody can read
    index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x03', 'latin1'), about, tail, path]));
    parts.push(head, packed); at += head.length + packed.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(list.length, 8); end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, list, Buffer.from('PK\x05\x06', 'latin1'), end]);
}
