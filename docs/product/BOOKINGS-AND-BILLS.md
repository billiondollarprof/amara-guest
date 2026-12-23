# Bookings, orders, payments, check out and receipts

Everything Anthony decided on 2026-12-16 about bookings and the bill,
recorded in full so nobody asks again. OPEN.md 63 and 65 point here.
Status: decided, not built. Build order (proposed, waiting for his yes):

1. Bookings (sections 1 to 4).
2. Orders by phone (section 5).
3. Department payments (section 6).
4. Check out and receipts (sections 7 and 8).

## 1. What a booking carries (the handshake)

A booking that comes from a booking site or the hotel's booking system
brings:

- the room type, and the room number when there is one
- who booked: their name, and usually their phone number
- the amount they paid

The room type and the room must agree. If they do not, the booking is
refused. The price follows through from the room type's price the admin
set. Rooms and their types and prices are set up once by admin, like
stock (OPEN 62, built).

His words: "a room that is actually booked... should be the one that was
paid for. Otherwise... wish lists... There has to be an agreement on this
data."

## 2. Payment at booking: each hotel sets its own rule

- Payment is not required for every booking. **Each hotel sets its rule**
  in admin setup:
  - the booking must be paid in full, or it does not count;
  - part payment is enough;
  - or no payment at all, and the room is still booked.
- Whatever the guest paid shows on their bill as paid, and **what is left
  to pay shows as the balance**.
- A payment made without a room chosen must be for something: the guest
  (or staff) chooses an item, and the bill shows what was paid and what is
  left.
- **Check in always takes money.** At check in, staff must enter the
  amount the guest paid now.

## 3. Booked rooms: unpaid, paid, expired

**Booked, not paid, not checked in**
- The room shows the status **"Booked, unpaid"**, with the name of the
  person who booked it.
- It is **not available to book again** (not on the booking sites).
- It **is free for someone who walks in**: tapping it offers
  **"Transfer this room to another guest"**, which shows the booker's name
  and says the room can go because they have not paid. Staff check the
  walk-in in and take payment there.

**Booked and paid, not checked in**
- The room is not available. Nobody checks in there until it is free.

