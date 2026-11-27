export const GOODREADS_PROFILE = 'https://www.goodreads.com/user/show/191213725-mira-pry';
export const CACHE_KEY = 'mirapry-reading-v1';
export const REFRESH_MS = 10 * 60 * 1000;
const METADATA_MS = 7 * 24 * 60 * 60 * 1000;

const GENRES = [
  ['Graphic novels', /graphic novel|comic book|comics/i],
  ['Mystery & suspense', /myster|thriller|detective|crime fiction|suspense/i],
  ['Fantasy', /fantasy|magic|wizard|dragon|faerie|fairies|witchcraft|mytholog/i],
  ['Science fiction', /science fiction|dystopi|utopi|apocalyp/i],
  ['Romance', /romance|love stories|romantic fiction/i],
  ['Horror', /horror|ghost stories|haunted/i],
  ['Memoir & nonfiction', /nonfiction|non-fiction|memoir|autobiograph|self-help/i],
];

export function normalize(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function goodreadsURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !['www.goodreads.com', 'goodreads.com'].includes(url.hostname)) return null;
    if (!/^\/(book|review)\/show\/\d+/.test(url.pathname)) return null;
    return url.origin + url.pathname;
  } catch { return null; }
}

function coverURL(value) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) return '';
    if (!['i.gr-assets.com', 'images.gr-assets.com', 's.gr-assets.com', 'images-na.ssl-images-amazon.com', 'm.media-amazon.com'].includes(url.hostname)) return '';
    url.protocol = 'https:';
    return url.href.replace(/\._S[XY]\d+_\./, '._SY475_.');
  } catch { return ''; }
}

export function sanitizeBooks(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  return input.slice(0, 1000).flatMap((item) => {
    if (!item || typeof item.title !== 'string' || !item.title.trim()) return [];
    const url = goodreadsURL(item.url);
    if (!url || seen.has(url)) return [];
    seen.add(url);
    const rating = Number(item.rating);
    return [{
      id: url.split('/').pop(), url,
      title: item.title.trim().slice(0, 400),
      author: typeof item.author === 'string' ? item.author.trim().slice(0, 250) : '',
      cover: coverURL(item.cover),
      rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : null,
    }];
  });
}

export function genresFromSubjects(subjects = []) {
  const text = subjects.filter(s => typeof s === 'string').join(' | ');
  const genres = GENRES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  return genres.length ? genres : /fiction|novel/i.test(text) ? ['Fiction'] : [];
}

function metadata(book) {
  return {
    genres: Array.isArray(book.genres) ? book.genres.filter(g => [...GENRES.map(([name]) => name), 'Fiction'].includes(g)) : [],
    pages: Number.isFinite(book.pages) && book.pages > 0 && book.pages < 5000 ? book.pages : null,
    metadataCheckedAt: Number(book.metadataCheckedAt) || 0,
  };
}

export function mergeLibrary(fresh, previous = []) {
  const known = new Map(previous.map(book => [normalize(book.title) + ':' + normalize(book.author), book]));
  return fresh.map(book => ({ ...metadata(known.get(normalize(book.title) + ':' + normalize(book.author)) || {}), ...book }));
}

export function readCache() {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (!saved || !Array.isArray(saved.books) || !Number.isFinite(saved.fetchedAt)) return null;
    return { books: mergeLibrary(sanitizeBooks(saved.books), saved.books), fetchedAt: saved.fetchedAt };
  } catch { return null; }
}

export function saveCache(books, fetchedAt) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ books, fetchedAt })); } catch { /* Storage is optional. */ }
}

