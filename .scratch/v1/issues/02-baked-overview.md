# 02: Baked Overview you can orbit

**Spec:** 01 ([docs/specs](../../../docs/specs/))

**What to build:** A visitor sees the whole Watch Area as the prototype's stippled point cloud, with a crisp shoreline from OpenStreetMap, and can orbit, pan and zoom it within sensible limits. The terrain comes from the bake: one command turns AWS Terrain Tiles DEM heights and OSM land polygons into a compact, quantised, compressed Overview file committed with the web app. The web app decodes it off the main thread and draws it as one raw `THREE.Points` buffer with the bead shader ported from the prototype.

**Blocked by:**

- 01 Walking skeleton on Vercel

**Status:** ready-for-agent

- [ ] The bake command produces the Overview file (about 690 m spacing) deterministically: a second run without changes is byte-identical.
- [ ] A bake test on tiny DEM and land-polygon fixtures shows every point inside the extent and none on the sea side of the polygon. Its header round-trips through the web app's decoder.
- [ ] The bake prints each file's size and fails when the total passes about 25 MB (ADR 0010).
- [ ] The web app shows the Overview cloud with the prototype's look, and the sea stays matte.
- [ ] Orbit, pan and zoom work with mouse and trackpad. The camera can't go under the sea, too far out, or far outside the Watch Area.
- [ ] A loading state that fits the look shows while terrain downloads.
