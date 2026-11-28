# Redis is a warm-start cache, never the source of truth

Transponder Facts arrive only every 6 minutes, so a freshly started worker would draw unnamed dots for minutes after every deploy. So the worker writes its Vessel state to Upstash Redis (free tier, in its own database apart from the FSD simulator's) every 30 seconds, and reads it back once on start. Nothing else reads Redis: browsers get state only from the worker (ADR 0006), and losing Redis costs only a slower warm-up.
