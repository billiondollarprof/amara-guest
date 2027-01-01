# NATIVE-APPS.md: the AmaraGuest apps for TV and phone

Researched 2026-12-16 (OPEN.md 53), because Anthony asked for proper
research before any plan. Rules and prices change, so check again on the
day we register, and write the date. Builds on `TV-APP.md`.

## 1. What Anthony wants (2026-12-16)

- No Projectivy. Our own TV app, side loaded first (installed from a file,
  not from a store), working as the TV's home screen and its screensaver,
  with its own remote control handling.
- A phone app for staff, downloaded from our own website ("Download the
  app"), so notifications arrive properly. Web notifications are tricky.
- Use the apps before the Play Store. Then the Play Store. iPhone later,
  because Apple costs more; iPhone staff use the web app meanwhile.
- "It should not be crashing or having issues."

## 2. What it costs (checked 2026-12-16)

| What | Cost | Source |
|---|---|---|
| Google Play developer account | US$25 once, no yearly fee | support.google.com/googleplay/android-developer/answer/6112435 |
| Firebase Cloud Messaging (the notifications) and Crashlytics (crash reports) | Free, no card needed (Spark plan) | firebase.google.com/pricing |
| Apple Developer Program (iPhone, later) | US$99 every year | developer.apple.com/support/enrollment |
| D-U-N-S number (a company ID Google asks of organisations) | Free from Dun and Bradstreet, can take up to 30 days | support.google.com/googleplay/android-developer/answer/13628312 |

A Google Cloud account is not needed. Firebase sits on one, but the free
plan needs no card.

## 3. What we found

1. **The 12 testers for 14 days rule** applies to new personal Play
   accounts (made after 13 November 2023): a closed test with 12 people
   opted in for 14 days in a row before the app can go public. Testers can
   use phones. It is asked of personal accounts only: Google's "Get
   started with Play Console" page lists the testing step as "Personal
   accounts only" (answer 6112435, read 2027-01-01), so a company account
   skips it, for every app. Source: support.google.com/googleplay/android-developer/answer/14151465.
2. **Side loading needs a verified developer from 2027.** From 30
   September 2026 in Brazil, Indonesia, Singapore and Thailand, and
   worldwide in 2027, an app installed from a file on a certified Android
   device (most TVs and phones) must belong to a developer verified with
   Google. Installing over adb (Android's cable or network setup tool)
   stays allowed. The Play account above covers the verification. A free
   "limited distribution" account covers up to 20 devices only.
   Sources: android-developers.googleblog.com/2026/03,
   developer.android.com/developer-verification/guides/limited-distribution.
3. **Google TV hides third party screensavers** from its settings. Ours is
   set once with adb at installation (`TV-APP.md` section 2.3). Still true
   in May 2026 (prateek11rai.github.io/sanji, 2026-05-17).
4. **Our app as the home screen** is the only way to open by itself at
   start up on Android 10 and newer (`TV-APP.md` section 2).
5. **A web page inside an app (a WebView) runs our site with no rewrite.**
   Two known traps on TVs: the page drawn at half size (the TV reports a
   pixel density of 2; fixed in the app's settings), and focus with the
   remote's arrows (ours already handles the arrows, `shared/src/remote.ts`).
   Source: developer.amazon.com fire-tv hybrid apps; stackoverflow 76426418.
6. **iPhone web notifications** work only when the site is added to the
   Home Screen (iOS 16.4 and newer). Good enough until the iPhone app.

## 4. The plan

**Two Android apps, both showing our live website inside**, so every
change to the screens ships from the website the same day, with no app
update. Only the native parts are written in Kotlin.

| App | Shows | Native parts |
|---|---|---|
| AmaraGuest TV | tv.amaraguest.com | Home screen, screensaver, starts on wake, Back to the TV's channels, banner for the TV home, the sound plays without a press |
| AmaraGuest (staff phone) | app.amaraguest.com | Notifications with sound, even with the phone locked; opens on the right screen when tapped |

- **Built by GitHub Actions** at the daily go live, signed with our own
  key (kept in GitHub secrets), and put on our site at
  amaraguest.com/app (phone) and amaraguest.com/tv-app (TV). A version
  number on each.
- **Installing on a TV**: the free Downloader app, type the short address,
  install. Or from a laptop with adb, which also sets ours as the home
  screen and screensaver in one command (a skill will hold the steps).
- **Installing on a phone**: tap "Download the app" on the site, allow the
  install once.
- **Testing on phones**: the TV app also installs on a phone, so people
  can try it without 12 TVs.
- **Not crashing**: Crashlytics reports any crash to us; a calm page with
  the hotel's name when the network drops, which retries by itself; the
  app never shows a blank or an error screen; tested on a TV, a TV stick
  and an old Android phone before anyone gets it.
- **Then the Play Store**: the same two apps, uploaded as App Bundles.

## 5. Order

1. Anthony opens the Google Play developer account (organisation, see 6).
2. Firebase project (free), for notifications and crash reports.
3. The staff phone app with notifications; side loaded; used by us.
4. The TV app: home screen, screensaver, Back to channels; side loaded on
   a TV.
5. Play Store: closed test if Google asks for it, then public.
6. iPhone, when he decides to pay Apple.

## 6. Personal or organisation account

Organisation, as StellaXafe Technologies Limited: the store shows the
company's name, and it skips the 12 testers. It needs a
D-U-N-S number first (free, up to 30 days), the company's website and an
email on it. A personal account is quicker but shows his own name, and
needs the 12 testers for 14 days.

## 7. Decided (2026-12-16)

- **Company account**, as StellaXafe Technologies Limited. Anthony gets
  the free D-U-N-S number first (up to 30 days, so likely January), then
  opens the Play Console account. The US$25 is paid when he is ready;
  until then we side load.
- **Why some phone apps are missing from the TV's Play Store**: the TV
  store only lists an app that declares itself a TV app (the TV launcher
  entry and a banner) and passes Google's separate TV review (remote
  control use, the 10 foot look). A phone only app never shows there. Ours
  is built as a TV app from the start, so it will.

## 8. An app for each client (read 2027-01-01)

Anthony wants each Amara Private client to have their own phone app and TV
app, all from our one Play account. **The risk:** Google's Spam policy does
not allow "multiple apps with highly similar functionality, content, and user
experience" (answer 9899034). Many copies of one app in our account could be
refused. Ways round it, to choose between before the first client:

1. The client opens their own Play account and we publish there. It costs them
   US$25 once and needs their own D-U-N-S number. Not confirmed that Google
   accepts a copy there either.
2. A private app (managed Google Play), seen only by that client's staff.
   Their phones must be under a management service.
3. Installed from a file or as a web app, under our verified company account
   (section 3, point 2).

The D-U-N-S number: dnb.com/en-us/smb/duns/get-a-duns.html, "I'm a Google
Developer". Free, up to 30 business days. The paid faster service is optional.
