// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * ContactGuest.tsx: what drops down when a Private Opinion's card is tapped:
 * the guest's number, the message already written, WhatsApp and Call.
 *
 * Why: Anthony, 2026-12-28: an opinion said "Needs attention" and gave the
 * team no way to reach the guest.
 *
 * Never: send anything by itself; mark the opinion handled (that is its own
 * button, pressed once the guest has been spoken to).
 */
'use client'

import type { Mood } from '@amara/shared'
import { contactMessage, whatsappLink } from '@/lib/opinions/contact'
import own from './contact.module.css'

type Props = { id: string; venue: string; name: string; phone: string | null; mood: Mood }

export function ContactGuest({ id, venue, name, phone, mood }: Props) {
  if (!phone)
    return (
      <div id={id} className={own.drop}>
        <p className={own.none}>No phone number was taken for {name} at check in.</p>
      </div>
    )
  const message = contactMessage(venue, name, mood)
  return (
    <div id={id} className={own.drop}>
      <p className={own.number}>
        <span>Phone</span>
        <strong>{phone}</strong>
      </p>
      <p className={own.message}>{message}</p>
      <div className={own.ways}>
        <a
          className={own.whatsapp}
          href={whatsappLink(phone, message)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Send on WhatsApp
        </a>
        <a className={own.call} href={`tel:${phone}`}>
          Call
        </a>
      </div>
    </div>
  )
}
