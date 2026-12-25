import { spineOf, spineTitle } from './spine';

const book = { id: 'b1', title: 'Iron Flame (The Empyrean, #2)', author: 'Rebecca Yarros', genres: ['Fantasy'], pages: 640 };
const art = { base: '#101010', top: '#202020', bottom: '#050505', ink: '#f0e0c0', accent: '#c04020' };

test('carries the short title a real spine would', () => {
  expect(spineTitle('Iron Flame (The Empyrean, #2)')).toBe('Iron Flame');
  expect(spineTitle('Flowers for Algernon: Student Edition')).toBe('Flowers for Algernon');
  expect(spineTitle('(Untitled)')).toBe('(Untitled)');
});

test('a book always stands the same way', () => {
  expect(spineOf(book, art)).toEqual(spineOf({ ...book }, { ...art }));
});

test('uses the cover colours when they exist and a fallback until then', () => {
  expect(spineOf(book, art).style).toMatchObject({ '--spine-base': '#101010', '--spine-ink': '#f0e0c0', '--spine-accent': '#c04020' });
  const plain = spineOf(book, undefined).style;
  expect(plain['--spine-base']).toMatch(/^#[0-9a-f]{6}$/);
  expect(plain['--spine-ink']).toMatch(/^#[0-9a-f]{6}$/);
});

test('thicker books get wider spines, within the shelf limits', () => {
  const thin = spineOf({ ...book, pages: 120 }, art);
  const thick = spineOf({ ...book, pages: 640 }, art);
  const huge = spineOf({ ...book, pages: 4000 }, art);
  expect(thick.width).toBeGreaterThan(thin.width);
  expect(thin.width).toBeGreaterThanOrEqual(22);
  expect(huge.width).toBeLessThanOrEqual(52);
});

test('titles stay legible and inside the spine whatever their length', () => {
  const titles = ['It', 'Harry Potter and the Order of the Phoenix', 'A Very Long Title That Keeps Going And Going Well Past Any Reasonable Spine'];
  for (const title of titles) {
    const spine = spineOf({ ...book, title, pages: undefined, genres: [] }, art);
    expect(spine.title.size).toBeGreaterThanOrEqual(7.5);
    expect(spine.title.size * spine.title.lines * 1.12).toBeLessThanOrEqual(spine.width);
    expect([1, 2]).toContain(spine.title.lines);
  }
});
