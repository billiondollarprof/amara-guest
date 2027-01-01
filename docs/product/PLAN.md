# PLAN.md: Amara Guest

Written 2026-12-13 from Anthony's brief that day (his words are in
`docs/state/OPEN.md`). Nothing is built yet. He answered its questions and gave full autonomy on 2026-12-13; his changes are in `docs/state/OPEN.md`.

## 1. What Amara Guest is

A luxury TV display platform for hotels and restaurants. When a guest is
checked in, the TV in their room greets them by name. Then the TV shows the
hotel's own pictures, a concierge the guest works with the remote, and,
after the first day, a QR code that opens Private Opinions on the guest's
phone. The morning after checkout, the guest gets a thank you on WhatsApp,
or by SMS if WhatsApp fails.

What the hotel buys is the feeling of a premium hotel. Everything else
(check in, the Gold List, Private Opinions) hangs off the TV.

## 2. The shape, copied from Rhema

| Part | Choice | Why |
|---|---|---|
| Screens | Next.js, TypeScript, built as plain static files (`output: 'export'`) | The same as Rhema. Cloudflare serves the files, so the screens hold any number of people. |
| Joining the code together | Next.js itself | Anthony asked whether to use Vite. Next.js already bundles (joins every file into what the browser loads), so Vite would be a second tool doing the same job. Rhema works this way. |
| Server jobs | One Cloudflare Worker (a small program that runs on Cloudflare's servers) | The TV's link, the webhook, picture uploads, the morning messages. |
| Live updates to the TV | A Cloudflare Durable Object (a tiny always-on room on Cloudflare) per hotel | See section 6. |
| Database | A new Supabase project | Hotels, rooms, stays, opinions. RLS on every table. |
| Pictures | Cloudflare R2 (file storage) | No charge for people downloading them, which matters for TVs showing pictures all day. |
| Sign in | A code by email, or by WhatsApp, then a PIN on the device | No passwords, no Google sign in. The WhatsApp code goes through Supabase's Send SMS hook, which the free plan has, and the WhatsApp setup from Amara. |
| TV app | A small Android TV app around the TV page | `docs/product/TV-APP.md`. |

**Feels like an app.** After sign in, while the device is idle, the app
fetches every screen the person may open, so each tap opens at once
(Drive file 06, section 9). The landing page loads the app's files in the
background too, so signing in is instant. It installs as a PWA (a website
that installs like an app). Turning it into a desktop or phone app later
means wrapping the same files.

**Rules from Rhema carried over:** one folder per part, a header on every
file, `npm run verify` checks everything, a migration with an undo file and
a test for every database change, the double-action guard in the database,
testing first and live once a day at 06:00 West African time. **No file over 500
lines.**

## 3. Addresses

Anthony bought `amaraguest.com` on 2027-01-01, on his usual Cloudflare
account. His plan for it: "the app is going to be separate from the
marketing page", so somebody can put the app on their phone "without
downloading it together with the marketing page", even before the Play Store.

| Address | What is there |
|---|---|
| amaraguest.com | The marketing page, the privacy policy and the other policies. Sign up goes to app.amaraguest.com |
| app.amaraguest.com | The staff app, which a phone can add to its home screen |
| tv.amaraguest.com | The TV display in a TV's browser, and where the TV app is downloaded. Each TV is paired to one room |

Not switched on yet. To settle when it is built: where the guest's own phone
pages (`/o/...`) live, and where testing lives. The old addresses
(amaraguest.stellaxafe.com and workers.dev) keep working, because paired TVs
and printed QR codes use them.

**Email.** Sign in codes go out from no-reply@amaraguest.com, through the
domain's own Resend account (GitHub secret `AMARAGUEST_RESEND_KEY`): on
testing since 2027-01-01, live at the next go live. Mail sent to us
(privacy@, services@, hello@, info@ and the rest) is forwarded by Cloudflare
Email Routing to his business Gmail (his choice, 2027-01-01). He sets that up
in the dashboard: our Cloudflare token has no right to it.

## 4. Multi-tenant

One app, one database, every hotel. Every table that holds a hotel's data
has `venue_id` (venue is a hotel or a restaurant). RLS lets a staff member
see only the venues they belong to. A TV sees only its own room, through
the Worker, never the database directly. Tests prove that hotel A cannot
read hotel B, for every table.

The tables, first version:

| Table | Holds |
|---|---|
| venues | A hotel or restaurant: name, kind, logo, timezone, Wi-Fi, breakfast and checkout times |
| venue_members | Who works where, and their role (owner, manager, front desk) |
| rooms | Room number, floor, name. Restaurants have "screens" in place of rooms. |
| tv_devices | Each TV: which room, when it was last seen, its key (stored as a hash) |
| guests | Name, phone, how many visits. The same phone at the same hotel is the same guest. |
| stays | Guest, room, check in, check out, source (front desk or webhook), whether the welcome was shown |
| opinions | Emoji, note, which stay, when |
| venue_photos | The hotel's pictures in R2, in order |
| concierge_items | What the concierge offers at this hotel |
| concierge_requests | What a guest asked for from the TV, and whether staff handled it |
| outbound_messages | Every WhatsApp or SMS sent, so nothing goes twice |
| webhook_keys | Keys for other check-in systems, stored as hashes |
| activity_log | Every staff action, naming the record, never the guest |

## 5. What happens, in order

1. **Pairing a TV, once.** The TV shows a 6 letter code. Staff open Rooms,
   pick the room, type the code. The TV now belongs to that room.
2. **Check in.** The front desk checks the guest in: name, phone, room.
   Or the hotel's own system sends it to our webhook. The system counts the
   guest's visits at this hotel.
3. **The Signature Welcome.** If the TV is on, it changes at once (section 6). If it
   is off, nothing is lost: the stay is saved, and when the guest switches
   the TV on, the TV asks "who is in my room?" and shows the welcome then.
   This answers Anthony's question about the TV being off: we never need to
   reach a TV that is off, because the TV asks when it wakes.
   - First visit: "Welcome, Mr Anthony", ribbons falling, a soft sound.
   - Second visit: "Welcome back, Mr Anthony. It is nice to see you again."
   - Third visit and after: thanks for their loyalty, a small celebration,
     and they join the Gold List.
   - It holds about 3 minutes (the hotel can set it). One press of the
     remote closes it. It shows once per stay.
   **3A. The late greeting (Anthony, 2027-01-01; recorded, not built).** Some
   guests are too tired to turn the TV on, and first do so after 24, 48 or 72
   hours, or just before check out. The arrival welcome has passed by then, but
   they still get a personal greeting, never nothing. It looks like the
   Signature Welcome, with the Concierge, the QR code and everything else on
   it. His words: "Hello, Mr. Johnson. Thank you for being with us so far, and
   please do not hesitate to let us know if you need anything." The wording may
   be made "more welcoming and more interesting".
   - Today: the TV has no 24 hour limit, so this guest still gets the arrival
     welcome, however late.
   - To build: from 24 hours after check in, the late greeting takes its
     place. Once per stay on each TV, as now.
   - The Private Opinions card also comes first after 24 hours: the greeting
     goes before it.
4. **The rest of the stay.** When the TV is idle, the hotel's pictures play
   (pool, restaurant, rooms), slow and full screen. The concierge is one
   press away.
5. **Private Opinions card.** From check in it ends each round of pictures: a
   warm question and a QR code that also opens the menus and the Concierge on
   the guest's phone. After 24 hours it comes first when the TV wakes, about 3
   minutes. Not again once the guest has dropped an opinion.
6. **Private Opinions on the phone.** Looks like a chat, not a form. A
   question, then emoji to tap. A reply that fits the emoji, then a box for
   the note. A thank you at the end. A sad emoji gets one short apology,
   never a promise that someone is coming: this is not for emergencies.
7. **Checkout.** The TV goes back to the hotel's pictures, ready for the
   next guest, who gets their own name.
8. **The next morning, 7:00 hotel time.** A thank you on WhatsApp, SMS if
   WhatsApp fails. The words follow the guest's Private Opinion; with none, it
   gently invites one. Not sent if they have checked in again. The rules:
   `REVIEW-2026-12-23.md` section 17.
9. **Paid add-on.** 24 hours after an unhappy opinion, a message asks if
   they would like the hotel to reach out. Those who say yes appear on the
   dashboard as guests the hotel may want to call.

## 6. How the TV hears about a check in

A TV that is on keeps one open line to Cloudflare, one Durable Object per
hotel. A check in sends "room 204 changed" down that line, and the TV
redraws in under a second. When the TV wakes, it asks the Worker for its
room's state anyway, so a missed message never matters. The TV also says
"I am on" every few minutes, so the dashboard shows which TVs are on, and
when each was last seen.

Why not Supabase's live updates, which Rhema uses: the free plan allows 200
open connections, and every TV switched on is one. Durable Objects with
SQLite are on Cloudflare's free plan (checked 2026-12-13), and a sleeping
live line costs nothing until a message passes, so the TVs stay on the free
plan while we build and test. The $5 Workers plan comes before launch, when
the daily free request limit gets close.

## 7. The concierge on the TV

Worked with the remote's arrows and OK. The hotel switches items on and
off and fills in its own details. The first list:

- Wi-Fi name and password, with a QR code that joins the phone to it
- Breakfast, lunch and dinner times, and where
- Room service menu, with a request button
- Housekeeping: towels, cleaning, do not disturb, extra pillows
- Laundry
- Late checkout request
- A taxi or airport transfer request
- Wake up call request
- Restaurant, bar, pool, gym, spa: hours and where
- Places near the hotel
- Hotel phone numbers, and emergency numbers
- Checkout time, and a checkout reminder on the last morning

A request from the TV lands on the dashboard for staff, with a sound.

## 8. The hotel's pictures

Staff upload, reorder and delete them. Before upload, the browser:
straightens the picture by its camera data, removes the location data,
resizes it to 3840 pixels wide at most (4K TV), and saves it as WebP (a
smaller picture format at the same quality). A picture smaller than 1920
pixels wide gets a plain warning that it will look soft on a big TV.

## 9. Check-ins from other systems

The same design as the old Amara `checkin-webhook`, which was proven end to
end: a key per hotel, stored only as a hash; the hotel's own reservation id
so a retry never makes a second stay; a name and a valid phone required;
plus the room number, which the TV needs. Booking tracking comes later.

## 10. Restaurants

A restaurant is a venue with screens in place of rooms. No check in. The
screen shows pictures, the menu and the Private Opinions QR code. Priced
per screen.

## 11. Services

A Services tab where a hotel asks us for work we do for them: building
their website with booking, or joining the booking website they already
have to Amara Guest. The request lands with Anthony. The platform keeps an
open door for anything a hotel wants connected: the webhook and an API with
a key per hotel.

## 12. Legal pages

Privacy policy, terms of service and acceptable use, from the first
release. They cover guests' names, phones and opinions under the Nigeria
Data Protection Act 2023. The FAQ and the legal pages change together, in
the same commit (Amara Rule 6-D).

## 13. The spoken welcome

One female voice, recorded once with ElevenLabs. A fixed recording cannot
say each guest's name, so the voice says the hotel's welcome and the
screen shows the name.

## 14. The first 3 days

Day 1: the repository in Rhema's shape, `npm run verify`, sign in, venues,
rooms, the first migrations with RLS and tests.

Day 2: check in and check out, TV pairing, the TV page with the welcome
(all three visit kinds) and the picture show.

Day 3: Private Opinions on the phone, the opinions card on the TV, the
concierge first version, the webhook.

Then: the Android TV app, morning messages, the paid follow-up, the landing
page.

## 15. Needs Anthony

1. **His yes** to this plan.
2. **Supabase.** Decided: a new account with two free projects.
3. **Buying amaraguest.com**, when he is ready. Building does not wait for it.
4. **Before launch, costs:** Cloudflare Workers paid ($5 a month), WhatsApp
   messages, an SMS provider.

## 16. Amara Private, the copy for clients

Anthony, 2027-01-01. Amara Private is Amara Guest for one business: "it does
not take multiple signings. It's just one business. That's the only
difference."

- Once Amara Guest is complete, a full copy goes into the `amara_private`
  repository. Every update to Amara Guest then goes into it too.
- It has no database until a client buys. Our Cloudflare can hold it.
- When a client buys, they get their own database, Cloudflare, Resend, app
  and TV app. His target: less than a week.
- So Amara Guest is built to be reused: an address, a name or a key belongs in
  one settings file, never spread through the code.

**To settle before the first one:** how each client's app reaches their phones
and TVs (`NATIVE-APPS.md` section 8).
