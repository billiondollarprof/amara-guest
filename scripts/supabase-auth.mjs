// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * supabase-auth.mjs: the sign in settings, kept in the repo and applied to
 * Supabase testing or live, so the two never drift apart.
 *
 * What it sets: a 6 digit email code that lasts 15 minutes, the site
 * address, and no phone or Google sign in (Anthony, 2026-12-13: email code,
 * no Google). With AMARAGUEST_RESEND_KEY (GitHub secret) it sends email
 * from amaraguest.com, through that domain's own Resend account (Anthony,
 * 2027-01-01); without it, RESEND_API_KEY sends from stellaxafe.com as before.
 * With either it uses the email that shows the
 * code (supabase/templates/code.html). Supabase's free plan refuses a
 * changed email without our own sender, so without the key the email keeps
 * Supabase's sign in link, which the app also accepts.
 *
 * Usage:
 *   node scripts/supabase-auth.mjs testing
 *   node scripts/supabase-auth.mjs live --live
 *
 * The key is added by the network proxy here, or SUPABASE_ACCESS_TOKEN on
 * GitHub. Never: write a key in this file.
 */
import { readFileSync } from 'node:fs'

// ===== 1. Which project, and its address =====================================
const PROJECTS = {
  testing: {
    ref: 'nohdmnlvvadxcrfmyomi',
    site: 'https://testing.amaraguest.com',
    before: 'https://amaraguest-testing.stellaxafe.com',
    // The first address keeps working: the paired TVs are on it.
    first: 'https://amara-guest-testing.billiondollarprof.workers.dev',
  },
  live: {
    ref: 'vsfrgbvcqcuhljdlwjze',
    site: 'https://app.amaraguest.com',
    before: 'https://amaraguest.stellaxafe.com',
    first: 'https://amara-guest.billiondollarprof.workers.dev',
  },
}
const target = process.argv[2]
if (!(target in PROJECTS)) fail('Say testing or live.')
if (target === 'live' && !process.argv.includes('--live')) fail('Live needs --live as well.')
const { ref, site, before, first } = PROJECTS[target]
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'proxy-injected'

function fail(message) {
  console.error(`FAIL: ${message}`)
  process.exit(1)
}

// ===== 2. The settings =======================================================
const email = readFileSync(new URL('../supabase/templates/code.html', import.meta.url), 'utf8')
const settings = {
  site_url: site,
  uri_allow_list: `${site}/**,${before}/**,${first}/**,http://localhost:3000/**`,
  mailer_otp_length: 6,
  mailer_otp_exp: 900,
  external_email_enabled: true,
  external_phone_enabled: false,
  external_google_enabled: false,
}
const OWN = process.env.AMARAGUEST_RESEND_KEY
const RESEND = OWN || process.env.RESEND_API_KEY
const SENDER = OWN ? 'no-reply@amaraguest.com' : 'no-reply@stellaxafe.com'
if (RESEND) {
  // Can this key send? Asked before anything changes, to Resend's own test
  // address, so nobody gets it (the pharmacy's email-code.sh does the same).
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Amara Guest <${SENDER}>`,
      to: ['delivered@resend.dev'],
      subject: 'Amara Guest key check',
      text: 'The key can send.',
    }),
  })
  if (!sent.ok) {
    const why = (await sent.json().catch(() => null))?.message ?? `answered ${sent.status}`
    fail(`Resend refused the key: ${why}. Nothing was changed.`)
  }
  console.log('The Resend key can send.')
  Object.assign(settings, {
    smtp_host: 'smtp.resend.com',
    smtp_port: '465',
    smtp_user: 'resend',
    smtp_admin_email: SENDER,
    smtp_sender_name: 'Amara Guest',
    rate_limit_email_sent: 60,
    mailer_subjects_magic_link: 'Your Amara Guest sign in code',
    mailer_templates_magic_link_content: email,
    // A first sign in uses the "confirm" email, so it shows the code too.
    mailer_subjects_confirmation: 'Your Amara Guest sign in code',
    mailer_templates_confirmation_content: email,
  })
} else {
  console.log("No Resend key: email stays on Supabase's sender, with its sign in link.")
}

// ===== 3. Apply, then read back and compare ==================================
const url = `https://api.supabase.com/v1/projects/${ref}/config/auth`
const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }
// The password is sent but never read back or compared.
const body = RESEND ? { ...settings, smtp_pass: RESEND } : settings
const put = await fetch(url, { method: 'PATCH', headers, body: JSON.stringify(body) })
if (!put.ok) fail(`saving answered ${put.status}: ${(await put.text()).slice(0, 300)}`)
const now = await (await fetch(url, { headers })).json()
for (const [key, value] of Object.entries(settings)) {
  if (String(now[key]) !== String(value))
    fail(`${key} did not take: ${String(now[key]).slice(0, 80)}`)
}
console.log(`${target}: sign in settings applied and read back`)
