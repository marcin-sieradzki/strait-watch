# 03: Fly into a Strait and back

**Spec:** 01 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor sees where the Straits are, picks one, and the camera flies smoothly into its Close-up. The denser cloud fades in as the camera arrives, and the Strait's name shows. Back, Esc or zooming out flies back to the Overview. The bake also writes one Close-up file per Strait from the registry (about 21 m spacing). The web app loads each the first time it's entered. A pure view state machine (Overview, flying to Strait, in Close-up, flying back) drives the camera, and ticket 12 reuses it. Reduced motion shortens flights to a fade.

**Blocked by:**

- 02 Baked Overview you can orbit

**Status:** ready-for-agent

- [ ] The bake writes Close-up files for all four Straits, and adding a Strait is one registry entry plus a re-bake.
- [ ] Unit tests for the view state machine cover picking a Strait, arriving, leaving by Back, by Esc and by zooming out, and input during a flight.
- [ ] A Close-up file is fetched only on first entry to its Strait, then kept.
- [ ] Strait markers show in the Overview, and a Perron Strait picker lists them.
- [ ] With prefers-reduced-motion, flights become a short fade.
- [ ] A Playwright test on Marcin's computer enters Øresund and returns to the Overview.
