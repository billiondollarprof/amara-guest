# SESSIONS.md

One dated line per finished piece of work.

- 2026-12-13: repository, rules, plan, TV research, build plan, licence; Supabase and Cloudflare set up with Anthony; scheduled wake-ups on.
- 2026-12-13: BUILD 1.1 and 1.2 done. Workspaces (shared, web, worker), npm run verify green (audit, repo rules, format, lint, types, 12 tests, build). Repo check proven to catch a missing copyright line, an em dash, a Supabase token, an access code and a 501 line file. Security headers reach static files free through _headers. First page checked at 360, 1280 and 1920 wide, no overflow; gold text deepened to 5.45 contrast.
- 2026-12-13: BUILD 1.3 done. Worker routes only /api/* (screens served free by Cloudflare), errors return no detail, rate limits per address and minute (general 120, pairing 10, opinions 6) on testing and live, limiter outage fails open. 9 Worker tests; 4 planted faults all caught. Cloudflare dry run accepts the config.
- 2026-12-13: BUILD 1.5 done. First migration (venues, venue_members, activity_log, is_member, has_role, create_venue, log_activity) with undo files and tests: whole-database rules, a hotel A versus hotel B check that walks every table by itself, and 9 behaviour checks. `npm run check:db` runs them on a local Postgres, undoes everything and redoes it; now part of verify. 12 planted faults all caught. On Supabase testing the tests found Supabase's own rls_auto_enable open to anyone; closed. Helpers moved to a private schema; 2 advisor warnings remain on purpose (OPEN.md). Daily go live now also migrates live.
