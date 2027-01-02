---
name: beauty
description: Make an Amara Guest screen look premium, calm and clean - study how the best image-led and well kept platforms present things, judge the screen against Amara's own standard by screenshot, and rework it until it is not bare. Use before designing any screen, when restyling one, and whenever a screen looks plain, crowded or dated.
---

# beauty

Anthony, 2026-12-14: "I don't want all these bare designs ... make sure the
platform does not look bare like a 1999 platform. Draw inspiration from
other big names as well." And: "build something that looks better and
nicer, yet as the interface as simple as Rhema or even simpler."

Beauty here means calm and finished, never busy. Simple stays the rule.

## Amara's standard (the reference)

Taken from Amara (`billiondollarprof/amara`, Rule 6-B) and kept:

- **Colours:** deep emerald, warm ivory, charcoal, restrained champagne
  gold. Wine only as one of Home's four action tiles.
- **Type:** Playfair for headings and big numbers, Plus Jakarta Sans for
  everything else.
- **Surfaces:** white cards, 16px corners, a hairline border and a shadow
  so soft it is felt more than seen. Buttons and choices are true
  pills (fully round).
- **Gold is a hairline**, never a filled badge or a loud gradient.
- **Photographs carry the mood.** Every screen opens with a photo header
  (`web/lib/ui/PageHead.tsx`) under an emerald veil. Pictures live in
  `web/public/img/`, cropped so no other brand shows.
- No colour emoji, no shouting, generous spacing.

## The look rules (Anthony's own; they win over any reviewer)

The one full copy. Other skills and CLAUDE.md point here.

- **More than 3 quick buttons: a visible drop down (a pill with a triangle) on
  a phone, one line of buttons on a tablet or a computer**, and a drop down
  there too when the line is too short. Never a second line. Other is offered
  where something may be missing. Every row of choices is `web/lib/ui/Pick.tsx`;
  `scripts/screens/picks.mjs` checks it (2026-12-15, 2026-12-21, 2026-12-28).
- **Home's greeting has no sides.** It is joined to the top bar and runs from
  the left bar to the right edge; only its foot is raised, in gold, with quiet
  lights. The other sections are cards, this one is not (2026-12-28).
- **Buttons are true pills, never swollen**, and their words stay on one
  line (2026-12-21).
- **A small action on a line is a text button**: Not available, Remove
  (2026-12-22).
- **A count sits beside the name it counts**, on the same line (2026-12-22).
- **The bar has 4 buttons at least and 5 at most**, Admin counted, for every
  job, on a phone and on a computer (2026-12-29). **Home has 4 big
  buttons, always**, in 4 colours; the bar may repeat them.
- **Few buttons, clean lines, calm sections.** Calmer than Rhema.
- **Nothing wraps or spills that should not** (2026-12-16; skill `align`
  checks it).

## What the best platforms teach (studied 2026-12-14)

- **Apple's Human Interface Guidelines, Layout:** alignment eases scanning
  and shows hierarchy; set controls apart from content.
  https://developer.apple.com/design/human-interface-guidelines/layout
- **Airbnb's design language (2016):** every piece is part of a greater
  whole, with no one-off outliers; welcoming to everyone.
  https://airbnb.design/building-a-visual-language/
- **Mews and Cloudbeds** (hotel front desks): the day at a glance first,
  arrivals and departures as numbers, the common action one tap away.
  https://www.mews.com/en-gb/products/hotel-front-desk-software and
  https://myfrontdesk.cloudbeds.com/hc/en-us/articles/16873372577435
- **Material Design:** spacing on an 8 point rhythm; targets at least 48 by
  48 (Apple says 44), 8 apart.
  https://material.io/design/layout/spacing-methods.html

## Steps

1. **Before building, look.** Open the reference screens: Home here, and
   Amara's dashboard and landing if the screen is new in kind. Search for
   how one or two top platforms present the same thing (skill `research`).
   Never copy; take the idea and make it fit Amara.
2. **Build with the shared parts first**: `PageHead`, the classes in
   `web/lib/ui/panels.module.css`, `Icon`. A new look goes into the shared
   styles, so every screen gets it, never one screen alone.
3. **Screenshot it** at 390 and 1280 (the screen checks save them), and
   look at each picture. Ask:
   - Would this sit beside Home without looking older?
   - Is anything bare: a box with square corners, a heading that repeats
     the page title, grey text on grey, an empty half screen?
   - Is anything loud: more than one gold thing fighting for the eye, a
     filled badge where a hairline would do?
   - Is the one thing a person came to do the most visible thing?
   - Does it keep every look rule above?
4. **Rework and screenshot again** until every answer is right. Then run
   skill `align`, because a restyle moves things, then skill `premium`, the last
   judge: is it intentional, premium, elegant and well made?
5. **Write what you learned below**, dated, so the next screen starts
   from it.

## Log

- 2027-01-02: the drop down rule counts on the marketing page too (4 kinds of
  place were first made as 4 buttons). A form that gives way to a thank you
  makes the page shorter: bring the thank you into sight. A fault is said under
  its own box, never only by the button.
