# Spec 01: Terrain bake, Overview and Close-ups

Status: draft, 2026-11-28. Built first: it sets up the repo and gives the other two specs a scene to draw in. Vocabulary: [GLOSSARY.md](../../GLOSSARY.md). Decisions: ADRs 0003, 0004, 0005, 0010 and 0011.

## Problem Statement

A visitor to Marcin's portfolio opening Strait Watch should land on something striking: Danish waters as the stippled point cloud from the prototype, which they can move around and fly into. Right now that exists only as a plain Three.js prototype that downloads terrain tiles and builds about 880k points in the browser on every load. It is slow to start, has soft shorelines and lives outside any repo.

## Solution

A new repo, `marcin-sieradzki/strait-watch`, holds a bake script and a Next.js web app. The bake turns DEM heights and OpenStreetMap land polygons into compact point-cloud files: one for the Overview of the whole Watch Area and one per Strait Close-up. The web app loads the Overview at once. The visitor can orbit, pan and zoom, pick a Strait to fly the camera into its Close-up, and come back out. It works on phones with a thinner cloud. No live data yet: this spec ends with an empty sea that looks finished.

## User Stories

1. As a visitor, I want the Overview to appear within a few seconds on a normal connection, so that I don't leave before seeing it.
2. As a visitor, I want to see the whole Watch Area (Skagerrak, Kattegat, the Belts, Øresund, the western Baltic and Bornholm) on first load, so that I know where I am.
3. As a visitor, I want land drawn as a stippled point cloud with height, in the look of the prototype, so that the app feels distinctive.
4. As a visitor, I want the sea drawn as calm matte water, so that land and sea read apart at a glance.
5. As a visitor, I want a crisp shoreline, so that coasts, islands and harbours are recognisable.
6. As a visitor, I want to orbit, pan and zoom the Overview with mouse or trackpad, so that I can look around.
7. As a visitor on a phone, I want to orbit, pan and pinch-zoom with touch, so that it works on the device I have.
8. As a visitor, I want the camera kept within sensible limits (not under the sea, not far into space, not far outside the Watch Area), so that I never get lost.
9. As a visitor, I want to see where each Strait is in the Overview, so that I know there is more detail to fly into.
10. As a visitor, I want to pick a Strait and have the camera fly smoothly into its Close-up, so that I see the coast in detail.
11. As a visitor, I want the Close-up's denser cloud to fade in as the camera arrives, so that the switch from Overview detail is not jarring.
12. As a visitor, I want to see the name of the Strait I'm in, so that I know where I am.
13. As a visitor, I want to leave a Close-up with a Back button, with Esc, or by zooming out, so that I can always get back to the Overview.
14. As a visitor, I want the fly-back to the Overview to be as smooth as the fly-in, so that the motion feels like one place.
15. As a visitor on a phone, I want a thinner Overview cloud that stays smooth, so that the page does not stutter or heat up my phone.
16. As a visitor on a phone, I want Close-ups to load only when I enter them, so that I don't download data I never look at.
17. As a visitor, I want a loading state that fits the look while terrain downloads, so that a blank screen doesn't make me think it broke.
18. As a visitor whose browser has no WebGL, I want a plain message saying so, so that I'm not left with a blank page.
19. As a visitor, I want the credit line for OpenStreetMap and the elevation data always visible, so that the sources are credited.
20. As a visitor using a keyboard, I want to reach the Strait picker and the Back button with Tab and use them with Enter, so that I don't need a mouse.
21. As a visitor using a screen reader, I want the Strait picker and Back button labelled, so that I know what they do.
22. As a visitor who prefers reduced motion, I want camera flights to cut or shorten, so that the app doesn't make me feel ill.
23. As Marcin, I want to re-run the bake with one command after changing the Watch Area or adding a Strait, so that terrain changes are cheap.
24. As Marcin, I want the bake to print the size of every output file and fail when the total passes the agreed limit, so that I know when to move to R2 (ADR 0010).
25. As Marcin, I want each Strait defined in one place (name, centre, extent), so that adding a Strait is one entry plus a re-bake.
26. As Marcin, I want the bake to be deterministic, so that re-running it without changes produces identical files and no git noise.
27. As Marcin, I want the repo to follow my other repos (npm workspaces, `npm run check`, a CLAUDE.md, a glossary and ADRs), so that agents and I work in it the same way.
28. As Marcin, I want these docs (README, GLOSSARY, ADRs) moved into the repo, so that the decisions live next to the code.
29. As Marcin, I want the web app deployed on Vercel at `strait-watch.marcinsieradzki.com` from main, so that it's live like my other demos.
30. As Marcin, I want every UI piece around the scene taken from Perron, so that the app matches my design system.

