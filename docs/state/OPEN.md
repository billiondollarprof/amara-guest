# OPEN.md

What Anthony has asked for and decided. Finished items leave this file the
same day, as one dated line in `docs/state/SESSIONS.md`.

## Anthony's requests

1. **2026-12-13. Rebuild Amara as Amara Guest, a luxury TV display platform
   for hotels.** His words: "we are going to restructure Amara to a TV
   display platform. Yes, which has a concierge, every possible concierge
   you can think of, and it can easily be integrated with a booking
   platform." "We are rebranding it as a luxury platform, and later we are
   going to host it on Amara Guest." Status: plan written
   (`docs/product/PLAN.md`). He answered its questions and gave full
   autonomy on 2026-12-13, so building starts.
2. **2026-12-13. Use Rhema's shape.** "Study the structure, we are using
   TypeScript, Next.js, instant clicking, simplicity over everything." Most
   of the backend on Cloudflare, Supabase for the database.
3. **2026-12-13. No file over 500 lines.** Each part in its own folder.
4. **2026-12-13. Feels like an app.** Once the landing page loads, the app
   loads too, so sign in and every screen are instant. A PWA first, easy to
   turn into a desktop or mobile app later.
5. **2026-12-13. The TV display** on its own address
   (tv.amaraguest.com). Greets the guest by name on check in, about 3
   minutes, then shows the hotel's own pictures. Comes back when the TV is
   idle. After 24 hours in the stay, a Private Opinions card with a QR code,
   about 3 minutes.
6. **2026-12-13. Returning guests.** First visit: welcome, with a ribbon
   falling and a soft sound, maybe a voice. Second visit: "Welcome back, it
   is nice to see you again." Third visit and after: thanks for their
   loyalty, and the guest joins the Gold List.
7. **2026-12-13. Private Opinions.** "We need private opinions for hotel."
   The guest scans the QR code on the TV with their phone. A chat-like
   screen, not a form: pick an emoji, then write a note. Reply changes with
   the emoji: thanks, or a short apology. Not for emergencies.
8. **2026-12-13. Morning after checkout message.** 7:00 the next morning
   (rules of 2026-12-28: REVIEW-2026-12-23.md section 17). WhatsApp first, SMS if WhatsApp fails. Thanks them. If they did
   not drop an opinion, reminds them gently.
9. **2026-12-13. Paid add-on: follow up on unhappy guests** 24 hours later,
   asking if they would like the hotel to reach out. Those who say yes show
   on the dashboard as people the hotel may want to call.
10. **2026-12-13. Own check-in system**, plus an API and webhook for hotels
    that already use another one. Booking tracking and a full booking
    system come later.
11. **2026-12-13. Rooms.** Each room registered, each with its own TV.
12. **2026-12-13. Restaurants** pay by the number of TVs.
13. **2026-12-13. Hotel pictures.** Staff upload and delete them. The
    system cleans them up so they stay high quality on a TV.
14. **2026-12-13. Android TV app**, in the Play Store. Runs as the
    screensaver and opens when the TV wakes, so we do not depend on Projectivy
    or TV Bro. Samsung and LG later. Research first: "Do not just take my
    word for it." Findings: `docs/product/TV-APP.md`.
15. **2027-01-02. amaraguest.com is the marketing page** (his words and every
    rule for it: `docs/product/LANDING.md`). On testing, live on his word.
16. **2026-12-13. Record in the repository and in a Drive folder "Amara
    Guest"**, so any agent can pick it up.
17. **2026-12-13. Privacy policy and every legal page** there from the start.
18. **2026-12-13. A Services tab** where a hotel can ask us to build their
    website (for booking and more) and join it to Amara Guest, or to connect
    their own booking website. "Make available the environment to be able
    to integrate anything for anybody that requests."
19. **2026-12-13. Sign in with email or WhatsApp**, a code each time. No
    Google sign in. Phone or WhatsApp codes must not need a paid Supabase
    plan.
