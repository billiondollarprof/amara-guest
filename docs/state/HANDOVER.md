<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# HANDOVER, 2026-12-19

For the next session on Amara Guest. Read this first, then `CLAUDE.md`,
then `docs/state/OPEN.md`. Keep this file true while you work: when a
step below is done, say so here, and move lasting facts into OPEN.md,
SETUP.md or SESSIONS.md. (This replaces the handover of 2026-12-15.)

## 1. Where things stand today (rewritten 2026-12-21)

- **How we work from now (Anthony, 2026-12-21):** he reads and directs as
  the work goes. No scheduled tasks. Do not build ahead of his yes: say
  back what you will do, wait, then build. Things have confused him
  because he was not in the loop. His review of the app is in
  `docs/product/REVIEW-2026-12-21.md` (OPEN 67): read it before anything.
- **Live since 2026-12-29: all that was on testing** (88a9212). Before (2f3512d, 2026-12-16): bookings with money, menus by
  department (Kitchen and Bar), Find a dish. No go live since.
- **Testing** (c968c37, deployed to testing, green): live plus work from
  the session after the third one (session_01S8VxFMnCPRwDw3d83xCgLW),
  NOT live: Home reshaped (greeting by name, Arrivals chart with a note,
  bell, banner on Home), close dishes when a search finds nothing, TV
  search with our own keyboard. Migration 20261219090000_arrivals is on
  the testing database only. No CI run exists for these commits.
- **Branches** (compared by time, 2026-12-21): `claude/relaxed-gauss-s2ksya`
  and `testing` are the same commit (c968c37, newest); `claude/eager-hypatia-
  qmtulf` is older (b74784f, a handover); `main` is oldest. Always compare
  commit dates, not names.
- **Anthony's login**: myamarabusiness@gmail.com, admin of Amara Test
  Hotel (was owner; moved by 20261221100000). Testing:
  https://amara-guest-testing.billiondollarprof.workers.dev/sign-in/
  Until the RESEND key is added, the email carries a sign in link.

## 2. The scheduler: what to do with it

Anthony's standing order (2026-12-13): the work wakes itself and keeps
going; once a day at 06:00 West African time the day's work goes live.

- **Made on 2026-12-19 and NOT reachable from the 2026-12-21 session** (get and
  update both answer not found), bound to session_01S8VxFMnCPRwDw3d83xCgLW.
  Anthony must pause them in the Claude app; do not recreate them:
  trig_018WLN3FKYeQQjWZUaGYLsBk (keep building) and
  trig_01T9dbV66qgqnPmv81xkf4E5 (go live). A new session that takes over
  asks Anthony to pause these two first, then makes its own.