## Implementation Decisions

- **Repo layout.** npm workspaces: `web` (Next.js 16, React 19, TypeScript), `bake` (Node script), `ais` (shared types, created empty here and filled by spec 02), and `worker` (added by spec 02). One `npm run check` at the root runs types, lint and unit tests for every workspace.
- **Projection.** Everything is in ETRS89 / UTM zone 32N (EPSG:25832) metres (ADR 0011). The shared `ais` package (or a small `geo` module inside it) owns the projection constants: the EPSG code, the scene origin near the middle of the Watch Area, and the Watch Area box in both lat/lon and metres. Bake, web and worker all import it, so they can't drift apart.
- **Watch Area.** About 54.4–58.0°N and 7.5–15.3°E, defined once in that shared module.
- **Strait registry.** One list holds each Strait's id, display name, centre and Close-up extent (in metres). The bake reads it to know what to bake. The web app reads it for the picker, the fly-to targets and, in spec 03, for deciding whether a Vessel is in a Strait. The starting set is Øresund, Storebælt, Lillebælt and Skagen.
- **Bake inputs.** DEM heights from AWS Terrain Tiles (as in the prototype) and OpenStreetMap land polygons (the processed coastline polygons from osmdata.openstreetmap.de). The polygons decide land against sea for every sample point. The DEM gives the height. Source tiles are cached locally between runs and never committed.
- **Bake outputs.** One file for the Overview at about 690 m spacing, one thinner phone Overview at about a quarter of the points, and one Close-up file per Strait at about 21 m spacing. Each is a small header (format version, origin, extent, point count, quantisation scale) followed by quantised positions (16-bit per axis, relative to the file's extent) and nothing else. Colour and size come from the shader. Files are gzip- or brotli-compressed and committed under the web app's public terrain folder (ADR 0010). The bake fails when the total passes about 25 MB.
- **Scene.** React Three Fiber with drei. Each terrain file becomes one `THREE.Points` with a raw buffer attribute that React never re-renders per point (ADR 0003). The prototype's bead shader carries over. The sea is one flat plane with a matte material.
- **Terrain loading.** The web app loads the Overview (desktop or phone variant, chosen by viewport and device memory) on start, and loads a Close-up file the first time its Strait is entered, then keeps it. Decoding happens off the main thread in a worker.
- **Camera and view state.** The app is always in one of these states: Overview, flying to a Strait, in a Close-up, or flying back. Back, Esc and zooming out past a threshold all leave a Close-up. That small state machine is a pure module, separate from rendering, so spec 03 can drive it when a Vessel is picked. Reduced motion shortens flights to a fade.
- **UI.** Perron supplies the Strait picker, Back button, loading state, no-WebGL message and credit line. Anything Perron lacks gets a local stand-in marked `perron-stand-in: perron#<n>`, as in the FSD simulator.
- **Docs.** README, GLOSSARY and `docs/adr/` move from `~/Documents/strait-watch` into the repo root. The specs go in as GitHub issues.

## Testing Decisions

- Good tests check behaviour from outside a module: given these inputs, this output or state. They don't reach into how it's done. No snapshot tests of WebGL output.
- **Bake.** Test at its outer seam. Given a tiny DEM fixture and a tiny land polygon fixture, the bake writes a file whose header round-trips through the web app's decoder, whose points fall inside the extent, and in which no point lies on the sea side of the polygon. A second run gives byte-identical output.
- **Terrain decoder.** The same decoder the web app uses is tested on bake output, so the file format has one tested contract.
- **View state machine.** Pure unit tests: pick Strait goes to flying then in Close-up, Back or Esc from a Close-up goes to flying back then Overview, input during a flight is handled as decided.
- **Scene and UI.** Playwright on Marcin's computer (not in the cloud) checks that the Overview renders, that a Strait can be entered and left, and the phone viewport. Prior art: the FSD simulator's Playwright setup and `docs/testing-seams.md`.

## Out of Scope

- Live AIS, Vessels, the Vessel Card, search and the feed notice (specs 02 and 03).
- Free zoom anywhere, or Close-ups outside the fixed Straits (ADR 0005).
- Bathymetry, waves or animated water.
- Moving terrain to R2 (only when the size limit is hit).
- The AI chat.

## Further Notes

- The prototype (home-repo PR 5, `prototypes/`) and `wiki/point-cloud-terrain.md` hold the bead shader, the spacing figures and the camera flight. Port them; don't re-derive them.
- Bornholm is in UTM zone 33 and is projected in zone 32 on purpose (ADR 0011).
