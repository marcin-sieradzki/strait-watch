# Spec 02: Live feed worker

Status: draft, 2026-11-28. Can be built alongside spec 01 once the repo exists. Spec 03 consumes it. Vocabulary: [GLOSSARY.md](../../GLOSSARY.md). Decisions: ADRs 0001, 0002, 0006, 0007, 0008, 0009 and 0011.

## Problem Statement

Ships in Danish waters broadcast their position and identity over AIS, and aisstream.io relays that for free. But aisstream works only from a server, allows 3 connections per key, and can't run inside Vercel functions. A browser can't subscribe itself without leaking the key, and a page full of visitors would blow past the connection limit. Strait Watch needs one trustworthy source of "every Vessel in the Watch Area right now" that any number of browsers can read.

## Solution

A small, always-on Node worker on Fly.io in Stockholm holds the single aisstream subscription for the Watch Area. It turns the raw messages into one up-to-date record per Vessel, marks Vessels Stale and removes them when they fall silent, and streams the result to browsers over Server-Sent Events: a full snapshot on connect, then one batch of changes per second. It saves its state to Redis so a restart doesn't wipe Vessel names, reports its own health, and can replay a recorded Capture instead of the live feed for tests and local development.

## User Stories

1. As a visitor, I want the ships I see to be the ones in Danish waters right now, so that the demo is real.
2. As a visitor, I want ships to appear within a second or two of opening the page, so that I'm not staring at an empty sea.
3. As a visitor, I want ships to keep moving while I watch, so that it feels live.
4. As a visitor, I want each ship's name, type and size available as soon as it's drawn, even just after a deploy, so that I can tell what it is.
5. As a visitor, I want ships that have stopped reporting to fade and then vanish, so that the map doesn't fill up with ghosts.
6. As a visitor, I want the stream to keep working when many people have the page open, so that a busy moment doesn't break it.
7. As a visitor, I want my browser to reconnect on its own after a network blip and pick up the current state, so that I don't need to reload.
8. As a visitor, I want the destination and ETA shown only as the crew typed them, so that I'm not misled into reading them as a schedule.
9. As Marcin, I want the aisstream key to exist only in the worker's secrets, so that it never reaches a browser or the repo.
10. As Marcin, I want exactly one aisstream connection in use, so that I stay inside the 3-connection limit with room to debug.
11. As Marcin, I want the worker to reconnect to aisstream with backoff when the socket drops, so that an aisstream hiccup heals by itself.
12. As Marcin, I want only the message types we show (Class A and B Position Reports and the two static-data messages) and only inside the Watch Area, so that traffic and memory stay small.
13. As Marcin, I want obviously invalid reports dropped (position not available, out of the Watch Area, impossible speed, bad MMSI), so that junk never reaches the screen.
14. As Marcin, I want Transponder Facts and Position Reports merged into one Vessel record keyed by MMSI, so that browsers get one clean shape.
15. As Marcin, I want positions converted to UTM 32N metres once, in the worker, so that the browser does no projection maths.
16. As Marcin, I want a `/health` endpoint with the time since the last aisstream message, the number of Vessels and the number of connected browsers, so that I can see at a glance whether it's alive.
17. As Marcin, I want the worker's state saved to Redis every 30 seconds and loaded once on start, so that deploys don't empty the map of names.
18. As Marcin, I want the worker to start fine with Redis down or empty, so that the cache is never a single point of failure.
19. As Marcin, I want to record a Capture of about 10 minutes of real messages with one command, so that tests and local development have realistic data.
20. As Marcin, I want to run the worker locally against a Capture with no API key, so that I and agents can work offline.
21. As Marcin, I want Capture replay to support real time and faster speeds, so that tests run fast and demos look real.
22. As Marcin, I want the worker deployed to Fly.io by a GitHub Action when worker or shared code changes on main, so that I never deploy by hand.
23. As Marcin, I want the worker to stay one Machine with auto-stop turned off, so that it really is always on and never splits the audience (ADR 0007).
24. As Marcin, I want the SSE endpoint to accept only my web app's origins (production, Vercel previews, localhost), so that other sites don't run up my bandwidth.
25. As Marcin, I want a cap on concurrent browser connections that sends a clear "busy" answer, so that a traffic spike can't take the worker down.
26. As Marcin, I want the wire format defined once in the shared `ais` package, so that the worker and the web app can't disagree about it.
27. As Marcin, I want structured logs for connects, disconnects, reconnects and dropped messages, so that Fly's logs tell me what happened.

