# 05: Worker replays a Capture to SSE

**Spec:** 02 ([docs/specs](../../../docs/specs/))

**What to build:** A developer runs the worker locally with no API key, against a small hand-written Capture, and a browser (or curl) connected to its SSE endpoint receives a `snapshot` of every Vessel and then a `batch` of changes each second. Positions arrive in UTM 32N metres, and Transponder Facts are merged with Position Reports per MMSI. The wire format (Vessel record, `snapshot` and `batch` events with server time, the heartbeat) is defined once in the shared `ais` package. Only allowed origins (production, Vercel previews, localhost) may connect.

**Blocked by:**

- 01 Walking skeleton on Vercel

**Status:** ready-for-agent

- [ ] The `ais` package exports the Vessel record and event types, and the worker uses them.
- [ ] The Feed Source has a Capture-replay implementation with a speed factor. The rest of the worker doesn't know which source runs.
- [ ] Main-seam test: a Capture replayed in gives the expected snapshot and batches out over SSE, including projection to metres and the static-data merge in either order.
- [ ] A Vessel becomes visible only after its first Position Report. Vessel Class is derived from the AIS ship type in the worker.
- [ ] A heartbeat comment goes out every 15 seconds. Disallowed origins are refused.
