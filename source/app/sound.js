// The sound of a list is one MP3 with a tag in front, which says where each part is. A part that is cut out plays alone, so nothing has to be looked for in the file.
const size7 = (b, i) => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3];
/** → { bytes, at, index }: index has the place and the length of each part, and `at` is where the places count from. Null when the file has no such tag. */
export function readSound(buffer) {
  const bytes = new Uint8Array(buffer); if (bytes.length < 20 || String.fromCharCode(...bytes.subarray(0, 3)) !== 'ID3') return null;
  const at = 10 + size7(bytes, 6), frame = bytes.subarray(20, 20 + size7(bytes, 14)), end = frame.indexOf(0);
  try { return String.fromCharCode(...bytes.subarray(10, 14)) === 'PRIV' && end > 0 ? { bytes, at, index: JSON.parse(new TextDecoder().decode(frame.subarray(end + 1))) } : null; } catch { return null; }
}
/** The bytes of a part, or of all parts of the passage: "p1", "p2" and so on stand one after the other. */
export function partIn({ bytes, at, index }, id) {
  const ids = id === 'passage' ? Object.keys(index).filter(k => /^p\d+$/.test(k)) : Object.hasOwn(index, id) ? [id] : []; if (!ids.length) return null;
  const [from] = index[ids[0]], last = index[ids.at(-1)]; return bytes.subarray(at + from, at + last[0] + last[1]);
}
