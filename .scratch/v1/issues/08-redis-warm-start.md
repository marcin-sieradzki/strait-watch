# 08: Redis warm start

**Spec:** 02 ([docs/specs](../../../docs/specs/))

**What to build:** After a restart or deploy, ships keep their names straight away. Every 30 seconds the worker saves its whole Vessel registry as one compressed key in Upstash Redis (its own database), and loads it once on start, dropping anything older than the removal window. Redis being down or empty never stops the worker (ADR 0008).

**Blocked by:**

- 05 Worker replays a Capture to SSE

**Status:** ready-for-agent

- [ ] Tests against an in-memory Redis fake cover save, load, dropping old entries, and starting with Redis failing.
- [ ] After loading, a browser's first snapshot holds the restored Vessels with their Transponder Facts.
- [ ] Redis errors are logged and otherwise ignored.
- [ ] Nothing other than the worker reads the Redis key.
