// Decides how one book stands on the shelf: its size, binding, lettering and
// colours. Everything is derived from the book itself, so the shelf stays
// automatic and a book looks the same on every visit.

const FALLBACK_PALETTE = [
  ['#eee7d6', '#39392f'], ['#425b61', '#fff9e8'], ['#805344', '#fff4df'],
  ['#a76c56', '#fff6e4'], ['#73733d', '#fff9dc'], ['#4d644a', '#fffbe5'],
  ['#806b76', '#fff7e7'], ['#353c4b', '#fff5dc'], ['#b59a58', '#302f25'],
  ['#dedbcf', '#3c3d35'], ['#983f3c', '#fff4de'], ['#738d9b', '#172e38'],
];

// Each face lists its family, the average glyph advance (in em) used to fit
// titles, and whether it is set in capitals.
const FACES = {
  roman: { family: "'Cinzel', 'Trajan Pro', serif", advance: 0.74, weight: 600, caps: true, tracking: '.05em' },
  condensed: { family: "'Oswald', 'Arial Narrow', sans-serif", advance: 0.48, weight: 500, caps: true, tracking: '.07em' },
  didone: { family: "'Playfair Display', Georgia, serif", advance: 0.52, weight: 600, caps: false, tracking: '.01em' },
  italic: { family: "'Playfair Display', Georgia, serif", advance: 0.5, weight: 600, caps: false, tracking: '.01em', style: 'italic' },
  mono: { family: "'DM Mono', monospace", advance: 0.62, weight: 500, caps: false, tracking: '.02em' },
};

const FACES_BY_GENRE = {
  Fantasy: ['roman', 'roman', 'didone', 'condensed'],
  'Mystery & suspense': ['condensed', 'condensed', 'didone', 'roman'],
  'Science fiction': ['condensed', 'condensed', 'mono', 'roman'],
  Romance: ['italic', 'didone', 'italic', 'condensed'],
  Horror: ['condensed', 'roman', 'didone'],
  'Graphic novels': ['condensed', 'condensed', 'mono'],
  'Memoir & nonfiction': ['didone', 'condensed', 'mono'],
  Fiction: ['didone', 'italic', 'condensed', 'roman'],
};
const DEFAULT_FACES = ['didone', 'condensed', 'roman', 'italic', 'mono'];

// Formats: [name, minimum height, height range]. Real shelves mix a few trim sizes.
const FORMATS = { pocket: [176, 12], trade: [200, 16], hardback: [224, 18], album: [236, 10] };
const BANDS = ['none', 'none', 'rule', 'double', 'block'];
const MARKS = ['ring', 'diamond', 'bars', 'none'];
const MIN_WIDTH = 22;
const MAX_WIDTH = 52;
const PAGES_PER_PIXEL = 19;
const MIN_TITLE_PX = 7.5;
const LEAD = 1.12;
const TITLE_RESERVE = 96; // Space kept for the author, the mark and the padding.

export function hashOf(text) {
  return [...text].reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 7);
}

// The title as a spine would carry it: no series note, no subtitle.
export function spineTitle(title) {
  const short = title.replace(/\s*\([^)]*\)\s*$/, '').split(/:\s/)[0].trim();
  return short || title;
}

function fitTitle(title, face, width, height) {
  const text = spineTitle(title);
  const room = Math.max(40, height - TITLE_RESERVE);
  const across = width - 8;
  const single = Math.min(across * 0.62, 15, room / (text.length * face.advance));
  const longestWord = Math.max(...text.split(/\s+/).map(word => word.length));
  const canStack = text.includes(' ') && across >= 22;
  // Two lines only need half the title each, but never less than its longest word.
  const stackedLength = Math.max(longestWord, text.length * 0.56);
  const stacked = canStack ? Math.min(across / (2 * LEAD), 13, room / (stackedLength * face.advance)) : 0;
  const lines = stacked > single * 1.12 ? 2 : 1;
  return { text, lines, size: Math.max(MIN_TITLE_PX, lines === 2 ? stacked : single) };
}

export function spineOf(book, art) {
  const hash = hashOf(book.id + book.title);
  const genre = book.genres?.[0];
  const album = genre === 'Graphic novels';
  const long = book.pages >= 430;
  const format = album ? 'album' : long && hash % 3 ? 'hardback' : ['trade', 'pocket', 'trade', 'hardback', 'trade'][hash % 5];
  const [low, range] = FORMATS[format];
  const height = low + (hash >>> 3) % range;
  const thickness = book.pages ? book.pages / PAGES_PER_PIXEL : 8 + (hash >>> 5) % 16;
  const width = Math.round(Math.max(album ? 16 : MIN_WIDTH, Math.min(MAX_WIDTH, (album ? 10 : 16) + thickness)));
  const faces = FACES_BY_GENRE[genre] || DEFAULT_FACES;
  const face = FACES[faces[(hash >>> 7) % faces.length]];
  const title = fitTitle(face.caps ? book.title.toUpperCase() : book.title, face, width, height);
  const [fallbackColor, fallbackInk] = FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
  const colors = art || { base: fallbackColor, top: fallbackColor, bottom: fallbackColor, ink: fallbackInk, accent: fallbackInk };
  return {
    width, height, title,
    binding: format === 'hardback' ? ((hash >>> 9) % 2 ? 'cloth' : 'jacket') : 'paper',
    bands: BANDS[(hash >>> 11) % BANDS.length],
    mark: width >= 26 ? MARKS[(hash >>> 13) % MARKS.length] : 'none',
    style: {
      '--spine-width': width + 'px', '--spine-height': height + 'px',
      '--spine-base': colors.base, '--spine-top': colors.top, '--spine-bottom': colors.bottom,
      '--spine-ink': colors.ink, '--spine-accent': colors.accent,
      '--spine-face': face.family, '--spine-weight': face.weight, '--spine-tracking': face.tracking,
      '--spine-slant': face.style || 'normal',
      '--spine-title-size': title.size.toFixed(2) + 'px', '--spine-title-lines': title.lines,
    },
  };
}
