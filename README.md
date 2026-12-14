# website-astro-landing

The landing page at [kaianolevine.com](https://kaianolevine.com): one static
page that sends people to the two sites behind it —
[software.kaianolevine.com](https://software.kaianolevine.com) and
[wcs.kaianolevine.com](https://wcs.kaianolevine.com).

Built with [Astro](https://astro.build/) as a fully static site and deployed
to Cloudflare Pages by the fleet's canonical pipeline. It reads no build-time
variables and calls no API.

## Quick start

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs to dist/
npm run preview    # preview the production build
```

Requires Node 22.18+ (`.nvmrc` pins 22; the tests rely on Node's built-in
type stripping).

No environment file is needed: `.env.example` lists the names the site reads,
which today are none.

## Tests

```bash
npm run test:unit                 # the destinations data (src/data/destinations.ts)
npm run build && npm run test:e2e # the built page in dist/
SITE_URL=https://kaianolevine.com npm run test:e2e   # a deployed site
```

`test:e2e` reads `dist/` unless `SITE_URL` is set; CI's `smoke` job runs it
against the environment it just deployed. There is no integration or contract
suite: the page has no services or API to meet.

## Layout

```
src/
├── data/destinations.ts  the two destinations and the GitHub link — change them here
├── layouts/Base.astro    head, meta, fonts
├── pages/index.astro     the page
└── styles/global.css     the whole design: one type pairing, two accents
public/                   favicon, robots.txt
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
