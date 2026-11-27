import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GOODREADS_PROFILE, REFRESH_MS, enrichBooks, filterBooks, groupBooks, loadGoodreads, mergeLibrary, readCache, saveCache } from './library';
import './Bookshelf.css';

function useLibrary() {
  const [initial] = useState(readCache);
  const [books, setBooks] = useState(initial?.books || []);
  const [fetchedAt, setFetchedAt] = useState(initial?.fetchedAt || 0);
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const current = useRef(books);

  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    let checkedAt = 0;
    const refresh = async () => {
      if (busy || controller.signal.aborted) return;
      busy = true;
      checkedAt = Date.now();
      setStatus(current.current.length ? 'updating' : 'loading');
      try {
        const fresh = await loadGoodreads(controller.signal);
        const merged = mergeLibrary(fresh, current.current);
        const time = Date.now();
        current.current = merged;
        setBooks(merged);
        setFetchedAt(time);
        setStatus('ready');
        saveCache(merged, time);
        const enriched = await enrichBooks(merged, controller.signal);
        if (!controller.signal.aborted) {
          current.current = enriched;
          setBooks(enriched);
          saveCache(enriched, time);
        }
      } catch (error) {
        if (!controller.signal.aborted) setStatus('error');
      } finally { busy = false; }
    };
    const check = () => {
      if (document.visibilityState === 'visible' && Date.now() - checkedAt >= REFRESH_MS) refresh();
    };
    refresh();
    const interval = setInterval(check, REFRESH_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
    };
  }, [attempt]);

  return { books, fetchedAt, status, retry: () => setAttempt(value => value + 1) };
}

const PALETTE = [
  ['#eee7d6', '#39392f'], ['#425b61', '#fff9e8'], ['#805344', '#fff4df'],
  ['#a76c56', '#fff6e4'], ['#73733d', '#fff9dc'], ['#4d644a', '#fffbe5'],
  ['#806b76', '#fff7e7'], ['#353c4b', '#fff5dc'], ['#b59a58', '#302f25'],
  ['#dedbcf', '#3c3d35'], ['#983f3c', '#fff4de'], ['#738d9b', '#172e38'],
];

function bookStyle(book) {
  const hash = [...book.id + book.title].reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 7);
  const [color, ink] = PALETTE[hash % PALETTE.length];
  return {
    '--spine-color': color, '--spine-ink': ink,
    '--spine-width': (22 + (book.pages ? Math.min(14, book.pages / 42) : hash % 13)) + 'px',
    '--spine-height': (book.pages ? 166 + Math.min(73, Math.sqrt(book.pages) * 2.8) : 190 + hash % 47) + 'px',
  };
}

function Rating({ value }) {
  return value ? <span className="shelf-rating" aria-label={`Mira rated this ${value} out of 5 stars`}><span aria-hidden="true">★</span> {value} / 5</span> : null;
}

function Spine({ book }) {
  return (
    <a className="shelf-spine" style={bookStyle(book)} href={book.url} target="_blank" rel="noopener noreferrer"
      aria-label={`${book.title} by ${book.author}${book.rating ? `, rated ${book.rating} out of 5` : ''}. View on Goodreads`}>
      <span className="shelf-spine-grain" aria-hidden="true" />
      <span className="shelf-spine-title" aria-hidden="true">{book.title}</span>
      <span className="shelf-spine-author" aria-hidden="true">{book.author.split(' ').pop()}</span>
      <span className="shelf-preview" aria-hidden="true">
        {book.cover && <img src={book.cover} alt="" loading="lazy" decoding="async" />}
        <strong>{book.title}</strong>
        <span>{book.author}</span>
        <Rating value={book.rating} />
      </span>
    </a>
  );
}

function ShelfView({ books }) {
  const cabinet = useRef(null);
  const [size, setSize] = useState({ columns: 2, capacity: 11 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      const columns = width >= 680 ? 2 : 1;
      const capacity = Math.max(1, Math.floor(((width - (columns - 1) * 24) / columns) / 40));
      setSize(old => old.columns === columns && old.capacity === capacity ? old : { columns, capacity });
    });
    observer.observe(cabinet.current);
    return () => observer.disconnect();
  }, []);
  const rows = useMemo(() => groupBooks(books, size.capacity), [books, size.capacity]);
  return (
    <div className="shelf-cabinet" ref={cabinet} data-columns={size.columns} style={{ '--shelf-columns': size.columns }}>
      <span className="shelf-rail shelf-rail-left" aria-hidden="true" />
      <span className="shelf-rail shelf-rail-middle" aria-hidden="true" />
      <span className="shelf-rail shelf-rail-right" aria-hidden="true" />
      {rows.map(row => (
        <section className="shelf-bay" key={row.key} aria-label={`${row.name}${row.continued ? ', continued' : ''}`}>
          <div className="shelf-books">{row.books.map(book => <Spine key={book.id} book={book} />)}</div>
          <div className="shelf-board" aria-hidden="true" />
          <h3 className="shelf-label">{row.name}{row.continued && <span> · continued</span>}</h3>
        </section>
      ))}
    </div>
  );
}

