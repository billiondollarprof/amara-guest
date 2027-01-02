// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/contact.ts: how a visitor reaches us. One place, so a new number is one
 * line here and the page follows.
 *
 * Why: Anthony, 2027-01-02: "a telephone they can quickly call, a WhatsApp they
 * can reach immediately, an email they can send immediately ... no friction".
 *
 * The form at the foot of the page sends itself (worker/src/contact.ts).
 *
 * Never: put a number here that Anthony has not given for this page. He gave
 * these two on 2027-01-02: one for WhatsApp, one for calls.
 */

// With the country code and no spaces.
export const WHATSAPP = '+2347069598610'
export const PHONE = '+2349066284656'
export const HELLO = 'hello@amaraguest.com'

/** A WhatsApp chat with us, already written. */
export const whatsApp = (words: string) =>
  `https://wa.me/${WHATSAPP.replace(/\D/g, '')}?text=${encodeURIComponent(words)}`

/** An email to us, already written. */
export const email = (subject: string, words: string) =>
  `mailto:${HELLO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(words.replace(/\n/g, '\r\n'))}`

/** +2347069598610 as it is read out: +234 706 959 8610. */
export const spoken = (phone: string) =>
  phone.replace(/^(\+\d{3})(\d{3})(\d{3})(\d+)$/, '$1 $2 $3 $4')
