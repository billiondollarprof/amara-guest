# The Amara Guest TV app

One small Android app for Android TV and Google TV. It is the TV's home
screen and its screensaver, and both show our own page, `/tv`. A change to
the display reaches every TV from the website, with nothing to install again.

Why it is built this way: `docs/product/TV-APP.md`.

## What is in it

| File | What it does |
|---|---|
| `AmaraView.kt` | The page, filling the screen. Tries again when there is no internet, passes the remote's buttons on, and opens only our address. |
| `MainActivity.kt` | The home screen, and the ordinary app icon. |
| `Screensaver.kt` | The screensaver, showing the same page. |
| `HomeButton.kt` | One switch in the TV's Accessibility settings that makes Home open Amara Guest, with no laptop. |
| `Start.kt` | Comes forward when the TV starts or wakes, on a TV that allows it. |
| `WatchActivity.kt` | Exit app: TV channels, HDMI and the TV's apps. For hotel staff: TV settings, Play Store, Set as home. Back returns. |
| `setup-tv.sh` | Sets one TV up from a laptop, and puts it back with `undo`. |

## Two copies

- **trial** opens the testing address and is called Amara Guest Testing.
- **live** opens the real address and is called Amara Guest.

Both can sit on one TV.

## Build it

Java 21, Gradle 8.14 and the Android SDK (platform 36). Put the SDK's folder in
`local.properties` as `sdk.dir=...`.

```bash
gradle assembleTrialDebug
```

A copy for a real TV is signed. The key is a secret: it is never in this
repository, and a TV takes an update only when it is signed with the same key.

```bash
TV_KEY_FILE=/path/to/key.jks TV_KEY_PASSWORD=... gradle assembleTrialRelease lintTrialRelease
```

## The download

`trial/tv.apk` is the signed trial copy. The testing deploy puts it at
`amaraguest-testing.stellaxafe.com/tv.apk`; live never has it. After a change
here, build it again, copy it there and raise `versionCode`.

## Put it on a TV

Skill `tv-setup` has the steps, with a laptop and without one.
