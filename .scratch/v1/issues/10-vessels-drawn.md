# 10: Vessels drawn from the stream

**Spec:** 03 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor sees every Vessel from the feed on the Overview: one low-poly glyph per Vessel Class (cargo, tanker, passenger, other) in the style of design A, enlarged to a minimum on-screen size and pointed by heading (or course when there's no heading). The web app's Feed Client applies `snapshot` and `batch` to a Vessel Store kept outside React state, and an instanced mesh per Vessel Class updates through refs. Locally, the web app runs against the worker in Capture-replay mode.

**Blocked by:**

- 02 Baked Overview you can orbit
- 05 Worker replays a Capture to SSE

**Status:** ready-for-agent

- [ ] Main-seam test: a fake SSE stream fed from the committed Capture leaves the Vessel Store holding the expected Vessels after snapshot, batch and removal.
- [ ] Four instanced meshes, one per Vessel Class, are drawn from the store with no React re-render per Vessel.
- [ ] Glyphs keep a minimum on-screen size in the Overview and point by heading, falling back to course.
- [ ] A local dev script runs web plus a replaying worker with no API key.
- [ ] A few hundred Vessels keep the scene at 60 fps on a mid-range laptop (checked by hand on Marcin's computer).
