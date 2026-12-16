// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * venue-types.mjs: the room types and prices checks, run by venue.mjs as
 * the owner on the Rooms screen. Kept apart so venue.mjs stays under 500
 * lines.
 *
 * Needs: the page on Rooms, rooms 101 to 112 added, the stand-in database
 * from venue.mjs (db.types, db.rooms), and venue.mjs's check and shot.
 */

import { asking } from './lib.mjs'

export async function roomTypeChecks({ page, db, check, shot }) {
  // Room types and their prices.
  const types = page.getByRole('region', { name: 'Room types and prices' })
  check(
    (await types.innerText()).includes('No room types yet. Add each kind of room'),
    'no room types yet says what to do',
  )
  await types.getByRole('button', { name: 'Standard' }).click()
  await types.getByLabel(/Price a night/).fill('45,000')
  await types.getByRole('button', { name: 'Add room type' }).click()
  await page.getByText('Standard added, ₦45,000 a night.').waitFor()
  check(
    db.types[0]?.name === 'Standard' && db.types[0]?.price_minor === 4500000,
    'a type is added with one tap and its price kept in kobo',
  )
  check(
    (await types.getByRole('button', { name: 'Standard', exact: true }).count()) === 0,
    'a type already added is not offered again',
  )
  await types.getByRole('button', { name: 'Suite' }).click()
  await types.getByLabel(/Price a night/).fill('lots')
  await types.getByRole('button', { name: 'Add room type' }).click()
  check(
    (await types.getByRole('alert').innerText()).includes('as a number'),
    'a price that is not a number is refused',
  )
  await types.getByLabel(/Price a night/).fill('')
  await types.getByRole('button', { name: 'Add room type' }).click()
  await page.getByText('Suite added, No price yet.').waitFor()
  await types.getByRole('button', { name: 'Other' }).click()
  await types.getByLabel('Name of the room type').fill('  standard ')
  await types.getByRole('button', { name: 'Add room type' }).click()
  check(
    (await types.getByRole('alert').innerText()).includes('already here'),
    'a type with the same name is refused',
  )
  check(db.types.length === 2, 'nothing was saved for the refused tries')

  // A room takes its type.
  if (await page.getByRole('button', { name: 'Back to your rooms' }).isVisible())
    await page.getByRole('button', { name: 'Back to your rooms' }).click()
  await page.getByRole('button', { name: /^101/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Suite' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  check(
    db.rooms.find((r) => r.number === '101').room_type_id === db.types[1].id,
    'a room is given its type',
  )
  check(
    (await page.getByRole('button', { name: /^101/ }).first().innerText()).includes('Suite') &&
      (await types.innerText()).includes('1 room'),
    'the room shows its type, and the type counts its room',
  )
  // A type in use cannot be removed; its price can change.
  await types.getByRole('button', { name: /Suite/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  check(
    (await page.getByRole('dialog').getByRole('alert').innerText()).includes(
      '1 room is Suite. Give it another type first.',
    ),
    'a type rooms still use cannot be removed',
  )
  await page.getByRole('dialog').getByLabel('Price a night (₦)').fill('120000')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  check(
    db.types[1].price_minor === 12000000 && (await types.innerText()).includes('₦120,000 a night'),
    'a price is changed',
  )
  await shot('v3b-room-types')
  // An unused type is removed after asking.
  await types.getByRole('button', { name: /Standard/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await asking(page).getByRole('button', { name: 'Cancel' }).click()
  check(!db.types[0].archived_at, 'Cancel removes nothing')
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await asking(page).getByRole('button', { name: 'Remove Standard' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  check(
    !!db.types[0].archived_at && !(await types.getByRole('list').innerText()).includes('Standard'),
    'Remove takes the type off the list, kept as archived',
  )
  check(
    (await types.getByRole('button', { name: 'Standard' }).count()) === 1,
    'a removed name is offered again',
  )
  await page.reload()
  await page.getByRole('region', { name: 'Room types and prices' }).waitFor()
  check(
    (await types.innerText()).includes('₦120,000 a night') &&
      (await page.getByRole('button', { name: /^101/ }).first().innerText()).includes('Suite'),
    'after a refresh the types, prices and the room type are still there',
  )
}
