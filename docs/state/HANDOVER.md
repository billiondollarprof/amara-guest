<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# HANDOVER, 2026-12-19

For the next session on Amara Guest. Read this first, then `CLAUDE.md`,
then `docs/state/OPEN.md`. Keep this file true while you work: when a
step below is done, say so here, and move lasting facts into OPEN.md,
SETUP.md or SESSIONS.md. (This replaces the handover of 2026-12-15.)

## 1. Where things stand today

- **Paused at Anthony's request** since 2026-12-16 ("until next week", to
  save his weekly limit). He is using the live app and noting what he
  sees. Do not start new building until he says he is back.
- **Live** (`main`, 2f3512d, gone live 2026-12-16 at his request): all of
  BUILD up to Phase 2A, plus the invite the Rhema way with access ticks,
  registration (owner, manager or admin picks their role; venue, country,
  city, location), manager titles and supervisor areas, sign in with the
  moving pictures, the AmaraGuest brand, the PIN screen as Rhema's, the
  back button, bookings with money (Booked unpaid, Part paid, Paid,
  Expired, transfer to a walk in, release with refund and PIN), menus by
  department (Kitchen and Bar), Find a dish, the TV menu and requests to
  jobs. Demo data is seeded on testing only (`scripts/testing-seed.mjs`).
- **Testing** (d875b24): live plus three doc commits (the Home screen
  plan, `docs/product/HOME-SCREEN.md`, and two session notes). Nothing
  untested is waiting to go live.
- **Anthony's login**: myamarabusiness@gmail.com. Testing:
  https://amara-guest-testing.billiondollarprof.workers.dev/sign-in/
  Until the RESEND key is added, the email carries a sign in link (15
  minutes, 2 emails an hour, only to emails on the Supabase team).

## 2. The scheduler: what to do with it

Anthony's standing order (2026-12-13): the work wakes itself and keeps
going; once a day at 06:00 West African time the day's work goes live.

- **Today all Amara Guest scheduled tasks are OFF.** The two old ones from
  the first session (trig_01GKx7nganhNCPTDkwDtrNtV keep building,
  trig_01ErXCPMoenoLf7egD79UXyf go live) are paused and bound to that old
  session. The second session's pair (trig_01BGUzFi78RACpRa5Pw8b2pk,
  trig_0175armiPp7a3AQRbBu9gnUG) were switched off on 2026-12-16 and no
  longer show in this account's list. Other tasks in the list (a Dreef
  reminder, Rhema's 21:00 go live) belong to other projects: leave them.
- **When Anthony says he is back**, in your first turn:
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

## 3. What to build next, in order (each waits for him to resume)

1. **OPEN 66, Home screen reshaped**: quick buttons, numbers, a chart
   with a note, "requests for you" with a banner and bell, a personal
   greeting, no Gold List. In full: `docs/product/HOME-SCREEN.md`.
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
