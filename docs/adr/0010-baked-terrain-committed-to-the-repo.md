# Baked land files are committed to the repo while they fit

The bake output (ADR 0012's Land Shape files; ADR 0004's point clouds before them) is quantised, compressed and committed under `web/public/land`, so Vercel serves it from its CDN with nothing else to set up. That holds while the total stays under about 25 MB. Once more Straits push it past that, the files move to Cloudflare R2 and the app loads them from there. Don't add Git LFS in the meantime.
