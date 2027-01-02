#!/usr/bin/env bash
# Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
#
# setup-tv.sh: sets one TV up from a laptop on the same Wi-Fi, in one command:
# installs Amara Guest, makes it the home screen and the screensaver, and lets
# it come forward when the TV wakes.
#
#   ./setup-tv.sh 192.168.1.50 amara-guest.apk          set the TV up
#   ./setup-tv.sh 192.168.1.50 amara-guest.apk trial    the testing app
#   ./setup-tv.sh 192.168.1.50 home [trial]             see below
#   ./setup-tv.sh 192.168.1.50 undo [trial]             put the TV back
#
# home: many TVs always open their own home screen, whatever is asked. This puts
# that home screen to sleep, so ours is the only one. undo wakes it again.
#
# Why: Google TV has no menu for some of this (docs/product/TV-APP.md section 2).
# Never: put the TV's own home screen to sleep unless "home" was asked for and ours
# is there; remove anything of the TV's own.
set -euo pipefail
[ $# -ge 2 ] || { sed -n '8,11p' "$0"; exit 1; }
command -v adb >/dev/null || { echo "adb is missing: https://developer.android.com/tools/releases/platform-tools"; exit 1; }
# A TV on the Wi-Fi by its address, or one already connected by its name.
tv=$1
case "$tv" in *.*.*.*) case "$tv" in *:*) ;; *) tv="$tv:5555" ;; esac; adb connect "$tv" ;; esac
on() { adb -s "$tv" shell "$@" </dev/null; }
app=com.stellaxafe.amaraguest.tv
class=$app
[ "${3:-}" = trial ] && app=$app.testing

homes() { on cmd package query-activities --brief -c android.intent.category.HOME -a android.intent.action.MAIN | tr -d '\r' | sed -n 's#^ *\([a-z][A-Za-z0-9_.]*\)/.*#\1#p' | sort -u; }
top() { on cmd package resolve-activity --brief -c android.intent.category.HOME -a android.intent.action.MAIN | tail -1 | tr -d '\r'; }

if [ "$2" = home ]; then
  homes | grep -qx "$app" || { echo "Set the TV up first: Amara Guest is not on it."; exit 1; }
  theirs=$(top); theirs=${theirs%%/*}
  case "$theirs" in "$app") echo "Amara Guest is already the home screen."; exit 0 ;; *.*) ;; *) echo "Could not read this TV's home screen."; exit 1 ;; esac
  # Written down first, so undo can always wake it.
  on settings put global amara_slept_home "$theirs"
  on pm disable-user --user 0 "$theirs"
  now=$(top)
  if [ "${now%%/*}" = "$app" ]; then on input keyevent KEYCODE_HOME; echo "Done. Amara Guest is the home screen."; exit 0; fi
  on pm enable "$theirs"
  echo "This TV opened $now instead, so its home screen was woken again. Write its model down."
  exit 1
fi

if [ "$2" = undo ]; then
  slept=$(on settings get global amara_slept_home | tr -d '\r')
  if [ -n "$slept" ] && [ "$slept" != null ]; then
    on pm enable "$slept"
    on settings delete global amara_slept_home >/dev/null
  fi
  for one in "secure screensaver_components" "secure screensaver_enabled" \
    "secure screensaver_activate_on_sleep" "system screen_off_timeout" \
    "global stay_on_while_plugged_in"; do
    was=$(on settings get global "amara_was_${one#* }" | tr -d '\r')
    if [ -z "$was" ] || [ "$was" = null ]; then on settings delete $one >/dev/null
    else on settings put $one "$was"; fi
    on settings delete global "amara_was_${one#* }" >/dev/null
  done
  # Without this app the TV has only its own home screen and goes back to it.
  adb -s "$tv" uninstall "$app"
  echo "Done. The TV is as it was."
  exit 0
fi

adb -s "$tv" install -r "$2"
on appops set "$app" SYSTEM_ALERT_WINDOW allow
# What the TV had, kept on the TV for undo, the first time only.
for one in "secure screensaver_components" "secure screensaver_enabled" \
  "secure screensaver_activate_on_sleep" "system screen_off_timeout" \
  "global stay_on_while_plugged_in"; do
  [ "$(on settings get global "amara_was_${one#* }" | tr -d '\r')" = null ] || continue
  was=$(on settings get $one | tr -d '\r')
  [ "$was" = null ] || on settings put global "amara_was_${one#* }" "$was"
done
on cmd package set-home-activity "$app/$class.MainActivity"
on settings put secure screensaver_enabled 1
on settings put secure screensaver_components "$app/$class.Screensaver"
on settings put secure screensaver_activate_on_sleep 1
# Six minutes idle: the shortest Google TV accepts.
on settings put system screen_off_timeout 360000
# "Stay awake" in the developer options stops every screensaver.
on settings put global stay_on_while_plugged_in 0

# ===== Read back what the TV kept =============================================
home=$(top)
saver=$(on settings get secure screensaver_components | tr -d '\r')
bad=0
[ "$home" = "$app/$class.MainActivity" ] && echo "Home screen: yes" || { echo "Home screen: NO, the TV kept $home"; bad=1; }
[ "$saver" = "$app/$class.Screensaver" ] && echo "Screensaver: yes" || { echo "Screensaver: NO, the TV kept $saver"; bad=1; }
on am start -n "$app/$class.MainActivity" >/dev/null
[ $bad = 0 ] && echo "Done. Scan the code on the TV to pair it." || echo "This TV refused some of it. For the home screen, run again with: home"
exit $bad
