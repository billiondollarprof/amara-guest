// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/opinions/contact.ts: reaching a guest from their Private Opinion: the
 * WhatsApp message, already written, and the link that opens it.
 *
 * Why: Anthony, 2026-12-28: "a button to click to open direct to WhatsApp to
 * send a simple WhatsApp message ... already constructed ... so it's easy to
 * just reach out to them". The staff can change it in WhatsApp before sending.
 *
 * Never: send anything by itself; repeat the guest's own words in the message
 * (somebody else may hold the phone); promise that a thing is fixed.
 */
import type { Mood } from '@amara/shared'

export function contactMessage(venue: string, guest: string, mood: Mood): string {
  const hello = `Good day ${guest.trim()}, this is ${venue.trim()}.`
  if (mood <= 2)
    return `${hello} Thank you for telling us how you feel about your stay. We are sorry it was not as good as it should be, and we would like to hear more from you. When is a good time to talk?`
  if (mood === 3)
    return `${hello} Thank you for sharing your opinion on your stay. We want to do better. What could we improve for you?`
  return `${hello} Thank you for sharing your opinion on your stay. We are glad you are happy with it.`
}

// WhatsApp's own link takes the number with its country code and no plus.
export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}
