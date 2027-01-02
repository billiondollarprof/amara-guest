# The marketing page, amaraguest.com

The code is in `web/app/_home/`, one file for each part. The checks are
`scripts/screens/landing.mjs`, `landing-kinds.mjs`, `landing-night.mjs` and
`landing-wide.mjs`. The way it moves is skill `scroll`.

## 1. What Anthony asked for (2027-01-02)

- amaraguest.com sells the platform. The app is at app.amaraguest.com.
- For the whole world. The people shown are both black and white.
- Dark first. Emerald, gold and the milk colour. Luxury, layered, 3D where it
  is called for, every part on purpose. Phone first, then larger screens.
- "Something that would make me, as a manager of a hotel or the owner of a
  hotel, want to know more about the company."
- Say clearly who it is for, what it does and what it is used for: TV
  displays, the whole management system, Inventory. AI "should really show face".
- No button twice: what is on the first screen is not in the bar. On a phone it
  may be behind the menu button. Further down it may come into the bar.
- The name: "amara" in small letters, white or green, and "GUEST" in capitals,
  always gold, in every sentence too, on the page and in the app: amaraGUEST
  (`Name.tsx` on this page).
- **No prices yet.** When there are: a visitor in Nigeria sees naira, everybody
  else the United States price.
- **The country is found by itself** and can always be changed. Registration
  does the same later, then asks for the state and the address.
- Pictures: free tools first, at most 2,000 ElevenLabs credits, WebP.

### What he asked for next, the same day

His words: "The hero section is where we have the biggest problem ... It needs
some character. It needs to have attitude ... it needs to feel alive ... it
might even need a little bit of sound ... before you're promising something, at
least let there be a tip of an iceberg."

- A modern bar with intention. The menu opens slowly from the side and never
  covers the whole page.
- The two buttons stand as one pair: one size, one line.
- A scroll section like his Olympus site, "maybe just 2 or 3", where you know
  that you are scrolling.
- Animated words. The other sections: small touches only. The words of the page
  he works on later, with us.

This replaces an older line of his about no menu button on a computer.

### His corrections, after using it on his phone (2027-01-02)

- Before the doors open, a fast typewriter: "Welcome to amaraGUEST. Your suite
  is ready", read for about a second (`Typed.tsx`).
- The name and the hotel are asked for together, once (`CheckIn.tsx`).
- The three restaurant cards come forward one at a time, "like see me", with
  signals at the top. They turn by scroll, swipe, dot or tap. After the last one
  the next scroll leaves them, and the way up is the same.
- No words over a face or a jacket: "check that no text copy has that issue".
- One way to reach us, Contact us: WhatsApp, a call, an email and a session to
  book, "no friction".
- "We have to build it as if it's already a complete platform."

### Restaurants, lounges, and the form (2027-01-02)

- Somebody with only a restaurant or a lounge must feel the page is for them.
  The key card asks what they run, and the page follows: `words.ts` holds all
  the words for the three kinds. Each has an address to send people to:
  `/restaurants/` and `/lounges/`. The bar and the menu come first there, and
  the screen never names a guest (`Board.tsx`), as the real one does not.
- WhatsApp +234 706 959 8610, calls +234 906 628 4656, hello@amaraguest.com.
- "If they fill the form, automatically send it to" anthony@stellaxafe.com:
  `worker/src/contact.ts`, by Resend, at most 40 a day so the sign in codes keep
  their share of the 100 free ones. If it fails, WhatsApp opens, already written.
- At most 2,000 ElevenLabs credits for the new pictures. 1,640 used.

### Scrolling, the next stay, and the video (2027-01-02)

- "The scrolling, it feels a little too sticky", on his tablet both ways round
  and on his phone. So nothing holds the page or moves it: no stops, no page
  that finishes a scroll by itself. The page goes as far as the finger takes it,
  and the scenes change by themselves as it passes (`Night.tsx`).
- "See their next stay" changes the first screen where it stands. "That would
  only appear if the person clicks the button." Who scrolls goes straight on.
