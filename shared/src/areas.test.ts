// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * areas.test.ts: the app's lists of areas and labels are the database's own.
 *
 * Why: a label only one side knows is a picture nobody can add.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import {
  AREA_SHOWS,
  PICTURE_LABELS,
  PICTURES_A_LABEL,
  TVS_IN_AN_AREA,
  USUAL_AREAS,
  labelsFor,
} from './areas'

const sql = (name: string) =>
  readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8')
const listed = (text: string, column: string) =>
  [...text.match(new RegExp(`check \\(${column} in\\s*\\(([^)]*)\\)`))![1]!.matchAll(/'(\w+)'/g)]
    .map((m) => m[1]!)
    .sort()

test('areas: the same kinds, names and limit as the database', () => {
  const db = sql('20261231090000_areas')
  expect(Object.keys(AREA_SHOWS).sort()).toEqual(listed(db, 'area'))
  for (const a of USUAL_AREAS) expect(db).toContain(`when '${a.kind}' then '${a.name}'`)
  expect(db).toContain(`else ${TVS_IN_AN_AREA} end`)
})

test('labels: the same labels and limit as the database', () => {
  const db = sql('20261231090100_picture_labels')
  expect([...Object.keys(PICTURE_LABELS), 'dish'].sort()).toEqual(listed(db, 'label'))
  expect(db).toContain(`>= ${PICTURES_A_LABEL} then`)
  expect(labelsFor('restaurant')).not.toContain('rooms')
  expect(labelsFor('hotel')).toHaveLength(9)
})
