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

## 2. The idea

The visitor types the name of their hotel and it comes up on the TV in the
suite, in the app, on the restaurant's screen and in the demo form. We looked
at Mews, Cloudbeds, Canary, Duve, SevenRooms, Toast, Hoteza and Nonius the same
day: none of them lets a hotelier see their own hotel.

What they typed stays in the tab. It goes nowhere until they send the email.

## 3. The order

| Part | What they should feel | What moves |
|---|---|---|
| The suite (`Hero`) | I want that for my guests | You walk up to the TV past the two guests |
| Your hotel on it (`Hero`, `Screen`) | That is my hotel. The peak of the page | The name is written in gold, ribbons fall |
| Concierge (`Ask`) | It runs without me | A gold bead carries the request, the picture opens from a circle |
| The whole house (`House`) | It does everything | The app turns to face you, then each line lights |
| Inventory (`Bottle`) | That is where my money goes | The bottle empties, gone and sold part |
| AI (`Listen`) | I would hear of it in time | Three notes gather into one answer |
| Restaurants (`Table`) | It is for me too | The light changes to milk, a menu stands over the photo |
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

The TV on the page is real text over the TV in the picture. Its place was
measured: tall room, left 15.5%, top 23.2%, width 69.14%, height 20.88%; wide
room, 41.14%, 23.92%, 32.8%, 30.98%. A new picture needs new numbers in
`hero.module.css`.

## 6. Later

Prices by country, the policy pages in the foot, a light look if he wants one.
