# TV-APP.md: the Amara Guest TV app

Researched 2026-12-13. Android TV and Google TV change often, so check
again before building, and write the date.

## 1. What Anthony wants

The TV shows Amara Guest when it is switched on, and again when it sits
idle, without Projectivy, TV Bro or any other app. In the Play Store for
Android TV first. Samsung and LG later.

"Project TV" in his brief is Projectivy Launcher. A launcher is the home
screen app that opens when the TV starts.

## 2. What we found

1. **Opening by itself at start up is blocked on Android 10 and newer.**
   An ordinary app cannot open its own screen at start up. Only the
   launcher, a device owner app (an app given control of the whole device,
   section 4), or a privileged app can. One open source TV app hid its
   "start on boot" option for this reason.
   Source: github.com/openhamclock/hamclock pull request 513.
2. **So our app is also a launcher.** An Android app can declare itself a
   home screen. When the TV starts, or the guest presses Home, ours opens.
   From it, one press goes to the TV channels, HDMI or Netflix.
3. **Google TV hides third-party screensavers.** From Android TV 12, on
   Chromecast with Google TV, the Google TV Streamer and Google TV sets
   (Sony, TCL, Philips), the settings show no way to pick another
   screensaver. It still works when set once from a computer with adb
   (Android's tool for setting up a device over a cable or the network):
   `settings put secure screensaver_components <our app>`. The shortest
   idle time before it starts is 6 minutes on Google TV 12 and newer.
   Sources: github.com/theothernt/AerialViews (README),
   getframetv.com/articles/google-tv-screensaver,
   prateek11rai.github.io/sanji (2026-05-17).
4. **Projectivy proves the launcher route works**, by switching the default
   launcher through accessibility settings or adb. Some newer boxes still
   flash the Google home screen after a restart, and some limit apps at
   start up, so each TV model must be tested.
   Sources: androidpolice.com/remove-google-tv-ads,
   cleanyourtv.org/blog/projectivy-launcher-default.
5. **Play Store rules for TV apps.** A banner 320 by 180, an icon in the TV
   home, everything usable with the remote's arrows, Back returns home,
   uploaded as an App Bundle, 64-bit, and 16 KB pages from 1 August 2026.
   Source: developer.android.com/docs/quality-guidelines/tv-app-quality.
6. **Samsung (Tizen) and LG (webOS) have their own stores.** Samsung
   reviews every app through its Seller Office. Both need their own app
   build. Hotel TVs from both brands also have a hotel mode that can open a
   web address at start up, which may be the quicker way in later.
   Source: developer.samsung.com/tv-seller-office.

## 3. The plan

**Built 2026-12-30: `tv-app/`.** One small Android app (Kotlin), home screen
and screensaver in one, showing our own page `/tv`, so every change to the
display ships from the website with nothing to install again. What each file
does and how to build it: `tv-app/README.md`. Setting a TV up: skill `tv-setup`.

| Part | What it does |
|---|---|
| Home screen | Opens when the TV starts or wakes. Shows the welcome or the pictures. One press goes to channels. |
| Screensaver | The same display, when the TV sits idle. |
| Normal app | An icon in the TV home, for a TV where we cannot be the launcher. |
| Screen on | When the screen turns on, it asks for the room's state at once. |
| Sound | Inside our app the welcome sound plays without a press. A plain browser blocks it. |

**Exit app** opens a page with the TV's channels, its HDMI inputs, every app
on it and its settings. Back returns to the display.

**The home screen is the hard part.** Pretend Android TVs 11 and 16 both
answered Success to "make this the home screen" and kept their own. So the setup has a second
step, `home`, that puts the TV's own home screen to sleep, written down first
so `undo` can wake it. Which real TVs need it is not known yet: section 5.

**Without a laptop, like Projectivy (built 2026-12-30, `HomeButton.kt`).** One
switch in the TV's Accessibility settings makes the Home button open Amara Guest,
and puts it in front whenever the TV's own home screen comes up. Exit app has a
button, For hotel staff, and Set as home is in it until it is done. It hears of the TV's home screen
only and cannot read the screen. Android 13 and newer may refuse the switch to an
app that did not come from a store; then the laptop, once. An update from Google
can also switch it off, as some Projectivy users reported in March 2026
(https://cleanyourtv.org/blog/projectivy-launcher-default and
https://www.cloudspress.com/how-to-replace-the-google-tv-home-screen-with-a-free-launcher/).
So the laptop's `home` step stays the stronger way.

**Google's developer check, from 2027.** Google will ask every maker of an Android
app to prove who they are, on certified devices, whatever the app came from. It
starts worldwide in January 2027 and other sources follow over some months. No date
is given for TVs. An install from a laptop with adb stays free of it
(https://support.google.com/android-developer-console/answer/16561738). So the
developer account, or its free limited kind, is wanted before the first hotels.

**Tested on a pretend Android TV 16, 2026-12-30:** install, `home`, the Home
button, the screensaver starting by itself and closing on a press, Exit app,
Back, and `undo` leaving every setting as it was. "Stay awake" in the
developer options blocks every screensaver, so the setup turns it off.
**Not tested:** our page inside the app. The pretend TVs' own web engine
(three versions) crashed on this machine before drawing anything. The page is
checked in Chrome only. Also not tested: a restart at the wall, HDMI, a real TV.

## 4. Device owner, for new TVs and sticks

A TV or stick that has just been reset can make our app its device owner.
Then the app can start itself, stay the launcher after updates, and stop a
guest from changing settings. It needs a reset, so it suits new TVs and the
sticks we supply, not a hotel's existing TVs.
Source: developer.android.com/work/dpc/dedicated-devices/lock-task-mode.

## 5. Still to find out

1. Which TVs the first hotel has, by brand and model.
2. Whether those models keep our launcher after a restart and after an
   update.
3. Whether a TV can return to the last channel when the welcome closes.
4. The Play Store fee and the rules: researched 2026-12-16 in `NATIVE-APPS.md`.

## 6. The look: Anthony's own design, improved (studied 2026-12-14)

Source: amara-tv-display.vercel.app, his design. Pictures of it are in
`tv-design/`. It is the starting point, not something to replace.

**The key idea, in his words:** the venue's name and logo are text laid
over a background picture, never part of the picture. So a venue with no
pictures of its own still gets a premium screen with its name and logo.

**His loop, in order**
1. Welcome (about 12 s): monogram and venue name at the top, "Welcome,"
   then the guest's name large in gold italic, one kind line, then Wi-Fi,
   dial numbers, breakfast and checkout in four small columns.
2. Brand splash: a large monogram ring, the name in spaced capitals
   between hairlines, a short line under it.
3. Photo slides, 6 s each: full picture, venue name top left, a small
   eyebrow word, a big title and one light line bottom left, progress
   dashes.
4. Private Opinions card (words of 2026-12-29): "How are you doing so far?",
   then "Need anything else? Order it from the same QR code", with the code on
   an ivory card with a gold frame, on a blurred photo. It ends each round from
   check in, for 25 seconds, until the guest has answered.
5. Repeat.

**Type and colour:** Cormorant Garamond for titles (the name in gold
italic), Jost for body, Cinzel for the venue name. Warm dark brown-black
with gold. A slow gold dust in the background.

**Brought back and made larger, 2026-12-28.** His words: the first screen with
the guest's name should "look really premium"; "the name looks too small and the
other text ... too small"; "I would have preferred the one I used before". The
welcome had drifted to a dark photo with green and wine ribbons. Now it is his
golden light again, his ring with four diamonds (`tv/Monogram.tsx`), his icons
and ringed numbers, and gold and ivory ribbons down the sides.
- An ordinary name fills over half the width. A name over 22 letters takes two
  lines, so it is always larger than "Welcome," above it.
- Nothing on the welcome is under 1.2% of the screen's width (23px at 1080p).
  The details are as large as their longest line allows; a password is never cut.
- Amara's own pictures are square, so they stand on the right and the words have
  the left. A hotel's own picture fills the screen.
- The restaurant's name stands on the golden light.
`tv-welcome.mjs` and `tv-menu.mjs` measure these.

**The hotel behind the name, the buttons and Exit app, later the same day.** His
words: the background should be the hotel's own photo, or "an image of the
outside of hotel, some beautiful kind of an image", still premium; "Press any
button to continue" is out of date now the TV takes orders; and there must be an
obvious "exit app" at the top so "the person can watch TV".
- The welcome, the hotel's name, Good to know and the Concierge stand on the
  hotel's FIRST picture (Hotel details, Pictures on the TVs). With none:
  `img/hotel-dusk.webp`, made for us with Canva's image maker on 2026-12-28, no
  real hotel and no name on it. A dark veil keeps the words clear even over a
  picture taken at noon (`tv-welcome.mjs` section 4c).
- Any button on the welcome or the pictures opens the Concierge, except the
  sound and power buttons.
- "Exit app" is top left on every screen of a room's TV. Up (or Back) lights
  it, OK leaves, any other arrow goes back (`tv/ExitButton.tsx`).
- After it, a dark screen says to press Home or Input (`tv/Away.tsx`). A web
  page is not allowed to switch a TV to its channels. The Android app
  (section 3) must do that in one press: build it into that app. The page
  stays open, so the next guest is still welcomed.
- The QR code for the guest's own phone stands beside the buttons, one height
  with them, never in a corner (`_concierge/PhoneCard.tsx`, 2026-12-29).
- The Concierge opens on six big buttons, two across (`shared/src/doors.ts`):
  Order food, Order drinks, Housekeeping, Front desk, Taxi and airport, Good to
  know. He asked for this and chose it from a picture: "the guests would easily
  understand what to do". A group opens its own page of the same buttons; Back
  returns to the button it came from. A button with nothing behind it is not
  shown, and a group with one thing left is that thing.

**Our improvements, agreed with him**
- The information (Wi-Fi, numbers, times) smaller and at the bottom, so
  the welcome and the name lead.
- A set of premium default backgrounds for venues with no pictures.
- Restaurants: dish slides (section, name, price) in the same style, and
  the thank-you with the QR code every N minutes (their setting, 1 hour
  by default). It names nobody.
- Built on what exists: BUILD 3.1 (the Signature Welcome) takes this look, 3.2 (the
  picture show) becomes the slides, R.4 the restaurant loop.
