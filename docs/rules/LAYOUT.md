# Layout: things of the same kind line up

Anthony, 2026-12-14: "make sure that things are well aligned, that make
sure that nothing is drifting away from the screen." The rules are Rhema's
(`docs/rules/LAYOUT.md` in `billiondollarprof/rhema`), which came from the
screens he already calls neat. Skill `align` measures rules 1 to 6 and 10.

## The rules

1. **One line, one midline.** Things side by side on a line share a middle,
   to the pixel: boxes, buttons, choices. A tall item may share a top
   instead. Never somewhere in between.
2. **Same kind, same height.** Buttons beside buttons, and a box beside a
   button, are the same height. Icon buttons are the exception.
3. **Cards side by side are the same height.** Two cards sharing a row
   start and end together. The shorter one stretches; its content stays at
   the top. (Home's In house now and Gold List cards.)
4. **Stacked boxes share their edges.** An indent is a choice and is over
   6px. A few pixels off is a fault.
5. **One gap down every screen.** 16px on a phone, 20px from 720px wide:
   between the photo header and the first card, between cards, between
   Home's tiles. A gap a pixel or three off its neighbours is a fault.
6. **A button always looks like a button.** Anything that sends or adds
   has a fill or a ring, in every state. A waiting button is greyed, never
   bare words.
7. **Same thing, same place.** The menu is in the same place on every
   screen: the side rail from 900px, the bottom bar below that. Lock and
   Sign out are always top right. A window's main button is bottom right,
   Cancel bottom left.
8. **Labels and their values form columns.** Checked by eye.
9. **The top bar sits on the page's own edges.** Checked by eye.
10. **Nothing drifts off the screen.** No page wider than its window, and
    no shown element past the right edge, at any width from 320 to 1920.

## How it is checked

- `node scripts/screens/align.mjs` after building `web/` (as for every
  screen check): every staff screen and window in `scripts/screens/list.mjs`, as
  the made up hotel in `scripts/screens/hotel.mjs`, at 320, 390, 768, 1280
  and 1920 wide.
- The measurer is `scripts/align/alignRules.cjs`, copied unchanged from
  Rhema. When it improves here, the change goes to Rhema's copy in the same
  turn, and the other way round.
- Something meant to break a rule is marked `data-align-skip="<why>"`, with
  a reason a person would accept. Never to get green.
- The staff screens have two looks, light and night (`web/app/looks.css`).
  The walk runs in both: `LOOK=dark node scripts/screens/align.mjs` is the
  night one, and it measures every word for faintness as it goes.

## Why the numbers

A tolerance of 1px, because the eye catches 2. Edges and gaps only fail on
a near miss, because a big difference is somebody's choice and a small one
is a slip.
