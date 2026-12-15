# HANDOVER, 2026-12-15 (about 07:10 UTC)

From the session that built A.1, A.3 and most of A.2 to the next session.
Read this, then `CLAUDE.md`, then `docs/state/OPEN.md`. Delete this file
once its first section is done and its facts are in OPEN.md.

## 1. Do first, in this order

Status 2026-12-15 (next session): step 1 built and on testing (OPEN.md
47); step 2 checked, the deploy of 8979fa8 passed. The two scheduled
tasks in section 3 were no longer found; the Supabase and Cloudflare keys
in section 5 are gone until Anthony makes new ones.

1. **Sign in screen, Anthony 2026-12-15 08:03 (with a screenshot).**
   - "I'm not seeing multiple image animation just like in Rema ... image
     displaying animated slowly ... moving out and zooming in and another
     image coming out." Study Rhema's `web/components/auth/SignInPhotos.tsx`,
     `SignInPhotos.module.css`, `Auth.module.css` and
     `web/app/sign-in/page.tsx`. Build the same slow zoom and crossfade
     of several hotel pictures behind the sign in card, or better (rule
     3A in CLAUDE.md). Respect reduced motion.
   - "The thing is not stretched. You can see white side at the top, white
     bottom, so the image is not on full screen." On his iPhone the
     picture does not reach the top and bottom edges. Make it cover the
     whole screen at every size (check 100dvh, the safe areas, and that
     no rounded panel or body background shows). Screenshot at 320, 390,
     768, 1280 and an iPhone device in Playwright.
2. **Confirm the testing deploy of commit 8979fa8** (the front page Sign
   in button). It was dispatched; the wait was cut off. Check:
   `gh api 'repos/billiondollarprof/amara-guest/actions/runs?branch=testing&per_page=1'`.
   If red, read the failed step and fix.
3. **Wait for Anthony's answers** on the two plans repeated back to him
   (OPEN.md items 45 and 46). Do not build them before his yes:
   - The invite the Rhema way: Admin with tabs Staff and Invite; full
     name, email, job, Access ticks set by the job and changeable;
     Invitations with Waiting, Expired, Cancelled, Copy link, Cancel,
     Send again; the "taken off before" reminder. Per-person ticks stored
     in the database. Studied: Rhema `web/app/admin/_parts/InviteTab.tsx`,
     `AccessTicks.tsx`, `StaffTab.tsx`, `web/lib/admin/admin.ts`.
   - Who registers picks owner, manager or admin; sign up asks name and
     hotel or restaurant, then country, city, location (Amara asks state
     and city: `Amara/src/sections/supabase-auth/supabase-auth.js` near
     line 1918). Phone later, in the admin settings.
   - His three open questions: what Rhema's "Room" means for a hotel;
     whether "admin" is a role beside owner and manager; yes to build.
4. Then the next BUILD step (docs/product/BUILD.md section 9): B.1
   bookings, unless he says otherwise.

## 2. Where things stand

- **Live (main, a1e1be9, 2026-12-15 06:00 WAT go live):** everything up
  to BUILD A.1 (jobs and access). Live advisor: only accepted notes.
- **Testing (8979fa8):** A.3 Team and A.2 invites (all but the email),
  migration 20261215070000_team on the testing database, front page Sign
  in button. Goes live at the next 06:00 go live if green.