20. **2026-12-13. Full autonomy, test and attack your own work, research
    until found, skills always improving.** Written into `CLAUDE.md`
    sections 3 to 5, and skill `research`.
21. **2026-12-13. Spoken welcome.** Anthony records one female voice with
    his ElevenLabs credit.
22. **2026-12-13. Build it once, properly.** "I will not be telling myself,
    had I known." The app first; the landing page is quick after.

23. **2026-12-14. No bare design.** "I don't want all these bare designs
    that you're using." Lay the home screen out like Rhema's dashboard, so
    anybody knows where to go. Take looks and places for pictures from
    Amara, because this is premium. Draw on other big names too. "Make sure
    the platform does not look bare like a 1999 platform." Then: "studying those screens doesn't mean you should build exactly
    what Rhema is... build something that looks better and nicer, yet as
    the interface as simple as Rhema or even simpler." "Every button lines
    up very well." Bring over the align skill (Nwobosi, Rhema) and build
    skills for beauty (study the platforms that do it best) and for UX
    (buttons where people see them, names people understand). Status:
    built 2026-12-14 (Home dashboard, a menu on every screen, photo headers,
    restyled insides, skills align, beauty, ux and self-check, the align and
    drift walk). Waiting for Anthony to look at testing and say what to
    change.

24. **2026-12-14. The TV is the hallmark, not the opinions.** "What we are
    going to be focusing on selling is the screen display ... they will
    already just see it as premium product. But we are going to make it
    affordable." Pictures: rooms and classy restaurants with a TV showing
    the display, high quality. Make them with Canva (connected to this
    environment), or use good free pictures found online. Status: said
    back, waiting for his yes.

25. **2026-12-14. Restaurants as their own kind of venue (if included).**
    Choosing "restaurant" at sign up gives a different app: no rooms. The
    restaurant uploads its dishes and cuisines with prices and changes them;
    the TV shows them in turn. One or many screens, each registered. When
    idle, the TV thanks the room, once an hour, with no names: "We
    appreciate your personal opinions. It helps us improve how we serve
    you. If you have anything to let us know, any concerns, please scan the
    QR code on the screen." A printed QR code is fine too. Decided
    2026-12-14: yes, build restaurants now. The thank-you is a setting in
    the restaurant's admin, every 1 hour by default. Status: database,
    Worker, staff screens and the restaurant TV built (R.1 to R.4, on
    testing). The TV's QR code opens /o/, which says Private Opinions opens
    soon, until BUILD 4.1. The hotel TV follows his design too. Built: the
    TV's Private Opinions card (3.4), the /o/ page (4.1), the staff screen
    (4.1b). Next: each venue's own pictures (3.2, R2 checked with him).
    His note 2026-12-21 (F1): show the guest's phone on the card.

26. **2026-12-14. Home shows analytics, not the Gold List.** "The home
    screen shouldn't have too much ... gold list already has a button of
    its own. So there's no need putting it on the home screen." He wants
    "actual real analytics", on Home or in a section of its own. Status:
    said back, waiting for his yes.

