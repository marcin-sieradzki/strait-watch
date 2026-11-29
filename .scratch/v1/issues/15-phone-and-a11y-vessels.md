# 15: Phone and accessibility for Vessels

**Spec:** 03 ([docs/specs](../../../docs/specs/))

**What to build:** On a phone, a visitor taps Vessels with finger-sized targets even when the glyphs are small, and the Vessel Card opens as a bottom sheet. On any device, the Card is a labelled dialog reachable by keyboard, with its close button in the Tab order. The credit line now also credits "AIS: aisstream.io".

**Blocked by:**

- 04 Phones and fallbacks
- 12 Pick a Vessel and see its Vessel Card

**Status:** ready-for-agent

- [ ] Touch picking uses an enlarged invisible hit radius.
- [ ] On phone viewports the Vessel Card is a bottom sheet.
- [ ] The Vessel Card is a labelled dialog. Search, Card and close button are reachable by Tab.
- [ ] The credit line reads "AIS: aisstream.io · Map © OpenStreetMap contributors · Elevation: AWS Terrain Tiles".
- [ ] A Playwright phone-viewport test on Marcin's computer taps a Vessel and sees the bottom sheet.
