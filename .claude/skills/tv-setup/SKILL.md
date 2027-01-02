---
name: tv-setup
description: Put the Amara Guest app on an Android TV or Google TV, make it the home screen and the screensaver, pair it, check it, and put the TV back if asked. Use when setting up a TV at a hotel, when a TV went back to its own home screen, or when Anthony asks how to install the TV app.
---

# tv-setup

TV menus change between makes and versions. Read the names on the screen in
front of you, and write a new TV's model and what it did in the log below.

## Without a laptop, and without Projectivy

1. On the TV, open the Play Store and install **Downloader** (by AFTVnews).
2. Open it, type `amaraguest-testing.stellaxafe.com/tv.apk` and
   press Go. (That is the testing app. There is no live one yet.)
3. The TV asks to allow apps from Downloader. Allow it, go back, press Install.
4. Open Amara Guest and pair it: in AmaraGuest, TVs, Scan the TV.

Then make it the home screen, the way Projectivy does it:

5. In Amara Guest press Exit app (or OK, when it is still connecting), then
   **For hotel staff**, **Set as home**. The TV's Accessibility page opens.
6. Go to the bottom, under Services: **Amara Guest home screen**, Enable, OK.
   The TV's warning is the same for every such app. Ours cannot read the screen.
7. Press Home. Amara Guest opens. Restart the TV and press Home again.

**If the switch turns itself off:** Android 13 and newer block it for an app that
did not come from a store. On some TVs: Settings, Apps, Amara Guest, **Allow
restricted settings**, then step 5 again. Others hide that line (the Google TV
Streamer does). Those need the laptop once, below.
Sources: https://support.google.com/android/answer/12623953 ,
https://github.com/bernhardberger/tvheadend-player/issues/52 (Bravia 8, Android 14).

On Android TV 11 and older the screensaver can be picked in the TV's settings.
On newer ones it needs the laptop once.

## With a laptop: home screen and screensaver

1. On the TV: Settings, About, press **OK on the build line 7 times**, until it
   says you are a developer. Then in Developer options turn on **USB
   debugging** (on some TVs, Network debugging as well).
2. Find the TV's address: Settings, Network, the Wi-Fi's own line.
3. On a laptop on the same Wi-Fi, with adb installed (Google's tool that
   talks to a TV):

   ```bash
   ./setup-tv.sh 192.168.1.50 amara-guest.apk trial
   ```

   The TV asks once to allow this laptop. Say Always allow.
4. It says yes or no for the home screen and the screensaver. If the home
   screen is **no**, the TV insists on its own. Then, and only then:

   ```bash
   ./setup-tv.sh 192.168.1.50 home trial
   ```

   This puts the TV's own home screen to sleep. It is not removed.
5. Pair the TV. Then check, on the TV itself: press Home (ours opens), switch
   it off and on at the wall (ours opens), leave it 6 minutes (the screensaver
   is ours), Exit app (channels and HDMI open).
6. Turn USB debugging off again, so nobody else on the Wi-Fi can do this.

## Put a TV back

Turn USB debugging on, then:

```bash
./setup-tv.sh 192.168.1.50 undo trial
```

It wakes the TV's own home screen, gives back its settings and takes ours off.

Leave out `trial` for the live app.

## Never

- Never put the TV's own home screen to sleep by hand. The script writes it
  down first, so undo can always find it.
- Never leave USB debugging on in a guest's room.

## Log (newest last)

- 2026-12-30: written. On a pretend Android TV 11, `set-home-activity` said
  Success and the TV kept its own home screen, so `home` was added.
- 2026-12-30: a pretend Android TV 16 did the same, and `home` fixed it. "Stay
  awake" in the developer options stops the screensaver: the script turns it off.
  With no internet, OK opens the TV's channels and settings.
- 2026-12-30: Set as home added. On a pretend Android TV 16 it held after a restart. That app came from a laptop, so the store block was not tried.
