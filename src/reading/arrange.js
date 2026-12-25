// Decides how one shelf is dressed: which books stand, which lie flat in a
// stack, whether the last one leans, and what else sits in the room left over.
// It only ever uses the spare shelf, so a full shelf is simply a row of books.

import { hashOf, spineOf } from './spine';

const STACK_FROM = 5; // Books a shelf needs before a few of them can lie flat.
const STACK_OF = [2, 3, 2, 3, 3];
const STACK_GAP = 10; // Air between the standing books and the stack.
const STACK_SHIFT = 9; // How far a stacked book can sit out of line.
const LEAN_ROOM = 34; // Spare shelf a book needs before it can tip against its neighbour.
const BOOKEND_ROOM = 26;
export const PROP_ROOM = { plant: 74, camera: 86, clock: 70 };
// What a shelf does with its spare room, in the order shelves appear.
const STYLES = ['stack', 'bookend', 'lean', 'stack', 'lean', 'bookend'];
const PROPS = [null, null, 'plant', 'camera', 'clock', null, null, 'plant'];

export function stackShift(book, place) {
  return place === 0 ? 0 : hashOf(book.id) % (STACK_SHIFT + 1);
}

function pickStack(row, index, gap) {
  const count = STACK_OF[index % STACK_OF.length];
  if (row.books.length < STACK_FROM || row.books.length - count < 3) return null;
  const books = row.books.slice(-count)
    .map(book => ({ book, spine: spineOf(book) }))
    .sort((a, b) => b.spine.height - a.spine.height || b.spine.width - a.spine.width);
  const width = Math.max(...books.map(({ book, spine }, place) => spine.height + stackShift(book, place)));
  const freed = books.reduce((total, { spine }) => total + spine.width + gap, 0);
  const cost = width + STACK_GAP - freed;
  return cost <= row.spare ? { books: books.map(item => item.book), cost } : null;
}

export function arrangeShelf(row, index, gap = 0) {
  const style = STYLES[index % STYLES.length];
  const stacked = style === 'stack' ? pickStack(row, index, gap) : null;
  const stack = stacked ? stacked.books : [];
  const upright = stacked ? row.books.slice(0, row.books.length - stack.length) : row.books;
  let spare = row.spare - (stacked ? stacked.cost : 0);
  const leaning = !stacked && style === 'lean' && row.books.length > 2 && spare >= LEAN_ROOM;
  if (leaning) spare -= LEAN_ROOM;
  const bookend = !stacked && !leaning && spare >= BOOKEND_ROOM;
  if (bookend) spare -= BOOKEND_ROOM;
  const wanted = PROPS[index % PROPS.length];
  // On a stack the object sits on top; on bare shelf it needs floor of its own.
  const prop = wanted && (stacked || spare >= PROP_ROOM[wanted]) ? wanted : null;
  return { upright, stack, leaning, bookend, prop, propOnStack: Boolean(prop && stacked) };
}
