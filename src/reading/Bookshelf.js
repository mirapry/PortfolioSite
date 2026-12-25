import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { GOODREADS_PROFILE, REFRESH_MS, coverAt, enrichBooks, filterBooks, groupBooks, loadGoodreads, mergeLibrary, readCache, saveCache } from './library';
import { collectArt, readArt } from './coverArt';
import { spineOf } from './spine';
import { arrangeShelf, stackShift } from './arrange';
import { ShelfPaints, ShelfProp } from './ShelfProps';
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

function useCoverArt(books) {
  const [art, setArt] = useState(readArt);
  const known = useRef(art);
  const covers = useMemo(() => [...new Set(books.map(book => book.cover).filter(Boolean))].join('\n'), [books]);
  useEffect(() => {
    if (!covers) return undefined;
    const controller = new AbortController();
    collectArt(covers.split('\n'), known.current, controller.signal, (next) => {
      known.current = next;
      setArt(next);
    });
    return () => controller.abort();
  }, [covers]);
  return art;
}

function Rating({ value }) {
  return value ? <span className="shelf-rating" aria-label={`Mira rated this ${value} out of 5 stars`}><span aria-hidden="true">★</span> {value} / 5</span> : null;
}

const MARKS = {
  ring: <><circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" strokeWidth="1.1" /><circle cx="6" cy="6" r="1.5" fill="currentColor" /></>,
  diamond: <path d="M6 .8 11.2 6 6 11.2.8 6Z" fill="none" stroke="currentColor" strokeWidth="1.1" />,
  bars: <path d="M1.5 3h9M1.5 6h9M1.5 9h9" fill="none" stroke="currentColor" strokeWidth="1.2" />,
};

function Preview({ book, spine }) {
  const details = [book.year, book.pages && `${book.pages} pages`].filter(Boolean).join(' · ');
  return (
    <span className="shelf-preview" aria-hidden="true">
      <span className="shelf-book">
        <span className="shelf-book-volume">
          <span className="shelf-book-side"><span>{spine.title.text}</span></span>
          {book.cover ? <img className="shelf-book-front" src={book.cover} alt="" decoding="async" referrerPolicy="no-referrer" /> :
            <span className="shelf-book-front shelf-book-blank">{book.title}</span>}
        </span>
      </span>
      <strong>{book.title}</strong>
      <span>{book.author}</span>
      {details && <span className="shelf-preview-details">{details}</span>}
      <Rating value={book.rating} />
    </span>
  );
}

const Spine = memo(function Spine({ book, art, place, leaning, flat, shift }) {
  // The large cover is only requested once someone reaches for the book.
  const [opened, setOpened] = useState(false);
  const spine = useMemo(() => spineOf(book, art), [book, art]);
  const style = useMemo(() => ({ ...spine.style, '--place': place, '--stack-shift': (shift || 0) + 'px' }), [spine, place, shift]);
  const open = () => setOpened(true);
  return (
    <a className="shelf-spine" style={style} href={book.url} target="_blank" rel="noopener noreferrer"
      data-binding={spine.binding} data-bands={spine.bands} data-lines={spine.title.lines}
      data-leaning={leaning || undefined} data-flat={flat || undefined}
      onPointerEnter={open} onFocus={open}
      aria-label={`${book.title} by ${book.author}${book.rating ? `, rated ${book.rating} out of 5` : ''}. View on Goodreads`}>
      <span className="shelf-spine-body" aria-hidden="true">
        <span className="shelf-spine-bands" />
        <span className="shelf-spine-title">{spine.title.text}</span>
        <span className="shelf-spine-foot">
          <span className="shelf-spine-author">{book.author.split(' ').pop()}</span>
          {MARKS[spine.mark] && <svg className="shelf-spine-mark" viewBox="0 0 12 12">{MARKS[spine.mark]}</svg>}
        </span>
      </span>
      {opened && <Preview book={book} spine={spine} />}
    </a>
  );
});

const BAY_GAP = 24;
const BAY_INSET = 6;
const SPINE_GAP = 2;
const TWO_BAYS_FROM = 680;
const SHELVING_MARGIN = '0px 0px -70px 0px'; // A shelf fills once it is properly on screen.
const shelfWidth = book => spineOf(book).width + SPINE_GAP;