27. **2026-12-14. AI, switchable between vendors.** Start with Gemini's free
    tier for a few clients, move to DeepSeek (cheaper) as we grow. Built
    vendor agnostic, in the shape of StellaXafe's brain
    (`Nwobosi/supabase/functions/_shared/brain.ts`: a level, a vendor per
    venue, an adapter). Used where it helps, not everywhere: the Private
    Opinions conversation starts in plain code, then hands to the assistant
    so it feels human, with rules so it never says anything outside them.
    Decided 2026-12-14: Gemini while testing; DeepSeek (paid) at launch.
    He asks whether billing can be on now and still use the free daily
    allowance (answered in chat: billing moves the project to the paid
    tier, no upfront charge, pay per use with a monthly cap; whether any
    free allowance remains is not clear from Google's pages). Analytics is
    complete analytics in our own code; AI only on top. 2026-12-30: DeepSeek; on
    the flyer, so built before the first customer. Plan and costs: `docs/product/AI.md`.

28. **2026-12-14. Meal times: the admin's are locked; otherwise the app
    remembers.** Decided 2026-12-14: anybody with admin access (owner,
    manager, and a new supervisor role) sets breakfast, lunch and dinner
    times in Details; once set, they are the standard for everybody and
    front desk cannot change them. Where the admin has not set one, the
    front desk types it at check in, and the app remembers the last time
    typed on that device (not a standard), so they need not type it every
    time; it stays editable. Checkout and check in times are not learned.
    Front desk may also change the times in Details when the admin has not
    set them. Status 2026-12-14: built and on testing (migration
    20261214110000_admin_access). Supervisor role added with admin access;
    lunch and dinner beside breakfast; the check in window asks for open
    meals and the device remembers them; the TV shows the admin's time, else
    the room's. Not yet used by hand on the testing site.
29. **2026-12-14. A removed list for everything removed.** "Any data
    removed should go to remove list, of which they can go and recover
    it." Status 2026-12-14: built and on testing (migration
    20261214170000_remove_payments; the Removed screen, opened from
    Details). Removed rooms, screens, room types, dishes and payments are
    listed with when, and Put back returns each; a room whose number is in
    use again is refused in plain words. Admin access only; front desk sees
    who can. An admin can now remove a payment from a guest's window (it
    asks first). Not yet: the room phone numbers in Details (removed lines
    are dropped, not kept), and guests on the Gold List. Not yet used by
    hand on the testing site.
30. **2026-12-14. Premium layouts and speed.** Buttons sit well on desktop,
    phone and tablet; take time to look. Load what staff need up front, as
    Rhema keeps the last 7 days' files open: for a hotel, everyone checked
    in now. Status 2026-12-14: loading built and on testing. As soon as
    staff are in a venue, the app loads the rooms, everyone in house with
    their payments, the Gold List, room types and TVs (a restaurant: the
    screens, TVs and menu). Every screen opens with them at once and a
    fresh copy follows. Kept in memory only, never on the device, and
    cleared on sign out. Premium layouts (the first half) are open, with
    the menu icon (request 35). Not yet used by hand on the testing site.
