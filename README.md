# website-astro-landing

The landing page at [kaianolevine.com](https://kaianolevine.com): one static
page that sends people to the two sites behind it —
[software.kaianolevine.com](https://software.kaianolevine.com) and
[wcs.kaianolevine.com](https://wcs.kaianolevine.com).

The same site serves two unlisted pages, each at its own address:

- `/libby` at [libby.kaianolevine.com](https://libby.kaianolevine.com): Libby's
  page — her name, her text and her booking, and nothing else.
- `/links` at [links.kaianolevine.com](https://links.kaianolevine.com): a list
  of links, in a column for each `group` the links name; the columns wrap to fit
  the screen.

Both carry noindex and are linked from nowhere. They read their content from
api-kaianolevine-com in the browser (`GET /v1/pages/{page}`), so changing it
there needs no rebuild; /libby books through the same API
(`/v1/booking/types/libby-convention-{20,40,60}/*`: her three lengths, offered
as one booking, paid by card through Stripe or at the appointment).
`functions/_middleware.js` serves each page at its subdomain's root.

Built with [Astro](https://astro.build/) as a static site and deployed to
Cloudflare Pages by the fleet's canonical pipeline.

## Quick start

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs to dist/
npm run preview    # preview the production build
```

Requires Node 22.18+ (`.nvmrc` pins 22; the tests rely on Node's built-in
type stripping).

A build needs `PUBLIC_API_URL` and `PUBLIC_TURNSTILE_SITE_KEY` (see
`.env.example`); `astro dev` runs without them.

## Tests

```bash
npm run test:unit                 # data, page content, booking logic, the subdomain middleware
npm run build && npm run test:e2e # the built pages in dist/
SITE_URL=https://kaianolevine.com npm run test:e2e   # a deployed site
npm run test:browser              # /libby and /links in Chrome, against a stub API
CONTRACT_API_URL=https://dev-api.kaianolevine.com npm run test:contract
```

`test:e2e` reads `dist/` unless `SITE_URL` is set; CI's `smoke` job runs it
against the environment it just deployed. `test:browser` builds against a
stub API and drives the unlisted pages in Chrome (`CHROME_PATH`, else the
installed Chrome), booking from /libby with the API and Turnstile stubbed, so
nothing is booked. `test:contract` checks what the pages read and send against
the development API; it only reads, and never runs against production.

## Layout

```
src/
├── data/destinations.ts  the two destinations and the GitHub link — change them here
├── layouts/Base.astro    the landing page's head, meta, fonts
├── layouts/Bare.astro    the unlisted pages' head: noindex, their own canonical
├── lib/pages.ts          an unlisted page's content from the API
├── lib/booking.ts        open times and booking through the API
├── pages/index.astro     the landing page
├── pages/libby.astro     Libby's page and booking
├── pages/links.astro     the links page
├── pages/404.astro       any address the site does not have
├── styles/global.css     the landing page's design: one type pairing, two accents
└── styles/bare.css       the unlisted pages' design (Tailwind, theirs alone)
functions/_middleware.js  each unlisted page at its subdomain's root
public/                   icons, share images (assets/og/), robots.txt, sitemap.xml
```

## Design

The eight-count across the top marks the 1 in the software site's amber and
the 5 in the West Coast Swing site's green; each card carries the same colour
as the site it opens. Type is one pairing throughout — Instrument Serif for
the name and card titles, IBM Plex Mono for everything else.

## Deploying

`ci.yml` runs the canonical pipeline from `mini-app-polis/.github` (profile
`astro-site`): a push to `dev` deploys the dev site, a push to `main` releases
(semantic-release, conventional commits) and deploys production. The Pages
project, its domains and the `SITE_URL_*` repository variables are managed in
`mini-app-polis/infra`.
