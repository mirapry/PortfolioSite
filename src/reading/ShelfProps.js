import React, { useState } from 'react';

// The few things that share the shelves with the books. They are drawn, not
// photographed, in the same steel, cream and sage as the shelving itself.

const HALF_DAY_SECONDS = 43200;
const HOUR_SECONDS = 3600;

// Gradients every object shares. Rendered once, next to the shelves.
export function ShelfPaints() {
  return (
    <svg className="shelf-paints" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="shelf-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f6ee" /><stop offset=".45" stopColor="#c3c6bd" /><stop offset="1" stopColor="#8b908a" />
        </linearGradient>
        <linearGradient id="shelf-pot" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#bdbcb0" /><stop offset=".3" stopColor="#f7f6ed" /><stop offset=".62" stopColor="#e4e3d8" /><stop offset="1" stopColor="#a9a89c" />
        </linearGradient>
        <linearGradient id="shelf-leaf" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#2f4634" /><stop offset=".6" stopColor="#4d6a4a" /><stop offset="1" stopColor="#6c8760" />
        </linearGradient>
        <linearGradient id="shelf-leaf-back" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#273b2d" /><stop offset="1" stopColor="#47614a" />
        </linearGradient>
        <linearGradient id="shelf-leather" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3c3d" /><stop offset=".5" stopColor="#242628" /><stop offset="1" stopColor="#17181a" />
        </linearGradient>
        <radialGradient id="shelf-glass" cx=".38" cy=".34" r=".8">
          <stop offset="0" stopColor="#4b7480" /><stop offset=".45" stopColor="#1c323b" /><stop offset="1" stopColor="#080d10" />
        </radialGradient>
        <linearGradient id="shelf-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#efe0b4" /><stop offset=".5" stopColor="#b89a5c" /><stop offset="1" stopColor="#806637" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function Plant() {
  return (
    <svg viewBox="0 0 64 106" width="64" height="106">
      <g stroke="#b4bf86" strokeWidth=".8" strokeLinejoin="round">
        <path d="M24 79C19 60 15 40 13 19c8 16 14 38 17 60Z" fill="url(#shelf-leaf-back)" />
        <path d="M36 79c3-21 9-41 15-62 0 24-4 44-8 62Z" fill="url(#shelf-leaf-back)" />
        <path d="M20 79C15 66 11 55 7 45c9 8 15 20 19 34Z" fill="url(#shelf-leaf)" />
        <path d="M40 79c4-13 10-24 17-38-1 16-6 28-11 38Z" fill="url(#shelf-leaf)" />
        <path d="M29 79C26 55 28 28 33 3c5 25 6 53 4 76Z" fill="url(#shelf-leaf)" />
      </g>
      <path d="M12 78h40l-4.6 25.2a2.4 2.4 0 0 1-2.4 1.8H19a2.4 2.4 0 0 1-2.4-1.8Z" fill="url(#shelf-pot)" />
      <rect x="10.5" y="74.5" width="43" height="5.5" rx="1.6" fill="url(#shelf-pot)" />
      <path d="M12.6 80.6h38.8" stroke="#3a3b33" strokeOpacity=".22" strokeWidth="1.2" />
    </svg>
  );
}

function Camera() {
  return (
    <svg viewBox="0 0 76 50" width="76" height="50">
      <rect x="10" y="4.4" width="9" height="4.2" rx="1.2" fill="#9ea29b" />
      <rect x="56" y="3.8" width="12" height="4.8" rx="1.2" fill="#a9ada6" />
      <path d="M26 9l4.4-7h15.2L50 9Z" fill="url(#shelf-steel)" />
      <rect x="2" y="8" width="72" height="40" rx="4" fill="url(#shelf-leather)" />
      <path d="M6 8h64a4 4 0 0 1 4 4v8H2v-8a4 4 0 0 1 4-4Z" fill="url(#shelf-steel)" />
      <path d="M2 44h72a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Z" fill="url(#shelf-steel)" />
      <circle cx="13.5" cy="28" r="1.7" fill="#b4513f" />
      <rect x="57" y="11.4" width="11" height="5" rx="1" fill="#1e2022" fillOpacity=".8" />
      <circle cx="38" cy="30" r="15.4" fill="#1a1b1d" stroke="url(#shelf-steel)" strokeWidth="1.8" />
      <circle cx="38" cy="30" r="11.4" fill="#0d0e0f" stroke="#44474a" strokeWidth=".8" />
      <circle cx="38" cy="30" r="7.6" fill="url(#shelf-glass)" />
      <ellipse cx="35" cy="26.8" rx="2.7" ry="1.5" fill="#fff" fillOpacity=".5" transform="rotate(-32 35 26.8)" />
    </svg>
  );
}

// A desk clock that keeps the visitor's own time: each hand is a slow CSS turn
// started part-way through, so nothing has to tick in JavaScript.
function Clock() {
  const [start] = useState(() => {
    const now = new Date();
    return now.getHours() * HOUR_SECONDS + now.getMinutes() * 60 + now.getSeconds();
  });
  const from = seconds => ({ animationDelay: `-${seconds}s` });
  return (
    <svg viewBox="0 0 56 61" width="54" height="59">
      <path d="M14 50l-3 9.5h6l2.4-7.5ZM42 50l3 9.5h-6l-2.4-7.5Z" fill="#806637" />
      <circle cx="28" cy="28" r="26.5" fill="url(#shelf-brass)" />
      <circle cx="28" cy="28" r="22.5" fill="#faf8ee" stroke="#4a3f25" strokeOpacity=".35" strokeWidth=".8" />
      <circle cx="28" cy="28" r="18.6" fill="none" stroke="#55584e" strokeWidth="2.6" strokeDasharray=".9 8.839" strokeDashoffset=".45" transform="rotate(-90 28 28)" />
      <path className="shelf-clock-hand shelf-clock-hour" style={from(start % HALF_DAY_SECONDS)} d="M28 30V16" stroke="#30312c" strokeWidth="2.1" strokeLinecap="round" />
      <path className="shelf-clock-hand shelf-clock-minute" style={from(start % HOUR_SECONDS)} d="M28 31V10.5" stroke="#30312c" strokeWidth="1.3" strokeLinecap="round" />
      <path className="shelf-clock-hand shelf-clock-second" style={from(start % 60)} d="M28 33V9" stroke="#b4513f" strokeWidth=".7" strokeLinecap="round" />
      <circle cx="28" cy="28" r="1.7" fill="#30312c" />
    </svg>
  );
}

const DRAWINGS = { plant: Plant, camera: Camera, clock: Clock };

export function ShelfProp({ kind, onStack, place }) {
  const Drawing = DRAWINGS[kind];
  if (!Drawing) return null;
  return <span className="shelf-prop" data-kind={kind} data-on={onStack ? 'stack' : 'shelf'} style={{ '--place': place }} aria-hidden="true"><Drawing /></span>;
}
