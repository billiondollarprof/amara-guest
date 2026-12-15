// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/access.ts: the jobs at a venue, and what each one may do on the
 * screens (BUILD A.1).
 *
 * Why: Anthony, 2026-12-15. Owner and manager have admin access. A
 * supervisor sees everything and changes nothing, unless an admin gives
 * them admin access. Front desk works the desk. Kitchen, bar, storekeeper
 * and housekeeping get their own sides with the Inventory Tracker.
 *
 * Never: be the only guard. The database (20261215050000_jobs_access.sql)
 * decides the same things; this only keeps the screens honest.
 */

// ===== 1. The jobs ===========================================================
export type Job =
  | 'owner'
  | 'manager'
  | 'supervisor'
  | 'front_desk'
  | 'kitchen'
  | 'bar'
  | 'storekeeper'
  | 'housekeeping'

// The job's name in plain words, as staff say it.
export const JOB_WORDS: Record<Job, string> = {
  owner: 'Owner',
  manager: 'Manager',
  supervisor: 'Supervisor',
  front_desk: 'Front desk',
  kitchen: 'Kitchen',
  bar: 'Bar',
  storekeeper: 'Storekeeper',
  housekeeping: 'Housekeeping',
}

// ===== 2. What a job may do ==================================================
export type Access = {
  // Admin access: set up the venue, remove things, put them back.
  canEdit: boolean
  // Check in, check out, take payments, set the checkout day.
  canDesk: boolean
  // See guests, their stays, payments and Private Opinions.
  seesGuests: boolean
  // See everything, the team included: owner, manager, supervisor.
  seesAll: boolean
}

// ===== 2a. The four access ticks, each person's own (OPEN.md 45) ============
// Rhema's AccessTicks, studied: a job sets them, an admin may change each.
// The database keeps them and checks them (20261215090000_invite_ticks.sql).
export type Ticks = { desk: boolean; guests: boolean; all: boolean; admin: boolean }

export const TICK_WORDS: [keyof Ticks, string][] = [
  ['desk', 'Check guests in and out, and take payments'],
  ['guests', 'See guests, their stays and Private Opinions'],
  ['all', 'See everything, the team and the activity log too'],
  ['admin', 'Admin: set up the venue, invite staff, remove things'],
]

// The ticks a job starts with (private.job_ticks in the database).
export function jobTicks(job: Job): Ticks {
  const full = job === 'owner' || job === 'manager'
  return {
    desk: full || job === 'front_desk',
    guests: full || job === 'supervisor' || job === 'front_desk',
    all: full || job === 'supervisor',
    admin: full,
  }
}

// What a person may do, from their job and their ticks. The owner and
// managers always have everything; admin access includes everything;
// seeing everything includes the guests.
export function accessFromTicks(job: Job, ticks: Ticks): Access {
  const canEdit = job === 'owner' || job === 'manager' || ticks.admin
  const seesAll = canEdit || ticks.all
  return {
    canEdit,
    canDesk: canEdit || ticks.desk,
    seesGuests: seesAll || ticks.guests,
    seesAll,
  }
}

// From the job alone, plus admin access for a supervisor (before the ticks).
export function accessFor(job: Job, adminAccess: boolean): Access {
  const ticks = jobTicks(job)
  return accessFromTicks(job, {
    ...ticks,
    admin: ticks.admin || (job === 'supervisor' && adminAccess),
  })
}

// ===== 3. The team: who may change whom (20261215070000_team.sql) ===========
// Nobody is invited or made owner. Only the owner deals with managers.
export function jobsToGive(myJob: Job): Job[] {
  const all: Job[] = [
    'manager',
    'supervisor',
    'front_desk',
    'kitchen',
    'bar',
    'storekeeper',
    'housekeeping',
  ]
  return myJob === 'owner' ? all : all.filter((j) => j !== 'manager')
}

// May someone with admin access change, or take off, a person with this
// job? Never the owner, never themselves (the caller checks that), and a
// manager only by the owner.
// canEdit: whether the person asking has admin access (accessFromTicks).
export function mayManage(myJob: Job, canEdit: boolean, theirJob: Job): boolean {
  if (!canEdit) return false
  if (theirJob === 'owner') return false
  if (theirJob === 'manager') return myJob === 'owner'
  return true
}

// The job as the team list says it.
// Admin access on a job that does not carry it is said out loud.
export function jobLine(job: Job, adminAccess: boolean): string {
  return job !== 'owner' && job !== 'manager' && adminAccess
    ? `${JOB_WORDS[job]}, admin access`
    : JOB_WORDS[job]
}
