# Mira Pry — portfolio site

Personal portfolio site for Mira Pry, built with Create React App and React Router 7.

## Layout

```
src/                      React components and stylesheets
public/
  MiraScreaming.png               home page illustration
  stickers/                       clickable home-page stickers
  photo-blog/                     /photos gallery   — name_location_date.jpg, sorted newest first
  face-drawings/                  /drawings gallery
  art/                            /mixedmedia gallery
  photoshoot-portfolio/           /book-photoshoot slideshow
  other-assets/                   resume PDF, posters, gated paper, /hopes-for-technology slides
  manifest.json, robots.txt, sitemap.xml, favicon.ico
.env.local                REACT_APP_RESEARCH_PAPER_PASSWORD (gates /cibsr-paper; baked in at build time)
```

## Routes

`/`, `/engineering`, `/research`, `/advocacy`, `/thoughts`, `/art`, `/ballgame`, `/photos`, `/drawings`,
`/mixedmedia`, `/articles`, `/questions`, `/books`, `/reading`, `/travel`, `/resume`, `/mchri`, `/press`,
`/book-photoshoot`, `/cibsr-paper`, `/hopes-for-technology`, `/chatgpt-26`,
`/what-we-miss` (redirects to `/hopes-for-technology`), and a catch-all 404.

## Run

```
npm install
cp .env.local.example .env.local   # then set the password
npm start            # dev server
npm run build        # production build -> build/
npx serve -s build   # serve the build with SPA fallback
```

`/book-photoshoot` loads the Calendly inline widget from assets.calendly.com at runtime.
`/reading` loads its live bookshelf from Goodreads and Open Library. Other site
content is local.

## Live reading shelf

The bookshelf below the `/reading` introduction is a static React interface.
It reads Mira's public Goodreads bookshelf widget in `public/reading-widget.html`,
inside a hidden iframe with `sandbox="allow-scripts"` and a restrictive CSP.
Third-party JavaScript cannot access the portfolio page. Widget HTML is captured
and parsed in an inert template, and only validated book data crosses the frame
boundary. No Goodreads API key, login, server, or deployment is needed for changes
to her read shelf and ratings.

Each visit checks Goodreads again; an open, visible reading page also checks every
10 minutes. A browser cache makes return visits quick and preserves the last
successful shelf during an outage. Goodreads controls its own upstream caching.
Open Library supplies optional genre subjects and page counts matched by title
and author, cached for seven days. Books without matching subjects stay under
“More books”; catalog data never supplies Mira's reading status or ratings.

Shelf and list views share search, genre, and four-stars-and-up filters. Cover
previews are available on hover and keyboard focus. The layout measures available
space and repacks shelves when the page width changes. Run `npm test --
--watchAll=false --runInBand` to check data validation and the widget bridge.

## Frozen reference at `/template`

`/template` preserves the production site as captured on November 25, 2026,
before changes to the main site. It has its own saved JavaScript, CSS, images,
documents, and favicon in `public/template/`. Internal navigation stays within
`/template/`, and every existing page has a saved HTML entry for direct loads
and refreshes. `public/template/snapshot.json` records the original commit,
routes, and file hashes.

Edit the main site in `src/` and `public/`, keeping `public/template/` unchanged.
The reference is already built and does not import main-site components or
assets. Normal development and production builds preserve it as static files.
Google Fonts and the Calendly widget keep their existing external services.

## Automatic deployment

This is the production repository: `mirapry/PortfolioSite`. Its `main` branch is
connected to the Cloudflare Workers build for `portfoliosite`. Pushing changes
to `main` triggers that build and deployment to mirapry.com. `npm run build`
copies `public/template/` into `build/template/`, so the reference is deployed
alongside the main site without being regenerated.

Use `npm start` for local development. Commit and push changes to `main` when
ready to publish, then check the **Workers Builds: portfoliosite** GitHub check
for the deployment result.
