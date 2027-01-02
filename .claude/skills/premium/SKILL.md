---
name: premium
description: Check that an Amara Guest design is intentional, premium, elegant and well made - what each of those words means here, taken from the designs Anthony approved, with a question or a measurement for each. Use on every new or changed screen, TV page, card, picture or print, after skill beauty and before showing it to Anthony.
---

# premium

Anthony, 2026-12-30: "everything is about intentionality ... define what
intentionality means, what quality and premium means, what looking elegant
means for most of our approved designs, so everything looks intentional,
looks like something they took time to do."

Skill `beauty` holds the look and its rules. This skill is the last judge: it
asks whether somebody took their time.

## The four words, and the approved design each comes from

**Intentional: every choice has a reason you can say in one line.**
- It is there because of something. The seal on the TV's code card is the
  hotel's own letter, because the card is from the hotel; on the Wi-Fi card it
  is the Wi-Fi sign, because that is what the code does.
- It stands on a line that was already there. The card's right edge is the
  screen's margin, and its foot is on the line of the dashes.
- A colour means something. On Home, a number wears the colour of the button
  it belongs with.
- The same thing looks the same everywhere: one card for every code beside a
  guest's show (`web/app/tv/QrCard.tsx`), one row of choices (`Pick.tsx`). An
  exception is written down with its reason: the Concierge's code keeps its
  title above, because its panel is as tall as the buttons beside it; Pair this
  TV is plain, because staff see it once.
- Fails when: something is only filling space; two things are nearly the same
  size, gap or colour but not quite; a thing is "a bit in" from an edge.

**Premium: it could only be ours, and it has room.**
- One thing leads, with room round it: nothing else within its own height. The guest's name on the TV welcome is
  over half the screen's width, and nothing competes with it.
- The material is right: ivory like paper, dark like bronze, gold as a thin
  line that catches the light at the top and quietens at the foot.
- The plain version was drawn again. A bought QR sticker has square dots; ours
  has soft ones, rounded eyes and a bronze heart.
- Fails when: another company could put its name on it and nobody would know;
  gold is a filled block, or a second bright gold thing competes with the one
  that leads. A thin edge, a seal and a small label on one card count as one.

**Elegant: nothing left to take away.**
- The fewest words that still say it: "How is everything? Scan to tell us."
- Two sizes of words in a card, not four. A few sizes and colours, repeated.
- Quiet movement: a slow fade once, never a bounce or a blink.
- Fails when: you can remove a line, a border or a word and nobody misses it.

**Quality: it holds when it is used.**
- It does its job first. A code a phone cannot read is not a premium code, so
  `scripts/screens/scan-code.mjs` photographs it, small and tilted, and reads it.
- It is whole with a long name, no picture, an empty list, a small TV, a 4K TV,
  the night look.
- A code on a TV: the code itself at least 15% of the screen's width, more
  where the page is about it, with 4 of its own squares clear on every side.
- Sharp at every size: drawn (SVG), never a stretched picture.
- Fails when: it was only looked at with the easy example.

## Steps

1. **Say it.** For each thing on the screen, write its reason in one line. No
   reason, take it off. Two things with one reason become one thing.
2. **Measure it.**
   - `node scripts/screens/made.mjs`: typefaces, sizes of words, colours of
     words and corners on every staff screen, against limits that only come
     down. `COUNT=1` prints what each screen uses.
   - Skill `align` for lines, gaps and edges. On the TV, measure the new thing
     against the screen's margins (6vw at the sides, 6vh at the foot) as
     `scripts/screens/tv-areas.mjs` does.
   - Anything to be scanned: `scan` from `scan-code.mjs`.
3. **Look at it** at full size, then small, as a thumbnail. Small, one thing
   must still lead. Then zoom to the edges: do lines meet, are gaps equal?
4. **Put it beside an approved design**: the TV welcome, Home, the code card,
   or the picture in `docs/product/tv-design/`. The new one must not look like
   the cheaper of the two.
5. **Take one thing away**, and look again. If it is better, leave it out.
6. **Give it to a fresh reviewer** (CLAUDE.md section 4A) with this file, and
   ask for the four words in turn: pass, or the exact thing that fails.
7. **Add what you learned below.** When Anthony approves a design, add it to
   the word it best explains; when he refuses one, add it under "Fails when".

A design that fails one of the four words goes back. It is not shown with an
apology.

## Where this comes from

His own approvals and refusals, in the log of skill `beauty`. The idea of a
few sizes and spaces, chosen once and repeated, is also taught by Refactoring
UI (notes: https://rjseymour66.github.io/webdev/refactoring-ui/, read
2026-12-30).

## Log (newest last)

- 2026-12-30: written with the TV's code card. The card before it stood 38px
  outside the screen's margin and 11px under the line of the dashes; nobody
  could name the fault, but it looked placed by hand. Two other codes on the
  TV sat on two other designs of card; now there is one.
- 2026-12-30 (reviewer, the first round): the seal said T for every hotel called
  "The ...", and the clear space round the code was half of what a camera is
  promised. A thing made to be personal is checked with two real names.