- **Anthony's login:** myamarabusiness@gmail.com, owner of "Amara Test
  Hotel" on testing. Address:
  https://amara-guest-testing.billiondollarprof.workers.dev/sign-in/
  Until the RESEND key is added the email carries a link (15 minutes, 2
  emails an hour, only to emails on the Supabase account's team).
- **Waiting on Anthony:** the AI reply plan for Private Opinions and which
  AI service (OPEN.md 44); the RESEND key and amaraguest.com; the TV
  design's Vercel address; answers in section 1, step 3.

## 3. How this session worked (keep doing it)

- **Grammar and writing:** British English, no em dashes, a hyphen only
  where the word needs one, the answer first, each technical term with its
  plain meaning in brackets the first time, numbered lists for anything he
  does, what is done before what is left. Run the humanizer on prose.
  Read every sentence back for grammar before sending.
- **Do things well:** audit the whole area first; build; use it as the
  person would (click every button, wrong input, cancel, refresh);
  screenshots at phone and desktop and LOOK at them; attack it (another
  venue, twice, wrong person); plant faults in a migration to prove the
  tests catch them; `npm run verify` must exit 0 before any commit (gate
  the commit on the real exit code; this session once pushed on red).
- **Research:** when unsure how, search until sure (CLAUDE.md section 5);
  check Rhema first for anything it already has (rule 3A).
- **Wake yourself up:** scheduled tasks on this account keep the work
  going. trig_01GKx7nganhNCPTDkwDtrNtV wakes every 2 hours at :42 UTC to
  take the next BUILD step; trig_01ErXCPMoenoLf7egD79UXyf runs the 06:00
  WAT go live. Both fire into THIS session today. In the new session,
  check them with list_triggers, and point them at the new session
  (update_trigger or create new ones bound to it), so the work never
  stops. Ask Anthony only for a deletion, a payment, a secret or a login.
- **Record as you go:** every request into OPEN.md at once (keep it under
  500 lines: finished items leave as one line in SESSIONS.md); each step
  into SESSIONS.md; BUILD.md ticks.

## 4. Commands that work here

- Push: work on `claude/relaxed-gauss-s2ksya`, then fast forward testing:
  `git fetch -q origin testing:refs/remotes/origin/testing && git merge-base --is-ancestor origin/testing HEAD && git push -q origin HEAD:testing`
  (`git checkout testing` fails in this clone.)
- Local database, everything: `bash scripts/local-db.sh`.
- Testing database, migrate and every test:
  `NODE_USE_ENV_PROXY=1 node scripts/supabase-migrate.mjs testing`.
- Build for screen checks (verify rebuilds without these):
  `NEXT_PUBLIC_SUPABASE_URL=https://nohdmnlvvadxcrfmyomi.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npm --prefix web run build`
  then `npm run check:screens` (18 scripts, about 600 checks).
- Testing deploy: `gh api -X POST repos/billiondollarprof/amara-guest/actions/workflows/deploy.yml/dispatches -f ref=testing -f 'inputs[target]=testing'`.
- Supabase projects: testing nohdmnlvvadxcrfmyomi, live vsfrgbvcqcuhljdlwjze.
  The security advisor is read through the Management API
  (`https://api.supabase.com/v1/projects/<ref>/advisors/security`).

## 5. What this environment had that a new one may need

Ask Anthony for any of these the new environment lacks. Never paste a
secret in chat; use the secure credential form.

- **Network hosts allowed:** api.supabase.com, the two Supabase project
  hosts (nohdmnlvvadxcrfmyomi.supabase.co, vsfrgbvcqcuhljdlwjze.supabase.co),
  amara-guest-testing.billiondollarprof.workers.dev, plus GitHub and the
  package registries.
- **Network secrets saved on the environment (values never shown):** the
  Supabase Management API token for api.supabase.com (SQL, migrations,
  advisor, and the service key used inside scripts only), and the
  Cloudflare token for api.cloudflare.com (reads only; deploys go through
  GitHub). If calls to those hosts answer 401, ask for them with the
  credential form.
- **Repositories attached:** billiondollarprof/amara-guest (this one) and,
  for rule 3A, billiondollarprof/rhema and billiondollarprof/amara.
- **Connectors used:** Google Drive (the "Amara Guest" plan copy, to
  update when the plan changes), Supabase, Cloudflare, GitHub CLI `gh`.
- **Made up accounts on testing:** agent.check@example.com (PIN 2580),
  owner of Amara Test Hotel, used for walking the real site with a magic
  link made by a script that keeps the service key inside its own process.
  Scratch scripts lived in this session's scratchpad and are gone; rebuild
  them only if needed.