// One shelf. Its books are put up the first time it scrolls into view.
function Bay({ row, index, art }) {
  const bay = useRef(null);
  const [shelved, setShelved] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (shelved) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) setShelved(true);
    }, { rootMargin: SHELVING_MARGIN });
    observer.observe(bay.current);
    return () => observer.disconnect();
  }, [shelved]);
  const plan = useMemo(() => arrangeShelf(row, index, SPINE_GAP), [row, index]);
  const standing = plan.upright.length;
  const last = standing + plan.stack.length;
  const prop = plan.prop && <ShelfProp kind={plan.prop} onStack={plan.propOnStack} place={last + 1} />;
  return (
    <section className="shelf-bay" ref={bay} data-waiting={shelved ? undefined : ''} aria-label={`${row.name}${row.continued ? ', continued' : ''}`}>
      <div className="shelf-books">
        {plan.upright.map((book, place) => (
          <Spine key={book.id} book={book} art={art[book.cover]} place={place} leaning={plan.leaning && place === standing - 1} />
        ))}
        {plan.bookend && <span className="shelf-bookend" style={{ '--place': standing }} aria-hidden="true" />}
        {plan.stack.length > 0 && <div className="shelf-stack">
          {plan.stack.map((book, place) => (
            <Spine key={book.id} book={book} art={art[book.cover]} place={standing + place} flat shift={stackShift(book, place)} />
          ))}
          {plan.propOnStack && prop}
        </div>}
        {!plan.propOnStack && prop}
      </div>
      <div className="shelf-board" aria-hidden="true" />
      <h3 className="shelf-label">{row.name}{row.continued && <span> · continued</span>}</h3>
    </section>
  );
}

function ShelfView({ books, art }) {
  const cabinet = useRef(null);
  const [size, setSize] = useState({ columns: 2, capacity: 440 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      const columns = width >= TWO_BAYS_FROM ? 2 : 1;
      const capacity = Math.max(60, Math.floor((width - (columns - 1) * BAY_GAP) / columns) - BAY_INSET);
      setSize(old => old.columns === columns && old.capacity === capacity ? old : { columns, capacity });
    });
    observer.observe(cabinet.current);
    return () => observer.disconnect();
  }, []);
  const rows = useMemo(() => groupBooks(books, size.capacity, shelfWidth), [books, size.capacity]);
  return (
    <div className="shelf-cabinet" ref={cabinet} data-columns={size.columns} style={{ '--shelf-columns': size.columns }}>
      <ShelfPaints />
      <span className="shelf-rail shelf-rail-left" aria-hidden="true" />
      <span className="shelf-rail shelf-rail-middle" aria-hidden="true" />
      <span className="shelf-rail shelf-rail-right" aria-hidden="true" />
      {rows.map((row, index) => <Bay key={row.key} row={row} index={index} art={art} />)}
    </div>
  );
}

const LIST_COVER_HEIGHT = 160;

function ListView({ books }) {
  return (
    <ul className="reading-book-list">
      {books.map(book => (
        <li key={book.id}>
          <a href={book.url} target="_blank" rel="noopener noreferrer" className="reading-book-row">
            {book.cover ? <img src={coverAt(book.cover, LIST_COVER_HEIGHT)} alt={`Cover of ${book.title}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="reading-cover-placeholder" aria-hidden="true" />}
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
  const filtered = useMemo(() => filterBooks(books, query), [books, query]);
  const art = useCoverArt(books);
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
        <div className="reading-library-search">
          <input type="search" aria-label="Find a book or author" placeholder="find a book or author" value={query} onChange={event => setQuery(event.target.value)} />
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
        filtered.length ? (view === 'shelf' ? <ShelfView books={filtered} art={art} /> : <ListView books={filtered} />) : books.length > 0 ?
          <div className="reading-library-empty"><p>No books match that search.</p><button type="button" onClick={() => setQuery('')}>clear search</button></div> : null}
      <footer className="reading-library-footer">
        <span>Books & ratings from <a href={GOODREADS_PROFILE} target="_blank" rel="noopener noreferrer">Goodreads</a>. Genre metadata from <a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a>, where available.</span>
        {fetchedAt > 0 && <span>checked {new Date(fetchedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
      </footer>
    </section>
  );
}