31. **2026-12-14. Guests in house, with their stay and payments.** Search
    the guests checked in now; Home shows a few with "See all"; tap one to
    see phone, check in time, expected checkout; change the checkout;
    record payments and extra payments and see how much was collected, as
    in Rhema. Later: the hotel's POS (transfers appear by themselves) and
    the booking site (a paid booking shows on the room). Status: waiting
    for his yes on the plan; POS and booking later. Decided 2026-12-14:
    yes. Every room has a price, one price per room type (Standard,
    Executive, Suite as examples); set by admin access only (owner,
    manager, supervisor), never front desk. Later, the price can be copied
    from a booking or from a check in sent by the hotel's system (API).
    Status 2026-12-14: room types and prices built and on testing
    (migration 20261214130000_room_types; Rooms screen: Room types and
    prices, and each room's type in its window). Guests in house built
    and on testing the same day (migration 20261214150000_payments; the
    In house screen): search, the stay, change the checkout, take
    payments for the room or an extra, paid, still to pay and collected.
    Not yet used by hand on the testing site. Later: the hotel's POS and
    the booking site. Removing a payment is built (request 29).
32. **2026-12-14. Some movement, not too much.** "I would even love us to
    have some places where you have animation ... maybe at the top where
    you have those images ... over design is not good too." A slow moving
    picture in the photo headers, and on the landing page later. Status
    2026-12-14: the photo headers built and on testing: the picture
    drifts a little closer and to the side over 40 seconds, then back;
    still on devices set to reduce motion. The landing page later.
35. **2026-12-14. A menu icon, and the main things as buttons.** "Use
    hamburger menu and put some things behind the menu icon to keep the
    screen simple. And keep the major things as visible buttons across
    screens just as in Rhema." Status: recorded 2026-12-14, to build after
    the work in hand. Proposed: bottom buttons Home, Check-Ins, In house,
    Rooms (restaurant: Home, Menu, Screens); the menu icon holds Gold
    List, Details, Removed, lock and sign out. Decided 2026-12-14: as in Rhema. The most important buttons at the
    bottom (Home, Check-Ins, In house, Rooms, Gold List; a restaurant:
    Home, Menu, Screens), plus Inventory Tracker for admin access only.
    Behind the menu icon: what is used less, including Details, Removed,
    Services, Automations, lock screen and sign out. Admin only things are
    hidden from everyone else.
    Status 2026-12-14: built and on testing. The Inventory Tracker joins
    the bottom for admin access when it is built.
36. **2026-12-14. Inventory Tracker (stage 1 only, for now).** **2026-12-30: "We are still going to build it even before we deploy it for the customer." So Inventory and the automatic thank you messages are part of what the first customer gets, never "coming soon". A booking website is on request.** Toward a
    full hotel operations system, gradually. Decided 2026-12-14 (his
    reply): record it, finish the work in hand first, then build stage 1
    only and perfect it before anything more.
    - A main button, "Inventory Tracker", for the owner and admin access.
      It shows what is in the store, the kitchen and the bar, from any
      phone.
    - The storekeeper (or admin) records what is given out; the person
      collecting records what they collected. Both are kept.
    - Through the day the bar records what was sold and the kitchen what
      was cooked.
    - Before supplying the next day, the storekeeper sees what was sold
      and what should be left, and supplies only the difference (500
      out, 450 sold, 50 left; to get back to 500, give 450).
    - The owner sees everything, and the gap when a count is short.
    - Not doing: ordering from the TV (guests call on the room phone; the
      TV is the display and the luxury); trying to catch staff or guests
      who bring their own drinks (a security matter; logging makes theft
      harder, which is the aim). Scanning a QR code is enough later.
    - Later stages (not now): recipes, reorder levels, scanners, POS.
    Status, 2026-12-29: he asked for the TVs page first (built), then a
    thorough search with samples, then the plan. Search, samples and the plan:
    `docs/product/INVENTORY.md`. **His yes: 2026-12-30.** First screen (the bar) on the feature branch, shown to him.
    2026-12-30, `PAIRING-SALES-SETUP.md`: front desk pairs, Scan the TV, more TVs
    in a room (built, on testing). TVs in a hotel's areas, sharper pictures
    and the guest's room number (sections 5 to 7, built, on testing). The TV app (70) is built,
    then the setup code, then walk-in sales.
37. **2026-12-14. Access that suits any hotel or restaurant.** "Just the
    way access is in Rhema." Staff are invited by job: front desk,
    kitchen, storekeeper, bar, housekeeping, supervisor, manager, general
    manager, owner. A manager is an admin; a supervisor can be given admin
    access (supervisors often act as assistant managers; some hotels have
    a manager per section). Easy for them to understand. Who can remove
    follows who can add: front desk cannot add rooms, types or dishes, so
    cannot remove them; Removed is for admin access. **Yes, 2026-12-15**,
    with these rules in his words: each person is invited by job, with
    their own email address as who they are; they get an email saying they
    are invited; sign in stays the 6 digit email code, then the PIN, as
    in Rhema ("the 6-digit PIN is usually safer. Let's just keep that").
    "Supervisor is supposed to be able to see many things that are
    happening, but doesn't really have edit access... most of the time is
    a read-only access." Each job adds things on its own side. Only admin
    access removes, and the records stay, so the owner still sees
    everything. The owner has admin access; a manager has admin access.
    Status: A.1 live 2026-12-15. A.3 (Team) built 2026-12-15 on testing.
    A.2 invites work (they join on sign in with that email); only the
    "you are invited" email waits for the RESEND key and the domain.
38. **2026-12-14. Booking, before the Inventory Tracker.** "Booking is more
    important." The system knows which rooms are booked, which are taken
    by a guest checked in, and when each guest leaves; a booked room is
    not offered for those days; a checked in room is not available. Bookings
    come from staff, from a booking website we build for the hotel, or
    from the hotel's own booking system by webhook or API. Test it with a
    small test platform on another address that sends bookings and check
    ins to ours, the way a real booking system or website would, so
    either a webhook or an API works. The details that matter most are the
    ones the TV needs for the guest's shout out. The Inventory Tracker can
    start as screens and be wired quickly. **Yes, 2026-12-15**, with: a
    booking holds the guest's name and phone, the room (a room number is
    enough: the system already knows room 301 is, say, an executive
    suite, so the type is filled in from the number; where a type is
    typed, show an example), when they arrive and when they leave. When
    they leave is when their paid time runs out, unless they extend. On
    arrival the front desk taps Check in on the booking, because
    everything is already filled in. A booked or occupied room is not
    offered. Bookings sit inside Check-Ins, kept uncluttered. Each hotel
    gets its own webhook address, so whatever booking system it uses can
    connect. Status: B.1 (the database), B.2 (Bookings inside Check-Ins)
    and B.3 (each hotel's webhook: Details, Booking system) built and on
    testing; B.4 (the test booking system, its own Worker at
    amara-guest-test-pms.billiondollarprof.workers.dev, testing only) built
    and checked; waits for one real run with a key from Details.
39. **2026-12-14. Services, behind the menu icon.** The hotel or
    restaurant can ask StellaXafe to build their booking website, their
    own hotel website, or a restaurant website for ordering food; we
    charge for it. Status 2026-12-14: built and on testing (migration
    20261214190000_service_requests). The owner, a manager or a supervisor
    taps Ask about this, adds a note, and the request is saved for
    StellaXafe to answer. **Decided 2026-12-15**: each service shows an
    email to write to, services@amaraguest.com, with the message already
    written for them ("keep it professional"). Needs amaraguest.com bought
    and its email set up before mail arrives. Email built 2026-12-15
    (BUILD S.1): "Or email services@amaraguest.com" under each Ask, for
    those who can ask; it opens their mail with the subject and message
    written.
41. **2026-12-15. A premium name for the TV's "shout out".** "Is the
    word shout out right to use? I want something that sounds premium and
    luxury as a name. You can go on and do the research." Status
    2026-12-15: researched. There is no industry word for it; vendors say
    "personalised welcome screen", luxury hotels talk of the "arrival".
    Sent him: Signature Welcome (recommended), The Arrival, Grand Welcome.
    **Decided 2026-12-15: Signature Welcome** ("The arrival ... sounds like
    a movie name. Signature welcome is okay. Let's go with that"). Rename
    the feature in screens and docs; the TV's own words stay "Welcome,
    Mr Anthony". Done 2026-12-15: the docs and the code header use it; no
    staff screen named the feature, so none changed.
42. **2026-12-15. R2 for hotel pictures, first.** "You can go with the R2
    first. Let's see if it works." He thinks R2 was set up before, maybe
    with a card, maybe on another account: check. On mail: "I know that
    the mail will not go. Just build it."
    Found 2026-12-15: R2 is already on in his account (another project's
    bucket is there), so no card step. The connector here may read R2 but
    not make buckets, so the testing deploy makes them. Status: built
    (BUILD 3.2) and on testing. The testing deploy of 2026-12-15 made the
    bucket amara-guest-pictures-testing and passed. The testing database
    has no venue yet, so the first real upload waits for his first venue
    there. The live bucket is made by the first live deploy.
40. **2026-12-14. Automations, behind the menu icon.** Check out thank you
    messages and other messages, a pay as you go add on. A restaurant that
    wants to thank its customers chooses how to collect their numbers.
    Shown as coming soon for now; Rhema's automations come across later,
    shaped for hospitality. Status 2026-12-14: the coming soon
    screen is built and on testing.

43. **2026-12-15. "Show me what you are building."** The walk end to end
    is in SESSIONS.md. His account myamarabusiness@gmail.com owns "Amara
    Test Hotel" on testing. The front page now has Sign in (he found none).
44. **2026-12-15. Private Opinions: the AI reply, no review asking, a
    chat that feels alive, voice later.** His words: "it's only when
    someone drops an opinion ... the AI is able to read whatever it is they
    dropped and respond to them accordingly ... they can be asked if they
    would love to be reached out to by the management ... especially for
    those ones who say that they are sad." "No more asking for Google
    review ... If we want to even ask for Google review, it will be at
    checkout": the next morning checkout thank you message thanks the guest
    and then invites a review on Google or wherever the business collects
    them. "This opinion side is just for opinions from the guests." The
    chat: "slick, modern"; a sound like "pom" when a message sends and when
    the reply comes; before each reply a short delay with a typing sign
    (about 500 milliseconds), even for today's written replies. Voice: "the
    person can use their voice ... and the app transcribes it", but "we may
    not include it in the beginning until we have the budget for it";
    another session is researching voice for the pharmacy app and Slack
    Safe too. Status: typing sign and sounds built 2026-12-15 (SESSIONS.md); the AI reply and
    the "would you like the manager to contact you" step wait for his yes
    on the plan; voice recorded for later.
45. **2026-12-15. The invite mirrors Rhema; build what Rhema has, better.**
    Built, on testing; waits for his use (the email waits for RESEND).
46. **2026-12-15. Who registers picks manager or admin** (no owner job
    since 2026-12-21, item 68); venue, country, city, location. On testing.
48. **2026-12-15. Positions: admin, several managers, area supervisors.**
    "The admin can be a job on its own now." "They used to have Manager
    one, Manager two, Manager three in a hotel ... a supervisor is
    assigned maybe supervisor for Kitchen, Bar, different areas." Status:
    admin as its own job is built (with 46). Manager titles and supervisor
    areas: **his yes, 2026-12-15** ("On the manager design, yes"). The
    design: each manager gets a title from a list (General Manager,
    Assistant Manager, Front Office Manager, Night Manager, Other typed);
    Team shows "Name, Night Manager". A supervisor gets one or more areas
    ticked (Front desk, Restaurant, Kitchen, Bar, Housekeeping, Store,
    Whole hotel); Whole hotel sees everything, as today; admin access as
    today. Kitchen, Bar and Store areas see what kitchen and bar staff see
    until those sides are built. On the invite form: job first, then the
    title for a manager, areas for a supervisor, then the ticks; the same
    on Team to change later. Status 2026-12-15: built and on testing,
    with 46 (same migration and checks). Waits for his use.
47. **2026-12-15. Sign in: moving pictures, full screen.** "Multiple image
    animation just like in Rema ... zooming in and another image coming
    out"; "the image is not on full screen" (white at top and bottom on his
    iPhone). Status: on testing; waits for his iPhone check.

49. **2026-12-15. Pick lists, the Rhema formula.** "When you have a list
    to pick from and the list is more than 3, it becomes drop down (down
    pointing triangle) so you select the option and in cases where more
    than one option is allowed you select" more than one. "If the option
    you want is not listed, you pick Other and the system asks you for the
    name and when you enter it, the system remembers it for next time so
    it becomes part of the options for that person and stays in that
    person's device, but if someone with admin access added it onto a list
    then it becomes part of the options everybody sees." Studied: Rhema
    web/components/options/OptionSelect.tsx, SearchSelect.tsx and
    web/lib/options/options.ts. Status: said back, waiting for his yes.

50. **2026-12-15. The AmaraGuest brand: name, logo, opening screen, glass.**
    AmaraGuest one word; the double gold ring part of the mark (version C
    of three); the name only on the landing page; deep emerald bar; the
    breathing opening screen. Built and on testing (SESSIONS.md). Waits for
    his look; Amara Med (gold dot as a gold plus) waits for his word.
52. **2026-12-16. Run the hotel the way Rhema runs the hospital.** Confirm
    windows, the PIN, the guest's bill, requests to jobs, the TV menu,
    Other on pick lists, opinions access, the bottom bar, files and space.
    `docs/product/HOTEL-OPS.md`. Status: item 1 (confirm windows, PIN)
    live; items 2 to 4 built (bill, requests, TV menu); next 6. QR: opinions only.
53. **2026-12-16. Native apps for the TV and the staff phone.**
    `docs/product/NATIVE-APPS.md`. Company account; waits for his D-U-N-S
    number, then the Play account.
54. **2026-12-16. Forgot PIN, weak network, security.** `SECURITY.md`.
55. **2026-12-16. Receipts after every payment**, hotel name and logo; no
    logo: a designed first letter, everywhere a logo goes, TV included.
    Inside the app (Home, PIN lock, TV, opinions): the venue's mark and
    "Powered by Amara Guest"; Amara's logo only on landing and sign in.
56. **2026-12-16. PIN screen as Rhema's; logo on its green disc.** Built.
57. **2026-12-16. Demo data on testing, as Rhema's.** `testing-seed.mjs`
    runs it in every testing deploy, once per venue. Live stays empty.
58. **2026-12-16. Access by section, as Rhema.** "Study RHEMA ... like 3
    times ... copy the shape." Each job sees its own places: front desk
    Check-Ins; In house for everyone (that is how guests are found);
    owner and admin access see Private Opinions (on the owner's bottom
    bar), the Gold List and bills, unless that tick is taken off for
    them. Requests show on each job's own page. Details is settings; the
    food menu is the kitchen's job, and the system joins it all up.
59. **2026-12-16. A back button on every page, as Rhema** (built).
61. **2026-12-16. Skills and notes in Drive, a runbook, checks 3 times.**
    Every skill also written up in his Drive (never finished, always
    improving); clean code, headers, a runbook of sections and what
    connects to what; a skill that checks work 3 times against the ask.
63. **2026-12-16. Booking handshake** (built 2026-12-16, on testing): what a booking
    carries, each hotel's payment rule, Booked unpaid (transfer to a
    walk-in), paid, Expired, release with refund and the PIN. In full:
    `docs/product/BOOKINGS-AND-BILLS.md` sections 1 to 4.
