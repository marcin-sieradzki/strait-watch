# Redis is a warm-start cache, never the source of truth

Transponder Facts arrive only every 6 minutes, so a freshly started worker would draw unnamed dots for minutes after every deploy. So the worker writes its Vessel state to Upstash Redis (free tier) every 30 seconds, and reads it back once on start. Nothing else reads Redis: browsers get state only from the worker (ADR 0006), and losing Redis costs only a slower warm-up.

Upstash's free plan allows one database per account, so the worker shares the FSD simulator's database and keeps to its own key, `strait-watch:registry` (`WARM_START_KEY`). Neither app reads the other's keys (decided 2026-11-28).