- **Before 2026-12-19 all Amara Guest scheduled tasks were OFF.** The two old ones from
  the first session (trig_01GKx7nganhNCPTDkwDtrNtV keep building,
  trig_01ErXCPMoenoLf7egD79UXyf go live) are paused and bound to that old
  session. The third session's pair (trig_01BGUzFi78RACpRa5Pw8b2pk keep
  building, trig_0175armiPp7a3AQRbBu9gnUG go live) were switched OFF on
  2026-12-16 at his request. They still exist (get_trigger finds them) but
  `list_triggers` with enabled=true shows none, which is why they look
  gone. They are bound to session_01C7Q81RX5oPASP4458RMDzu, the session
  that wrote this note, and their stored prompts are stale (the keep
  building one still names OPEN 45 and 46, long done). Do not switch them
  back on: create new ones below. Deleting them needs his yes. Other tasks in the list (a Dreef
  reminder, Rhema's 21:00 go live) belong to other projects: leave them.
- **Superseded 2026-12-21:** Anthony wants no schedule now. Skip the steps
  below unless he asks for scheduled work again.
- **If he asks for it again**, in your first turn:
  1. `list_triggers`, and make sure no Amara Guest task is on anywhere
     else (two go lives at once would clash).
  2. Create two tasks with `create_trigger`, bound to YOUR session
     (default mode), `initiation: human_request`:
     - "Amara Guest: keep building", cron `37 */2 * * *`, prompt: "Scheduled
       wake-up to keep building Amara Guest (Anthony asked for this on
       2026-12-13). In /home/user/amara-guest: read docs/state/HANDOVER.md
       and docs/state/OPEN.md, then take the next open item there (section
       3 of HANDOVER.md gives the order) and do it the CLAUDE.md way:
       build, use it, look at it, attack it, run npm run verify, update
       OPEN.md and docs/state/SESSIONS.md, commit and push to your branch
       and to testing. Keep going while there is time. Only stop to ask
       Anthony for a deletion, a payment, a secret, a login or a big
       feature's yes. If another session is already working, do nothing.
       End with a short plain report of what is done and what is next."
     - "Amara Guest: daily go live", cron
       `CRON_TZ=Africa/Lagos 47 5 * * *`, prompt: the go live steps in
       CLAUDE.md section 3 (CI and the testing deploy on `testing` by
       workflow_dispatch; if green, fast forward `main`, run the live
       deploy, merge `main` back into `testing`, check the live security
       advisor, short report; a red check stops everything; if GitHub
       will not start a run, write one line and do not deploy another way).
  3. Write both new trigger ids in `docs/state/SETUP.md` and here.
- If the session ends again, hand over the same way: write this file,
  then pause your own tasks so the next session can take them.

## 3. What to build next (2026-12-21: only on his yes, one step at a time)

0. **Anthony's review, `docs/product/REVIEW-2026-12-21.md` (OPEN 67).** The
   plan there: roles first (role under the name, his own role switch, the
   app scoped by role, Admin the Rhema way); then requests and orders
   (urgent red banner, Requests page, instant delivery, accept and
   unavailable, phone orders by department, payments, receipts, check
   out); then Home and check in and bookings; then opinions filters and
   menu photos. Four questions wait for his answers at the end of that
   file. He also needs to pause the two 2026-12-19 scheduled tasks in the
   Claude app.
1. **OPEN 66, Home reshaped**: on testing, not live; reshaped again by the
   review (C).
2. **OPEN 65**, `docs/product/BOOKINGS-AND-BILLS.md` sections 11 and 12:
   smart search (no AI: categories and a word list) and TV search (TV
   keyboard, else our own on screen), a dish photo on Add a dish,
   restaurant screens showing popular dishes then the QR code; then dish
   pictures, the hotel QR, phone orders, then sections 6 to 8 (payments
   by department, check out, receipts, OPEN 55).
3. **OPEN 52** item 6 onward (`docs/product/HOTEL-OPS.md`).
4. Needs his answer first: OPEN 49 (pick lists the Rhema way, said back,
   waiting for yes); OPEN 44 (the AI reply in Private Opinions, and which
   AI service); "Waiting on Anthony" item 3 in OPEN.md (requests and
   Private Opinions: menu or bottom bar; guest's name or only the room).
5. Waiting on him, do not chase daily: the RESEND key and amaraguest.com
   (real sign in codes and the invite email); the TV design's Vercel
   address; his D-U-N-S number for the Play account (OPEN 53).

## 4. How to work (Anthony's way; keep every one)

- **Grammar and writing, always.** British English. No em dashes; a
  hyphen only where the word needs one. The answer first, then only what
  he needs. Short sentences that keep the small joining words. Every
  technical term gets its plain meaning in brackets the first time. What
  is done before what is left. Anything he does himself is a numbered
  list. Read every sentence back for grammar before sending. Run the
  humanizer on prose. Feature names: Private Opinions, Gold List,
  Concierge, Check-Ins, Signature Welcome; never "reviews".
- **He is in charge.** A specific request is done at full size. A big
  feature, or one that reads two ways: say it back in a few lines and wait
  for his yes. Never change what he designed without asking.
- **Rhema first (rule 3A).** Before building anything, check whether
  Rhema (`billiondollarprof/rhema`) has it; study it and build the same or
  better, never less. Name the Rhema files studied.
- **Do things well.** Audit the whole area first. Build. Use it as the
  person would: every button, wrong input, cancel, refresh. Screenshots at
  320, 390, 768, 1280 (and 1920 by 1080 for the TV), and look at them.
  Attack it: another venue's id, twice, the wrong job, a huge file, an
  emoji. For a database change, plant faults and prove a test catches
  each. `npm run verify` must exit 0 before any commit: gate the commit
  on the real exit code (a session once pushed on red).
- **Research until sure** (CLAUDE.md section 5, skill `research`). Steps
  in any dashboard come from its current docs or his screenshot, never
  memory.
- **Record as you go.** Each request into OPEN.md the moment he makes it,
  in his words, with the date. OPEN.md stays under 500 lines: finished
  items leave as one line in SESSIONS.md. Every step into SESSIONS.md.
- **Never:** a secret in the repo, docs or chat; real guest data
  anywhere; one venue reaching another; a check narrowed to get green; a
  force push on `main` or `testing`; money he has not agreed; anything
  that deletes without his yes. Pushing to `main` happens only by the go
  live (the permission check here may stop a push to `main`; then he
  allows it).

## 5. Commands that work

- Branch: work on your session's `claude/...` branch, start it from
  `testing`. This clone may fetch only some branches; fetch by name:
  `git fetch -q origin testing:refs/remotes/origin/testing main:refs/remotes/origin/main`.
  Push to testing as a fast forward:
  `git merge-base --is-ancestor refs/remotes/origin/testing HEAD && git push -q origin HEAD:testing`.
- Everything local: `npm run verify`. Database, fresh, with undo and redo
  and the outside hotels guard: `bash scripts/local-db.sh`.
- Testing database, migrate and run every test there:
  `NODE_USE_ENV_PROXY=1 node scripts/supabase-migrate.mjs testing`.
- Screen checks (about 1,300): build with the testing address first,
  because verify builds without it:
  `NEXT_PUBLIC_SUPABASE_URL=https://nohdmnlvvadxcrfmyomi.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npm --prefix web run build`,
  then `npm run check:screens` (run it in the background; it is long).
- Testing deploy:
  `gh api -X POST repos/billiondollarprof/amara-guest/actions/workflows/deploy.yml/dispatches -f ref=testing -f 'inputs[target]=testing'`;
  live is the same with `ref=main` and `target=live`, at the go live only.
- Skills in `.claude/skills/`: align, beauty, new-migration, research,
  self-check, ux. Use them; improve them when they miss something.

## 6. What this environment had that a new one may need

If any of these is missing, ask Anthony. Keys go only through the secure
credential form, never in chat.

- **Network hosts:** api.supabase.com; nohdmnlvvadxcrfmyomi.supabase.co
  (testing) and vsfrgbvcqcuhljdlwjze.supabase.co (live);
  amara-guest-testing.billiondollarprof.workers.dev; api.cloudflare.com;
  plus GitHub and the package registries.
- **Keys for the session** (details in `docs/state/SETUP.md`): the
  Supabase access token for api.supabase.com (organisation access, ends
  about 2027-01-14) and the Cloudflare token "Claude_access_token" (ends
  about 2027-01-14). A 401 from either host means the key is missing or
  expired: ask him for a new one through the form.
- **GitHub secrets** (already saved, nothing to do): SUPABASE_ACCESS_TOKEN,
  the two AMARA_GUEST database passwords, CLOUDFLARE_API_TOKEN,
  CLOUDFLARE_ACCOUNT_ID. Waiting: RESEND_API_KEY.
- **Repositories:** billiondollarprof/amara-guest, plus
  billiondollarprof/rhema and billiondollarprof/amara to study (rule 3A).
- **Connectors:** Google Drive (folder "Amara Guest": keep the plan copy
  and the skills write-ups current, OPEN 61), Supabase, Cloudflare, and
  the `gh` command line.
- **Made-up test account on testing:** agent.check@example.com, owner of
  Amara Test Hotel, for walking the real site.

## 7. Added by the third session, 2026-12-19 (details nobody should have to rediscover)

**What that session built (all live):** bookings with money; menus by
department; Find a dish. In order of commits: 215b9e1 and 1fc8485
(bookings database and screens), 4b53eae (departments), 08ee58e (Find a
dish), then doc commits. Migrations `20261216170000_booking_money`,
`170100_hook_paid`, `180000_transfer_unpaid`, `190000_departments`; tests
035 to 038; screens `booking-money.mjs`, `booking-money-db.mjs`,
`hotel-menu.mjs`. Last go live: live deploy 49889487978 green, CI run
49887647461 and testing deploy 49887651997 green, 1,286 screen checks.

**How the departments work (so nobody re-derives it):**
- Table `departments` (venue_id, job kitchen or bar, name up to 30 letters,
  dial digits up to 8), seeded Kitchen and Bar for every venue by trigger.
  Admin changes them through `set_department` (logged).
- `dishes.department` is kitchen or bar. `concierge_kinds` gained
  `bar_service` (the TV tile "Drinks"). `request_job` maps it to the bar;
  `request_served` refuses a dish from another department; `tv_order` makes
  one request per department so a mixed order splits.
- `tv_concierge` returns each dish with its department and a
  `departments` list; the Worker passes it through. The TV shows Room
  service (Kitchen's name) and Drinks (Bar's name), each opening its own
  menu, with the name and number at the top. No bar dishes: Drinks is a
  plain request.
- Shared code: `shared/src/menu.ts` `findDishes` (first letters of any word,
  accents ignored); `shared/src/concierge.ts` `isOrder`, `RequestJob` bar.

**Things that bite (learned the hard way):**
- A migration already on testing is never edited: change it with a new one.
- As `service_role` in a database test, only call functions; read tables
  after `reset role`. Supabase testing refuses what the local copy allows.
- Screen scripts: the floating confirm is role `alertdialog`, window
  panels are `dialog`; CSS uppercase changes `innerText`, so match with a
  case-insensitive regex. After adding a Concierge tile or a nav item,
  update `tv-concierge.mjs`, `staff-requests.mjs` (12 ticks) and
  `menu.mjs` (the menu list includes Menu for hotels).
- `npm run verify` builds WITHOUT the testing address; rebuild with it
  before `check:screens`. A script over 500 lines fails check-repo (docs
  and scripts count; it counts one more than `wc -l`). OPEN.md is at 498.
- Planted faults: copy the migration, change a line with python, run
  `npm run check:db`, expect FAIL, restore the copy.
- Commit trailers: use exactly the attribution lines in the current system
  reminder; never name a model anywhere else.

**Decisions waiting on Anthony (next week, with his notes):**
- In house on Home: three guests and See all, or none (HOME-SCREEN.md).
- Whether to switch the PIN unlock to the whole browser. It is per tab by
  design (sessionStorage; sign in is shared through localStorage). He said
  leave it. Do not change it.
- He will bring notes from using the live app. Record each in OPEN.md at
  once, in his words.

**Known loose ends (not forgotten, not urgent):**
- Takings do not yet account for refunds. The old `check_in` door does not
  force money (the new `arrive` and `check_in_paid` do). Unpaid expired
  bookings pile up in `booking_states`. OPEN 52 items 6, 9, 7 and 10, and
  OPEN 55, 58 and 61 are still open (see OPEN.md).
- Drive folder "Amara Guest": the plan copy lacks BOOKINGS-AND-BILLS
  sections 9 to 12 and HOME-SCREEN.md. Update it with the next build.
- TV keyboard for search (BOOKINGS-AND-BILLS.md section 11): the Android
  app detects the TV keyboard; otherwise a small keyboard icon beside a
  corner search box and a closable pointer note.
- Section 12: "Attach a photo of the dish" on Add a dish (default
  picture otherwise); restaurant screens show popular dishes, one by one or
  in a grid, then the QR code.
