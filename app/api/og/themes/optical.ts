// Optical alignment for themes that hang text and an icon on one left edge.
// A glyph starts after its left side bearing, so at headline sizes a title
// sits visibly to the right of the smaller text under it ("D" at 80px starts
// ~5px in, the excerpt's "m" at 26px ~2px in). Reading the bearing from the
// font itself lets a theme pull each line back to its ink.

type Metrics = { unitsPerEm: number; glyphOf: (codePoint: number) => number; lsbOf: (glyph: number) => number };

const parsed = new WeakMap<object, Metrics | null>();

function readMetrics(data: ArrayBuffer | Buffer): Metrics | null {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map<string, number>();
  const count = view.getUint16(4);
  for (let i = 0; i < count; i++) {
    const record = 12 + i * 16;
    const tag = String.fromCharCode(...bytes.subarray(record, record + 4));
    tables.set(tag, view.getUint32(record + 8));
  }
  const head = tables.get('head');
  const hhea = tables.get('hhea');
  const hmtx = tables.get('hmtx');
  const cmap = tables.get('cmap');
  if (head === undefined || hhea === undefined || hmtx === undefined || cmap === undefined) return null;

  const unitsPerEm = view.getUint16(head + 18);
  const longMetrics = view.getUint16(hhea + 34);

  // The Unicode BMP subtable (format 4) covers every Latin glyph we measure.
  let subtable = -1;
  const subtables = view.getUint16(cmap + 2);
  for (let i = 0; i < subtables; i++) {
    const offset = cmap + view.getUint32(cmap + 4 + i * 8 + 4);
    if (view.getUint16(offset) === 4) {
      subtable = offset;
      break;
    }
  }
  if (subtable < 0) return null;
  const segments = view.getUint16(subtable + 6) / 2;
  const ends = subtable + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const ranges = deltas + segments * 2;

  const glyphOf = (codePoint: number) => {
    for (let i = 0; i < segments; i++) {
      if (codePoint > view.getUint16(ends + i * 2)) continue;
      const start = view.getUint16(starts + i * 2);
      if (codePoint < start) return 0;
      const delta = view.getInt16(deltas + i * 2);
      const range = view.getUint16(ranges + i * 2);
      if (!range) return (codePoint + delta) & 0xffff;
      const glyph = view.getUint16(ranges + i * 2 + range + (codePoint - start) * 2);
      return glyph ? (glyph + delta) & 0xffff : 0;
    }
    return 0;
  };
  const lsbOf = (glyph: number) =>
    glyph < longMetrics
      ? view.getInt16(hmtx + glyph * 4 + 2)
      : view.getInt16(hmtx + longMetrics * 4 + (glyph - longMetrics) * 2);

  return { unitsPerEm, glyphOf, lsbOf };
}

// The left side bearing of the text's first glyph in px at `size`, or 0 when
// the font can't say (no glyph, an unreadable table, text that starts with a space).
export function leadingBearing(font: ArrayBuffer | Buffer, text: string, size: number): number {
  let metrics = parsed.get(font);
  if (metrics === undefined) {
    try {
      metrics = readMetrics(font);
    } catch {
      metrics = null;
    }
    parsed.set(font, metrics);
  }
  const first = text.codePointAt(0);
  if (!metrics || first === undefined) return 0;
  const glyph = metrics.glyphOf(first);
  if (!glyph) return 0;
  return (metrics.lsbOf(glyph) / metrics.unitsPerEm) * size;
}

// Width over height of an inlined image, so an icon can keep its own shape
// instead of sitting in a square with empty sides. SVG from its viewBox (or
// width/height), PNG and GIF from their headers; null when unknown (JPEG).
export function imageAspect(dataUrl: string): number | null {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma < 0) return null;
  const meta = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const bytes = meta.endsWith(';base64') ? Buffer.from(payload, 'base64') : Buffer.from(decodeURIComponent(payload));
  const ratio = (width: number, height: number) => (width > 0 && height > 0 ? width / height : null);

  if (meta.startsWith('image/svg')) {
    const svg = bytes.toString('utf8');
    const tag = svg.match(/<svg\b[^>]*>/i)?.[0] ?? '';
    const box = tag.match(/viewBox\s*=\s*["']\s*([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/i);
    if (box) return ratio(Number(box[3]), Number(box[4]));
    const width = tag.match(/\bwidth\s*=\s*["']([\d.]+)/i);
    const height = tag.match(/\bheight\s*=\s*["']([\d.]+)/i);
    return width && height ? ratio(Number(width[1]), Number(height[1])) : null;
  }
  if (bytes.length >= 24 && bytes.readUInt32BE(0) === 0x89504e47) return ratio(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  if (bytes.length >= 10 && bytes.toString('latin1', 0, 3) === 'GIF') return ratio(bytes.readUInt16LE(6), bytes.readUInt16LE(8));
  return null;
}
