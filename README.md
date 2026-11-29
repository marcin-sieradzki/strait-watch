# Strait Watch

A live 3D view of ship traffic in Danish waters. A flat, dark map of the Danish coast, tilted to a misty horizon, shows every ship that AIS currently reports there as a small 3D model; clicking a ship flies the camera into a close-up of its strait. A portfolio demo, in the style of Perron, Mylder and the FSD simulator.

- Vocabulary: [GLOSSARY.md](GLOSSARY.md)
- Decisions: [docs/adr/](docs/adr/)
- Specs: issues #1 (Overview and Close-ups, first as a point cloud), #2 (live feed worker), #3 (Vessels in the scene) and #24 (the flat map). Their tickets are sub-issues.
- Prototype this grows from: home-repo PR 5 (`prototypes/`), a plain Three.js overview of Danish waters with four strait close-ups.

## How it works

![Strait Watch architecture: aisstream.io over a WebSocket into one Fly.io worker (Live source, Vessel Registry, Broadcaster), SSE to each browser's Feed Client, Vessel Store and views; Upstash Redis as a warm-start cache; GitHub main deploys the worker through a GitHub Action and the web app through Vercel.](docs/architecture.svg)

One worker on Fly.io holds the only aisstream connection and keeps a Vessel Registry of every ship in the Watch Area. It streams the registry to every browser over Server-Sent Events: a snapshot on connect, then a batch at most once a second and a heartbeat every 15 seconds. Upstash Redis only lets a restarted worker show ships at once. Vercel serves the Next.js app and the baked land; the browser draws the map and the ships. More in [docs/architecture.md](docs/architecture.md).

## Settled (grill-with-docs, 2026-11-28)

- A portfolio demo: free tiers, best-effort uptime, no accounts.
- Its own repo, `marcin-sieradzki/strait-watch`, cloned under home-repo's `repos/`.
- Out of scope for now: the AI chat.
- One repo with npm workspaces: `web` (Next.js), `worker` (aisstream to SSE), `bake` (land script) and a shared `ais` package with the message and Vessel types.
- The worker subscribes with the Watch Area as aisstream's server-side box filter, and only to Class A and Class B Position Reports and the two static-data messages (no base stations, aids to navigation or SAR aircraft).
- A Vessel goes Stale after 10 minutes without a Position Report and is removed after 30.
- Web app on Vercel at `strait-watch.marcinsieradzki.com`.
- Vessels are drawn as one instanced low-poly glyph per Vessel Class, in the style of the 3D ship glyphs from design A. They are enlarged in the Overview (at least 14 px long) and in a Close-up (at least 20 px), and get a short wake whose length follows speed.
- Between Position Reports a Vessel glides along its course and speed (dead reckoning), capped at 60 seconds, and eases to the real position when the next report lands.
- Clicking a Vessel in a Strait flies to that Close-up and opens the Vessel Card. Clicking one outside every Strait centres the Overview on it and opens the card. Esc, a Back button or zooming out returns to the Overview.
- Search by name or MMSI picks a Vessel as if it were clicked. No type filters or lists in v1.
- The worker exposes `/health` with the age of its last aisstream message. The web app shows a notice, "Live feed delayed", when the stream is quiet for more than 60 seconds or SSE drops, and reconnects on its own.
- Work is done when `npm run check` passes (types, lint, unit tests). Vercel deploys `web` from main, and a GitHub Action runs `fly deploy` for the worker when `worker/` or `ais/` change on main. Playwright runs on Marcin's computer.
- A credit line is always visible: "AIS: aisstream.io · Map © OpenStreetMap contributors" (OSM's ODbL requires it).
- A top bar holds the count of Vessels reporting, the Strait buttons (Overview, Øresund, Storebælt, Lillebælt, Skagen; a ui-sdk segmented control, the current one checked), the search and a dark mode switch; on a phone the Strait buttons are a ui-sdk Select. The UI is ui-sdk on Perron's tokens (ADR 0013), and the whole page, map and ships included, has a light and a dark theme: it follows the system until the visitor picks one.
- Phones are supported in v1: the same flat map, and the Vessel card as a bottom sheet.

## Repo layout and scripts

Node 22 (`.nvmrc`). npm workspaces, each with its own `typecheck` and `test` scripts that the root runs:

- `ais`: the shared geo module (`ais/src/geo.ts`: UTM 32N projection, scene origin, Watch Area and Strait registry), the Land Shape file format (`ais/src/land-shape-file.ts`) and the worker's wire format (`ais/src/wire.ts`: the Vessel record and the `snapshot` and `batch` events).
- `bake`: the land bake (ADR 0012). It reads OSM land polygons (osmdata.openstreetmap.de's split land polygons, cached in `.cache/bake`, gitignored, about 1 GB unpacked), clips, unions, simplifies and triangulates them with `polygon-clipping` and `earcut`, and writes gzip-compressed Land Shape files to `web/public/land` (format: `ais/src/land-shape-file.ts`). What it bakes: `bake/src/land-files.ts` (the Overview reaches about 150 km past the Watch Area on every side, and the web app fades its land out across that margin, so its cut never shows). Until the land is baked, the web app draws the sea alone, and a Close-up whose file is missing shows the Overview's land alone. The web app decodes each file on the main thread as it arrives (`web/src/land`): it is a ready triangle mesh, so there is no work worth a Web Worker.
- `web`: the Next.js app. Its Feed Client (`web/src/feed`) reads the worker's SSE stream from `NEXT_PUBLIC_FEED_URL` into a Vessel Store; with the variable unset a production build reads the live worker at `https://strait-watch-worker.fly.dev`, while `npm run dev` reads nothing (`npm run dev:local` sets the variable to its local worker). The Vessel Layer (`web/src/vessels`) draws the store as one instanced mesh per Vessel Class.
- `worker`: the live feed worker (spec #2). It feeds a Vessel Registry from aisstream when `AISSTREAM_API_KEY` is set, and otherwise replays a Capture, and streams it over SSE at `GET /events`; `GET /health` always answers 200 with `lastMessageAgeMs`, `vessels` and `clients`. Past `MAX_CLIENTS` browsers (default 500), `/events` answers 503. Logs are JSON lines on stdout. Run it locally with `npm run dev:worker` (no API key; `CAPTURE`, `SPEED`, `LOOP` and `PORT` env vars pick the Capture, the replay speed, whether it loops (default on, `LOOP=0` plays once) and the port, default 8080). To record a Capture, copy `worker/.env.example` to `worker/.env` (gitignored), put `AISSTREAM_API_KEY=<key>` in it, then run `npm run record --workspace worker -- --minutes 10 --out src/fixtures/watch-area.ndjson`. `dev:worker` and `record` load `worker/.env` when it exists. With `NODE_ENV=production` (as on Fly.io) and no key, the worker exits instead of replaying a Capture. With `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` set, it saves the registry to Redis every 30 seconds and loads it on start (ADR 0008), under `WARM_START_KEY` (default `strait-watch:registry`); without them the warm start is off.

| Script               | What it does                                                                                                                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`        | Runs the web app locally.                                                                                                                                                                                                                    |
| `npm run dev:worker` | Runs the worker locally, replaying a Capture.                                                                                                                                                                                                |
| `npm run dev:local`  | Runs the web app against a local worker replaying the committed Capture of the Watch Area, with no API key (`FEED_PORT`, `SPEED`).                                                                                                           |
| `npm run build`      | Builds the web app for production.                                                                                                                                                                                                           |
| `npm run bake`       | Re-bakes the land files; prints each size, fails past 25 MB.                                                                                                                                                                                 |
| `npm run check`      | Types, lint, format check and unit tests in every workspace: the bar.                                                                                                                                                                        |
| `npm run test:e2e`   | Playwright journeys in `web/e2e` on the production build; on Marcin's computer, after a bake (first run: `npx playwright install chromium`). Pass Playwright flags through the workspace: `npm run test:e2e --workspace web -- --trace off`. |

## Deploying

Vercel deploys `web` from main to `strait-watch.marcinsieradzki.com`. The Vercel project's root directory is `web`; Vercel installs the workspaces from the repo root and detects Next.js, so it needs no `vercel.json`.

### Deploying the worker

The worker runs on Fly.io as one 256 MB `shared-cpu-1x` Machine in Stockholm (`arn`) that never stops (ADR 0007), at `https://strait-watch-worker.fly.dev`. `worker/fly.toml` holds its settings and `worker/Dockerfile` builds it from the repo root: `npm run build --workspace worker` bundles the worker and `ais` with esbuild into `worker/dist/main.mjs`. The **Deploy worker** GitHub Action (`.github/workflows/deploy-worker.yml`) runs the `ais` and worker tests and then `fly deploy` on every push to main that touches `worker/`, `ais/`, `package-lock.json` or the workflow itself. `worker/src/deploy-config.test.ts` fails if the Machine count, region, auto-stop, health check or path filters drift.

Always deploy with `--ha=false`: by default `fly deploy` starts two Machines, and two workers would hold two of aisstream's three connections and split the audience. The app name lives only in `worker/fly.toml` (`app = "strait-watch-worker"`); if it is taken, change it there and in the URLs below.

One-time setup, from the repo root on Marcin's computer:

1. `fly apps create strait-watch-worker`
2. `fly secrets set -a strait-watch-worker AISSTREAM_API_KEY=… UPSTASH_REDIS_REST_URL=… UPSTASH_REDIS_REST_TOKEN=…`. The Upstash values are the FSD simulator's database, which the worker shares under its own key (ADR 0008). The aisstream key lives in this Fly secret and in Marcin's gitignored `worker/.env`, never in the repo or the web bundle.
3. `fly deploy . --config worker/fly.toml --dockerfile worker/Dockerfile --remote-only --ha=false`, then check `curl https://strait-watch-worker.fly.dev/health` shows a small `lastMessageAgeMs` and `vessels` over zero. `fly status -a strait-watch-worker` should list exactly one Machine.
4. `fly tokens create deploy -a strait-watch-worker`, and add the token as the repository's GitHub Actions secret `FLY_API_TOKEN` (`gh secret set FLY_API_TOKEN`).

CORS: the worker allows `https://strait-watch.marcinsieradzki.com`, Vercel previews of the `mylder` team (`strait-watch-*-mylder.vercel.app`; `VERCEL_SCOPE` in `worker/fly.toml`) and `http://localhost:*` (see `worker/src/origins.ts`). The web app reads the worker's URL from `NEXT_PUBLIC_FEED_URL` (spec #3) and, in production builds only, falls back to `https://strait-watch-worker.fly.dev`, so the Vercel project needs no variable.
