// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/page.tsx: the Inventory screen (docs/product/INVENTORY.md).
 *
 * Never: load stock here; InventoryPanel does, for the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { InventoryPanel } from './InventoryPanel'

export default function InventoryPage() {
  const { db, venue, role } = useVenue()
  const place = role === 'storekeeper' ? 'store' : 'bar'
  return (
    <>
      <PageHead
        picture="dining"
        eyebrow={venue.name}
        title="Inventory"
        line={
          place === 'store'
            ? 'What is in the store now, and what came in.'
            : 'What is in the bar now, and what to ask the store for.'
        }
      />
      <InventoryPanel
        key={`${venue.id} ${place}`}
        db={db}
        venueId={venue.id}
        zone={venue.timezone}
        place={place}
      />
    </>
  )
}
