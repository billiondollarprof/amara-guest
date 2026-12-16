---
name: align
description: Measure that everything on every Amara Guest staff screen lines up (shared midlines, equal heights, cards of one height, shared edges, even gaps, buttons that look like buttons) and that nothing drifts off the screen, at 320, 390, 768, 1280 and 1920, then fix what is crooked. Use after building or changing any screen, before saying it is done.
---

# align

Anthony, 2026-12-14: "make sure that things are well aligned, that make
sure that nothing is drifting away from the screen." The rules are in
`docs/rules/LAYOUT.md`. Brought over from Rhema and StellaXafe, which
measure the same way.

## Steps

1. **Build the site** with the testing address, so the screens run against
   the stand-in database:
   ```bash
   cd web && NEXT_PUBLIC_SUPABASE_URL=https://nohdmnlvvadxcrfmyomi.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx next build
   ```
2. **A new screen or window goes into `SCREENS`** in
   `scripts/screens/align.mjs`: its path, words that show once it has
   loaded, and the button to press first for a window. If it needs rows
   the made up hotel lacks, add them to `scripts/screens/hotel.mjs`.
3. **Run it:** `node scripts/screens/align.mjs`. Each fault is one line:
   which screen, which widths, which two things, by how much.
4. **Look before fixing.** Screenshot that screen at that width. A real
   fault is fixed at its source, usually in `web/lib/ui/panels.module.css`
   so every screen gets the fix. A misreading is fixed in the measurer,
   with a line saying why, and the same change goes to Rhema's copy.
4a. **Nothing wraps, nothing spills** (Anthony, 2026-12-16: "I don't want
   anything wrapping or numbers spilling to the next line"). The walk also
   flags, as WRAP and SPILL:
   - an amount (₦...) on 2 lines;
   - a name, a room number, an amount or a figure (`ONE_LINE` in
     `scripts/screens/lib.mjs`) on 2 lines;
   - text that runs past its own box.

   It runs every screen twice: once with the made up hotel, once with
   **long values** (`scripts/screens/long.mjs`: every amount times 37, every
   name with " Oluwaseyifunmi-Adebayo" on the end). Short test values hide
   this fault, which is how a ₦1,383,500 bill broke on an iPhone.
   The fix is one of three, in this order:
   - make room (the figure goes under its label, as a receipt row, on a phone);
   - one line with "…" (`white-space: nowrap; overflow: hidden;
     text-overflow: ellipsis`, with `min-width: 0` on the flex or grid child);
   - for a big heading such as the TV welcome, a size worked out from the
     length of the words.

   **"…" rules** (Anthony, 2026-12-16, OPEN 64), flagged as CUT:
   - never on money, never on a phone number: give it room instead;
   - a single word is made a little smaller first, never cut if it can be
     helped (`web/lib/ui/Cut.tsx` does this);
   - words that are still cut go through `<Cut>`, so a tap on the "…"
     shows the whole line and a second tap folds it (Rhema's LogLine).
     Inside a row that opens a window, only the "…" end is the tap;
   - the top bar may cut the venue's and the person's name.

   Never `overflow-wrap: anywhere` on a name or a number: it cuts
   "₦1,383,500" into "₦1,383,50" and "0". Screens the walk does not cover
   (team, bookings, check-ins, the opinion page, the TV) call
   `layoutWordFaults(page)` in their own widths loop. A new screen script
   does the same.
5. **Never** take a screen out of the list, or add `data-align-skip`, to
   get green.
6. **Run it again** until every line passes, then the other screen checks
   (`npm run check:screens`), because a fix for one screen can move another.

## Log

- 2026-12-14: first run found three real faults: the window buttons 9px
  off each other's middle at 320 (the main button's top margin), and the
  gap under the photo header (20px) not matching the gap between cards
  (16px). Both fixed in the shared styles.
- 2026-12-16: a ₦1,383,500 bill wrapped in In house on an iPhone. The
  walk only used short amounts, so it never saw it. Added the WRAP and
  SPILL checks, the long values pass, and the check in every screen
  script. Found and fixed 20 places that used `overflow-wrap: anywhere`.
- This skill is never finished. Each time a fault gets past it, add the
  check that would have caught it, here and in the script.
- 2026-12-16: "1 night so far at ₦120,000" was cut with "…" in the guest
  window. Added the CUT check (money cut, or a cut that cannot be opened)
  and `<Cut>`; the price a night now has its own line.
