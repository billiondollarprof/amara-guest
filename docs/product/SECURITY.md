# Security: what Rhema does, and what Amara Guest has

Anthony, 2026-12-16 (OPEN.md 54): "all those security features that we
have, they are very important ... we are also going to implement most of
those security stuff as well here ... you should still note them down and
document them."

Studied: Rhema `origin/main` on 2026-12-16. Files: `web/lib/auth/`
(session.tsx, config.ts, robot-check.ts, device-accounts.ts,
known-emails.ts), `web/app/lock/page.tsx`, migrations `pin_lock`,
`pin_reset_by_email_code`, `double_tap_guards`, `discharge_with_pin`,
`void_and_time_guard`, `pin_lock_on_server`, `docs/DEVELOPER-GUIDE.md`,
`docs/REQUESTS.md` (224, 259, 284, 327c, 328, 329, 330, 331).

## 1. The list

| # | Rhema's feature | Amara Guest today |
|---|---|---|
| 1 | No passwords: sign in is a code sent to the email | Has it |
| 2 | A 4 digit PIN on the device after the code, checked by the database, never stored on the device | Has it |
| 3 | 5 wrong PINs lock it; then a fresh email code and a new PIN | Has it |
| 4 | Forgot PIN on the lock screen: enter the email, get a code, choose a new PIN. A PIN can only be replaced within 15 minutes of an email code (request 259) | Has it (`sign_in_pin`, PinStep "Forgot PIN"). To be checked by hand against Rhema's screens |
| 5 | The screen locks after 15 minutes without use | Has it |
| 6 | Signed out of the device after 12 hours without use (request 330) | 24 hours. To change to 12 |
| 7 | The database keeps the lock too: a locked session can read nothing, even with the browser's tools (request 328) | Not yet. To build |
| 8 | The PIN before every hard to undo action, in a window in the middle | Has it (OPEN 52 item 1) |
| 9 | A robot check (Cloudflare Turnstile) before a code is sent, so nobody uses up the day's emails (request 284) | Not yet. To build; needs a Turnstile key in Anthony's name |
| 10 | A shared desk: each person signed in on the device taps their name and types their own PIN | Not yet. To build |
| 11 | The device remembers work emails that signed in, to pick instead of type | One email only. To match |
| 12 | Every table: RLS on, `revoke all`, only the grants it needs | Has it, and hotel A versus hotel B is tested on every table |
| 13 | A double tap is stopped in the database (30 seconds, 3 minutes for money) | Has it |
| 14 | Every action that matters is in the activity log, naming the record, never the person | Has it |
| 15 | Nobody backdates an entry or acts in another person's name; the database stamps the time (request 327c) | To check table by table |
| 16 | An attack test on a throwaway copy, then fix what it finds (request 327c) | Done in part per feature (section 4 of CLAUDE.md). A full pass to do |
| 17 | Supabase's security warnings checked by a script, 0 new allowed | Not yet. To add (Rhema `ops/supabase_check.py`) |
| 18 | Secrets only in GitHub or Cloudflare; a check for secrets in commits | Has it (`check-secrets.yml`) |
| 19 | Security headers on every page (no framing, HTTPS only) | Has it (`worker/src/headers.ts`) |
| 20 | The workers.dev addresses switched off once the real domain works (request 331) | Waits for amaraguest.com |
| 21 | Saved copies on the device for a weak network, wiped at sign out, encrypted, 24 hours at most (`web/lib/offline/`) | Built 2026-12-31, feature branch |
| 22 | Monthly backup to Drive, with a password per month for admins (request 329b) | Waits (HOTEL-OPS item 10) |

## 2. The PIN and a weak network

Rhema does not keep the PIN on the device. Its own rule
(`device-accounts.ts`): "Never: store patient data, a PIN, or a code
here." Every unlock asks the database. What works with a weak network in
Rhema is the rest: the device keeps the person's details and whether they
have a PIN, so the app opens without the network; a saved copy of the
records lets people read; a save made with no network waits on the device
and goes when the network is back (request 224).

Unlocking with no network would need the PIN, or a scramble of it, on the
device. A 4 digit PIN has 10,000 choices, so anyone who copies the phone's
storage could try them all in under a second, and Rhema never did it for
this reason. Anthony decided on 2026-12-16: "let it just be the way it is
on RHEMA ... let it not be on the phone. Let it just be on the database
for security reasons." So the PIN is never on the device, and an unlock
always asks the database. What should still work on a weak network is the
rest, as Rhema: saved copies to read, and saves that wait and then go.

## 3. Order of work

After OPEN 52 item 2, as he decides: 6 (12 hours), 7 (the lock in the
database), 9 (Turnstile, when he makes the key), 10 and 11 (the shared
desk), 17, then 15 and 16 (the full attack pass).
