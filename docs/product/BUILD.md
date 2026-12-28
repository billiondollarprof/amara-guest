# BUILD.md: how Amara Guest is built, and the order of work

Written 2026-12-13. `PLAN.md` says what the product does. This file says how
the code is shaped and in which order it is built. An agent that wakes up
to continue the work reads `docs/state/OPEN.md`, then the first unticked
step in section 9, and does it.

## 1. Goals, in Anthony's words (2026-12-13)

"Easy to add features, it's light, it's well built with no bugs." "Even
when 10,000 people are using it at once, the only thing that might be
issue is ... we don't have subscription." "We get the most we can get at a
free tier before we upgrade." At least 50 hotels' staff on the free tiers.

## 2. The parts

| Folder | What it is | Runs on |
|---|---|---|
| `web/` | Next.js, TypeScript, static export. Landing, app, TV page, opinions page. | Cloudflare (files) |
| `worker/` | One Cloudflare Worker: `/api/*`, the TV's live line, the webhook, uploads, scheduled messages | Cloudflare Workers |
| `worker/src/rooms/` | The Durable Object, one per venue, holding each TV's live line | Cloudflare Durable Objects (SQLite, free plan) |
| `supabase/migrations/` | Every database change, with its undo in `supabase/rollbacks/` and tests in `supabase/tests/` | Supabase |
| `android-tv/` | The TV app (Kotlin): launcher, screensaver, normal app around the TV page | Android TV |
| `scripts/` | Checks that run locally and in CI | Node |
| `.claude/skills/` | How to do repeated jobs | Agents |

Parts never import from inside each other. `web/lib/` holds what screens
share. `shared/` holds types and rules that both `web/` and `worker/` use
(for example the visit greeting rules), so they cannot drift.

## 3. Inside `web/`

One folder per screen under `web/app/`, one folder per feature under
`web/lib/`. A screen file renders; a `lib` file fetches, saves and checks.
No file over 500 lines (`scripts/check-size.mjs` fails the build).

Screens, first version:
- `/` landing (a simple one until the Scrollcraft one)
- `/sign-in/` email code, then PIN on the device
- `/app/` overview, `/app/rooms/`, `/app/check-ins/`, `/app/gold-list/`,
  `/app/opinions/`, `/app/concierge/`, `/app/requests/`, `/app/pictures/`,
  `/app/settings/` (owner only: venue details, staff, keys for the webhook)
- `/app/services/` ask us to build or connect a website
- `/tv/` the TV page (served on tv.amaraguest.com)
- `/o/` Private Opinions on the guest's phone
- `/privacy/`, `/terms/`, `/acceptable-use/`

Feels like an app: after sign in the app prefetches every screen the role
can open; data shows from the device cache at once and refreshes behind;
changes show on screen before the save finishes and roll back if it fails.

## 4. Inside `worker/`

`worker/src/index.ts` only routes. Each route is its own file:
- `tv-pair.ts` a TV asks for a code, staff confirm it, the TV gets a key
- `tv-state.ts` a TV with its key asks what to show
- `live.ts` the TV's live line, the venue's Durable Object, and the nudge
- `checkin-hook.ts` the webhook for other check-in systems
- `opinions.ts` a guest's opinion, from the QR code
- `pictures.ts` signed uploads to R2, and serving pictures
- `messages.ts` the morning thank you and the paid follow up (cron)

The Worker talks to Supabase with the service key only inside these files,
and only after checking the caller (a staff member's session, a TV's key,
a hotel's webhook key, or a guest's opinion token).

## 5. Security, built in from the first commit

1. **Venue isolation in the database.** RLS on every table, checked through
   one function, `is_member(venue_id)`. A test generator makes a "hotel A
   cannot see hotel B" test for every table; a new table without one fails
   CI.
2. **New tables start closed.** Supabase is set so: RLS on by default, no
   automatic grants (checked 2026-12-13 on both projects).
3. **Keys stored as hashes only:** TV keys, webhook keys. Revocable.
4. **Opinion links are signed.** The QR code carries a token for that stay,
   signed by the Worker, so nobody can post opinions to a hotel they never
   stayed in, and one stay gives one opinion thread.
5. **Rate limits** on every public route with Cloudflare's Rate Limiting
   binding (opinions, pairing, sign in, webhook), plus the double-action
   guard in the database for money and messages.
