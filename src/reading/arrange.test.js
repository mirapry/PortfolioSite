import { arrangeShelf, stackShift } from './arrange';
import { spineOf } from './spine';

const SPINE_GAP = 2;
const shelf = (count, spare, pages = 300) => ({
  key: 'Fiction0',
  spare,
  books: Array.from({ length: count }, (_, index) => ({ id: 'b' + index, title: 'Book ' + index, author: 'A Writer', genres: ['Fiction'], pages })),
});
const widthOf = books => books.reduce((total, book) => total + spineOf(book).width + SPINE_GAP, 0);

test('every book stays on the shelf exactly once, however it is arranged', () => {
  for (let index = 0; index < 12; index += 1) {
    const row = shelf(9, 260);
    const plan = arrangeShelf(row, index, SPINE_GAP);
    expect([...plan.upright, ...plan.stack].map(book => book.id).sort()).toEqual(row.books.map(book => book.id).sort());
  }
});

test('books only lie flat when the stack fits in the spare shelf', () => {
  const tight = arrangeShelf(shelf(9, 40), 0, SPINE_GAP);
  expect(tight.stack).toEqual([]);
  const roomy = arrangeShelf(shelf(9, 320), 0, SPINE_GAP);
  expect(roomy.stack.length).toBeGreaterThanOrEqual(2);
  const stackWidth = Math.max(...roomy.stack.map((book, place) => spineOf(book).height + stackShift(book, place)));
  expect(stackWidth - widthOf(roomy.stack)).toBeLessThanOrEqual(320);
});

test('a flat stack is widest at the bottom', () => {
  const plan = arrangeShelf(shelf(9, 320), 0, SPINE_GAP);
  const heights = plan.stack.map(book => spineOf(book).height);
  expect(heights).toEqual([...heights].sort((a, b) => b - a));
});

test('a short shelf is left alone', () => {
  const plan = arrangeShelf(shelf(2, 300), 0, SPINE_GAP);
  expect(plan.stack).toEqual([]);
  expect(plan.leaning).toBe(false);
});

test('the last book only leans when nothing is holding it up', () => {
  for (let index = 0; index < 12; index += 1) {
    const plan = arrangeShelf(shelf(7, 300), index, SPINE_GAP);
    if (plan.leaning) {
      expect(plan.stack).toEqual([]);
      expect(plan.bookend).toBe(false);
    }
  }
});

test('nothing extra is put on a full shelf', () => {
  for (let index = 0; index < 12; index += 1) {
    const plan = arrangeShelf(shelf(9, 6), index, SPINE_GAP);
    expect(plan).toMatchObject({ stack: [], leaning: false, bookend: false, prop: null });
  }
});

test('a shelf is arranged the same way on every visit', () => {
  expect(arrangeShelf(shelf(9, 320), 0, SPINE_GAP)).toEqual(arrangeShelf(shelf(9, 320), 0, SPINE_GAP));
});
