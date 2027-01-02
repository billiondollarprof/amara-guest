// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/contact.ts: how a visitor reaches us. One place, so a new number is one
 * line here and the page follows.
 *
 * Why: Anthony, 2027-01-02: "a telephone they can quickly call, a WhatsApp they
 * can reach immediately, an email they can send immediately ... no friction".
 *
 * Never: put a number here that Anthony has not given for this page. While
 * PHONE is empty the page shows the email only, and a session is asked for by
 * email.
 */

// With the country code and no spaces, for example '+234...'.
export const PHONE = ''
export const HELLO = 'hello@amaraguest.com'

/** A WhatsApp chat with us, already written. */
export const whatsApp = (phone: string, words: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(words)}`

/** An email to us, already written. */
export const email = (subject: string, words: string) =>
  `mailto:${HELLO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(words.replace(/\n/g, '\r\n'))}`

/** +2349012345678 as it is read out: +234 901 234 5678. */
export const spoken = (phone: string) =>
  phone.replace(/^(\+\d{3})(\d{3})(\d{3})(\d+)$/, '$1 $2 $3 $4')