- "The next thing that should come is that video": under the first screen, at
  most 90 seconds, everything the page says, in a voice. It starts when it is
  reached, and the button after it is Contact us.
  - A browser plays sound only after a tap on the page, never after a scroll. So
    it starts with sound for who has pressed something, and silent with the
    words written on it and "Tap for sound" for everybody else.
  - Our own files in our own Cloudflare storage (R2, no charge for views), sent
    in pieces, a smaller one for phones. YouTube and Vimeo load a player first.
  - Order of work: the script with him, voice samples, the cost, then the film.
- After that he works on the words of the page with us.

## 2. The idea

The visitor types the name of their hotel and it comes up on the TV in the
suite, in the app, on the restaurant's screen and in the contact form. We looked
at Mews, Cloudbeds, Canary, Duve, SevenRooms, Toast, Hoteza and Nonius the same
day: none of them lets a hotelier see their own hotel.

What they typed stays in the tab. It goes nowhere until they send the form.

**The visitor arrives** (2027-01-02). The doors of a suite are shut, they open,
the lights come up, and two guests see their name on the TV and smile at each
other. "Check in as a guest" asks the visitor's own name and hotel: the doors close, a key
card beeps, and they open on "Welcome, Anthony". The sound plays only after that
press, and the card has a switch for it.

## 3. The order

| Part | What they should feel | What moves |
|---|---|---|
| The suite (`Hero`, `Guests`, `Air`, `CheckIn`) | I have arrived. They know my name | The doors open, the guests turn and smile, dust and city lights move |
| Your hotel on it (`Try`, `Screen`), only after "See their next stay" | That is my hotel. The peak of the page | You walk up to the TV, the name is written in gold, ribbons fall |
| Concierge (`Ask`) | It runs without me | A gold bead carries the request, the picture opens from a circle |
| The whole house (`House`) | It does everything | The app turns to face you, then each line lights |
| One night (`Night`, `Bottle`, `Cards`) | That is where my money goes; it is for restaurants too; one bill | The page stands still while three scenes are wiped up from below: the bottle empties, three cards take turns, the light comes in and the bill is written |
| AI (`Listen`) | I would hear of it in time | Three notes gather into one answer |
| Privacy (`Keep`) | I can trust it | The double ring of the mark closes round a lock |
| Contact (`Contact`) | I can speak to them now | An owner at night, the ways to reach us, and a session to book |

## 4. What the page may not say

No customer, number, result, certificate or price we do not have. The guests
and the people in the pictures are made up, and the foot of the page says so.
Inventory, the AI and thank you messages are shown as part of the system
because Anthony decided so on 2026-12-30: all three must be built before the
first customer. The words follow the plans (AI.md, INVENTORY.md): what is gone
from a bottle is found by counting it, and the AI never gets a name from our
records. The restaurant and lounge versions show orders by table, a till and the
bar's stock, so those must be built before the first restaurant or lounge (task:
kitchen and bar sell to walk-ins). Food stock is not claimed.

## 5. The pictures

`web/public/img/home/`, made on 2027-01-02. The two rooms, the two guests, the
desk, the bar and the kitchen in Canva (free). The dinner, the owner, the
housekeeper and the bottle in ElevenLabs (760 credits). The app pictures are our own screens
with a made up team member and no hotel name, so the visitor's name can stand
there.

The film of the two guests (`web/public/media/guests-1.part` to `-5.part`, one film in five pieces, 4 seconds, 444 KB)
is ElevenLabs too (993 credits): filmed on green, cut out, and graded to the
room. Colour is the top half of the file and the shape of the people the lower
half; `Guests.tsx` joins them. The morning picture was 190 credits and the door
sounds 17. **In all 1,960 of the 2,000 credits are used.** The two doors and the
chord under them were made in code.

The TV on the page is real text over the TV in the picture. Its place was
measured: tall room, left 15.5%, top 23.2%, width 69.14%, height 20.88%; wide
room, 41.14%, 23.92%, 32.8%, 30.98%. A new picture needs new numbers in
`hero.module.css`.

The restaurant, the lounge (each tall and wide) and the owner before opening are
ElevenLabs edits of our own room and morning pictures, 328 credits each, so the
TV stays where it was. `app-floor` and `app-bar` are our own screens; the bar's
Inventory is the one on the feature branch.

## 6. Later

Prices by country, the policy pages in the foot, a light look if he wants one.
