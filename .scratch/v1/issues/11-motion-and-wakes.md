# 11: Gliding, wakes and Stale fade

**Spec:** 03 ([docs/specs](../../../docs/specs/))

**What to build:** Vessels move like ships. Between Position Reports they glide along course and speed for up to 60 seconds, then ease to the real position over about a second when a new report lands. Moving Vessels trail a short wake whose length follows speed, hidden below about 0.5 knots. Stale Vessels draw faded, and removed ones fade out instead of popping off. All timing uses server time from the stream.

**Blocked by:**

- 07 Stale, removal, health and connection cap
- 10 Vessels drawn from the stream

**Status:** ready-for-agent

- [ ] A pure Motion module is unit-tested for gliding at a given speed and course, the 60-second cap, easing to a corrected report, the null-heading fallback and a stationary Vessel staying put.
- [ ] Wakes scale with speed and are hidden below about 0.5 knots.
- [ ] Stale Vessels render at reduced opacity, and removed Vessels fade out.
- [ ] Client time drift doesn't affect motion, because offsets come from the events' server time.
