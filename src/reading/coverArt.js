// Reads each book's real cover and turns it into spine colours. Goodreads
// serves covers with open CORS headers, so the pixels can be sampled in the
// browser. Nothing here is required: a book without art keeps its fallback.

export const ART_KEY = 'mirapry-reading-art-v1';
const SAMPLE_WIDTH = 32;
const SAMPLE_HEIGHT = 48;
const EDGE_SHARE = 0.22; // The strip nearest the spine, which the spine usually continues.
const EDGE_WEIGHT = 3;
const MIN_INK_CONTRAST = 6.5; // Foil and print on a real spine read from across a room.
const INK_PUSH_STEP = 0.2;
const MIN_SHARE = 0.012;
const LIGHT_INK = [250, 246, 235];
const DARK_INK = [20, 19, 17];
const MAX_SAVED = 600;
const LOAD_TIMEOUT_MS = 12000;
const CONCURRENCY = 5;

const hex = rgb => '#' + rgb.map(value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, amount) => a.map((value, index) => value + (b[index] - value) * amount);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function luminance(rgb) {
  const [r, g, b] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function saturation([r, g, b]) {
  const max = Math.max(r, g, b);
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
}

function average(pixels, width, x0, x1, y0, y1) {
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const offset = (y * width + x) * 4;
      if (pixels[offset + 3] < 128) continue;
      sum[0] += pixels[offset]; sum[1] += pixels[offset + 1]; sum[2] += pixels[offset + 2];
      count += 1;
    }
  }
  return count ? sum.map(value => value / count) : null;
}

function readableInk(base, candidates) {
  const best = candidates
    .map(color => ({ color, ratio: contrast(color, base) }))
    .sort((a, b) => b.ratio - a.ratio)[0];
  if (best && best.ratio >= MIN_INK_CONTRAST) return best.color;
  // Mid-tone covers cannot reach the full ratio, so take whichever end reads better.
  const target = contrast(DARK_INK, base) > contrast(LIGHT_INK, base) ? DARK_INK : LIGHT_INK;
  if (!best) return target;
  // Keep the cover's own lettering hue where it exists, pushed until it reads.
  for (let amount = INK_PUSH_STEP; amount < 1; amount += INK_PUSH_STEP) {
    const pushed = mix(best.color, target, amount);
    if (contrast(pushed, base) >= MIN_INK_CONTRAST) return pushed;
  }
  return target;
}

// pixels: RGBA bytes, row-major. Returns null when the image has no usable pixels.
export function paletteFromPixels(pixels, width, height) {
  if (!pixels || !width || !height || pixels.length < width * height * 4) return null;
  const buckets = new Map();
  const edge = Math.max(1, Math.round(width * EDGE_SHARE));
  let total = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      if (pixels[offset + 3] < 128) continue;
      const rgb = [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
      const key = ((rgb[0] >> 4) << 8) | ((rgb[1] >> 4) << 4) | (rgb[2] >> 4);
      const weight = x < edge ? EDGE_WEIGHT : 1;
      const bucket = buckets.get(key) || { weight: 0, count: 0, sum: [0, 0, 0] };
      bucket.weight += weight; bucket.count += 1;
      bucket.sum[0] += rgb[0]; bucket.sum[1] += rgb[1]; bucket.sum[2] += rgb[2];
      buckets.set(key, bucket);
      total += 1;
    }
  }
  if (!total) return null;
  const colors = [...buckets.values()].map(bucket => ({
    color: bucket.sum.map(value => value / bucket.count), weight: bucket.weight, share: bucket.count / total,
  })).sort((a, b) => b.weight - a.weight);

  // Neighbouring buckets of one flat colour are merged so a soft gradient
  // cannot outvote the cover's real background.
  const base = colors[0].color;
  const present = colors.filter(entry => entry.share >= MIN_SHARE).map(entry => entry.color);
  const ink = readableInk(base, present.filter(color => distance(color, base) > 60));
  const accent = colors
    .filter(entry => entry.share >= MIN_SHARE && distance(entry.color, base) > 70 && distance(entry.color, ink) > 50)
    .map(entry => ({ color: entry.color, score: (0.25 + saturation(entry.color)) * Math.sqrt(entry.share) }))
    .sort((a, b) => b.score - a.score)[0];

  const strip = Math.max(edge, Math.round(width * 0.35));
  const band = Math.max(1, Math.round(height / 4));
  const top = average(pixels, width, 0, strip, 0, band) || base;
  const bottom = average(pixels, width, 0, strip, height - band, height) || base;
  // The spine follows the cover's vertical drift without turning into a second cover.
  return {
    base: hex(base), top: hex(mix(top, base, 0.5)), bottom: hex(mix(bottom, base, 0.5)),
    ink: hex(ink), accent: hex(accent ? accent.color : ink),
  };
}

const COLOR = /^#[0-9a-f]{6}$/;
export function validArt(art) {
  return Boolean(art) && ['base', 'top', 'bottom', 'ink', 'accent'].every(key => COLOR.test(art[key]));
}

// A small rendition is enough for colour and keeps the extra download tiny.
export function sampleURL(cover) {
  return cover ? cover.replace(/\._S[XY]\d+_\./, '._SX98_.') : '';
}

function loadPalette(cover, signal) {
  return new Promise((resolve) => {
    const image = new Image();
    let timer;
    const finish = (value) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      image.onload = null; image.onerror = null;
      resolve(value);
    };
    const cancel = () => { image.src = ''; finish(null); };
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.decoding = 'async';
    image.onerror = () => finish(null);
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_WIDTH; canvas.height = SAMPLE_HEIGHT;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
        finish(paletteFromPixels(context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data, SAMPLE_WIDTH, SAMPLE_HEIGHT));
      } catch { finish(null); } // A blocked canvas leaves the fallback spine in place.
    };
    signal.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => finish(null), LOAD_TIMEOUT_MS);
    image.src = sampleURL(cover);
  });
}

export function readArt() {
  try {
    const saved = JSON.parse(localStorage.getItem(ART_KEY));
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.entries(saved).filter(([, art]) => validArt(art)).slice(-MAX_SAVED));
  } catch { return {}; }
}

function saveArt(art) {
  try { localStorage.setItem(ART_KEY, JSON.stringify(Object.fromEntries(Object.entries(art).slice(-MAX_SAVED)))); } catch { /* Storage is optional. */ }
}

// Fills in art for covers that have none yet, a few at a time, reporting each batch.
export async function collectArt(covers, known, signal, onUpdate) {
  const queue = covers.filter(cover => cover && !known[cover]);
  let art = known;
  const worker = async () => {
    while (queue.length && !signal.aborted) {
      const cover = queue.shift();
      const palette = await loadPalette(cover, signal);
      if (signal.aborted) return;
      if (validArt(palette)) {
        art = { ...art, [cover]: palette };
        onUpdate(art);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (!signal.aborted && art !== known) saveArt(art);
  return art;
}
