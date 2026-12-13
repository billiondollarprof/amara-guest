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
daily go live at 21:00 West African time. Also Anthony's Drive, folder of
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
  Welcome. Never "reviews". Use the names in `docs/product/PLAN.md`.
- **No hyphen as a dash in copy, no em dashes.** Amara's Rule 6-A carries
  over: a hyphen only where the word needs one.

## 3. Start of every session

1. Read `docs/state/OPEN.md`. It holds what Anthony asked for and decided.
2. Open `docs/product/PLAN.md` when the work touches how the product works.
3. Open `docs/product/TV-APP.md` when the work touches the TV or the
   Android app.
4. Keep `OPEN.md` current as you go. The chat is summarised from time to
   time and the file is what survives.

## 4. Also kept in Drive

Folder "Amara Guest" in Anthony's Drive holds a copy of the plan, so any
agent can pick the work up. The repository is the source of truth. When the
plan changes here, update the Drive copy in the same turn.
