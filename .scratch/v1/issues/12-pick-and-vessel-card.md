# 12: Pick a Vessel and see its Vessel Card

**Spec:** 03 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor hovers a Vessel to see its name and clicks it to pick it. If it lies inside a Strait's Close-up extent, the camera flies into that Close-up. Otherwise the Overview centres on it. Either way the Vessel Card opens, and the Vessel is highlighted and softly followed. In a Close-up, Vessels draw at true length. The Card shows the Transponder Facts (name, Vessel Class, AIS ship type, length and beam, call sign, IMO, MMSI), Nav Status, speed, course, a live "last report" age, and the Crew-entered Voyage labelled as entered by the crew. Unknown fields show as unknown. Esc closes the Card first, then leaves the Close-up.

**Blocked by:**

- 03 Fly into a Strait and back
- 10 Vessels drawn from the stream

**Status:** ready-for-agent

- [ ] A unit test covers the Strait-membership rule (inside a Close-up extent, outside every Strait) against the registry.
- [ ] Clicking a Vessel drives the view state machine from ticket 03.
- [ ] Vessels in a Close-up draw at true length from transponder dimensions, or a per-class default.
- [ ] The Vessel Card is a Perron panel with every field listed, the crew-entered label, and unknown values shown as unknown. The load estimate appears only if design draught is known.
- [ ] Esc order is Card first, then Close-up, covered by the state machine tests.
- [ ] A Playwright test on Marcin's computer, fed from the Capture, clicks a Vessel in Øresund and sees the Close-up and the Card.
