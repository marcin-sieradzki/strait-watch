# 14: Feed notice, reconnect and busy

**Spec:** 03 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor is told when the ships may not be current. A Perron "Live feed delayed" notice appears when more than 60 seconds pass since the last event (heartbeats included, on server time) or while the stream is disconnected. The Feed Client reconnects with backoff, takes a fresh snapshot and clears the notice. A 503 from the worker shows "busy, try again shortly" instead.

**Blocked by:**

- 07 Stale, removal, health and connection cap
- 10 Vessels drawn from the stream

**Status:** ready-for-agent

- [ ] Feed Client tests with the fake stream cover silence raising the notice, reconnect clearing it with a fresh snapshot, and 503 showing busy.
- [ ] Reconnect uses backoff and never opens two streams at once.
- [ ] The notice is a Perron component and is announced to screen readers.
