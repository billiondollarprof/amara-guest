# The marketing page, amaraguest.com

The code is in `web/app/_home/`, one file for each part. The check is
`scripts/screens/landing.mjs`. The way it moves is skill `scroll`.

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
  always gold. In a sentence it stays AmaraGuest.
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

## 2. The idea

The visitor types the name of their hotel and it comes up on the TV in the
suite, in the app, on the restaurant's screen and in the demo form. We looked
at Mews, Cloudbeds, Canary, Duve, SevenRooms, Toast, Hoteza and Nonius the same
day: none of them lets a hotelier see their own hotel.

What they typed stays in the tab. It goes nowhere until they send the email.

**The visitor arrives** (2027-01-02). The doors of a suite are shut, they open,
the lights come up, and two guests see their name on the TV and smile at each
other. "Check in as a guest" asks the visitor's own name: the doors close, a key
card beeps, and they open on "Welcome, Anthony". The sound plays only after that
press, and the card has a switch for it.

## 3. The order

| Part | What they should feel | What moves |
|---|---|---|
| The suite (`Hero`, `Guests`, `Air`, `CheckIn`) | I have arrived. They know my name | The doors open, the guests turn and smile, dust and city lights move, you walk up to the TV |
| Your hotel on it (`Try`, `Screen`) | That is my hotel. The peak of the page | The name is written in gold, ribbons fall |
| Concierge (`Ask`) | It runs without me | A gold bead carries the request, the picture opens from a circle |
| The whole house (`House`) | It does everything | The app turns to face you, then each line lights |
| One night (`Night`, `Bottle`) | That is where my money goes; it is for restaurants too; one bill | The page stands still while three scenes are wiped up from below: the bottle empties, three cards take turns, the light comes in and the bill is written |
| AI (`Listen`) | I would hear of it in time | Three notes gather into one answer |
| Privacy (`Keep`) | I can trust it | The double ring of the mark closes round a lock |
| The demo (`Demo`) | Let me see it | An owner at night, and the form |

## 4. What the page may not say

No customer, number, result, certificate or price we do not have. The guests
and the people in the pictures are made up, and the foot of the page says so.
Inventory, the AI and thank you messages are shown as part of the system
because Anthony decided so on 2026-12-30: all three must be built before the
first customer. The words follow the plans (AI.md, INVENTORY.md): what is gone
from a bottle is found by counting it, and the AI never gets a name from our
records. Food stock and selling to somebody with no room are not claimed.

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

## 6. Later

Prices by country, the policy pages in the foot, a light look if he wants one.
