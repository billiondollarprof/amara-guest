// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * DetailsFacts.tsx: the venue's details as plain lines to read, for staff
 * without admin access: what guests ask them for.
 *
 * Why: Anthony, 2026-12-29: what a person may not change should not look as
 * if they could. What is not filled in is left out.
 *
 * Never: put a box or a button here. Changing is DetailsPanel's, for admin.
 */
import type { Venue } from '@/lib/venues/data'
import { hhmm } from '@/lib/venues/meals'
import own from './facts.module.css'

export function DetailsFacts({ venue }: { venue: Venue }) {
  const hotel = venue.kind === 'hotel'
  const place = [venue.address, venue.city, venue.country].filter(Boolean).join(', ')
  const lines: [string, string | null | undefined][] = [
    ['Name', venue.name],
    ['Where', place],
    ['Wi-Fi name', venue.wifi_name],
    ['Wi-Fi password', venue.wifi_password],
    ['Checkout', hotel ? hhmm(venue.checkout_time) : null],
    ...(hotel ? (venue.dial_numbers ?? []) : []).map((d): [string, string] => [
      `Dial for ${d.label}`,
      d.number,
    ]),
  ]
  return (
    <dl className={own.facts}>
      {lines.map(
        ([label, value]) =>
          value && (
            <div key={label} className={own.fact}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  )
}
