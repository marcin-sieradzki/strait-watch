# The terrain point cloud is baked ahead of time

Superseded by [ADR 0012](0012-flat-land-shapes.md): the land is now baked as flat shapes.

The prototype fetches AWS Terrain Tiles and builds about 880k points in the browser on every load. The app instead runs a bake script that combines the DEM heights with OpenStreetMap land polygons, which give a crisp shoreline where the DEM is soft at the waterline, and writes compact binary files for the Overview and each Close-up that the CDN serves as static assets. Load time drops to a few compressed downloads, and the browser does no terrain work. Changing the Watch Area or adding a Strait means re-running the bake.
