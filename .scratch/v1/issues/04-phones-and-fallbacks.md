# 04: Phones and fallbacks

**Spec:** 01 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor on a phone gets a thinner Overview (about a quarter of the points) that stays smooth, with touch orbit, pan and pinch-zoom. A visitor without WebGL gets a plain Perron message instead of a blank page. Keyboard and screen-reader users can reach and use the Strait picker and the Back button.

**Blocked by:**

- 03 Fly into a Strait and back

**Status:** ready-for-agent

- [ ] The bake writes a phone Overview variant, and the web app picks it by viewport and device memory.
- [ ] Touch orbit, pan and pinch-zoom work, and the camera limits still hold.
- [ ] With WebGL unavailable, a Perron message explains it.
- [ ] The Strait picker and Back button are reachable by Tab, usable with Enter, and labelled for screen readers.
- [ ] A Playwright phone-viewport test on Marcin's computer loads the Overview and enters a Strait.