65. **2026-12-16. Orders by phone, payments by department, check out and
    receipts**: `docs/product/BOOKINGS-AND-BILLS.md` sections 5 to 12.
    On testing: Kitchen and Bar menus, Find a dish with close dishes, TV
    search with our own keyboard. Left: dish photo (12), restaurant
    screens, hotel QR, phone orders, then 6 to 8. Reshaped by item 67.
66. **2026-12-18. Home screen reshaped**: `docs/product/HOME-SCREEN.md`.
    On testing, not live. Changed by item 67 (C).
67. **2026-12-21. Anthony's review of the app, and how we work now.** He
    reads and directs as we go: no scheduled tasks, nothing built ahead of
    his yes. His notes and answers:
    `docs/product/REVIEW-2026-12-21.md`; newest notes and build order: `REVIEW-2026-12-23.md` (steps 1 to 3 of 6 built).
68. **2026-12-21. No owner job: only admin** (REVIEW J). On testing
    (migration 20261221100000, test 040); last admin guard, 3 managers.
69. **2026-12-21. Role scoped places** (REVIEW J6): on testing.
70. **2026-12-30. The Android TV app next, launcher and screensaver in one.** "The success of this project depends on it a lot." Built (`tv-app/`), download at amaraguest-testing.stellaxafe.com/tv.apk. He wants it with no Projectivy, and no Play Store account until a client pays: Exit app has Set as home, the switch Projectivy uses. Home screen, screensaver, restart and undo work on a pretend TV; our page inside it needs a real TV, which is next. `TV-APP.md` section 3. **Same day: a premium card for every code on the TV, and skill `premium`** (his words are in it).
71. **2027-01-01. A late greeting on the TV** for a guest who first turns it on 24 hours or more after check in: `PLAN.md` section 3A. Recorded, not built.
72. **2027-01-01. amaraguest.com is bought, and live (2027-01-02).** Left: mail to hello@ and the others does not arrive, the marketing page, the policies: `PLAN.md` section 3.

