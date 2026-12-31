// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * activity.ts: a line of the activity log in plain words, such as
 * "Checked in a guest, Room 12".
 *
 * Why: the log keeps codes (payment_removed), and an admin reads sentences.
 * Rhema's lineWords (web/lib/admin/admin.ts) studied. activity.test.ts reads
 * every migration, so a new code without words here fails the build.
 *
 * Never: name a guest. A line names the room, a person on the team, a dish
 * or a room type; the database (activity_list) sends nothing else.
 */
import { JOB_WORDS, type Job } from './access'
import { formatPrice } from './menu'

export type ActivityLine = {
  id: number
  at: string
  actor_id: string | null
  // Who did it; null when no member of staff did (a TV, the booking system,
  // or the clean up after 30 days).
  actor: string | null
  action: string
  // One more code: the new job, for job_changed.
  detail: string | null
  room: string | null
  about: string | null
  // The line is about the person who did it.
  own: boolean
  // How much, for a payment or something on a bill.
  amount_minor: number | null
  // When it was made, if it then waited on a device for the network.
  saved_at?: string | null
}

// ===== 1. What was done ========================================================
// {about} is the person, dish or room type the line is about. The room, when
// there is one, goes at the end.
const WORDS: Record<string, string> = {
  // The team
  member_invited: 'Invited {about}',
  invite_cancelled: 'Cancelled the invitation for {about}',
  member_joined: 'Joined the team',
  member_changed: 'Changed the details of {about}',
  job_changed: 'Moved {about} to {job}',
  admin_given: 'Gave {about} admin access',
  admin_taken: 'Took admin off {about}',
  member_removed: 'Took {about} off the team',
  member_restored: 'Put {about} back on the team',
  // Guests and their stays
  checked_in: 'Checked in a guest',
  checked_out: 'Checked out a guest',
  left_owing: 'Checked out a guest who still owed',
  checkout_changed: 'Changed a checkout day',
  opinion_dropped: 'Left a Private Opinion',
  opinion_attended: 'Marked a Private Opinion handled',
  // Money
  payment_recorded: 'Took a payment',
  payment_removed: 'Removed a payment',
  payment_restored: 'Put back a payment',
  payment_deleted: 'Deleted a payment removed 30 days ago',
  charge_added: 'Added to a bill',
  charge_removed: 'Took something off a bill',
  charge_restored: 'Put something back on a bill',
  discount_set: 'Gave a discount',
  discount_cleared: 'Took off a discount',
  // Bookings
  booking_made: 'Made a booking',
  booking_changed: 'Changed a booking',
  booking_cancelled: 'Cancelled a booking',
  booking_checked_in: 'Checked in a booking',
  booking_released: 'Released the room of a booking',
  booking_transferred: 'Gave the room of a booking to another guest',
  booking_rule_set: 'Changed what a booking must pay',
  // Orders and requests
  concierge_asked: 'Asked the Concierge',
  concierge_stage: 'Moved a request on',
  concierge_cant: 'Could not supply part of an order',
  concierge_done: 'Finished a request',
  stock_asked: 'Asked the store for stock',
  stock_given: 'Gave out stock from the store',
  stock_arrived: 'Received stock at the bar',
  stock_counted: 'Counted the stock',
  stock_wasted: 'Recorded waste',
  stock_usual: 'Changed a usual stock level',
  phone_order: 'Took an order by phone',
  // The menu
  dish_added: 'Added {about} to the menu',
  dish_changed: 'Changed {about} on the menu',
  dish_removed: 'Took {about} off the menu',
  dish_restored: 'Put {about} back on the menu',
  dish_deleted: 'Deleted a dish removed 30 days ago',
  department_changed: 'Changed the name or number of {about}',
  department_pays_on: 'Let {about} take payments',
  department_pays_off: 'Stopped {about} taking payments',
  // Rooms, prices and TVs
  room_added: 'Added a room',
  room_changed: 'Changed a room',
  room_price_changed: 'Changed the price of {about}',
  room_archived: 'Removed a room',
  room_restored: 'Put back a room',
  room_deleted: 'Deleted a room removed 30 days ago',
  room_type_added: 'Added the room type {about}',
  room_type_changed: 'Changed the room type {about}',
  room_type_removed: 'Removed the room type {about}',
  room_type_restored: 'Put back the room type {about}',
  room_type_deleted: 'Deleted a room type removed 30 days ago',
  tv_paired: 'Connected a TV',
  tv_unpaired: 'Disconnected a TV',
  tv_replaced: 'Swapped a TV for another',
  tv_named: 'Named a TV',
  // The venue
  venue_created: 'Set up the venue',
  photo_added: 'Added a photo',
  photo_deleted: 'Deleted a photo removed 30 days ago',
  service_asked: 'Asked Amara for a service',
  hook_key_made: 'Made a booking link key',
  hook_key_stopped: 'Stopped a booking link key',
}

export function knownAction(action: string): boolean {
  return action in WORDS
}

const NOBODY: Record<string, string> = {
  room_price_changed: 'a room type',
  dish_added: 'a dish',
  dish_changed: 'a dish',
  dish_removed: 'a dish',
  dish_restored: 'a dish',
  department_changed: 'a department',
  department_pays_on: 'a department',
  department_pays_off: 'a department',
}

function jobWords(detail: string | null): string {
  return (detail && JOB_WORDS[detail as Job]?.toLowerCase()) || 'something else'
}

// "12" is Room 12; a place with a name of its own ("Terrace") stays as it is.
function place(room: string): string {
  return /^\d/.test(room) ? `Room ${room}` : room
}

// ===== 2. The sentence =========================================================
export function activityWords(
  line: ActivityLine,
  kind: 'hotel' | 'restaurant' = 'hotel',
  currency = 'NGN',
): string {
  // Somebody who changed their own job switched it themselves.
  let words =
    line.own && line.action === 'job_changed'
      ? 'Switched to {job}'
      : line.own && line.action === 'member_changed'
        ? 'Changed their own details'
        : (WORDS[line.action] ?? line.action.replace(/_/g, ' '))
  if (kind === 'restaurant' && /^room_(?!type|price)/.test(line.action))
    words = words.replace('room', 'screen')
  const someone = NOBODY[line.action] ?? (line.action.startsWith('room_type') ? '' : 'someone')
  words = words
    .replace('{about}', () => line.about ?? someone)
    .replace('{job}', () => jobWords(line.detail))
    .trim()
  words = words.charAt(0).toUpperCase() + words.slice(1)
  // "Took a payment of ₦5,000", "Added to a bill: ₦5,000".
  if (line.amount_minor !== null) {
    const money = formatPrice(line.amount_minor, currency)
    words = / a payment\b/.test(words)
      ? words.replace(' a payment', () => ` a payment of ${money}`)
      : `${words}: ${money}`
  }
  if (!line.room) return words
  return `${words}, ${kind === 'hotel' ? place(line.room) : line.room}`
}

// ===== 3. Who did it ===========================================================
export function activityActor(line: ActivityLine): string {
  if (line.actor) return line.actor
  if (line.action === 'concierge_asked' || line.action === 'opinion_dropped') return 'A guest'
  if (line.action.startsWith('booking_')) return 'Booking system'
  return 'Amara, by itself'
}
