# HOTEL-OPS.md

Anthony's request of 2026-12-16 (OPEN.md 52): run the hotel the way Rhema
runs the hospital, "upgraded and adapted to the hospitality sector", and
what the agent said back. Status: his yes given 2026-12-16 (section
"His answers"). Build in the order said back. Item 1 built 2026-12-16 (SESSIONS.md).

Rhema parts to study before each piece (rule 3A): `web/app/bills`,
`web/app/debts`, `web/app/history`, `web/app/notifications`,
`web/app/payments`, `web/app/lock`, `web/components/confirm/FloatingWindow.tsx`,
`web/components/options/OptionSelect.tsx`.

## His words, in short

- Concierge setup: "put Other to a tick box". Other drops down a box to add
  the name; after saving, Other is still there to add another. "The system
  should remember it." This is the Rhema pick list (OPEN.md 49): what an
  admin adds is the standard for everybody; anyone else's stays on their
  own computer. "The admin section is actually supposed to be complete
  enough to do a lot of things."
- Confirmations: a button like Check out opens "a window ... in the middle
  ... are you sure you want to check out this guest", Cancel and Check out,
  "with most of the buttons, so that somebody doesn't mistakenly check
  someone out". For actions that are "almost irreversible", ask for the
  PIN first. "You identify those areas."
- The Private Opinions address: hotelname.amaraguest.com or
  amaraguest.com/hotelname, which is best.
- A printable Private Opinions QR card, "a fancy design card", for an admin
  who wants a stand. Not the main product: "The main product is the
  display itself."
- Leaving the Concierge: "how do they exit that place so that they can use
  the TV to watch TV? ... We are not locking down the TV."
- Requests are secondary to the room phone ("picking up their telephone
  ... can be quicker"), but show what is available. The kitchen's food on
  the TV, ordered from the TV.
- "We are not going to also do it if the guests decide to open the app
  themselves. They will still see it and open it and order for anything
  through the TV display section too." (Asked back: see question 1.)
- A request goes to the people with that job: food to the kitchen, and so
  on. "Whatever a guest takes is recorded against them", as Rhema's bill
  for an inpatient. Front desk takes payments. Check out shows what is
  owed; it is paid before check out. Only the admin can let someone leave
  owing ("forgiving"). History: what each front desk collected this
  shift, for the handover.
- Requests have no button of their own: they show as notifications on the
  screens of the jobs they belong to. A guest's window in In house shows
  everything: requests, orders, payments. Food given without payment is
  entered by the kitchen, so front desk sees the balance.
- Private Opinions only for the manager, the owner and admin; behind the
  menu (or Home), as Requests.
- At most 5 buttons along the bottom of a phone, chosen per job (the ones
  that job uses all day); everything else behind the menu. "Minimal,
  clean, premium, and still simple to navigate." An admin section with
  settings inside, laid out as in Rhema. A restaurant sees the complete
  system that applies to a restaurant.
- Download the guests' files by month. No automatic backup. Keep about 1
  year: then the year's file is ready to download, and guests who have not
  come back in a year are removed. Pictures removed or unused for a year
  or two are wiped. Space managed.

## Said back (2026-12-16)

1. **Confirm windows and the PIN.** Every button that changes something
   that matters asks in a floating window in the middle (Rhema's
   FloatingWindow), saying what will happen, with Cancel and the action.
   The hard to undo ones ask for the person's PIN as well: Check out,
   Let them leave owing (admin only), Remove a payment, Take someone off
   the team, Cancel a booking, Make a new booking key.
2. **The guest's bill, as Rhema's.** The room nights plus everything the
   guest takes (food, laundry, anything with a price) go on the stay's
   bill. Front desk takes payments. Check out shows the balance and stops
   until it is paid; only admin access can let a guest leave owing, with
   the PIN, and it is logged. History: each person's takings this shift,
   and the shift before, for the handover.
   Built 2026-12-16 (2a, the bill): `stay_charges`, `add_charge`,
   `remove_charge` (admin, PIN), `stay_owed`, check out answers "owes",
   `check_out_owing` (admin, PIN, logged as left_owing). In house shows
   every line and has "Add to the bill" (Kitchen, Bar, Laundry, Services).
   Built 2026-12-16 (2b, the takings): History in the menu for those who
   take payments (`public.takings`, `takings_people`, `my_shift_start`).
   Front desk opens on This shift (since the email sign in), sees only
   their own: total, cash, transfer, POS, card, the cash to count, the
   bill and extras, each payment. Admin access: everybody or one person,
   week, month, chosen dates. Studied: Rhema's history_summaries and
   app/history.
3. **Requests to the right jobs.** Food to the kitchen, towels and
   cleaning to housekeeping, taxi and late checkout to the front desk. A
   notification on those people's screens; no Requests button. The
   guest's window in In house shows their requests, orders and payments.
   The kitchen marks food given, and the price lands on the bill.
   Built 2026-12-16: "Requests for you" on Home (RequestsCard.tsx),
   ServeWindow.tsx (dishes and counts, the menu price on the bill),
   StayRequests.tsx in the guest window; the database decides who may
   tick what (migration 20261216130000_request_jobs.sql, test 033).
4. **The kitchen's menu on the TV.** The hotel's dishes, with prices, in
   the Concierge; ordering sends to the kitchen. Each tile also shows the
   number to dial ("or dial 2 for Housekeeping").
   Built 2026-12-16: MenuPanel.tsx on the TV (right adds, left takes away,
   Send order); the TV sends dish ids and counts only, tv_order keeps them
   with the menu's names (migration 20261216150000_tv_menu.sql, test 034);
   the kitchen's window comes ticked with the order. Each tile finds its
   number by the hotel's own names for its numbers (dialFor).
5. **Watching TV.** Back on the Concierge returns to the pictures; Back on
   the pictures leaves for the TV's channels in the Android TV app (a web
   page on its own cannot switch a TV to channels). The pictures say
   "Press OK for the Concierge, Back to watch TV".
