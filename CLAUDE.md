# Strait Watch

A live 3D view of ship traffic in Danish waters: a flat, dark map of the coast with every ship AIS reports there as a 3D model, and a Close-up of each Strait. npm workspaces: `web` (Next.js 16, React 19, TypeScript, React Three Fiber, Perron `@mylder/perron`), `bake` (land bake), `worker` (aisstream to SSE, Node), `ais` (shared geo, AIS and wire types). See `README.md`.

- Work is done when `npm run check` passes at the repo root (types, lint, format and unit tests in every workspace).
- Everything is in UTM 32N metres through `ais/src/geo.ts` (ADR 0011): import the projection, the Watch Area, the scene origin and the Strait registry from `@strait-watch/ais`, never redefine them.
- Every UI piece comes from `@mylder/perron` (ADR 0003). A local stand-in for a piece Perron lacks carries `perron-stand-in: perron#<n>` in a comment, naming the Perron issue that should replace it.
- Nothing calls aisstream.io except the worker, and no test calls it at all: tests replay a Capture (ADRs 0002 and 0009).
- Tests are Vitest files beside their modules. Playwright journeys run on Marcin's computer, not in the cloud.
- `web` deploys to Vercel from main (root directory `web`), and a push to main touching `worker/` or `ais/` deploys the worker to Fly.io; never merge a PR without Marcin's go-ahead.
- Skills and this file: write them with the `writing-for-agents` skill.

## Agent skills

### Issue tracker

GitHub Issues in this repository, with sub-issues and native blocking. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
