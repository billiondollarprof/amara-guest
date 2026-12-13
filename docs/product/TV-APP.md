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

One small Android TV app (Kotlin), about 5 files. It shows
tv.amaraguest.com inside it, so every change to the display ships from the
website, with no Play Store update.

| Part | What it does |
|---|---|
| Home screen | Opens when the TV starts or wakes. Shows the welcome or the pictures. One press goes to channels. |
| Screensaver | The same display, when the TV sits idle. |
| Normal app | An icon in the TV home, for a TV where we cannot be the launcher. |
| Screen on | When the screen turns on, it asks for the room's state at once. |
| Sound | Inside our app the welcome sound plays without a press. A plain browser blocks it. |

**Setting a TV up, once, at the hotel** (the ₦30,000 setup per room in the
2026-12-04 Amara TV document covers this): install the app, pair the room
with the 6 letter code, then from a laptop on the hotel's network use adb
to make ours the launcher and the screensaver. A skill will do these steps
so the installer only plugs in and runs one command.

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
4. The Play Store fee and the review time on the day we submit.