function ListView({ books }) {
  return (
    <ul className="reading-book-list">
      {books.map(book => (
        <li key={book.id}>
          <a href={book.url} target="_blank" rel="noopener noreferrer" className="reading-book-row">
            {book.cover ? <img src={book.cover} alt={`Cover of ${book.title}`} loading="lazy" decoding="async" /> : <span className="reading-cover-placeholder" aria-hidden="true" />}
            <span className="reading-book-info"><strong>{book.title}</strong><span>{book.author}</span>
              {book.genres?.length > 0 && <span className="reading-book-genre">{book.genres.join(' · ')}</span>}
            </span>
            <Rating value={book.rating} />
            <span className="reading-book-out" aria-hidden="true">↗</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function Bookshelf() {
  const { books, fetchedAt, status, retry } = useLibrary();
  const [view, setView] = useState('shelf');
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [liked, setLiked] = useState(false);
  const genres = useMemo(() => [...new Set(books.flatMap(book => book.genres || []))].sort(), [books]);
  const filtered = useMemo(() => filterBooks(books, query, genre, liked), [books, query, genre, liked]);
  const busy = status === 'loading' || status === 'updating';
  return (
    <section className="reading-library" aria-labelledby="bookshelf-title">
      <header className="reading-library-heading">
        <div><h2 id="bookshelf-title">bookshelf</h2><p>the worlds, people, and ideas I’ve spent time with.</p></div>
        <a href={GOODREADS_PROFILE} target="_blank" rel="noopener noreferrer">on Goodreads ↗</a>
      </header>
      <div className="reading-library-toolbar">
        <div className="reading-view-switch" role="group" aria-label="Bookshelf view">
          <button type="button" aria-pressed={view === 'shelf'} onClick={() => setView('shelf')}>Shelf</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
        </div>
        <div className="reading-library-filters">
          <input type="search" aria-label="Find a book or author" placeholder="find a book or author" value={query} onChange={event => setQuery(event.target.value)} />
          <select aria-label="Filter by genre" value={genre} onChange={event => setGenre(event.target.value)}>
            <option value="">all genres</option>{genres.map(item => <option key={item}>{item}</option>)}
          </select>
          <label className="reading-liked-filter"><input type="checkbox" checked={liked} onChange={event => setLiked(event.target.checked)} />4 stars & up</label>
        </div>
      </div>
      <div className="reading-library-status" role="status">
        <span>{books.length ? `${filtered.length} of ${books.length} books read` : busy ? 'Opening my Goodreads shelf…' : 'My Goodreads shelf'}</span>
        <span>{busy && books.length > 0 ? 'updating…' : ''}</span>
      </div>
      {status === 'error' && <p className="reading-library-error">
        {books.length ? 'Goodreads couldn’t refresh just now. This is the last saved shelf.' : 'The shelf couldn’t load just now. You can still find my books on Goodreads.'}{' '}
        <button type="button" onClick={retry}>try again</button>
      </p>}
      {books.length === 0 && busy ? <div className="reading-shelf-loading" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ height: 130 + (i * 19) % 60 }} />)}</div> :
        filtered.length ? (view === 'shelf' ? <ShelfView books={filtered} /> : <ListView books={filtered} />) : books.length > 0 ?
          <div className="reading-library-empty"><p>No books match those filters.</p><button type="button" onClick={() => { setQuery(''); setGenre(''); setLiked(false); }}>clear filters</button></div> : null}
      <footer className="reading-library-footer">
        <span>Books & ratings from <a href={GOODREADS_PROFILE} target="_blank" rel="noopener noreferrer">Goodreads</a>. Genre metadata from <a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a>, where available.</span>
        {fetchedAt > 0 && <span>checked {new Date(fetchedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
      </footer>
    </section>
  );
}
