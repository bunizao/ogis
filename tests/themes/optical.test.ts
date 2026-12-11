import { describe, expect, test } from 'bun:test';
import { imageAspect, leadingBearing } from '../../app/api/og/themes/optical';
import { readPublicFile } from '../../app/api/og/themes/public-files';

const svg = (attrs: string) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" ${attrs}></svg>`).toString('base64')}`;
// 4x4 PNG and a 3x1 GIF header.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNwSJgARwzEcQDpQxMBLJSVHwAAAABJRU5ErkJggg==';
const GIF = `data:image/gif;base64,${Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 3, 0, 1, 0]).toString('base64')}`;

describe('imageAspect', () => {
  test('reads an SVG viewBox, then width/height', () => {
    expect(imageAspect(svg('viewBox="5.75 1.75 12.5 21"'))).toBeCloseTo(12.5 / 21);
    expect(imageAspect(svg('width="40" height="20"'))).toBe(2);
    expect(imageAspect(`data:image/svg+xml,${encodeURIComponent('<svg viewBox="0 0 10 5"/>')}`)).toBe(2);
  });

  test('reads PNG and GIF headers', () => {
    expect(imageAspect(PNG)).toBe(1);
    expect(imageAspect(GIF)).toBe(3);
  });

  test('is null when it cannot tell', () => {
    expect(imageAspect(svg(''))).toBeNull();
    expect(imageAspect('data:image/jpeg;base64,/9j/4AAQ')).toBeNull();
    expect(imageAspect('https://example.com/icon.png')).toBeNull();
  });
});

describe('leadingBearing', () => {
  test('is the first glyph’s side bearing at the given size', async () => {
    const font = await readPublicFile('fonts/instrument-sans/latin-500-normal.ttf');
    // Instrument Sans 500: D has a 74-unit bearing on a 1000-unit em, t 16.
    expect(leadingBearing(font, 'Download', 100)).toBeCloseTo(7.4);
    expect(leadingBearing(font, 'take', 100)).toBeCloseTo(1.6);
  });

  test('is 0 for empty text, a missing glyph or an unreadable font', async () => {
    const font = await readPublicFile('fonts/instrument-sans/latin-500-normal.ttf');
    expect(leadingBearing(font, '', 100)).toBe(0);
    expect(leadingBearing(font, '你好', 100)).toBe(0);
    expect(leadingBearing(Buffer.from('not a font'), 'Download', 100)).toBe(0);
  });
});