- 2026-12-14: first beauty pass. Rounded cards and room tiles, occupied
  rooms marked with an emerald edge, a rounded window with a gold top
  hairline, pill choices, gradient emerald buttons. Removed headings that
  repeated the page title ("Check-Ins (2 of 4...)" became "2 of 4 rooms
  in use"). The photo header's shadow spilled onto the card below as a
  grey smudge: keep header shadows short (6px, 16px blur).
- 2026-12-22: the look rules moved here. The drop down rule was given on
  2026-12-15 and never written into a skill, so Anthony had to repeat it.
- 2026-12-22: a fresh reviewer found, on the order flow: a tall window that
  cut its main buttons in half (keep them at the foot of the window, with
  the saved line beside them), money taken off a bill shown without a
  minus, a dish name cut where staff pick it, and a lone half width tile.
- 2026-12-23: a window's breakdown carries two or three buttons, no more.
  Receipt, discount and print moved to the moment they are used (Anthony,
  on the bill).
- 2026-12-23: critique of Admin. A line that tells a fact (a room, an amount, a
  new job) wraps; it is never cut with "…". A tick that is on and locked still
  looks on. An odd last card fills its row. Ticks show what a person can really
  do: Admin brings the rest with it.
- 2026-12-24: pictures shown to Anthony must be true to a normal day. The step
  3 pictures greeted a signed up admin with "Nice to meet you", because every
  test device was new, and he had to point it out. The same fault was real for
  anybody on a new phone (`scripts/screens/greeting.mjs` checks it now).
- 2026-12-26: words on the big buttons are one colour, white, except on ivory;
  if white is faint on a colour, deepen the colour behind the words and make
  them bolder, never switch one button to dark words. `home.mjs` measures it.
  A place keeps one colour for every job. Look at 1366, 1920 and 2560 wide
  before showing a desktop: step 3 was only looked at up to 1280 and 1920.
- 2026-12-26: a big screen shows the same design bigger, never the laptop's
  sizes in the middle of empty space. Write styles in px as usual; the build
  turns them into shares of the base size. A size set in code must grow too
  (`size / 16` rem, as in Icon.tsx). `scripts/screens/grow.mjs` checks it.
- 2026-12-27 (Anthony, with Rhema's Home beside ours): a design has character
  and intention. A number or a key stands on something: a raised card, a
  coloured edge over its top, a shadow in its own colour. Never plain figures
  in a flat row. The colour must mean something: it is the colour of the
  button the number belongs with. Look at how Rhema draws the same thing first.
  Things that belong together share one raised panel and one edge (near white
  through gold into emerald on Home), never an edge for each.
- 2026-12-27: what matters on Home shows without scrolling, on every size and
  under the red banner. The chart takes the height that is left; words never
  shrink for it. A line on a chart with no key is taken off as well.
- 2026-12-27: print. Take product pictures again for paper: "Your Hotel" for
  the name, no date, a narrow phone so its words print larger, no ribbon over
  a word. A cut out photo's straight edge falls outside the trim.
- 2026-12-27 (Anthony): the night look must feel as natural as the light one,
  with nothing faint. Deep emerald and charcoal behind, ivory headings, green
  only for what can be pressed, soft gold edges, paper stays white. A new
  colour is a name in `web/app/looks.css` with a value for each look, never a
  plain colour in a screen's styles. Judge every new screen in both.
- 2026-12-28 (Anthony): "a golden edge around the greeting card" was built as a
  card with four sides, and refused: he meant the foot of the band that was
  there. When he asks for more on something that exists, keep its shape and add
  to it; change the shape only when he says so. The drop down rule, said three
  times, is now one shared part and a check.
- 2026-12-28 (Anthony, the TV): on a TV the guest's name leads the screen: over
  half the width, and never smaller than the words above it. No small print:
  nothing under 1.2% of the screen's width. Before changing a screen he
  designed, put his own picture (`docs/product/tv-design/`) beside ours; the
  welcome had drifted from it and no check noticed.
- 2026-12-28 (Anthony, the TV): a plain glow is not enough behind the welcome;
  a beautiful picture of the hotel goes there, veiled so the words lead. And
  check a screen with everything switched on: the thirteenth tile ran off the
  TV and only a check with every service on found it.
- 2026-12-29 (reviewer, the QR code on the TV): a code is scanned from the bed, so
  it takes at least a fifth of the screen's width.
  Text to be copied letter by letter, such as a password, is in plain letters.
- 2026-12-29 (Anthony, the same code): a tall white slab with two sentences was
  "too narrow" and not premium. Give a code a panel near square, in the screen's
  own dark and gold, golden corners like a camera's, a phone and three words. If
  a panel needs a second sentence to be understood, redraw it.
- 2026-12-29 (Anthony, the sign in code): two quiet links squeezed side by side
  under the boxes looked badly placed. Under centred content, small links go one
  below the other, each centred, the one tied to the content first.
- 2026-12-30 (Anthony, the TV): he likes the QR code in the corner while the
  pictures play, and asked for it more premium, with gold. Every code on the TV
  now sits on one card: gold edge, the hotel's letter as a seal, soft dots.
