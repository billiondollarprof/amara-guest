---
name: self-check
description: Check your own Amara Guest screen work by yourself before saying done - every click-through, the align and drift walk, screenshots looked at by eye against skills beauty and ux, then using it by hand. Use after building or changing any screen, without being asked.
---

# self-check

Anthony (Rhema, 2026-12-11): "always be checking what you have done... by
yourself." And for Amara Guest, 2026-12-14: "You visualize everything."

## Steps

1. **Build** `web/` with the testing address (skill `align`, step 1).
2. **Run the screen checks.** While building, only the ones for what
   changed. At the end, once, every one in `check:screens` (package.json),
   up to 4 at a time. After a fix, what failed and what the fix touches.
   Each presses its buttons as made up staff and asserts where it lands.
   **A check that fails only sometimes** is looked into, never just run
   again: is the app wrong, or did the check read too early?
   **Rows of choices**: `picks.mjs` walks every screen at four widths.
   **Both looks**: `night.mjs`, and `LOOK=dark` before any other check runs
   it in the night look and measures every word it passes.
3. **A new screen gets its own check** in `scripts/screens/`, and its
   entry in `list.mjs`. A screen script with its own widths loop also
   calls `layoutWordFaults(page)` there, so no amount or name wraps to 2
   lines (skill `align`, step 4a).
4. **Look at the screenshots** the checks save (pass a folder as the first
   argument) at 320, 390 and 1280, and the TV at 1920 by 1080. Judge them
   with skills `beauty` (its look rules first), `ux` and `premium`. A passing check
   proves a value, not a look. Then a fresh subagent that did not build it
   judges them the same way, two rounds at most (CLAUDE.md section 4A).
5. **Use it by hand as the person**: type the wrong thing, cancel and check
   nothing happened, refresh and check it saved.
6. **Attack it** (CLAUDE.md section 4).
7. **Read the diff of the checks themselves.** A test that went missing
   shows no failure.
8. **`npm run verify`**, then say what you checked: screens, widths, what
   each check said, and what fixed each fault.

Never narrow a check, drop a screen or skip a step to get green.

## Log (newest last)

Each time this skill is improved, add one dated line: what went wrong, and what changed.

- 2026-12-21: log started. Earlier changes are in the git history of this folder.
- 2026-12-22: step 2 now follows section 4A, and says what to do with a
  check that fails only sometimes (sign-in, pictures and bill read the
  screen before it had settled). Step 7 added: a scripted edit cut 60 lines
  of sign-in tests by mistake, seen only by reading the diff.
- 2026-12-23: sample data must look like real use. A demo order with no
  dishes was what Anthony saw first, and it read as a broken order window.
  Open testing's own sample data, not only the checks' made up data, before
  asking him to look; every department has samples of its own.
- 2026-12-26: after moving styles between files, search every file for the
  moved names, and compare before and after pictures of every screen that uses
  them. A restaurant's buttons lost all their colour and 39 checks passed. And
  push only when `npm run verify` has answered 0: a script pushed past a red.
- 2026-12-27: a walk of the screens is not every window. The night look's
  walk passed while the bill inside the payment window was dark words on a
  dark ground; only running the other checks with `LOOK=dark` found it.
- 2026-12-28: a thing that opens inside a card can poke out of the card and
  still be inside the screen, where the drift check says nothing. Measure it
  against its card (staff-opinions.mjs), and look at the desktop picture.
- 2026-12-30: a floating window can scroll sideways inside itself: every edge
  of it is on the screen, and its words are still cut. Check
  `scrollWidth > clientWidth` on the window, with the longest choices in it
  (tv-rooms.mjs, a room with 2 TVs and one with 6).
- 2026-12-30: two boxes can lie over each other while the page has no spill at
  all. The Pictures cards did on a computer, and only the picture showed it.
  Measure each card against the next (pictures.mjs).
- 2026-12-30: a window that stays open after a save must show what was saved.
  The dish's window kept its old copy, so a new picture seemed lost
  (dish-picture.mjs).
