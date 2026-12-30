<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# Pairing, sales to walk-ins, and opening a place

Anthony, 2026-12-30, after the TVs page. **Section 1 is built, 2026-12-30. Sections
2 and 3 are a plan.**
Inventory itself is in `INVENTORY.md`, which depends on section 2.

## 1. Pairing a TV

His words: "it's also good that the front desk can pair a TV"; "is there no
button that says scan to pair TV"; "Can a room have 2 TVs?"

**Before, checked in the code.** Only admin access could pair. Each TV has its own
6 letters. One TV to a room: a second one took the first one's place. The app
had no scan button, and our own security setting switched the camera off.

**After scanning with the phone's own camera.** On Android the installed app
opens, already signed in. On an iPhone the link opens in the browser, which does
not share its sign in with the app on the Home Screen, so it asks again
(https://web.dev/learn/pwa/os-integration and
https://developer.apple.com/videos/play/wwdc2023/10120/). A scan button inside
the app avoids this.

**What the others do, from their manuals.**

| Maker | How a TV gets its room | Two TVs in a room |
|---|---|---|
| Samsung | The room number is typed on each TV | One is the main TV, the others follow it. https://objects.icecat.biz/objects/mmo_77311796_1635788060_2895_57290.pdf |
| LG | The room number is typed on each TV with the installer's remote | Not said. https://www.lg.com/us/business/download/resources/CT00001837/206-4356_US770H_Comm_Mode_Setup_Rev_D[20210319_023145].pdf |
| SONIFI | Typed with a master remote | 1234_A and 1234_B. https://www.sonifi.com/wp-content/uploads/sites/3/2025/01/SONIFI-Set-Top-Box-RF-Install-Setup.pdf |
| Philips | A room ID on each TV | The same ID on each; both show the guest's name. https://www.datocms-assets.com/112519/1726687654-installation_manual_hfl4518-u-v1-0_en-pdf.pdf |

**Built, 2026-12-30.**

1. **Who:** admin access and the front desk. The tick "Pair TVs" in Team lets
   admin give it to anybody else. Only admin may unpair. Front desk finds it
   under the menu icon; somebody given the tick finds it on Home too. Anybody
   else who scans a TV is told who can pair it. (`20261230090000_pair_tick.sql`)
2. **Scan the TV:** a button on the TVs page that opens the camera in the app.
   Modelled on AmaraMed's reader; ours is `web/lib/scan/camera.ts`. The camera
   is allowed for our own pages only, and no picture is kept or sent.
3. **More than one TV in a room:** up to 6, each with a name. Pairing with a
   room that has one asks: one more TV, or replace this one? A replaced TV's
   name passes to the new one. Every TV shows the same guest, and each one
   welcomes them once. (`20261230100000_many_tvs.sql`)

A swap frees the old TV, and front desk may do it. A restaurant screen still has
one TV. Checks: `scripts/screens/tv.mjs`,
`tv-rooms.mjs` and `scan.mjs`.

**Never checked:** a real TV with a real phone's camera.

## 2. Selling to somebody who is not staying

His words: "somebody can go to the restaurant of the hotel and just buy food and
go without it being recorded as against checking. And it's just the way the bar
would work."

**Today.** Every sale must belong to a guest in house. AmaraMed plans walk in
sales too; the screen is not on its testing branch yet, so there is nothing to
copy. Cloudbeds does it this way: an order goes on the guest's room, or is paid
for there and then (https://developers.cloudbeds.com/reference/pos-payments-and-folios).

**To build.** One New order screen for the kitchen and the bar, which asks first:
**Guest in house** or **Walk-in**. A walk-in: pick from the menu, take the
payment (cash, card or transfer), print the receipt. No name needed. It shows in
Takings under its department, and takes the stock off by itself.

This replaces the "Sold list" that was in the Inventory plan.

## 3. Opening a place

His words: "they select if they are a hotel, a restaurant, or a hotel with a
restaurant"; a hotel does not pay twice for having a restaurant.

**Today.** Anybody who signs in with an email may set up a venue, on one long
form: hotel or restaurant. No code is asked for.

**AmaraMed, read in its code** (`web/components/setup/PlaceWizard.tsx`,
`worker/src/setup.ts`, migration `20261222120000_place_setup.sql`): the setup
code alone; the email; the 6 digits sent to it; then 4 steps on one card, "Step
1 of 4", each sliding in: what you are opening, its name and yours, where it is,
its phone and a look over. A code works once. 3 wrong codes wait 30 minutes.
Whoever opens it is the admin. An unfinished setup carries on from any phone.

**To build, the same way**, with three choices: **Hotel**, **Hotel with a
restaurant**, **Restaurant**. AmaraMed's choice can never change. Ours differs
in one thing: a hotel that opens a restaurant later switches it on in Admin, at
no extra price. Name, address and phone stay editable in Admin.

- Hotel: rooms, front desk, kitchen, bar. Both can sell to walk-ins.
- Hotel with a restaurant: all of that, and the restaurant's own screens
  showing its dishes.
- Restaurant: as today, no rooms.

## 4. The order

1. Pairing (finishes the TVs).
2. Opening a place, with the setup code.
3. Sales to walk-ins.
4. Inventory: bar and main store, then the kitchen, then housekeeping.

## 5. TVs that are not in a room

Anthony, 2026-12-30: "you can't use room number for the restaurant"; "it can be
gym TV"; "cinema TV"; "advert areas... they can decide what to upload there";
"all restaurant TV displays the same thing"; "a general greeting... the food
items... scan to order. And when the person scans to order, they can see private
opinion." **Built 2026-12-30,
migrations 20261231090000 and 20261231090100. Not built: scan to order at a
table, which comes with walk-in sales (section 2), and short videos.**

**Before this, checked in the code.** A hotel's TV could only be paired with a room. Only
a venue set up as a restaurant gets the menu screen, and its QR code opens
Private Opinions, not an order. An order needs a guest who is staying
(`room_order`). A hotel can upload pictures, not videos.

**Decided by him, 2026-12-30.**

- The app never asks "a room or an area?". TVs has two sections, **Rooms** and
  **Areas**. The usual areas are there by default: Restaurant, Bar, Gym, Cinema,
  Lobby, Advert TVs. Tap one and pair.
- A room's TV stays as it is: welcome, Concierge, QR code, pictures when idle.
- An area's TV is not personal: no guest's name, no welcome by name, no
  Concierge for the remote. The QR code only.
- Restaurant: scan to order, and the food. Until the restaurant adds its own,
  our own food pictures play, with no price. Its own replace ours.
- Gym, cinema: the hotel's pictures. Nothing is uploaded twice for them.
- Every picture moves with the slow zoom we have, becomes WebP by itself, and
  still looks good.
- A picture already uploaded is not uploaded again: the TVs draw from the one
  there. Not too many pictures for one hotel.
- Later, perhaps: short videos, for the restaurant and the advert TVs only.
- An owner / CEO and an MD have admin access by default, as managers do. A
  supervisor stays as designed.

**How, proposed.** Two places hold pictures, and the TVs draw from them:

1. **Details, Pictures** (there today, up to 12). Each new picture gets a label
   from a list: Rooms, Restaurant, Bar, Gym, Pool, Cinema, Lobby, Outside,
   Adverts.
2. **Menu**: a dish may carry its own picture. Shown on the TV, the Concierge and
   the phone (this is OPEN.md item 12's dish photo).

| TV | Plays |
|---|---|
| Room | Every picture but Adverts, as today |
| Restaurant, Bar | The menu with its pictures, the QR code |
| Gym, Cinema, Lobby | Its own label first, then the rest but Adverts, the QR code |
| Advert TVs | Adverts; with none, the hotel's pictures |

Limits: 4 pictures a label. The same picture sent twice is recognised by its
bytes and refused with "You have this picture already".

**Checked.** The slow zoom is there (`show.module.css`, drift). A picture is
shrunk to the TV's size (1920 by 1080) and made WebP on the phone
(`photos.ts`, shrink), but Safari cannot make WebP, so an iPhone's are saved as
JPEG (https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/HTMLCanvasElement.json).
Fixed with a free converter served from our own address
(https://github.com/jamsinclair/jSquash, `web/lib/venues/webp.ts`), loaded only by
a browser that needs it.

There is no owner job since 2026-12-21, his word. So Owner / CEO and Managing
Director are **titles** on the admin job, as a manager has titles.

Scan to order at a table needs the table's number and a sale that is not on a
room's bill, so it comes with section 2. Until then the code opens Private
Opinions.

## 6. A guest's own phone, and their room number

Anthony, 2026-12-30: "if they decide to scan QR code to use their phone, I
believe the system used to ask them for their room number, right? ... it's also
easy for our system to track when they drop their opinion, so we don't send them
a message asking them to drop opinion again."

**What the code does.**

- The code on a room's TV belongs to that guest's stay. It knows the room, so it
  asks nothing: an order goes to the right room, and an opinion is tied to the
  stay, which stops the TV (and later the thank you message) asking again.
- **A restaurant's or a bar's code asks no room number** (Anthony, 2026-12-30, on
  second thought: "it's a restaurant so it just takes their opinion"). Orders
  there go by the table's number. A restaurant with no hotel never asked.
- The code on another area's TV (gym, cinema, lobby) does not know who is scanning. With a
  Private Opinion it asks "Your room number, if you are staying with us". It may
  be left empty. Staff read "Gym, says room 204", and that room's TV does
  not ask again.
- What they type is not proof. So it never uses up the stay's own opinion, never
  shows a guest's name, and the phone is never told whether a room is taken.
- **Next, with scan to order (section 2):** in a restaurant or bar the order is for
  a table number. A guest who wants it on their room's bill tells the staff, who
  confirm it. Otherwise anybody could charge a stranger's room.
- **For the thank you message (REVIEW-2026-12-23.md section 17), when it is
  built:** no reminder to a stay with an opinion or with `opinion_said_at`.

## 7. Sharp pictures

Anthony, 2026-12-30, of another project's pictures: "it makes it a bit clearer and
a bit cleaner". Built 2026-12-30, on the phone, with no AI and no key: the photo is
made smaller by halves, its edges are made crisp again, then it becomes WebP
(shared/src/sharpen.ts, web/lib/venues/photos.ts). Flat areas are left alone, so
grain does not grow. Pictures uploaded before this stay as they are.

## Key cards (parked by Anthony, 2026-12-30)

"It doesn't stop our software from launching ... Maybe in future we might consider
that." Most hotels have the lock software already. Nothing to build now.

"Is there a different software they use to activate key card, or this platform can
also do the activation?" The lock maker's own software writes the card through a
USB box (an encoder). Our platform can do it from our check in only when that lock
maker allows it: a small program of ours on the front desk computer passes the room
and dates to the lock software. WebRezPro and Exely work this way. One connection
for each make of lock. Until then the desk does both: check in here, card there.

To learn from the first hotel: the make of the lock, the name of the software, a
photo of the box, and whether the supplier gives an SDK (the maker's kit for
connecting other software).

Sources, read 2026-12-30: https://webrezpro.com/integration-types/lock-integrations-explained/ ,
https://exely.com/help/333170/ .
