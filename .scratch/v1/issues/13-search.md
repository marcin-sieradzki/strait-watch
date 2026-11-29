# 13: Search by name or MMSI

**Spec:** 03 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor types part of a ship's name or an MMSI into a search box, picks a match, and the app does exactly what a click on that Vessel does. When nothing matches, it says "No Vessel by that name right now".

**Blocked by:**

- 12 Pick a Vessel and see its Vessel Card

**Status:** ready-for-agent

- [ ] Unit tests cover case-insensitive name matching and MMSI prefix matching on a small store.
- [ ] Picking a result calls the same pick path as a click.
- [ ] The empty state shows the no-match message.
- [ ] The search box is a Perron combobox, or a stand-in marked `perron-stand-in: perron#<n>`.
