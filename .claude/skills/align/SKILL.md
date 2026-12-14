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
5. **Never** take a screen out of the list, or add `data-align-skip`, to
   get green.
6. **Run it again** until every line passes, then the other screen checks
   (`npm run check:screens`), because a fix for one screen can move another.

## Log

- 2026-12-14: first run found three real faults: the window buttons 9px
  off each other's middle at 320 (the main button's top margin), and the
  gap under the photo header (20px) not matching the gap between cards
  (16px). Both fixed in the shared styles.
