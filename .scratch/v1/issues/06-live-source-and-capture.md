# 06: Live aisstream source and a real Capture

**Spec:** 02 ([docs/specs](../../../docs/specs/))

**What to build:** The worker can run against the real aisstream.io feed: one subscription with the Watch Area as its box filter and only Class A and B Position Reports and the two static-data messages, reconnecting with backoff when the socket drops. Junk reports are dropped (position not available, outside the Watch Area, impossible speed, bad MMSI). A `record` command writes a Capture, and one Capture of about 10 minutes of real Watch Area traffic is committed for tests and local development.

**Blocked by:**

- 05 Worker replays a Capture to SSE

**Status:** ready-for-agent

- [ ] The live Feed Source sends the subscription with the box filter and the five message types, and the key comes from `AISSTREAM_API_KEY`.
- [ ] Reconnect uses exponential backoff capped at about a minute, tested with a fake socket.
- [ ] Junk-report filtering is unit-tested for each rule.
- [ ] `record` writes newline-delimited JSON with receive times. A 10-minute real Capture is committed and replays cleanly through ticket 05's seam.
- [ ] No test or CI run touches aisstream (ADR 0009). Recording needs Marcin's key once.
