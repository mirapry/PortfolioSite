import { contrast, paletteFromPixels, sampleURL, validArt } from './coverArt';

const WIDTH = 32;
const HEIGHT = 48;
const rgbOf = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));

// Paints a cover: one background with a block of lettering in the middle.
function cover(background, lettering) {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const inTitle = lettering && x >= 10 && x < 26 && y >= 16 && y < 28;
      pixels.set([...(inTitle ? lettering : background), 255], (y * WIDTH + x) * 4);
    }
  }
  return pixels;
}

test('takes the spine colour from the cover background and the ink from its lettering', () => {
  const art = paletteFromPixels(cover([20, 40, 90], [245, 220, 120]), WIDTH, HEIGHT);
  expect(validArt(art)).toBe(true);
  expect(art.base).toBe('#14285a');
  expect(art.ink).toBe('#f5dc78');
});

test('pushes faint lettering until it can be read on the spine', () => {
  const art = paletteFromPixels(cover([10, 10, 10], [90, 60, 60]), WIDTH, HEIGHT);
  expect(contrast(rgbOf(art.ink), rgbOf(art.base))).toBeGreaterThanOrEqual(6.5);
});

test('a cover in one flat mid tone still gets the more readable ink', () => {
  const base = [133, 133, 120];
  const art = paletteFromPixels(cover(base, null), WIDTH, HEIGHT);
  const ink = rgbOf(art.ink);
  expect(contrast(ink, base)).toBeGreaterThan(contrast([250, 246, 235], base));
});

test('rejects empty, transparent and malformed input', () => {
  expect(paletteFromPixels(null, WIDTH, HEIGHT)).toBeNull();
  expect(paletteFromPixels(new Uint8ClampedArray(8), WIDTH, HEIGHT)).toBeNull();
  expect(paletteFromPixels(new Uint8ClampedArray(WIDTH * HEIGHT * 4), WIDTH, HEIGHT)).toBeNull();
  expect(validArt({ base: '#fff', top: '#ffffff', bottom: '#ffffff', ink: '#000000', accent: '#000000' })).toBe(false);
  expect(validArt({ base: 'url(x)', top: '#ffffff', bottom: '#ffffff', ink: '#000000', accent: '#000000' })).toBe(false);
});

test('samples a small rendition of the cover', () => {
  expect(sampleURL('https://i.gr-assets.com/images/books/1/456._SY475_.jpg')).toBe('https://i.gr-assets.com/images/books/1/456._SX98_.jpg');
  expect(sampleURL('')).toBe('');
});