## Implementation Decisions

- **Modules.**
  - A **Feed Source** with two implementations: live aisstream socket and Capture replay. Each yields parsed AIS messages, and the rest of the worker can't tell which one is running.
  - A **Vessel Registry**: a pure, clock-injected store that applies messages, merges Transponder Facts with Position Reports, tracks Stale and removal, and produces snapshots and per-tick change batches.
  - An **SSE Broadcaster** that sends the snapshot on connect and the batch every second.
  - A **Warm Start** module that saves to and loads from Redis.
  - An HTTP server exposing the SSE stream and `/health`.
- **Subscription.** One aisstream subscription with the Watch Area as its box filter, limited to `PositionReport`, `StandardClassBPositionReport`, `ExtendedClassBPositionReport`, `ShipStaticData` and `StaticDataReport`. Reconnect with exponential backoff, capped at about a minute.
- **Vessel record (wire shape).** MMSI, position in UTM 32N metres, course over ground, speed over ground, heading (nullable), Nav Status, time of the last Position Report, Stale flag, Vessel Class, and the Transponder Facts and Crew-entered Voyage fields when known (name, call sign, IMO, AIS ship type, length and beam, destination, ETA, draught). Vessel Class is derived from the AIS ship type in the worker, so every client groups the same way.
- **Events.** `snapshot` (every Vessel and the server time), sent once per connection. `batch` (changed Vessels, removed MMSIs and the server time), sent once a second only when something changed. A comment-only heartbeat goes out every 15 seconds so proxies keep the connection open. Each event carries the server time, so clients can compute Stale and dead-reckoning offsets without trusting their own clock.
- **Stale and removal.** Stale after 10 minutes without a Position Report, removed after 30. Transponder Facts alone never make a Vessel visible: it needs at least one Position Report.
- **Warm start.** Every 30 seconds the worker writes the whole registry as one compressed key to Upstash Redis, in a database separate from the FSD simulator's. It reads that key once on start and drops anything older than the removal window. Redis failures are logged and ignored (ADR 0008).
- **Capture format.** Newline-delimited JSON of raw aisstream messages, each with its receive time. A small `record` command writes one. The replay source re-emits messages on their original time gaps, scaled by a speed factor. One Capture of about 10 minutes from the Watch Area is committed for tests.
- **Hosting.** One Fly.io Machine, `shared-cpu-1x` with 256 MB, in Stockholm (`arn`), with auto-stop off and a health check on `/health`. Secrets are `AISSTREAM_API_KEY` and the Redis URL and token. A GitHub Action runs `fly deploy` on pushes to main that touch the worker or the shared `ais` package.
- **Origins and limits.** CORS allows the production domain, Vercel preview URLs for the repo, and localhost. Connections over the cap (start at about 500) get a 503 that the web app shows as busy.

## Testing Decisions

- Good tests drive the worker from its outer seam (messages in, events out) and check what a browser would receive. They don't check internal maps or timers.
- **Main seam.** Replay a Capture (or a hand-written handful of messages) through the Feed Source into the worker, read the SSE output, and assert on snapshot and batch contents. One seam covers parsing, filtering, merging, projection and broadcasting.
- **Vessel Registry.** Unit tests with an injected clock for Stale at 10 minutes, removal at 30, merging static data that arrives before or after the first position, and invalid-report filtering.
- **Warm start.** Tests against an in-memory fake of the Redis client cover saving, loading, ignoring entries that are too old, and starting with Redis failing.
- **Health.** `/health` reports message age, Vessel count and client count during a replay.
- No test or CI run connects to aisstream (ADR 0009). Prior art: the FSD simulator never calls the real Jev in tests, and its `docs/testing-seams.md`.

## Out of Scope

- History, track storage, port calls, schedules, owners and operators (ADR 0001).
- Anything drawn in the browser (spec 03).
- More than one worker, or failover.
- Other AIS sources besides aisstream.
- Accounts, API keys for visitors, or a public API for third parties.
- The AI chat.

## Further Notes

- aisstream has no uptime promise. The worker's job is to fail visibly through `/health` and the web app's notice in spec 03, not to hide outages.
- Marcin has Fly.io credits. List price for this Machine is about $2 to $4 a month.
- Recording the first Capture needs the real key once. Marcin or a session with the Fly secret does that, and the file is committed.