6. **Turnstile** (Cloudflare's free bot check) on sign in and opinions.
7. **Headers:** a strict Content Security Policy, HSTS, no framing except
   the TV app, checked by a script on every build.
8. **No guest data in logs.** Logs name the record, never the guest.
9. **Dependencies audited** (`npm audit`, high and critical fail).
10. **Secrets** only in GitHub secrets, Cloudflare secrets, or this
    session's network secrets. A scan for secrets runs on every build.

## 6. Holding the load on free tiers

| Limit (free) | How we stay under it |
|---|---|
| Workers: 100,000 requests a day | Screens are static files (not counted). TVs keep one hibernated live line; pings are answered by the Durable Object's auto response, which does not wake it. |
| Durable Objects: SQLite only, 5 GB | One object per venue, holding only who is connected. |
| Supabase: 200 live connections, 500 MB, 5 GB traffic a month | Staff screens read through the cache; live updates only on Check-Ins and Requests, closed when the screen closes. TVs never connect to Supabase. Pictures are on R2, never in Supabase. |
| R2: 10 GB, free downloads | Pictures resized to WebP before upload. |
| Supabase pauses after 7 days idle | A daily keep awake ping, as in Rhema. |

Numbers checked 2026-12-13 against Cloudflare's and Supabase's pages;
check again before launch. A load test (k6, as in Rhema) runs on testing
before the first hotel.

Moving a project to a paid Supabase organisation later is a project
transfer between organisations, which Supabase supports. Check the steps
on the day.

## 7. Checks and going live (Rhema's way, improved)

Kept from Rhema: `npm run verify` (audit, format, lint, types, unit tests,
database tests, build) runs locally before every push; testing first;
live once a day at 06:00 West African time with the GitHub checks run once; a smoke test
against the address just deployed; old versions kept for rollback.

Improved:
1. **GitHub checks do not run on every push.** They run once a day, at the
   06:00 go live, started by hand (`workflow_dispatch`). During the day the
   same `npm run verify` runs on the agent's machine.
2. **One workflow, three jobs** in place of many: `verify`, then
   `deploy-testing`, then `deploy-live` (only on `main`). Cached installs;
   a newer push cancels an older run; jobs skip when their files did not
   change. Fewer GitHub minutes.
3. **A preview address for every branch** with `wrangler versions upload`,
   free, so a change can be seen before it reaches testing.
4. **Gradual deploys on live**: the new version takes a small share of
   traffic first, then all, using Cloudflare's gradual deployments. A bad
   version is rolled back in one command.
5. **Database tests on a throwaway Postgres** in CI, with the venue
   isolation tests generated per table.
6. **The page weight is checked**: the TV page and opinions page have a size
   budget, so they stay fast on a cheap Android stick.
7. **Screens checked by script** at phone, tablet, desktop and 1920 by 1080
   TV sizes, light and dark: overflow, alignment, contrast, every button.
8. **When GitHub Actions cannot run** (billing, outage), the same steps run
   from the agent's session with the same scripts, and the result is
   written in `docs/state/SESSIONS.md`.

## 8. Copyright and licence

All code, designs and text belong to StellaXafe Technologies Limited
(RC 8354207, Port Harcourt, Nigeria). The repository is private and
carries a proprietary licence (`LICENSE`). Every source file carries a
one-line copyright header. Third-party code keeps its own licence, listed
in `THIRD-PARTY.md`; only permissive licences (MIT, Apache 2.0, BSD, ISC)
are used, so nothing forces our code open.

## 9. The order of work

Tick each step only when it is built, used, attacked and verified.

### Phase 1: the foundation
- [x] 1.1 Repository shape: workspaces, TypeScript strict, lint, format,
      `npm run verify`, size check, secret scan, licence headers.
- [x] 1.2 `web/` Next.js static export with the brand (deep emerald, ivory,
      charcoal, champagne gold; Playfair and Plus Jakarta Sans).
- [x] 1.3 `worker/` with routing, headers, rate limits, and wrangler config
      for testing and live.
- [x] 1.4 First deploy to a free workers.dev testing address, through
      `.github/workflows/deploy.yml` (the agent's machine cannot upload to
      Cloudflare: the proxy replaces the upload pass).
- [x] 1.5 Database: venues, venue_members, `is_member`, activity_log, with
      tests, on a local Postgres, then on Supabase testing.

### Phase 2: rooms and check in
- [ ] 2.1 Sign in by email code, then PIN. Built and checked
      (`scripts/screens/sign-in.mjs`, database tests 003). Ticked once a
      real email sign in works on the testing address.
- [ ] 2.2 Venue setup and Rooms. Built and checked (`scripts/screens/venue.mjs`,
      database tests 004). Ticked with 2.1 once used for real on testing.
- [ ] 2.3 Guests and stays: check in, check out, visit counting, Gold List.
      Built and checked (`supabase/tests/005_check_ins.sql`,
      `scripts/screens/check-ins.mjs`). Ticked once used for real on testing.
- [ ] 2.4 TV pairing with a 6 letter code. Built and checked
      (`supabase/tests/006_tv_pairing.sql`, `worker/src/tv.test.ts`,
      `scripts/screens/tv.mjs`). Ticked once a real TV pairs on testing.

### Phase 2A: access and booking (Anthony's yes, 2026-12-15). Do these next.
- [x] S.1 Services: each service shows services@amaraguest.com, with the
      email already written ("keep it professional"). Mail arrives once
      amaraguest.com is bought and its email is set up.
- [x] A.1 Jobs and access in the database. Jobs: owner, manager,
      supervisor, front desk, kitchen, bar, storekeeper, housekeeping.
      Owner and manager have admin access. A supervisor sees everything
      and changes nothing, unless an admin gives them admin access. Each
      job adds and changes things on its own side; only admin access
      removes, and removed records stay for the owner.
      Done 2026-12-15: migration 20261215050000_jobs_access (the eight
      jobs; admin_access for a supervisor; removed_at keeps a person on
      record with no access; sees_all, sees_guests, works_desk). Kitchen,
      bar, storekeeper and housekeeping see the venue, rooms and menu and
      never a guest, until their sides come with the Inventory Tracker.
      Screens follow it (shared/access.ts; jobs.mjs).
- [ ] A.2 Invites: an admin types the person's email and picks the job;
      they get an email saying they are invited; they sign in with the 6
      digit email code, set their PIN, and are in. Email is who they are.
      (The invite email needs our own sender: RESEND key and the domain.)
      Built 2026-12-15 except the email itself: the invite waits 14 days
      for whoever signs in with that address, and joins them on sign in
      (team_accept). Until the email can go, Team says what to tell them
      and copies the message. Ticked when the email goes out.
      2026-12-15, the Rhema way (OPEN.md 45): Team has the tabs Staff and
      Invite; the invite takes a full name, an email, a job and four access
      ticks the job sets and an admin may change (desk, guests, everything,
      admin); Invitations show Waiting, Expired or Cancelled with Copy
      link, Cancel and Send again; inviting someone taken off before says
      so. Migration 20261215090000_invite_ticks.
- [x] A.3 Team, behind the menu icon: who works here, their job, invite,
      change a job, give a supervisor admin access, take someone off
      (kept on record).
      Done 2026-12-15: migration 20261215070000_team (venue_invites;
      team_invite, team_cancel_invite, team_accept, team_list,
      team_change, team_remove, team_restore, team_gone). Nobody changes
      the owner or themselves; only the owner deals with managers.
      Someone taken off is told so after sign in, not asked to set up a
      venue. Test 020 (9 checks, 8 planted faults caught); team.mjs.
- [x] B.1 Bookings in the database: guest name and phone, the room (the
      number is enough; its type comes from the room), arrival, departure
      (when the paid time ends unless extended), where it came from. A
      booked or occupied room is not offered for those days.
      Built 2026-12-15: migrations 20261215130000_bookings (bookings;
      book, booking_change, booking_cancel, booking_check_in, rooms_free)
      and 20261215130100_bookings_desk (a walk-in is refused a room booked
      for tonight; a stay cannot run into the next booking). Test 023 (9
      checks, 7 planted faults caught). Used through B.2's screens.
- [x] B.2 Bookings inside Check-Ins, uncluttered: today's arrivals, then
      the rest; New booking; Check in on a booking with one tap, nothing
      typed again.
      Built 2026-12-15: Check-Ins has two tabs, Rooms and Bookings (with
      the count due), kept in the address. A room booked tonight shows the
      guest and Booked. New booking: name, WhatsApp, Today, Tomorrow or
      another day, nights as buttons, only the rooms free for those
      nights (typed when more than 8). The booking opens to Check in,
      Change or Cancel booking (asked first). Screen check bookings.mjs.
- [x] B.3 Each hotel's own webhook address and key, for its booking
      system: new, changed and cancelled bookings, check in, check out.
- [ ] B.4 A small test booking system on its own address that sends
      bookings to B.3 the way a real one would, to prove it works. Built
      and checked: its own Worker (`test-pms/wrangler.jsonc`,
      `worker/src/test-pms/`, 8 tests; `scripts/screens/test-pms.mjs`),
      deployed with testing only, reaching the testing Worker by a service
      binding. The deploy's smoke test sends a made up key through it and
      expects unknown_key back. Ticked once a real key has sent a booking.

### Phase 2R: restaurants (Anthony, 2026-12-14: "yes ... do it now")
A restaurant is its own kind of venue: no rooms, no check ins, no Gold
List. It has a menu and screens. Its TVs show the dishes in turn and, every
hour by default (a setting), the thank-you with the QR code.
- [ ] R.1 Database: dishes (section, name, price, note, sold out), the
      thank-you interval on the venue, and tv_show for the TV. A
      restaurant's screens are rows in `rooms`, so pairing is unchanged.
      Built and checked (`supabase/tests/008_restaurants.sql`, on Supabase
      testing).
- [ ] R.2 Worker: GET /api/tv/show. Built and checked (`worker/src/tv.test.ts`).
- [ ] R.3 Staff app for a restaurant: Home, Menu, Screens, Details (with
      the thank-you interval). No Check-Ins or Gold List. Built and checked
      (`scripts/screens/restaurant.mjs`, 68 checks; restaurant screens in
      the align walk). Ticked once a real restaurant has used it on testing.
- [ ] R.4 The restaurant TV: dishes in turn, the hourly thank-you with the
      QR code, in Anthony's design (TV-APP.md section 6). Built and checked
      (`scripts/screens/tv-restaurant.mjs`, at 720p, 1080p and 4K, with a
      fake clock). The QR code leads to /o/, which says Private Opinions
      opens soon, until BUILD 4.1 builds it. Ticked once a real restaurant
      screen has run it on testing.

### Phase 3: the TV
- [ ] 3.1 The TV page: welcome (three visit kinds), ribbons and sound.
      Built and checked (`supabase/tests/007_tv_welcome.sql`,
      `worker/src/tv.test.ts`, `scripts/screens/tv-welcome.mjs`). Ticked once
      a real check in welcomes a guest on a real TV on testing. Until 3.3,
      a TV that is on notices a check in within a minute.
- [ ] 3.2 The picture show, and picture upload with clean up. Part built
      (2026-12-14): an idle hotel TV plays Anthony's loop (the name in a
      gold ring, Amara's own pictures with titles that claim nothing about
      the hotel, a Good to know page), and the welcome takes his layout
      with Wi-Fi, room phone numbers (venues.dial_numbers, set in
      Details), breakfast and checkout small at the foot
      (`supabase/tests/009_tv_details.sql`, `scripts/screens/tv-welcome.mjs`).
      2026-12-15: each venue's own pictures, in Cloudflare R2. Details
      has Pictures on the TVs (admin access adds up to 12, titles them,
      orders them, removes them into Removed); the phone shrinks a photo
      to at most 1920 by 1080 before it leaves; the database gives a
      one-time 10 minute ticket; the Worker checks the bytes are a JPEG,
      PNG or WebP of at most 6 MB, stores them, and serves them to the
      TVs; every night at 02:20 UTC it deletes pictures removed over 30
      days ago and unfinished uploads, from R2 and the database
      (`supabase/tests/018_venue_photos.sql`, `worker/src/photos.test.ts`,
      `scripts/screens/pictures.mjs`). The deploy makes the bucket
      (amara-guest-pictures, and -testing) if it is missing. Ticked once a
      real picture plays on a real TV on testing.
