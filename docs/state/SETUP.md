<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# Set up: accounts, keys and warnings

Moved here from OPEN.md on 2026-12-15, unchanged, to keep OPEN.md under
500 lines. Keep it current when an account, key or warning changes.

## Set up (2026-12-13)

- A scheduled task, "Amara Guest: keep building", woke the session every
  2 hours (BUILD.md section 9). On 2026-12-15 it and the 06:00 go live
  task were gone (another account); Anthony asked for both again here the
  same day ("do the schedule yourself here").
- On 2026-12-19 both were made again, bound to
  session_01S8VxFMnCPRwDw3d83xCgLW: trig_018WLN3FKYeQQjWZUaGYLsBk (keep
  building, `37 */2 * * *`) and trig_01T9dbV66qgqnPmv81xkf4E5 (go live,
  06:00 WAT). All older Amara Guest tasks stay off.

- Supabase, new account: `amara-guest-testing` (ref nohdmnlvvadxcrfmyomi)
  and `amara-guest-live` (ref vsfrgbvcqcuhljdlwjze), both eu-west-1.
  Checked from here: both have row level security switched on for new
  tables, and new tables give the public roles no read or write until we
  grant it. The same on both.
- Anthony checked the two database passwords went into the right boxes
  (2026-12-13, from the order he copied them). Believed correct; the
  secrets check confirms it at the first 06:00 run.
- GitHub secrets saved by Anthony: SUPABASE_ACCESS_TOKEN, two Supabase
  database passwords (names start AMARA_GUEST), CLOUDFLARE_API_TOKEN,
  CLOUDFLARE_ACCOUNT_ID.
- Supabase access token for this session (2026-12-15): saved by Anthony
  through the secure form, not in chat. Organization access to the
  myamarabusiness org, Full access, 30 day expiry (ends about
  2027-01-14). Checked: it lists amara-guest-testing and amara-guest-live.
  Used only on testing; live changes still go through the 06:00 run.
- Cloudflare token for this session (2026-12-15): Claude_access_token,
  saved by Anthony through the secure form. Workers Scripts, Workers R2
  Storage and Workers KV Storage at Edit, Account Settings at Read; all
  addresses allowed; expires 2027-01-14. Checked: active, reaches his
  one account. It replaces the 7 day session token below.
- Cloudflare: his usual account, token with Workers Scripts, Workers R2
  Storage and Workers KV Storage at Edit, Account Settings at Read. Domain
  permissions get added to the same token when amaraguest.com is bought.
- A second Cloudflare token, for this session only (2026-12-13): made by
  Anthony with the same rights, 7 day expiry (ends about 2026-12-20). It
  does not replace the GitHub one. It reads Cloudflare from here; it cannot
  deploy from here (the proxy replaces the upload pass), so deploys stay on
  GitHub. When it expires, nothing breaks.
- Database on Supabase testing (2026-12-13): venues, venue_members,
  activity_log, and the helpers is_member and has_role in a private schema.
  Put there by `scripts/supabase-migrate.mjs`, which also runs every
  database test there and undoes what the tests made. Live gets the same
  at the 06:00 go live, and refuses anything testing does not have.

- Testing address, live since 2026-12-13 19:45 UTC:
  https://amara-guest-testing.billiondollarprof.workers.dev (Anthony paid
  for GitHub Actions the same evening). Live comes at the 06:00 go live;
  last go live 2026-12-15, main at a1e1be9 (up to BUILD A.1).

## Accepted warnings (Supabase security advisor)

- None since 2026-12-13 21:00 UTC. The app's actions are thin public doors
  into the private schema. Three INFO notes stay on purpose:
  `private.user_pins`, `private.tv_devices` and `private.tv_pair_tries` have
  RLS and no read rule, because nobody may read them.
- 2026-12-14: one WARN, `auth_leaked_password_protection`, showed on testing
  after the testing sign in was added. It checks passwords against stolen
  lists; Amara Guest has no passwords (sign in is an email code), and the
  check needs the paid plan. Left as it is, as Rhema accepted it
  2026-10-29. Anthony can say otherwise.

## Keys and why each has its rights

- The Worker holds the Supabase **secret key** (Worker secret
  `SUPABASE_SECRET_KEY`, put there by the deploy, never in the repo), so a
  TV, which has nobody signed in, can ask for a code and its room. It calls
  only `tv_start` and `tv_whoami`, the two functions granted to the
  Worker's role alone (2026-12-14).
- amaraguest.com (2027-01-02): bought on his usual Cloudflare account. The
  addresses and what each one opens are in `shared/src/addresses.ts`; the
  Cloudflare side is in `wrangler.jsonc`. amaraguest.com is the front page and
  the guest's phone pages, app. the staff app, tv. the TV, testing. the testing
  site. The first addresses stay open. Sign in emails go out from
  no-reply@amaraguest.com (GitHub secret `AMARAGUEST_RESEND_KEY`, also the Worker's `RESEND_KEY` for the landing page's form). The TV app
  file is still on testing only: a live one waits for the permanent signing key.