**Expired**
- A paid booking whose nights have passed without the guest checking in
  shows **"Expired"** (with the guest's name).

## 4. Releasing a room, and refunds

- A paid booking can be **released** for someone else: when the guest
  changed their mind, or when it has expired.
- **Who:** the front desk, or anyone with admin access.
- **How (proposed design):** tap the room, "Release this room". The window
  asks why (changed their mind, or expired), then about the money:
  - No refund
  - Refund all
  - Refund part (type the amount)
  Then the **PIN**. The room becomes free.
- The refund shows on that guest's bill as money paid back, so the record
  still shows what they paid, what was refunded and what the hotel kept.
  The release goes in the activity log.

## 5. Orders by phone, from any department

- A guest can order on the TV (built, OPEN 52 item 4), or look at the TV
  and **call** the kitchen, the bar or anyone.
- On a call, the department opens the list of guests in house, finds the
  guest by name, asks what they want, and **ticks it in the app**, then
  Done.
- It is recorded against that guest, on their bill. The front desk sees
  the whole bill and can collect it.
- Whatever the guest orders from any department, the bill shows it.

## 6. Who takes payment, and who sets prices

- **Prices are set only by admin** (anybody with the admin role).
- **The front desk takes payment for everything.**
- **Anyone with admin access also takes payment for everything.**
- **Departments** (kitchen, bar, others): admin may allow each one to take
  payment, **only for what that department sold**. It is the hotel's
  choice.
  - Our advice, shown beside the setting: let all payments pass through
    the front desk. It is cleaner. But hotels argue for it, so the choice
    stays.
- Every payment, whoever takes it, is **recorded on the guest's record**.
  The guest's full spending, what they paid and what is left always show
  together when their bill is opened at the front desk.
- If a department did not collect, the front desk collects it.

## 7. Check out, the Rhema way

- A guest can **check out at any time of day**, even an hour after check
  in. Payment is per night of 24 hours, so there is no waiting. (Built:
  check out needs the PIN, by the front desk or admin access.)
- **Who:** the front desk, or anyone with admin access, with the **PIN**.
- **Like Rhema's Discharge** (Rhema `web/app/patients/_parts/
  DischargeFlow.tsx`):
  1. Check out this guest? Yes or Cancel.
  2. **The bill**: what they took, what they paid, what is left.
  3. If they owe, they pay now.
  4. When everything is paid, **the full receipt**, with **Print** or
     **Email**.
  5. The PIN, then the guest is checked out.
- Today (built): check out waits until the bill is paid; only admin access
  lets a guest leave owing, with the PIN, and it is logged. New: the bill
  and the receipt inside the check out window.

## 8. Receipts

- **A department** prints a receipt for **only what it sold**, never the
  general receipt.
- **The front desk** can print a receipt for **one thing** (just the room,
  just one payment, just what was paid at check in or check out), or for
  **the whole stay**, from check in to check out.
- A receipt for one thing does not hide anything: the full record stays,
  and the whole stay receipt can be printed whenever the guest wants it.
- Receipts carry the hotel's name and logo, or a designed first letter
  when there is no logo, and "Powered by Amara Guest" (OPEN 55).
- **Email:** only if the guest gave an email. Guests have no email box
  today, so an optional email is added at check in. Emails will come from
  an address carrying the hotel's name at amaraguest.com, once the domain
  is bought and sending is set up. Most hotels will print.

His words: "If they want to take receipt for everything that the person
stayed in the hotel, right from when they were staying in the hotel until
they are checking out, they should be able to get the entire receipt out
because the full record is there."

## 9. Menus by department, and three ways to order (2026-12-16, later)

- **Each department has its own menu**: Kitchen for food, Bar for drinks,
  and any other the hotel runs. The hotel sets its departments and may
  rename one (Bar can be called Lounge; Bar is the default word). Each
  dish or drink belongs to one department.
- **An order goes to the department that sells it**: food to the kitchen,
  drinks to the bar. The hotel sets who works each department.
- **On the TV's front page** there is a tile per department (Kitchen,
  Bar, ...). OK opens that department's menu.
- **The department's number shows at the top of its menu** ("Kitchen:
  dial 2"), so the guest can look at the menu and call.
- **The menu looks like a menu**: every dish laid out, its name, price and
  a small picture. The hotel uploads a picture per dish (optional).
- **The remote**: the arrows move between dishes, OK goes in. Where the
  TV's remote has a pointer (a cursor), pointing and pressing works too.
  Choosing and sending from the remote is the aim; if a TV cannot, the
  menu still shows everything and the guest calls the number.
- **Search**: a search box at the top of the menu. Typing a few letters
  shows the dishes that match, as you type.
- **The hotel QR code is for Private Opinions and ordering**: scanning it
  offers both. Ordering on the phone is the same menus, sent to the same
  departments.
- **Three ways to order, all landing in the same place**: the TV, the QR
  code on the phone, or a phone call to the department (staff tick it in
  the app, section 5). The department gets the order, brings it, and it
  goes on the guest's bill.
- **Rules for all of it**: click through every button, break it on
  purpose and see it refused, check the layout and the look on every
  screen size, and refuse the same action twice in a short time.

## 10. A ready catalogue of dishes, with default pictures (2026-12-16, later)

- **Amara Guest comes loaded with dishes**: intercontinental, African and
  Nigerian (jollof rice, egusi, pepper soup, suya and so on), drinks too.
  Each has its name and a default picture.
- **Setting up the menu is picking, not typing**: the admin ticks the
  dishes the hotel serves, puts its price, and it is on the menu. "Other"
  is always there to add a dish of its own, with its own picture.
- **A hotel's own picture replaces ours** for that dish. No picture of
  their own: ours shows. A picture of jollof rice is much the same
  everywhere, and it keeps every menu colourful.
- **What a hotel must upload itself** is what has to be true: pictures of
  its own sections for the TV, and its logo. Everything else may use the
  defaults. Restaurants the same.
- **Every picture is turned into WebP** (a picture format that is small to
  download but stays sharp): small file, same quality, uploads included.
- **Making the defaults**: Canva first. If Canva cannot (credits gone),
  give Anthony prompts to make collages of dishes, as many as needed, even
  50; he makes them and sends them; we cut each dish out, size it, convert
  it and load it as a default with its name. The same for every other
  place that needs placeholder pictures.

## 11. Smart search, and search on the TV (2026-12-16, evening)

Anthony: "I also want the system to be smart ... we don't need AI for this
one, it's code."

- **No exact match: say so, then offer what is close.** "This exact name
  is not on the menu, but you might be looking for one of these." The
  system knows which foods are alike, so even when no word typed appears
  in any dish's name or line, it still offers similar dishes to check.
  His examples: someone types "ofada rice", or "native soup", and the hotel
  has neither by that name.
- **Built on the staff menu (2026-12-19)**: `shared/src/dish-kinds.ts`
  holds the word list (about 25 kinds, from rice dishes to hot drinks).
  A dish's kinds are read from its name, section and line, so no column
  is needed yet; a catalogue dish (section 10) can bring more words.
  Nothing matching shows "... is not on the menu, but you might be
  looking for one of these", up to 6, the closest first, from every menu;
  one on the other department's menu opens that menu with it at the top.
- **How, without AI**: every dish carries categories beyond its section
  and cuisine (African, continental and so on): rice dishes, soups and
  stews, swallows, grills, pepper soups, small chops, juices, cocktails,
  beers and so on. A built in word list ties the names people type to
  those categories (ofada, jollof, fried rice: rice dishes; native soup,
  egusi, banga, ogbono: soups). A search with no match finds the
  categories of what was typed and offers the dishes in them. The
  catalogue of section 10 brings each dish's categories with it.
- **A dish on the other department's menu**: the link goes straight to
  it. The other menu opens with the dish searched for among the first few
  you see, not opened, just there at the top. It opens at once, with no
  loading, because the app keeps every menu loaded in the background.
- **Guests narrow the list as they type**, the same as staff: on the
  phone menu (QR) and on the TV.
- **Search on the TV**: a search box at the top of the TV's menu. OK on it
  opens the TV's own keyboard (Android TV's floating keyboard). If that
  keyboard cannot be made to appear, Amara Guest's own keyboard shows on
  the screen: the arrows move between the letters, OK types one, and the
  list narrows as letters are added.
- **Which keyboard shows** (Anthony, 2026-12-16, later): our keyboard
  must never pop up over the TV's own. Two ways, in this order:
  1. **The app knows.** The Android TV app can tell when the TV's
     keyboard is on screen (Android reports the keyboard's space, its
     "insets"). Opened from the app: OK on search tries the TV's keyboard;
     if it does not appear, ours opens by itself.
  2. **Where it cannot know** (a plain browser, a sideloaded copy): a
     small keyboard icon sits beside the search box. OK on search shows a
     small note pointing at it: "No keyboard? Use this one", with an X to
     close it. It takes almost no room and goes once used or closed.
  - **The search box is small, in a corner** of the menu's top bar, beside
    the department's name and number, never across the whole top. Clean
    and premium, never crowded.
- **Built on the TV (2026-12-19)**, the "where it cannot know" way: the
  search box and the keyboard icon sit at the right of the menu's top bar.
  Up from the first dish reaches the box. OK gives it to the TV's own
  keyboard and shows the note; Right then OK opens ours, beside the menu
  so the dishes it finds stay in sight. Back closes our keyboard, then the
  menu. The list narrows as letters come, and nothing matching offers
  close dishes, as on the staff menu. What was chosen stays while the
  list changes. Still to build: the Android app telling the page when the
  TV's keyboard is on screen (way 1), and the phone menu (QR).

## 12. A photo on Add a dish, and the restaurant's screens (2026-12-16, evening)

- **Add a dish gets "Attach a photo of the dish"**, a small picture.
  Optional: with no photo, our own default picture for that dish shows
  (section 10). A dish we have no default for needs the hotel's own photo.
  Our defaults are clean and sharp, but most businesses will want their
  own, so the choice is always there: attach your photo, or leave ours.
- **A restaurant's screens show its dishes**, where a hotel's TV shows the
  parts of the hotel. One dish after another, its most popular dishes
  first; sometimes several at once in a grid; then the QR code to scan,
  to order or to give a Private Opinion. The QR codes on the tables stay
  as they are.

## 13. Built 2026-12-22: the discount and the receipt

- **Discount.** On a guest's bill: a percent or an amount, one per stay, front
  desk or admin access, with the PIN, logged. It comes off the nights and
  charges and never below nothing. The database (`private.bill_owed`) and
  `shared/src/bill.ts` do the same sum. No coupon name since 2026-12-23
  (REVIEW-2026-12-23.md 10.3: coupons are out unless a hotel asks).
- **Receipt.** `in-house/Receipt.tsx`, `shared/src/receipt.ts`: the room and
  each thing by its full name with the amount, the discount, the total, the
  payments and what is left. A drop down picks the whole stay, the room, one
  department's sales or one payment. Print sends the sheet alone.
- **Still to do:** emailing the receipt (waits for the Resend key and
  amaraguest.com).

## 14. Built 2026-12-22: orders by phone, department payments, check out

- **Orders by phone (section 5).** The kitchen and the bar have their own In
  house: every guest staying, found by name, room or whole phone number, and
  an order window with their own dishes. The front desk can order from either
  menu in a guest's window. The order goes to Requests like one from the TV,
  and onto the bill when it is served.
- **What a department sees.** The guest's name and room, its own sales, its
  own payments and what is left of them. The database never gives it the
  phone number, the room's price or another department's sales.
- **Payments (section 6).** Menu, Departments: "Takes payment for what it
  sells", off at first, admin only, with the advice beside it. A department
  can never take more than it is owed. The front desk can also take a
  department's part alone.
- **Check out (section 7).** One window: the whole bill, Print, Take payment
  while anything is owed, then Check out and the PIN.
- **Receipts (section 8).** A department prints its own, under its own name.
  The front desk can also print one thing.
- **The red banner** (REVIEW B1) is on every screen but Requests. Removed, it
  comes back when a newer request arrives.
