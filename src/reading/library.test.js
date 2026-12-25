import fs from 'fs';
import path from 'path';
import { filterBooks, genresFromSubjects, groupBooks, loadGoodreads, matchMetadata, mergeLibrary, sanitizeBooks } from './library';

const sample = { title: 'A Book', author: 'An Author', url: 'https://www.goodreads.com/review/show/123?utm_source=widget', cover: 'https://i.gr-assets.com/images/books/1/456._SX50_.jpg', rating: 2.5 };

test('accepts source ratings and cover data, rejecting unsafe links and unrelated image hosts', () => {
  const books = sanitizeBooks([sample, { ...sample, url: 'javascript:alert(1)' }, { ...sample, url: 'https://evil.example/review/show/9' }]);
  expect(books).toHaveLength(1);
  expect(books[0]).toMatchObject({ rating: 2.5, url: 'https://www.goodreads.com/review/show/123', cover: 'https://i.gr-assets.com/images/books/1/456._SY475_.jpg' });
  expect(sanitizeBooks([{ ...sample, cover: 'https://evil.example/tracker.png', rating: 900 }])[0]).toMatchObject({ cover: '', rating: null });
});

test('live refresh replaces ratings and removals while retaining matched genre metadata', () => {
  const previous = [{ ...sanitizeBooks([sample])[0], genres: ['Fantasy'], metadataCheckedAt: 123 }, { id: 'removed', title: 'Removed', author: 'Other' }];
  const updated = mergeLibrary(sanitizeBooks([{ ...sample, rating: 4.5 }]), previous);
  expect(updated).toHaveLength(1);
  expect(updated[0]).toMatchObject({ rating: 4.5, genres: ['Fantasy'], metadataCheckedAt: 123 });
});

test('does not attach metadata from a different author or invent a genre when subjects are missing', () => {
  const docs = [{ title: 'A Book', author_name: ['Someone Else'], subject: ['Fantasy'] }, { title: 'A Book', author_name: ['An Author'], subject: ['Mystery fiction'] }];
  expect(matchMetadata(sample, docs)).toBe(docs[1]);
  expect(matchMetadata(sample, docs.slice(0, 1))).toBeUndefined();
  expect(genresFromSubjects()).toEqual([]);
  expect(genresFromSubjects(['Fantasy fiction', 'Magic'])).toContain('Fantasy');
});

test('searches accent-insensitive title/author, includes every rating and fits shelf capacity', () => {
  const books = [
    { ...sample, id: '1', title: 'Élan', genres: ['Fantasy'], rating: 4.5 },
    { ...sample, id: '2', title: 'Other', genres: ['Fantasy'], rating: 2.5 },
    { ...sample, id: '3', title: 'Third', genres: [], rating: null },
  ];
  expect(filterBooks(books, 'elan')).toHaveLength(1);
  expect(filterBooks(books, '')).toHaveLength(3);
  const rows = groupBooks(books, 1);
  expect(rows.every(row => row.books.length <= 1)).toBe(true);
  expect(rows.reduce((count, row) => count + row.books.length, 0)).toBe(3);
});

test('only accepts the expected sandbox window and nonce', async () => {
  const oldCrypto = global.crypto;
  global.crypto = { randomUUID: () => 'test-nonce' };
  const controller = new AbortController();
  const pending = loadGoodreads(controller.signal);
  const frame = document.querySelector('iframe[title="Goodreads bookshelf data"]');
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
  const source = frame.contentWindow;
  let resolved = false;
  pending.then(() => { resolved = true; });
  window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'mirapry-bookshelf', nonce: 'test-nonce', books: [sample] } }));
  window.dispatchEvent(new MessageEvent('message', { source, data: { type: 'mirapry-bookshelf', nonce: 'wrong', books: [sample] } }));
  await Promise.resolve();
  expect(resolved).toBe(false);
  window.dispatchEvent(new MessageEvent('message', { source, data: { type: 'mirapry-bookshelf', nonce: 'test-nonce', books: [sample] } }));
  await expect(pending).resolves.toHaveLength(1);
  expect(document.body.contains(frame)).toBe(false);
  global.crypto = oldCrypto;
});

test('the isolated widget bridge extracts half-star ratings and text without rendering third-party HTML', () => {
  const html = fs.readFileSync(path.join(process.cwd(), 'public/reading-widget.html'), 'utf8');
  const code = html.match(/<script>([\s\S]+)<\/script>/)[1];
  const oldWrite = document.write;
  const oldWriteln = document.writeln;
  let script;
  const append = jest.spyOn(document.head, 'appendChild').mockImplementation(node => { script = node; return node; });
  const post = jest.spyOn(window, 'postMessage').mockImplementation(() => {});
  try {
    // This evaluates our own bridge source, never downloaded Goodreads JavaScript.
    window.eval(code);
    document.write(`<div class="gr_custom_container_"><div class="gr_custom_each_container_">
      <div class="gr_custom_title_"><a href="https://www.goodreads.com/review/show/123">A &amp; B</a></div>
      <div class="gr_custom_author_"><a>An Author</a></div>
      <div class="gr_custom_book_container_"><img src="https://i.gr-assets.com/books/1/456._SX50_.jpg"></div>
      <div class="gr_custom_rating_"><img src="gr_flat_red_star_active.png"><img src="gr_flat_red_star_active.png"><img src="gr_flat_red_star_50pct.png"><img src="gr_flat_red_star_inactive.png"></div>
      </div></div>`);
    script.onload();
    expect(post.mock.calls[0][0].books[0]).toMatchObject({ title: 'A & B', author: 'An Author', rating: 2.5 });
    expect(document.querySelector('.gr_custom_container_')).toBeNull();
  } finally {
    document.write = oldWrite;
    document.writeln = oldWriteln;
    append.mockRestore();
    post.mockRestore();
  }
});

test('packs shelves by width and never strands a single book on a shelf', () => {
  const books = Array.from({ length: 7 }, (_, index) => ({ id: String(index), title: `Book ${index}`, author: 'A', genres: ['Fantasy'] }));
  const rows = groupBooks(books, 100, () => 30);
  expect(rows).toHaveLength(3);
  expect(Math.min(...rows.map(row => row.books.length))).toBe(2);
  expect(rows.map(row => row.continued)).toEqual([false, true, true]);
  expect(rows.every(row => row.books.length * 30 + row.spare === 100)).toBe(true);
  expect(rows.flatMap(row => row.books)).toEqual(books);
  expect(groupBooks(books.slice(0, 1), 10, () => 30)[0].books).toHaveLength(1);
});

test('keeps the publication year and only a plausible one', () => {
  const fresh = sanitizeBooks([sample]);
  const saved = { ...fresh[0], genres: ['Fantasy'], pages: 640, year: 2023, metadataVersion: 2 };
  expect(mergeLibrary(fresh, [saved])[0]).toMatchObject({ year: 2023, pages: 640, metadataVersion: 2 });
  expect(mergeLibrary(fresh, [{ ...saved, year: 12 }])[0].year).toBeNull();
  expect(mergeLibrary(fresh, [{ ...saved, metadataVersion: undefined }])[0].metadataVersion).toBe(1);
});
