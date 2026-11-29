# Spec 03: Vessels in the scene

Status: draft, 2026-11-28. Needs spec 01 (scene, Strait registry, view state) and spec 02 (the SSE wire format). It can start against a fake stream fed by the Capture before the worker is deployed. Vocabulary: [GLOSSARY.md](../../GLOSSARY.md). Decisions: ADRs 0001, 0003, 0005, 0006, 0009 and 0011.

## Problem Statement

With the terrain in place (spec 01) and a live stream of Vessels available (spec 02), the visitor still sees an empty sea. Strait Watch needs to draw every Vessel on the point cloud, keep them moving smoothly, let the visitor pick one and learn about it, and say clearly when the live feed is behind.

## Solution

The web app subscribes to the worker's SSE stream and keeps a local Vessel store. Each Vessel is drawn as a low-poly 3D glyph for its Vessel Class, enlarged in the Overview and true to length in a Close-up, with a wake that grows with speed. Vessels glide between reports along their course. Clicking a Vessel (or finding it by name or MMSI) opens its Vessel Card. If it's in a Strait, the camera flies into that Close-up. A "Live feed delayed" notice appears when the stream goes quiet, and the app reconnects by itself.

## User Stories

1. As a visitor, I want every Vessel in the Watch Area drawn on the map, so that I see the real traffic.
2. As a visitor, I want cargo ships, tankers, passenger ships (including ferries) and other Vessels to look different, so that I can read the traffic at a glance.
3. As a visitor, I want Vessels drawn as small 3D ships in the style of design A, so that they match the futuristic look.
4. As a visitor, I want Vessels large enough to see in the Overview, so that the traffic shows from far out.
5. As a visitor, I want Vessels at true length in a Close-up, so that I get a real sense of scale against the coast.
6. As a visitor, I want each Vessel pointed along its heading (or course when there's no heading), so that I can see which way it's going.
7. As a visitor, I want moving Vessels to leave a short wake that grows with speed, so that I can see what's under way and what's still.
8. As a visitor, I want Vessels to glide smoothly between reports instead of jumping, so that the motion looks natural.
9. As a visitor, I want a Vessel that stops reporting to stop gliding after a minute, so that it doesn't drift off into the land.
10. As a visitor, I want a Vessel to ease to its real position when a new report arrives, so that corrections don't look like jumps.
11. As a visitor, I want Stale Vessels drawn faded, so that I know their position is old.
12. As a visitor, I want removed Vessels to fade out instead of popping off, so that the scene stays calm.
13. As a visitor, I want to hover a Vessel and see its name, so that I can explore without clicking.
14. As a visitor, I want to click a Vessel in a Strait and fly into that Close-up with the Vessel Card open, so that I see the ship up close.
15. As a visitor, I want to click a Vessel outside every Strait and have the Overview centre on it with the Vessel Card open, so that I still learn about it.
16. As a visitor, I want the picked Vessel highlighted and kept in view while it moves, so that I don't lose it.
17. As a visitor, I want the Vessel Card to show name, Vessel Class, AIS ship type, length and beam, call sign, IMO and MMSI, so that I know what the ship is.
18. As a visitor, I want the Vessel Card to show Nav Status, speed, course and how long ago it last reported, so that I know what it's doing.
19. As a visitor, I want the Vessel Card to show the destination, ETA and draught marked as entered by the crew, so that I don't read them as a schedule.
20. As a visitor, I want a load estimate from draught shown only as an estimate, so that I'm not misled. (Design A showed this. Keep it only if the ship's design draught is known, otherwise leave it out.)
21. As a visitor, I want fields the transponder hasn't sent shown as unknown instead of blank or zero, so that missing data is honest.
22. As a visitor, I want to close the Vessel Card with a close button or Esc, so that I can get back to looking around.
23. As a visitor, I want Esc to close the Vessel Card first and then leave the Close-up, so that each press undoes one step.
24. As a visitor, I want to type part of a name or an MMSI and pick from matches, so that I can find a known ship such as the Helsingør ferry.
25. As a visitor, I want picking a search result to behave exactly like clicking that Vessel, so that there's one way things work.
26. As a visitor, I want the search to say "No Vessel by that name right now" when nothing matches, so that I know it isn't broken.
27. As a visitor, I want a "Live feed delayed" notice when no update has arrived for over 60 seconds or the connection drops, so that I know the ships may not be current.
28. As a visitor, I want the app to reconnect by itself and clear the notice when updates resume, so that I don't need to reload.
29. As a visitor, I want a clear "busy, try again shortly" message if the worker turns me away, so that I know it's load and not a bug.
30. As a visitor on a phone, I want to tap Vessels and see the Vessel Card as a bottom sheet, so that it fits my screen.
31. As a visitor on a phone, I want tap targets big enough for a finger even when Vessels are small, so that picking isn't fiddly.
32. As a visitor using a keyboard, I want to reach search, the Vessel Card and its close button with Tab, so that I can use the app without a mouse.
33. As a visitor using a screen reader, I want the Vessel Card read as a labelled dialog, and the feed notice announced, so that I get the same information.
34. As a visitor, I want the AIS credit to aisstream.io added to the credit line, so that the data source is credited.
35. As Marcin, I want a few hundred moving Vessels to keep the scene at 60 fps on a mid-range laptop and smooth on a recent phone, so that the demo always looks good.
36. As Marcin, I want to run the web app locally against a Capture without the worker deployed, so that front-end work isn't blocked.

