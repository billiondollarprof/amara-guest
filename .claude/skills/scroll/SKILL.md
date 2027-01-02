---
name: scroll
description: Build or change a page that tells a story as it is scrolled (the marketing page, a product page) - one idea, planes that move apart, one peak, and no scroll that sticks. Use for amaraguest.com and any page made to sell, never for a staff screen.
---

# Scroll: a page that sells while it moves

The ideas come from Scrollcraft by Nate Herk, MIT
(https://github.com/nateherkai/scroll-craft), read at 0.3.1 (30 September
2026). Check there for a newer version first. Its engine is one file of 1,283
lines, over our limit, so we use our own two tools in `web/app/_home/motion.ts`.

## 1. Before any code

1. One sentence a visitor would say to a friend about the page. If there is
   none, there is no page yet.
2. The feeling of each part, in order, with **one** peak.
3. A different kind of movement for each part, never the same twice in a row.
4. Study the winners in the trade and what they all do the same. Do not.

## 2. Building

- Three planes or more on the first screen, each moving at its own rate.
- A product screen is live text and not a picture of text, where it can be.
  A flat screenshot never lies on the page: it turns, rises or has a partner.
- Design the phone by itself, with its own picture. Then the computer.
- `useScene` for what follows the finger, `useReveals` for what arrives once.
- Move `transform`, `opacity` and `clip-path` only.

- Nothing holds the page: no scroll snap, no code that scrolls. The page says
  which scene it has reached and the scene changes by a transition of its own.
- No `filter` on anything large that moves or is scrolled past, and no drawing
  of a scene that is covered. Time the frames, old page against new, at tablet
  size with the processor slowed 4 times.

## 3. What Anthony has sent back before

- A scroll that needs two swipes for nothing. The page may stand still only
  while something new arrives, for three scenes at most, with a count and a
  line that fills so the visitor knows they are moving (his Olympus site).
- The same button in the bar and on the first screen. A fat button in the bar.
- A bar that is only words in a row. A menu that covers the whole page: it
  slides from the side, slowly, and the page stays in sight.
- Two buttons of two sizes, or on two midlines.
- A first screen with no life in it. It gives the visitor a piece of what it
  sells. Sound only after a press that says so.
- Small words, faint words, plain white, blue glows.
- Copy that could belong to any company. Say the name and say what it does.
- A weak last part. The end asks for one thing and shows their own name.

## 4. Before saying done

1. `node scripts/screens/landing.mjs`, all green.
2. Look at every 80% of a screen, at 320, 390, 820, 1440 and 1920, and at the
   steps between, where things cross each other.
3. Reduced motion and no scripts: every word is still there.
4. A reviewer who did not build it, then fix.

## Log

- 2027-01-02. Written with the first marketing page. Found on the way: guests
  cut out of one picture stood in front of the TV on a tablet, so their height
  is worked out from where the TV ends; words faded over words looked broken,
  so a panel slides in solid. The reviewer found: a box to type in must leave
  what it changes above the phone's keyboard; the answer to a press must be on
  the screen with the button; a drawn object looks cheap beside photographs;
  always try the longest name.
- 2027-01-02, later. Anthony wanted a first screen with attitude: doors, a film
  of the guests, a check in of your own. Learned: Cloudflare's files answer no
  request for a part, which Safari needs for a film, so fetch it whole; the
  security headers must allow `blob:` for media (`worker/src/headers.ts`), and
  only a check served with the real headers finds out; a fan of cards hides its
  own words, so let each come to the front in turn.
- 2027-01-02, the reviewer's round. Always look at a phone held sideways
  (844 by 390, and 667 by 320): a layout that starts at 1000 wide left it with
  a headline and nothing else. Try a double barrelled name and a five word
  hotel. Cards behind the front one show their backs, never half their words.
  One left edge for the bar and every section at 1920.
- 2027-01-02, Anthony on his iPhone. A standing stage is `100lvh` and its words
  `100svh`, or a black strip shows at the foot when the phone's bar goes. Give
  it `overflow: clip`: a browser scrolls `hidden` inside to reach a button, and
  the TV left the screen. A phone may let go in the middle of a wipe, so finish
  it. Cards a finger can turn must move the page itself, or they have to be
  scrolled through again. Gold text is cut where its box ends: leave room for
  the tail of a y, and look at a name that has one.
- 2027-01-02, Anthony on his tablet and phone: "a little too sticky". Scroll
  stops and a page that finished a wipe by itself felt like friction, and a
  mouse or finger moving in small steps never got past the first stop. Both are
  gone. The checks now use small steps too, and prove that the page stays where
  the finger leaves it. A scene on its way out must let go of the finger at once
  (`pointer-events: none`), or the cards under it miss a swipe.
