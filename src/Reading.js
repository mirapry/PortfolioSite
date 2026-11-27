import React, { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import './App.css';
import Bookshelf from './reading/Bookshelf';

function Reading() {
  const introduction = useRef(null);

  useLayoutEffect(() => {
    const element = introduction.current;
    const measure = () => {
      element.parentElement.style.setProperty('--reading-intro-height', `${element.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="App reading-page">
      <div className="center-container">
        <div className="subpage-container" ref={introduction}>
          <h1 className="subpage-header">reading</h1>
          <div className="subpage-text reading-text">
            <p>
              I love stories for a similar reason that I love photographing people:
              everyone has a whole world going on inside them. Reading lets me
              spend a little longer in someone else’s. I’m drawn to characters
              I can get attached to, complicated relationships, and worlds that
              make me curious enough to keep turning the page.
            </p>
            <p>
              My shelves lean toward fantasy, young-adult fiction, and mysteries.
              There’s room for Rick Riordan’s adventures, the worlds of{' '}
              <em>Divergent</em> and <em>Shatter Me</em>, and the puzzles of{' '}
              <em>The Naturals</em>. I also have a soft spot for stories about
              love and loss, like <em>If He Had Been With Me</em>. Different
              kinds of stories, but often the same pull: people figuring out
              who they are and what they mean to one another.
            </p>
            <p>
              You can wander through my shelves and see what I’m reading on{' '}
              <a
                href="https://www.goodreads.com/user/show/191213725-mira-pry"
                className="subpage-text-link"
                target="_blank"
                rel="noopener noreferrer"
              >
                Goodreads
              </a>.
            </p>
          </div>
          <Link to="/" className="subpage-back" aria-label="Back to home">&#8592;</Link>
        </div>
      </div>
      <Bookshelf />
    </div>
  );
}

export default Reading;
