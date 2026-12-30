<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# Pairing, sales to walk-ins, and opening a place

Anthony, 2026-12-30, after the TVs page. **A plan. Nothing here is built.**
Inventory itself is in `INVENTORY.md`, which depends on section 2.

## 1. Pairing a TV

His words: "it's also good that the front desk can pair a TV"; "is there no
button that says scan to pair TV"; "Can a room have 2 TVs?"

**Today, checked in the code.** Only admin access can pair. Each TV has its own
6 letters. One TV to a room: a second one takes the first one's place. The app
has no scan button, and our own security setting switches the camera off.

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

**To build.**

1. **Who:** admin access and the front desk. A tick, "Pair TVs", lets admin give
   it to anybody else, a housekeeper for example. Only admin may unpair.
2. **Scan the TV:** a button in the app that opens the camera. AmaraMed's reader
   (`web/lib/find/camera.ts`) works on iPhone and Android; ours reads QR codes.
   The camera is allowed for our own pages only.
3. **More than one TV in a room:** each with its own letters and a name
   (Bedroom, Sitting room). Pairing to a room that has one asks: add a second
   TV, or replace this one? Every TV in the room shows the same guest.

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