## Waiting on Anthony

- **Address, until item 72**: live amaraguest.stellaxafe.com, testing amaraguest-testing.stellaxafe.com.

1. **The address of the TV display on Vercel** he designed (asked again
   2026-12-14: "The one I designed there is actually fine. Making an
   improvement to it will be best ... it included a little information,
   although we can make that information smaller and put it at the
   bottom"). Not in the repositories this session can reach, nor in
   Drive. The TV's look waits for it. Also from him: each venue's TV uses
   that venue's own pictures, or a unique, clean, premium default, never
   another venue's name or picture.
2. amaraguest.com is bought (2027-01-01, Cloudflare). His words and the plan: item 72.
3. Requests (BUILD 4.2, 2026-12-16) and Private Opinions sit behind the
   menu icon; a new request also chimes and shows a banner on any screen.
   Asked: menu, or the bottom bar? And should a guest's name show on
   Private Opinions, or only the room?

## Set up

Accounts, keys, the testing address and the accepted warnings:
`docs/state/SETUP.md`.

## To handle in Phase 3 (found while building 2.4)

- Every TV in a hotel shares the hotel's one internet address. The general
  limit is 120 calls a minute per address. Since the live line (BUILD 3.3,
  built 2026-12-15) a paired TV with its line up asks twice every 5
  minutes, so about 300 TVs per hotel; with the line down, twice a minute,
  about 60. Raise the limit for /api/tv before a hotel that size joins.
- A TV that asks for a code and is never paired leaves a small row. The
  deploy's smoke test adds one a day. Tidy unpaired rows older than a day
  once the nightly job exists (Phase 5).

## Decided

- **2027-01-01. With no internet, the device checks the PIN, the pharmacy's
  way** (`SECURITY.md` section 2). Replaces database only (2026-12-16).

- 2026-12-13. New repository `billiondollarprof/amara-guest`, private.
- 2026-12-13. New Supabase project, not the old Amara one.
- 2026-12-13. Multi-tenant (one app for every hotel). Amara Private: a copy for
  each client, kept up to date, no database until one buys (`PLAN.md` 16).
- 2026-12-13. The TV shows only a greeting and a QR code for opinions. The
  guest writes on their own phone.
- 2026-12-13. Gold List starts at the third visit.
- 2026-12-13. Not a booking system for now. Booking tracking is later.
- 2026-12-13. The app first, the landing page after.
- 2026-12-13. Old amara.ng stays untouched while this is built.
- 2026-12-13. Domain amaraguest.com, TVs on tv.amaraguest.com. Every room
  in every hotel has its own TV address.
- 2026-12-13. Cloudflare free plan while building and testing. Workers paid
  ($5 a month, one plan for every project in the account) before launch.
- 2026-12-13. The same Cloudflare account as his other projects.
- 2026-12-13. Supabase: a new account, two projects (testing and live).
- 2026-12-13. WhatsApp: reuse the WhatsApp setup from Amara.
- 2026-12-13. Google Play: his existing developer account.
- 2026-12-13. B2B: email code sign in, WhatsApp code later. No Google
  sign in.
- 2026-12-13. Go live once a day at 06:00 West African time. GitHub checks
  only then; during the day, checks on the agent's machine.
- 2026-12-13. Only deleting needs his yes. Everything else is done, tested
  and attacked without asking.