export function loadGoodreads(signal) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    const nonce = crypto.randomUUID();
    frame.hidden = true;
    frame.title = 'Goodreads bookshelf data';
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.src = '/reading-widget.html#' + nonce;
    let timer;
    const finish = (error, value) => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      signal.removeEventListener('abort', abort);
      frame.remove();
      if (error) reject(error); else resolve(value);
    };
    const abort = () => finish(new DOMException('Request cancelled', 'AbortError'));
    const receive = (event) => {
      if (event.source !== frame.contentWindow || event.data?.type !== 'mirapry-bookshelf' || event.data.nonce !== nonce) return;
      if (event.data.error || !Array.isArray(event.data.books)) return finish(new Error('Goodreads is unavailable'));
      const books = sanitizeBooks(event.data.books);
      if (event.data.books.length && !books.length) return finish(new Error('Invalid Goodreads response'));
      finish(null, books);
    };
    window.addEventListener('message', receive);
    signal.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => finish(new Error('Goodreads took too long to respond')), 35000);
    if (signal.aborted) abort(); else document.body.appendChild(frame);
  });
}

function titleKey(title) {
  return normalize(title.replace(/\s*\([^)]*\)\s*$/, '').split(':')[0].replace(/^(the|a|an)\s+/i, ''));
}

export function matchMetadata(book, docs) {
  return docs.filter(doc => titleKey(doc.title || '') === titleKey(book.title) &&
    (doc.author_name || []).some(author => normalize(author) === normalize(book.author)))
    .sort((a, b) => (b.subject?.length || 0) - (a.subject?.length || 0))[0];
}

export async function enrichBooks(books, signal) {
  const pending = books.filter(book => Date.now() - book.metadataCheckedAt > METADATA_MS);
  const updates = new Map();
  const quote = value => '"' + value.replace(/["\\]/g, '\\$&') + '"';
  for (let offset = 0; offset < pending.length; offset += 12) {
    if (signal.aborted) throw new DOMException('Request cancelled', 'AbortError');
    const chunk = pending.slice(offset, offset + 12);
    const started = Date.now();
    const query = chunk.map(book => `(title:${quote(book.title.replace(/\s*\([^)]*\)\s*$/, ''))} AND author:${quote(book.author.split(/\s+/).pop())})`).join(' OR ');
    const params = new URLSearchParams({ q: query, fields: 'key,title,author_name,subject,number_of_pages_median', limit: '100' });
    const request = new AbortController();
    const cancel = () => request.abort();
    signal.addEventListener('abort', cancel, { once: true });
    const timeout = setTimeout(cancel, 8000);
    try {
      const response = await fetch('https://openlibrary.org/search.json?' + params, { signal: request.signal });
      if (!response.ok) break;
      const data = await response.json();
      if (!Array.isArray(data.docs)) break;
      for (const book of chunk) {
        const match = matchMetadata(book, data.docs);
        updates.set(book.id, {
          genres: genresFromSubjects(match?.subject),
          pages: match?.number_of_pages_median || null,
          metadataCheckedAt: Date.now(),
        });
      }
    } catch (error) {
      if (signal.aborted) throw error;
      break; // Goodreads books remain available when optional catalog data is down.
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
    }
    if (offset + 12 < pending.length) await new Promise(resolve => setTimeout(resolve, Math.max(0, 1100 - (Date.now() - started))));
  }
  return books.map(book => ({ ...book, ...updates.get(book.id) }));
}

export function filterBooks(books, query, genre, liked) {
  const search = normalize(query);
  return books.filter(book => (!liked || book.rating >= 4) &&
    (!genre || (book.genres || []).includes(genre)) &&
    (!search || normalize(book.title + ' ' + book.author).includes(search)));
}

export function groupBooks(books, capacity) {
  const groups = new Map();
  for (const book of books) {
    const genre = book.genres?.[0] || 'More books';
    if (!groups.has(genre)) groups.set(genre, []);
    groups.get(genre).push(book);
  }
  return [...groups].sort(([a], [b]) => a === 'More books' ? 1 : b === 'More books' ? -1 : a.localeCompare(b))
    .flatMap(([name, items]) => {
      const rows = [];
      for (let offset = 0; offset < items.length; offset += capacity) rows.push({ name, continued: offset > 0, books: items.slice(offset, offset + capacity), key: name + offset });
      return rows;
    });
}
