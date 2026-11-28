# One long-running worker owns the aisstream.io connection

aisstream.io is free but server-side only, allows 3 connections per key and cannot run inside Vercel functions, which end after each request. So a single always-on worker holds the one subscription, keeps the latest state of every Vessel in memory and serves browsers itself; no browser ever connects to aisstream.io, and `AISSTREAM_API_KEY` never reaches the browser. The web app on Vercel cannot replace this worker, so do not move the subscription into a route handler.
