import { describe, expect, test } from 'bun:test';
import { inflateSync } from 'node:zlib';
import { countPixels, decodeToPng, shrink, sniffDecodableType } from '../../app/lib/og-decode-image';

// 16x8 pixels of one red, rgb(200, 40, 40).
const WEBP = new Uint8Array(Buffer.from('UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoQAAgAAsBMJaACdLoAA5gA/uwmX18AU9Uf/OJfyR+gXaAAAAA=', 'base64'));
const AVIF = new Uint8Array(
  Buffer.from(
    'AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAACQAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAABAAAAAIAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAsbWRhdBIACgg4DL+0gIaDSDIWGUJjBMAANAAAsK1pMDLOmORybUpEKg==',
    'base64'
  )
);

function readPng(png: Uint8Array) {
  const buffer = Buffer.from(png);
  const at = buffer.indexOf('IDAT');
  const rows = inflateSync(buffer.subarray(at + 4, at + 4 + buffer.readUInt32BE(at - 4)));
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), firstPixel: [...rows.subarray(1, 5)] };
}

describe('decodeToPng', () => {
  test.each([
    ['image/webp', WEBP],
    ['image/avif', AVIF],
  ] as const)('turns %s into a PNG of the same picture', async (type, bytes) => {
    expect(sniffDecodableType(bytes)).toBe(type);
    const png = readPng((await decodeToPng(bytes, type))!);

    expect([png.width, png.height]).toEqual([16, 8]);
    [200, 40, 40, 255].forEach((value, index) => expect(Math.abs(png.firstPixel[index] - value)).toBeLessThan(6));
  });

  test('gives up on a damaged file', async () => {
    expect(await decodeToPng(WEBP.slice(0, 32), 'image/webp')).toBeNull();
    expect(await decodeToPng(AVIF.slice(0, 80), 'image/avif')).toBeNull();
  });

  test('refuses a picture that claims to be huge before decoding it', async () => {
    const huge = AVIF.slice();
    const view = new DataView(huge.buffer);
    const at = Buffer.from(huge.buffer).indexOf('ispe');
    view.setUint32(at + 8, 60_000);
    view.setUint32(at + 12, 60_000);

    expect(countPixels(huge, 'image/avif')).toBe(3_600_000_000);
    expect(await decodeToPng(huge, 'image/avif')).toBeNull();
  });
});

describe('shrink', () => {
  test('keeps enough to cover the card, and averages the rest away', () => {
    const data = new Uint8ClampedArray(2400 * 1260 * 4).map((_, index) => (index % 8 < 4 ? 100 : 200));
    const small = shrink({ data, width: 2400, height: 1260 });

    expect([small.width, small.height]).toEqual([1200, 630]);
    // The more opaque of two neighbours counts for more.
    expect([...small.data.subarray(0, 4)]).toEqual([167, 167, 167, 150]);
  });

  test('leaves a picture alone that is not twice the card', () => {
    const picture = { data: new Uint8ClampedArray(0), width: 2399, height: 5000 };
    expect(shrink(picture)).toEqual(picture);
  });
});
