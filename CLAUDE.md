# CLAUDE.md

The rules for Amara Guest: luxury in-room TV displays, a concierge and
Private Opinions for hotels and restaurants. Built by StellaXafe
Technologies Limited for Anthony. Started 2026-12-13.

**These rules are for every agent**: Claude, DeepSeek, Codex, Gemini,
Copilot and whatever comes next. `AGENTS.md` only points here.

## 1. The rules of the Rhema app apply here, word for word

Read `billiondollarprof/rhema`, file `CLAUDE.md`. How to talk to Anthony,
he is in charge, what an agent may do, must ask and must never do, one task
at a time, nothing is done until it has been used, the database rules, the
go live (here by hand, section 3). Also Anthony's Drive, folder of
standing instructions, files 00 and 08. This file only adds what is
particular to Amara Guest. Where this file is stricter, this file wins.

## 2. What is different here

- **Multi-tenant.** One app and one database serve every hotel. Every table
  that holds a hotel's data carries `venue_id`, and RLS (a database rule
  that decides who can see which rows) checks it. One hotel never reaches
  another hotel's rows. Amara Private, later, is the one-copy-per-hotel
  version in Rhema's shape.
- **No file over 500 lines** (Anthony, 2026-12-13). Split it before it gets
  there.
- **Feature names**: Private Opinions, Gold List, Concierge, Check-Ins,
  Signature Welcome (Anthony, 2026-12-15; the TV still says "Welcome, Mr
  Anthony"). Never "reviews". Use the names in `docs/product/PLAN.md`.
- **Home always has 4 big quick buttons, and the bar 4 or 5, for every job**
  (Anthony, 2026-12-29: "It's part of the design that make up the beauty of the
  platform"). The bar is at the bottom of a phone and down the side of a
  computer. The same button on both is fine. Never take a big button away
  because the bar has it. A new feature for a job takes the spot of a
  repeated one. `shared/src/places.ts` does it; its tests hold it.
- **No hyphen as a dash in copy, no em dashes.** Amara's Rule 6-A carries
  over: a hyphen only where the word needs one.

## 3. Full autonomy, and the one thing that needs Anthony's yes

Anthony's rule for this project (2026-12-13): "I'm giving you full autonomy
in this project." This replaces Rhema's "must ask first" list here, except
for what follows.

**Needs his yes, every time:** anything that deletes. A database, a
project, a table, a column, rows of real data, a bucket, a Worker, a
branch someone may need, a file he made. Say in plain words what goes and
what is lost, then wait.

**Still never, whatever the autonomy:** a secret in the code, the docs or
the chat; real guest data in the repo, a test, a log or a screenshot; one
venue's data where another can reach it; a check switched off or narrowed
to get green; a force push or rewritten history on `main` or `testing`;
spending money he has not agreed to.

**Updated by Anthony, 2026-12-21:** the daily 06:00 go live and every
scheduled task are paused. Work is checked by hand. When a whole piece of
work is completely done and CI is green, push it to live straight away;
if it is not finished, or not all decided, it stays on testing.
**Zero assumptions: always verify.** Study Rhema and the hotel apps first.
Never say something is so, or built so, without checking the code or the
source; if it cannot be checked, say that.

**Everything else, do it**: SQL that adds or changes, migrations, Worker
and edge function changes, tests, deploys to testing, going live when a piece of work is done.

**Going live** (Anthony, 2026-12-21, replacing the 06:00 daily go live of
2026-12-13): by hand, when a whole piece of work is done and CI is green,
as in the update above. During the day: check on this machine
(`npm run verify`, the screen checks) and push to `testing`. Before going
live, run the GitHub checks on `testing`; if all are green, `testing`
merges into `main`, `main` merges back into `testing`, and a short report
is written. Say what you will do and wait for his direction; come back
whenever a person must act (a login in his name, a secret, a payment, a
deletion). Record each step in `docs/state/OPEN.md` as you go.

## 3A. Built in Rhema already? Match it or do better

Anthony's rule (2026-12-15): before building anything, check whether Rhema
(`billiondollarprof/rhema`) already has it: invites, staff, access ticks,
confirmations, lists, settings. If it does, study how it is built and
arranged there, then build it the same way or better: cleaner, more
organised, never less. Say in the plan which Rhema files were studied.

## 4. Build, then attack your own work

How Anthony builds Rhema, and the rule here (2026-12-13):

1. Build it.
2. Use it as the person who will use it: click every button, type the
   wrong thing, cancel, refresh, and check it saved.
3. Look at it: screenshots at phone, tablet and desktop widths, and on a
   TV-sized screen (1920 by 1080) for anything the TV shows.
4. Attack it. Try to break it the way a careless guest, a bored teenager
   or another hotel would: another venue's id in the address, a TV key
   from another room, the same check in twice, an opinion sent 100 times,
   a picture that is 40 MB, a name with an emoji, the network cut halfway.
5. Read the diff back and ask of every change: what did this break that
   worked before? What to run again after a fix is in section 4A.
6. Fix what the pass finds, then finish with section 4A. Then say what you
   checked, and what you could not check.

## 4A. How we work together (Anthony's answers, 2026-12-22)

- **Critique before done.** For any new or changed screen, a fresh subagent
  that did not build it looks at the phone and desktop screenshots and
  judges them against the look rules (skill `beauty`) and skill `premium`. Fix what it finds. Two rounds
  at most. Weigh what it says: Anthony's word wins over any reviewer.
- **Full checks once.** While building, run only the checks for what
  changed. Run every screen check and `npm run verify` once at the end,
  before pushing to `testing`; after a fix, re-run what failed and what the
  fix touches. Money, guest data and database changes always get the full
  checks, with planted faults.
- **Extra faults.** Fix small ones, and places that break the look rules,
  and say so. List anything bigger at the end for him to decide.
- **One whole feature at a time.** For a new design, show him the first
  screen before building the rest (he wants to read and direct as we go,
  2026-12-21). For work already agreed, finish every piece, put it on
  `testing`, then report once with what to try. Stop earlier only for a deletion, a
  cost or a decision that is his. Going live waits for his word.

- **The skills learn.** Before the report on a feature, if Anthony
  corrected something or a fault got past a check, add the rule to the
  skill that should have caught it, with a dated log line. A check in
  `scripts/screens/` is better still, where a script can see it. Nothing
  missed, nothing added. A look rule he gives goes into skill `beauty` the
  same day.

## 5. When you do not know how, research until you do

Anthony's rule (2026-12-13). Use skill `research` in `.claude/skills/`.

1. Search the web. If the first search does not find it, search again
   with other words, then again.
2. If a site will not load, try another way in: its docs, its GitHub, a
   cached copy, an article about it.
3. Study how the best do it: the top platforms, open source repositories,
   public code, articles. For looks and design, study the best image-led
   brands that sell an experience.
4. A primary source (the company's own docs or code) beats a secondary one.
   Several secondary sources that agree give a direction.
5. Never copy and paste. Read it, weigh it, then build a better version.
6. Write what you learned into the skill it belongs to, with the date. A
   skill is never finished: improve it every time it misses something.

## 6. Start of every session

1. Read `docs/state/HANDOVER.md` if it exists, then `docs/state/OPEN.md`.
   OPEN.md holds what Anthony asked for and decided.
2. Open `docs/product/PLAN.md` when the work touches how the product works.
3. Open `docs/product/TV-APP.md` when the work touches the TV or the
   Android app.
4. Keep `OPEN.md` current as you go. The chat is summarised from time to
   time and the file is what survives.

## 7. Also kept in Drive

Folder "Amara Guest" in Anthony's Drive holds a copy of the plan, so any
agent can pick the work up. The repository is the source of truth. When the
plan changes here, update the Drive copy in the same turn.
