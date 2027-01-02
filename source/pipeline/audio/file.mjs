// The sound of a list is one MP3. In front of it stands a tag with the place of each part, so the app has both with one request, and the file plays anywhere.
const OWNER = 'vocabulator.polycode.co.uk/parts\0', size7 = n => [n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127];
/** `parts` are [id, bytes]. A place counts from the end of the tag. */
export function join(parts) {
  const index = {}; let at = 0; for (const [id, bytes] of parts) { if (id in index) throw Error(`two parts have the id ${id}`); index[id] = [at, bytes.length]; at += bytes.length; }
  const data = Buffer.from(OWNER + JSON.stringify(index)), frame = Buffer.concat([Buffer.from('PRIV'), Buffer.from(size7(data.length)), Buffer.from([0, 0]), data]); // ID3v2.4, a private frame
  return Buffer.concat([Buffer.from('ID3'), Buffer.from([4, 0, 0, ...size7(frame.length)]), frame, ...parts.map(p => p[1])]);
}
