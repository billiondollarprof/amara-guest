---
name: ux
description: Make an Amara Guest screen easy for anybody - buttons where people look for them, named in words a receptionist uses, the common job one tap away, and nothing to remember. Use when designing or changing any screen, flow or button, and when judging one by screenshot.
---

# ux

Anthony, 2026-12-14: "Buttons are placed places where people can easily
see them, named with names that people can understand, organized and
arranged, everything apt." And on Rhema: "It makes it easy for people to
know where to go."

The person in front of the screen is a receptionist or a waiter, busy,
with a guest at the desk. Every rule below serves that person.

## The rules

1. **The common job is one tap from Home.** Check a guest in, check a
   guest out, the Gold List, pair a TV: Home's four big tiles. A new job
   that happens every day earns a place there; anything rarer lives in its
   screen.
2. **The menu never moves.** Each job has its own places, set in
   `shared/src/places.ts`. Side rail on a computer, bottom bar on a phone,
   the screen you are on marked. A new item there is a decision for
   Anthony, not an agent.
3. **Name things in the venue's words.** "Check a guest in", not "Create
   stay". "Pair a TV", not "Register device". Feature names stay whole
   (Check-Ins, Gold List, Private Opinions, Concierge). No technical word
   on any screen (Rhema's rule).
4. **Recognise, never recall** (Nielsen Norman Group's heuristic: keep
   options in view so nobody holds them in memory).
   https://www.nngroup.com/articles/recognition-and-recall/
   Pick, never type (Rhema's rule): up to 3 choices as buttons, more as a
   drop down on a phone and one line of buttons on a wider screen, with
   Other for the rest (`web/lib/ui/Pick.tsx`; skill `beauty`, the look
   rules).
5. **Tap a thing to act on it.** A free room opens check in; a room with a
   guest opens check out. No separate mode to switch into first.
6. **Windows ask, then get out of the way.** A window says what is about
   to happen in plain words. Main button bottom right, Cancel bottom left.
   Escape and Cancel change nothing.
7. **Say what happened.** After a save, one short line ("Ada is in room
   101."). After a fault, what to do next, never a code.
8. **Targets big enough for a thumb:** 44 by 44 at least, 8 apart.
9. **Numbers tell the day.** Home shows guests in house, rooms free, Gold
   List, TVs paired; each number opens the screen behind it.
10. **Nothing for the role that cannot use it.** Front desk sees "See
    rooms" where an owner sees "Pair a TV". A button that would only say
    "not allowed" is not shown.
11. **No button that leads nowhere.** Press each one as every job that sees
    it, and check it lands on a screen that job may open.

## Steps

1. **Before building:** write the person, the job, and the one button they
   came to press. Where does that button sit, and what is it called?
2. **After building:** open it at 390 as that person, with a stranger's
   eyes. Can you find the button in two seconds? Does every word on it
   make sense to someone who was never told how it works? If a control
   needs explaining, the control is wrong (Rhema, section 5).
3. **Click every button** in a screen check (`scripts/screens/*.mjs`),
   asserting where it lands by name, not only that it did not crash
   (Amara Rule 6-C).
4. **Write what you learned below**, dated.

## Log

- 2026-12-14: Home rebuilt as a dashboard: greeting and how full the
  venue is, four action tiles, four counts that open their screens, a
  Getting ready list for a new venue, In house now and Gold List cards.
  Every screen moved to its own address, so the browser's back button
  works and a refresh stays put.
- 2026-12-22: rule 11 added. The kitchen's Home had "See rooms", which sent
  them straight back Home. Rules 2 and 4 brought up to date.
- 2026-12-23: from Anthony's notes on the order flow. An order arrives
  complete, and staff never build it again from a list of dishes at 0. After
  adding one thing, stay and offer another. Show and print the bill before
  asking for the money. A window that can finish something for good always has
  a plain Cancel beside it (found by looking: "Nothing wanted" had none).
- 2026-12-28 (Anthony): a check for news that fails never takes away what is on
  the screen, on a TV or in the app. Test every screen with the internet cut
  while it is open (`scripts/screens/weak.mjs`).
- 2026-12-28 (Anthony, the TV's Concierge): the same word on five small tiles
  confused him. Group first: at most six big buttons, each with a drawing, a
  name and one line, and the detail one press in. Food names the Kitchen.
- 2026-12-28 (reviewer, the Concierge): a request with a time shows the time asked
  for ("Asked for 7 am"), never when it was asked, and never as a promise.
- 2026-12-29 (Anthony and a reviewer, ordering on the phone): offer the other way
  beside the first, never in a corner.
  A sent order shows itself back, with its total; an empty menu and one small
  line looks as if nothing happened. On a phone, one tap opens and a second asks.
- 2026-12-29 (Anthony, on greyed out boxes only an admin may change): "if the
  staff has no business with a particular button or a particular feature, they
  have no reason to be seeing it." Leave it off their screen, never greyed out
  with a line saying who may.
- 2026-12-29 (reviewer, the TVs page): a list of what is on or off is judged against
  when it was last fetched, so a phone with no internet never calls the TVs off.
  When the answer to a save is lost, look at what was saved before saying it failed.
  A code brought by a scan always has a way to type another.
- 2026-12-31 (Count, by a fresh reviewer): a window that asks never sounds as if
  it has already happened ("Your count is saved" stood above the Save button).
  What a person left out is named, not only what they did.
- 2026-12-31 (Anthony, on Count): **long typing is never lost.** A form somebody
  fills over minutes saves a draft at every key (`web/lib/drafts/drafts.ts`), so a
  refresh or a closed app costs nothing. On coming back it shows what they had
  typed: Continue, or Delete and start afresh. Only they delete it. No guest's
  name, phone, room or bill goes in a draft.
