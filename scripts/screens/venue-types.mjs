// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * venue-types.mjs: the adding rooms and the room types and prices checks,
 * run by venue.mjs as the owner on the Rooms screen. Kept apart so venue.mjs stays under 500
 * lines.
 *
 * Needs: the page on Rooms, rooms 101 to 112 added as Deluxe and Garden
 * Suite as Garden View (types made while adding rooms), the stand-in database
 * from venue.mjs (db.types, db.rooms), and venue.mjs's check and shot.
 */

import { asking } from './lib.mjs'

// Adding rooms: a run, one room, a duplicate; each with its room type,
// picked or made on the spot with its price (OPEN 62).
export async function addRoomChecks({ page, db, check, shot }) {
  // A run of rooms.
  await page.getByLabel('From').fill('120')
  await page.getByLabel('To').fill('101')
  await page.getByRole('button', { name: 'Add rooms' }).click()
  check(
    await page
      .locator('main [role=alert]')
      .innerText()
      .then((t) => t.includes('after the first')),
    'a backwards run is refused',
  )
  await page.getByLabel('From').fill('101')
  await page.getByLabel('To').fill('112')
  await page.getByLabel('Floor', { exact: true }).fill('1')
  // The room type comes with the rooms (OPEN 62): never a hotel room without.
  const alertSays = (words) =>
    page
      .locator('main [role=alert]')
      .innerText()
      .then((t) => t.includes(words))
  await page.getByRole('button', { name: 'Add rooms' }).click()
  check(await alertSays('pick the room type'), 'rooms with no type are refused')
  check(db.rooms.length === 0, 'nothing saved without a type')
  await page
    .getByRole('group', { name: 'Room type', exact: true })
    .getByRole('button', { name: 'Deluxe' })
    .click()
  await page.getByRole('button', { name: 'Add rooms' }).click()
  check(await alertSays('Deluxe its price'), 'a new type needs its price')
  check(db.types.length === 0, 'no type saved without its price')
  await page.locator('#add-type-price').fill('65,000')
  await shot('v2a-add-rooms-type')
  await page.getByRole('button', { name: 'Add rooms' }).click()
  await page.getByText('12 rooms added.').waitFor()
  check(db.rooms.length === 12, '12 rooms saved in one go')
  const deluxe = db.types.find((t) => t.name === 'Deluxe')
  check(deluxe?.price_minor === 6500000, 'Deluxe is saved for the hotel at ₦65,000')
  check(
    db.rooms.every((r) => r.room_type_id === deluxe?.id),
    'every room of the run is Deluxe',
  )
  check(
    (await page.getByRole('button', { name: /^101/ }).innerText()).includes('Deluxe'),
    'the room shows its type',
  )
  check(
    (await page.locator('main').innerText()).includes('Deluxe, ₦65,000 a night.'),
    'the type stays picked, with its price, for the next rooms',
  )
  check(
    (await page.getByRole('heading', { name: /Your rooms/ }).innerText()).includes('12'),
    'the list shows 12',
  )

  // One room, on a floor picked with one tap.
  await page.getByRole('radio', { name: 'One room' }).click()
  await page.getByLabel('Room number or name').fill('Garden Suite')
  // A type the list does not have: Other, its name and its price.
  await page
    .getByRole('group', { name: 'Room type', exact: true })
    .getByRole('button', { name: 'Other' })
    .click()
  await page.getByLabel('Name of the room type').fill('  Garden   View ')
  await page.locator('#add-type-price').fill('120000')
  check(
    (await page.getByRole('button', { name: '1', exact: true }).getAttribute('aria-pressed')) ===
      'true',
    'the floor just used stays picked for the next room',
  )
  await page.getByRole('button', { name: 'Add room', exact: true }).click()
  await page.getByText('Garden Suite added.').waitFor()
  check(db.rooms.at(-1)?.floor === '1', 'the picked floor is saved with the room')
  const garden = db.types.find((t) => t.name === 'Garden View')
  check(
    garden?.price_minor === 12000000 && db.rooms.at(-1)?.room_type_id === garden.id,
    'Other makes a new type for the hotel, name tidied, and the room has it',
  )
  check(
    (await page
      .getByRole('group', { name: 'Room type', exact: true })
      .getByRole('button', { name: 'Garden View' })
      .getAttribute('aria-pressed')) === 'true',
    'the new type is now one tap in the list',
  )

  // A duplicate is refused in plain words.
  await page.getByLabel('Room number or name').fill('garden suite')
  await page.getByRole('button', { name: 'Add room', exact: true }).click()
  check(
    await page
      .locator('main [role=alert]')
      .innerText()
      .then((t) => t.includes('already in use')),
    'a duplicate room is refused',
  )
  check(db.types.length === 2, 'a refused room never makes its type twice')
}

export async function roomTypeChecks({ page, db, check, shot }) {
  // Room types and their prices.
  const types = page.getByRole('region', { name: 'Room types and prices' })
  const type = (name) => db.types.find((t) => t.name === name)
  check(
    (await types.innerText()).includes('₦65,000 a night') &&
      (await types.innerText()).includes('Garden View'),
    'the types made while adding rooms are listed with their prices',
  )
  await types.getByRole('button', { name: 'Standard' }).click()
  await types.getByLabel(/Price a night/).fill('45,000')
  await types.getByRole('button', { name: 'Add room type' }).click()
  await page.getByText('Standard added, ₦45,000 a night.').waitFor()
  check(
    type('Standard')?.price_minor === 4500000,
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
  check(db.types.length === 4, 'nothing was saved for the refused tries')

  // A room takes its type.
  if (await page.getByRole('button', { name: 'Back to your rooms' }).isVisible())
    await page.getByRole('button', { name: 'Back to your rooms' }).click()
  await page.getByRole('button', { name: /^101/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Suite' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  check(
    db.rooms.find((r) => r.number === '101').room_type_id === type('Suite').id,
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
    type('Suite').price_minor === 12000000 &&
      (await types.innerText()).includes('₦120,000 a night'),
    'a price is changed',
  )
  await shot('v3b-room-types')
  // An unused type is removed after asking.
  await types.getByRole('button', { name: /Standard/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await asking(page).getByRole('button', { name: 'Cancel' }).click()
  check(!type('Standard').archived_at, 'Cancel removes nothing')
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await asking(page).getByRole('button', { name: 'Remove Standard' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  check(
    !!type('Standard').archived_at &&
      !(await types.getByRole('list').innerText()).includes('Standard'),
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