- [ ] 3.3 The live line (Durable Object), wake and idle behaviour. Built
      2026-12-15: one Durable Object per venue (VenueLine, SQLite, free
      plan) holds its TVs' WebSockets, hibernating, and answers "ping"
      without waking. A paired TV opens GET /api/tv/live with its key as
      the WebSocket protocol, never in the address; the database names its
      venue (migration 20261215190000_tv_live). After a check in or check
      out, staff send POST /api/tv/nudge (their sign in token, checked,
      and only for a venue they work at), and the booking webhook nudges
      after its own check in or out. The line only says "look"; the TV
      then asks the Worker as before. While the line is up the TV asks
      every 5 minutes instead of every minute; when it drops, the TV asks
      at once, every minute again, and reconnects (2 s doubling to 60 s).
      It also asks at once when it wakes or the network is back
      (`supabase/tests/026_tv_live.sql`, `worker/src/live.test.ts`,
      `scripts/screens/tv-live.mjs`, and a local run of the real Worker).
      Ticked once a real check in reaches a real TV on testing at once.
- [ ] 3.4 The Private Opinions card after 24 hours. Built 2026-12-14: once
      the open stay in a room is 24 hours old, tv_show says opinionsDue (a
      yes or no only), and the room's TV wakes on "How is your stay so far?"
      with a QR code to /o/ on the ivory card, about 3 minutes, once per
      wake (`supabase/tests/016_tv_opinions_card.sql`,
      `scripts/screens/tv-opinions.mjs`). Since 4.1 the card stops once the
      stay has given its opinion. Ticked once seen on a real TV.

