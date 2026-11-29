# 09: Worker live on Fly.io

**Spec:** 02 ([docs/specs](../../../docs/specs/))

**What to build:** The worker runs in production: one 256 MB `shared-cpu-1x` Fly.io Machine in Stockholm, auto-stop off, with a health check on `/health`. Its secrets are the aisstream key and the Redis URL and token. A GitHub Action runs `fly deploy` when main changes under the worker or the shared `ais` package. The production web app points its feed URL at it.

**Blocked by:**

- 06 Live aisstream source and a real Capture
- 07 Stale, removal, health and connection cap

**Status:** ready-for-agent

- [ ] Fly config pins one Machine in `arn`, auto-stop off, health check on `/health`.
- [ ] The GitHub Action deploys on pushes to main that touch the worker or `ais`, and only then.
- [ ] `AISSTREAM_API_KEY` exists only as a Fly secret and never in the repo or the web bundle.
- [ ] `/health` on the live worker shows fresh messages and a Vessel count over zero.
- [ ] The worker's public URL is allowed in the web app's config, and the web origin is allowed in the worker's CORS.