## Implementation Decisions

- **Modules.**
  - A **Feed Client** that opens the SSE stream, applies `snapshot` and `batch` events to a Vessel store, tracks the time since the last event against server time, and reconnects with backoff.
  - A **Vessel Store** that holds one record per MMSI outside React state, with a small subscription API for UI that needs it: Vessel Card, search, notice.
  - A **Motion** module: a pure function from a Vessel's last report, the current server time and the previous drawn pose to its drawn pose. It does dead reckoning along course and speed for at most 60 seconds, then eases to the new report over about a second.
  - A **Vessel Layer**: one instanced mesh per Vessel Class (cargo, tanker, passenger, other), updated each frame from the store through refs (ADR 0003), plus one instanced or line-based wake layer.
  - The **Picking**, **Vessel Card**, **Search** and **Feed Notice** UI.
- **Glyphs.** One low-poly model per Vessel Class, derived from design A's ship glyphs (hull, container bays or tanks, bridge). The scale factor depends on the camera: a minimum on-screen size in the Overview, and true length (from the transponder's dimensions, or a per-class default) in a Close-up. Stale Vessels draw at reduced opacity.
- **Wake.** Its length follows speed over ground and it is hidden below about 0.5 knots, drawn in the prototype's style.
- **Picking.** Raycast against instanced meshes, with an enlarged invisible hit radius on touch devices. Picking calls into the view state machine from spec 01. If the Vessel's position is inside a Strait's Close-up extent (from the Strait registry), it flies to that Strait. Otherwise it centres the Overview. While picked, the camera follows the Vessel softly.
- **Esc order.** Close the Vessel Card first, then leave the Close-up.
- **Search.** Client-side over the store's current Vessels: case-insensitive name prefix or substring, and MMSI prefix. Results come from a Perron combobox, or a stand-in marked `perron-stand-in`.
- **Feed Notice.** A Perron notice is shown when more than 60 seconds pass since the last event (server time, heartbeats included), or while the stream is disconnected. A 503 from the worker shows the busy message instead.
- **Vessel Card.** A Perron panel on desktop and a bottom sheet on phone. The Crew-entered Voyage is labelled as entered by the crew. Unknown fields show as unknown. "Last report" counts up live.
- **Local development.** The web app can point its Feed Client at a local worker in Capture-replay mode (spec 02), so no API key is needed.

## Testing Decisions

- Good tests check what the visitor gets (store state, poses, what the UI shows) for given stream events. They don't check WebGL calls.
- **Main seam.** A fake SSE stream fed from the committed Capture (the same Capture spec 02 uses) drives the Feed Client. Tests assert on the Vessel Store after snapshot, batch, removal, silence (the notice appears), reconnect (the notice clears) and 503 (busy).
- **Motion.** Pure unit tests cover gliding along course for a given speed, the 60-second cap, easing to a corrected report, null heading falling back to course, and a stationary Vessel staying put.
- **Picking rule.** A unit test checks the Strait-membership decision (inside a Close-up extent, outside every Strait) using the Strait registry.
- **Search.** Unit tests cover name and MMSI matching on a small store.
- **UI and scene.** Playwright on Marcin's computer, with the app fed from a Capture, checks that clicking a Vessel in Øresund opens the Close-up and the Vessel Card, that search finds a Vessel, that Esc order works, that the feed notice appears and clears, and the phone bottom sheet. Prior art: the FSD simulator's Playwright tests and `docs/testing-seams.md`.

## Out of Scope

- Track trails and history (a possible later extra, ADR 0001).
- Type filters, Vessel lists and counts by Nav Status.
- Schedules, port calls, owners and operators.
- Following a Vessel across sessions, sharing a link to a Vessel, or notifications.
- The AI chat.

## Further Notes

- Design A on the Design canvas (dark "future" mood, Vessel Card layout, labels such as "Entered by crew" and "Estimate") is the visual reference. It must stay inside this spec's scope.
- Background traffic in the prototype was simulated grey Vessels. In this spec every drawn Vessel is real.