### Phase 4: guests and staff
- [ ] 4.1 Private Opinions on the phone (chat-like, emoji first). Built
      2026-12-15: every stay and every room has its own long random code;
      the TV's QR code carries it (/o/?c=...). The phone page asks, offers
      five faces, answers in kind (a sad face gets one apology and "for
      anything urgent, please call the front desk"), takes an optional
      note up to 1000 characters, sends once, and thanks. One opinion per
      hotel stay, open until 7 days after checkout; a restaurant screen
      takes up to 30 an hour. Only the Worker can drop one
      (GET and POST /api/opinions, 6 a minute per address); staff read
      their own venue's and can never change or delete them
      (`supabase/tests/017_opinions.sql`, `worker/src/opinions.test.ts`,
      `scripts/screens/opinions.mjs`). 4.1b built 2026-12-16: Private
      Opinions behind the menu icon, for every job that deals with guests
      (kitchen, bar, storekeeper and housekeeping never see it). The five
      faces counted; unhappy ones nobody has handled first, as in Amara's
      inbox; filters All, Needs attention, Unhappy, With a note; front desk
      and admin access tap Mark handled (once, logged; migration
      20261216010000_opinion_attend, test 027; shared/opinions.ts
      opinionOrder; scripts/screens/staff-opinions.mjs, 22 checks).
      Ticked once a real guest has dropped one on testing.
- [ ] 4.2 Concierge on the TV, and Requests for staff. Built 2026-12-16:
      any arrow or OK on a hotel TV's remote opens the Concierge (the loop
      says "Press OK for the Concierge"): Good to know (the Wi-Fi with a QR
      code that joins it, meals, checkout, numbers), then 11 things a guest
      can ask for (towels, pillows, toiletries, cleaning, laundry, room
      service, wake up call with a time, late checkout until a time, call
      me, a taxi with how soon, airport transfer). Nothing is typed. Each
      tile shows its own request's state; Back goes back; a minute with no
      press returns to the pictures. Only the Worker asks, for an open stay
      in a paired hotel room, one of each thing waiting, 20 an hour at
      most; the next guest never sees the last one's (migration
      20261216030000_concierge, test 028; worker/src/concierge.ts;
      shared/concierge.ts and remote.ts). Staff: Requests behind the menu
      for every job at a hotel, waiting ones first, Done once and logged; a
      new request chimes and shows a banner naming the room on any screen
      (every 20 seconds while the app is open); Details, Concierge ticks for
      admin access (`scripts/screens/tv-concierge.mjs`,
      `scripts/screens/staff-requests.mjs`). Ticked once a real guest's
      request reaches a real front desk on testing.
- [ ] 4.3 The check-in webhook and its keys.
- [ ] 4.4 Services tab. Legal pages and FAQ.

### Phase 5: messages and the TV app
- [ ] 5.1 Morning thank you, WhatsApp then SMS (reusing Amara's WhatsApp).
      The rules: `REVIEW-2026-12-23.md` section 17.
- [ ] 5.2 The paid follow up for unhappy guests.
- [ ] 5.3 Sign in by WhatsApp code (Supabase Send SMS hook).
- [ ] 5.4 The Android TV app.

### Phase 6: launch
- [ ] 6.1 Load test, security pass, every screen checked.
- [ ] 6.2 The Scrollcraft landing page.
