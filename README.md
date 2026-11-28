# Strait Watch

A live 3D view of ship traffic in Danish waters. A stippled point-cloud overview of the Danish coast shows every ship that AIS currently reports there; clicking a ship flies the camera into a close-up of its strait. A portfolio demo, in the style of Perron, Mylder and the FSD simulator.

- Vocabulary: [GLOSSARY.md](GLOSSARY.md)
- Decisions: [docs/adr/](docs/adr/)
- Specs: issues #1 (terrain, Overview and Close-ups), #2 (live feed worker) and #3 (Vessels in the scene). Their tickets are sub-issues.
- Prototype this grows from: home-repo PR 5 (`prototypes/`), a plain Three.js overview of Danish waters with four strait close-ups.

## Settled (grill-with-docs, 2026-11-28)

- A portfolio demo: free tiers, best-effort uptime, no accounts.
- Its own repo, `marcin-sieradzki/strait-watch`, cloned under home-repo's `repos/`.
- Out of scope for now: the AI chat.
- One repo with npm workspaces: `web` (Next.js), `worker` (aisstream to SSE), `bake` (terrain script) and a shared `ais` package with the message and Vessel types.
- The worker subscribes with the Watch Area as aisstream's server-side box filter, and only to Class A and Class B Position Reports and the two static-data messages (no base stations, aids to navigation or SAR aircraft).
- A Vessel goes Stale after 10 minutes without a Position Report and is removed after 30.
- Web app on Vercel at `strait-watch.marcinsieradzki.com`.
- Vessels are drawn as one instanced low-poly glyph per Vessel Class, in the style of the 3D ship glyphs from design A. They are enlarged in the Overview, shown at true length in a Close-up, and get a short wake whose length follows speed.
- Between Position Reports a Vessel glides along its course and speed (dead reckoning), capped at 60 seconds, and eases to the real position when the next report lands.
- Clicking a Vessel in a Strait flies to that Close-up and opens the Vessel Card. Clicking one outside every Strait centres the Overview on it and opens the card. Esc, a Back button or zooming out returns to the Overview.
- Search by name or MMSI picks a Vessel as if it were clicked. No type filters or lists in v1.
- The worker exposes `/health` with the age of its last aisstream message. The web app shows a Perron notice, "Live feed delayed", when the stream is quiet for more than 60 seconds or SSE drops, and reconnects on its own.
- Work is done when `npm run check` passes (types, lint, unit tests). Vercel deploys `web` from main, and a GitHub Action runs `fly deploy` for the worker when `worker/` or `ais/` change on main. Playwright runs on Marcin's computer.
- A credit line is always visible: "AIS: aisstream.io · Map © OpenStreetMap contributors · Elevation: AWS Terrain Tiles" (OSM's ODbL requires it).
- Phones are supported in v1: a thinner Overview cloud (about a quarter of the points) and the Vessel card as a bottom sheet.

## Repo layout and scripts

Node 22 (`.nvmrc`). npm workspaces, each with its own `typecheck` and `test` scripts that the root runs:

- `ais`: the shared geo module (`ais/src/geo.ts`: UTM 32N projection, scene origin, Watch Area and Strait registry), and later the AIS message and Vessel types.
- `bake`: the terrain bake. It samples DEM heights from AWS Terrain Tiles and land against sea from OSM land polygons (osmdata.openstreetmap.de's split land polygons), caches both in `.cache/bake` (gitignored; the land polygons are about 1 GB unpacked) and writes quantised, gzip-compressed point clouds to `web/public/terrain` (format: `ais/src/terrain-file.ts`). What it bakes: `bake/src/terrain-files.ts`.
- `web`: the Next.js app.

| Script             | What it does                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`      | Runs the web app locally.                                                                                                                    |
| `npm run build`    | Builds the web app for production.                                                                                                           |
| `npm run bake`     | Re-bakes the terrain files; prints each size, fails past 25 MB.                                                                              |
| `npm run check`    | Types, lint, format check and unit tests in every workspace: the bar.                                                                        |
| `npm run test:e2e` | Playwright journeys in `web/e2e` on the production build; on Marcin's computer, after a bake (first run: `npx playwright install chromium`). |

## Deploying

Vercel deploys `web` from main to `strait-watch.marcinsieradzki.com`. The Vercel project's root directory is `web`; Vercel installs the workspaces from the repo root and detects Next.js, so it needs no `vercel.json`.