6. **Pick lists with Other** (OPEN.md 49), starting with the Concierge
   setup: tick Other, type the name, save, Other stays for the next.
7. **Private Opinions** for owner, manager and admin only, and the
   printable QR card in Details.
8. **The address**: amaraguest.com/the-palm-court, not a subdomain. One
   address and one certificate, free; a subdomain per hotel needs a
   wildcard certificate and more set up. The TV's QR code keeps the stay's
   private code after it, so only the guest in that room can answer.
9. **The bottom bar per job**, at most 5, the rest behind the menu; an
   Admin section with Settings; the restaurant's own complete set.
10. **Files and space.** Download guests by month (a spreadsheet file).
    Guests not back in a year: the admin is told the file is ready, then
    they are removed. Pictures removed or unused for a year are wiped.

Questions put to him: whether a guest on their own phone should also
reach the Concierge (question 1), and the order to build in.

## His answers (2026-12-16, second message)

- "Your understanding is correct." The order stands: 1 and 2, then 3 and
  4, then 6 (Other), then 9, 7 and 10.
- **Confirm windows**: "Are you sure?" plus a short line of what it
  changes, 2 lines at most. The PIN list in item 1 is right.
- **Address**: amaraguest.com/the-palm-court is agreed. The TV display
  stays on its own address, tv.amaraguest.com.
- **The TV menu**: the number to call the kitchen always at the top. The
  guest ticks what they want and presses Request, or just calls. The
  request lands on the Home screen of the job it belongs to, and whoever
  is on picks it up and ticks it done, so a request cannot be ignored.
  "The design has to be really cool."
- **A guest's own phone (corrected 2026-12-16, third message)**: in a
  hotel the QR code is for Private Opinions only. Hotel guests do not order
  by QR: they look at the menu on the TV and order from the TV, or call on
  the room phone. Two ways, no more.
- **Restaurants**: the restaurant uploads its menu, numbers its tables,
  and prints a card per table with its QR code. Scanning opens two
  choices: Private Opinions, or the menu (to order; the kitchen is told
  which table). Each is recorded as what it is.
- **Notifications**: the reason for the native phone app
  (`NATIVE-APPS.md`, OPEN.md 53).
