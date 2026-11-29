# 01: Walking skeleton on Vercel

**Spec:** 01 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor opening strait-watch.marcinsieradzki.com sees the app shell: an empty React Three Fiber scene with the matte sea plane, framed on the Watch Area, and the always-visible credit line. Behind it is the repo laid out as decided: npm workspaces (`web`, `bake`, `ais`, with `worker` arriving in ticket 05), the shared geo module in `ais` (UTM 32N projection constants and scene origin, the Watch Area in lat/lon and metres, and the Strait registry with Øresund, Storebælt, Lillebælt and Skagen), one `npm run check`, a CLAUDE.md, and the README, GLOSSARY and ADRs moved in from the planning folder.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `npm run check` at the root runs types, lint and unit tests for every workspace, and passes.
- [ ] The shared geo module exports the projection (EPSG:25832), the scene origin, the Watch Area and the Strait registry. A unit test round-trips a known Copenhagen lat/lon through the projection to within 1 m.
- [ ] The web app renders an R3F canvas with the sea plane and a Perron credit line reading "Map © OpenStreetMap contributors · Elevation: AWS Terrain Tiles".
- [ ] CLAUDE.md, README, GLOSSARY and `docs/adr/` (0001–0011) are in the repo, and the specs are referenced.
- [ ] Vercel deploys main to strait-watch.marcinsieradzki.com.
