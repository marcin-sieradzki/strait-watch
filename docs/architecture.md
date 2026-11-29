# Architecture

![Strait Watch architecture: aisstream.io over a WebSocket into one Fly.io worker (Live source, Vessel Registry, Broadcaster), SSE to each browser's Feed Client, Vessel Store and views; Upstash Redis as a warm-start cache; GitHub main deploys the worker through a GitHub Action and the web app through Vercel.](architecture.svg)

The accent path is the only route AIS data takes. One worker on Fly.io (one Machine in Stockholm, never stopped) holds the only aisstream connection (ADR 0002, 0007), keeps a Vessel Registry keyed by MMSI, and streams it to every browser over SSE (ADR 0006): a `snapshot` on connect, a `batch` at most once a second when something changed, and a `: ping` every 15 seconds (`ais/src/wire.ts`). A Vessel goes Stale after 10 minutes without a Position Report and is removed after 30.

The registry saves itself to Upstash Redis every 30 seconds and loads from it on start, so a restarted worker shows ships at once; browsers never read Redis (ADR 0008).

Vercel serves the Next.js app and the land meshes, baked from OpenStreetMap polygons on Marcin's computer and committed under `web/public/land` (ADR 0010, 0012). The browser draws the flat land and instanced ship glyphs with React Three Fiber, and the Vessel table with TanStack Table and Virtual, all in ui-sdk components on Perron's tokens, light and dark (ADR 0013).

Deploys: Vercel builds `web` from main (PRs get previews); the Deploy worker Action runs `fly deploy --ha=false` when main changes `worker/`, `ais/` or the lockfile.

The diagram is hand-drawn SVG with a light and a dark palette; edit `architecture.svg` when one of these paths changes.
