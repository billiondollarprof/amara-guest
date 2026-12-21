---
name: self-check
description: Check your own Amara Guest screen work by yourself before saying done - every click-through, the align and drift walk, screenshots looked at by eye against skills beauty and ux, then using it by hand. Use after building or changing any screen, without being asked.
---

# self-check

Anthony (Rhema, 2026-12-11): "always be checking what you have done... by
yourself." And for Amara Guest, 2026-12-14: "You visualize everything."

## Steps

1. **Build** `web/` with the testing address (skill `align`, step 1).
2. **Run every screen check:** `npm run check:screens`. It runs, in order:
   sign-in, venue, check-ins, tv, home and align. Each presses its
   buttons as made up staff and asserts where each one lands.
3. **A new screen gets its own check** in `scripts/screens/`, and its
   entry in `align.mjs`. A screen script with its own widths loop also
   calls `layoutWordFaults(page)` there, so no amount or name wraps to 2
   lines (skill `align`, step 4a).
4. **Look at the screenshots** the checks save (pass a folder as the first
   argument) at 320, 390 and 1280, and the TV at 1920 by 1080. Judge them
   with skills `beauty` and `ux`. A passing check proves a value, not a
   look.
5. **Use it by hand as the person**: type the wrong thing, cancel and check
   nothing happened, refresh and check it saved.
6. **Attack it** (CLAUDE.md section 4).
7. **`npm run verify`**, then say what you checked: screens, widths, what
   each check said, and what fixed each fault.

Never narrow a check, drop a screen or skip a step to get green.

## Log (newest last)

Each time this skill is improved, add one dated line: what went wrong, and what changed.

- 2026-12-21: log started. Earlier changes are in the git history of this folder.
