# 07: Stale, removal, health and connection cap

**Spec:** 02 ([docs/specs](../../../docs/specs/))

**What to build:** A Vessel that stops reporting is marked Stale after 10 minutes and removed after 30, and browsers see both through batches. `/health` reports the time since the last feed message, the Vessel count and the connected-browser count. Past a connection cap (about 500), new browsers get a 503 that the web app can show as busy.

**Blocked by:**

- 05 Worker replays a Capture to SSE

**Status:** ready-for-agent

- [ ] With an injected clock, Registry tests cover Stale at 10 minutes, removal at 30, and a Stale Vessel turning fresh on a new report.
- [ ] Batches carry Stale changes and removed MMSIs.
- [ ] `/health` returns message age, Vessel count and client count, tested during a replay.
- [ ] A connection over the cap gets 503.
- [ ] Connects, disconnects and dropped messages are logged in a structured form.
