// Satori draws PNG, JPEG, GIF and SVG. Blogs mostly keep their covers as WebP
// or AVIF, so those two are decoded here and handed on as PNG. The decoders are
// WebAssembly: the Docker image is built once for every architecture, which
// rules out native modules such as sharp.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { crc32, deflate } from 'node:zlib';

const compress = promisify(deflate);

// About 100 MB of memory while decoding. A small file can claim to be far larger.
const MAX_PIXELS = 25_000_000;
// A card is 1200x630, so a cover never needs more than this.
const CARD = { width: 1200, height: 630 };

type Pixels = { data: Uint8ClampedArray; width: number; height: number };
type Decoder = { decode: (bytes: Uint8Array, bitDepth?: 8) => Pixels | null };
type DecoderFactory = (options: object) => Promise<Decoder>;
export type DecodableType = 'image/webp' | 'image/avif';

const decoders: Record<DecodableType, { factory: () => Promise<unknown>; wasm: () => Promise<Buffer> }> = {
  // The paths are spelled out so that Next's file tracing ships the binaries.
  'image/webp': {
    factory: () => import('@jsquash/webp/codec/dec/webp_dec.js'),
    wasm: () => readFile(path.join(process.cwd(), 'node_modules/@jsquash/webp/codec/dec/webp_dec.wasm')),
  },
  'image/avif': {
    factory: () => import('@jsquash/avif/codec/dec/avif_dec.js'),
    wasm: () => readFile(path.join(process.cwd(), 'node_modules/@jsquash/avif/codec/dec/avif_dec.wasm')),
  },
};

type Loaded = { create: DecoderFactory; wasm: WebAssembly.Module };
const loaded = new Map<DecodableType, Promise<Loaded>>();

function load(type: DecodableType): Promise<Loaded> {
  let decoder = loaded.get(type);
  if (!decoder) {
    decoder = (async () => {
      const [factory, bytes] = await Promise.all([decoders[type].factory(), decoders[type].wasm()]);
      return { create: (factory as { default: DecoderFactory }).default, wasm: await WebAssembly.compile(new Uint8Array(bytes)) };
    })();
    loaded.set(type, decoder);
    decoder.catch(() => loaded.delete(type));
  }
  return decoder;
}

// The decoders return their pixels as ImageData, which Node does not have.
function provideImageData() {
  const scope = globalThis as { ImageData?: unknown };
  scope.ImageData ??= class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number
    ) {}
  };
}

// WebAssembly memory grows and never shrinks, so every image gets an instance of
// its own and the memory goes with it.
async function decodePixels(bytes: Uint8Array, type: DecodableType): Promise<Pixels | null> {
  provideImageData();
  const { create, wasm } = await load(type);
  const decoder = await create({
    noInitialRun: true,
    instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) {
      const instance = new WebAssembly.Instance(wasm, imports);
      done(instance);
      return instance.exports;
    },
  });
  // Only AVIF knows a depth, and the WebP decoder refuses a second argument.
  return type === 'image/avif' ? decoder.decode(bytes, 8) : decoder.decode(bytes);
}

export function sniffDecodableType(bytes: Uint8Array): DecodableType | null {
  const letters = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (letters(0, 4) === 'RIFF' && letters(8, 12) === 'WEBP') return 'image/webp';
  if (letters(4, 8) !== 'ftyp') return null;
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  const brands = letters(8, Math.min(size, 64));
  return /avi[fs]/.test(brands) ? 'image/avif' : null;
}

// Width times height as the header tells it, before anything is decoded.
export function countPixels(bytes: Uint8Array, type: DecodableType): number | null {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === 'image/avif') {
    // A picture made of tiles lists a size for each and for the whole.
    let most = 0;
    for (let at = buffer.indexOf('ispe'); at >= 0 && at + 16 <= buffer.length; at = buffer.indexOf('ispe', at + 4)) {
      most = Math.max(most, buffer.readUInt32BE(at + 8) * buffer.readUInt32BE(at + 12));
    }
    return most || null;
  }
  if (buffer.length < 30) return null;
  const kind = buffer.toString('latin1', 12, 16);
  if (kind === 'VP8X') return (buffer.readUIntLE(24, 3) + 1) * (buffer.readUIntLE(27, 3) + 1);
  if (kind === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return ((bits & 0x3fff) + 1) * (((bits >>> 14) & 0x3fff) + 1);
  }
  return kind === 'VP8 ' ? (buffer.readUInt16LE(26) & 0x3fff) * (buffer.readUInt16LE(28) & 0x3fff) : null;
}

// Averages blocks of pixels, as many as leave enough to cover the card.
export function shrink({ data, width, height }: Pixels): Pixels {
  const step = Math.floor(Math.min(width / CARD.width, height / CARD.height));
  if (step < 2) return { data, width, height };

  const small = { width: Math.floor(width / step), height: Math.floor(height / step) };
  const out = new Uint8ClampedArray(small.width * small.height * 4);
  for (let y = 0, to = 0; y < small.height; y += 1) {
    for (let x = 0; x < small.width; x += 1, to += 4) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let row = y * step; row < (y + 1) * step; row += 1) {
        for (let from = (row * width + x * step) * 4, end = from + step * 4; from < end; from += 4) {
          const alpha = data[from + 3];
          r += data[from] * alpha;
          g += data[from + 1] * alpha;
          b += data[from + 2] * alpha;
          a += alpha;
        }
      }
      if (!a) continue;
      out[to] = r / a;
      out[to + 1] = g / a;
      out[to + 2] = b / a;
      out[to + 3] = a / (step * step);
    }
  }
  return { ...small, data: out };
}

function chunk(kind: string, body: Uint8Array): Buffer {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  out.write(kind, 4, 'latin1');
  out.set(body, 8);
  out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
  return out;
}

async function toPng({ data, width, height }: Pixels): Promise<Uint8Array> {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8); // 8 bits a channel, RGBA
  const stride = width * 4;
  const rows = Buffer.alloc((stride + 1) * height); // each row begins with its filter, 0
  for (let y = 0; y < height; y += 1) rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    // The PNG lives only until the card is drawn, so speed matters more than size.
    chunk('IDAT', await compress(rows, { level: 1 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

// A WebP or AVIF as PNG. Null when it is damaged, too large, or an animation.
export async function decodeToPng(bytes: Uint8Array, type: DecodableType): Promise<Uint8Array | null> {
  const pixels = countPixels(bytes, type);
  if (!pixels || pixels > MAX_PIXELS) return null;
  try {
    const decoded = await decodePixels(bytes, type);
    return decoded && (await toPng(shrink(decoded)));
  } catch (error) {
    console.warn('og.decode', type, error instanceof Error ? error.message : error);
    return null;
  }
}
