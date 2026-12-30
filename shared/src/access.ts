// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/access.ts: the jobs at a venue, and what each one may do on the
 * screens (BUILD A.1).
 *
 * Why: Anthony, 2026-12-15. Manager and admin have admin access (2026-12-21:
 * there is no owner job; the owner and the MD are admins). A
 * supervisor sees everything and changes nothing, unless an admin gives
 * them admin access. Front desk works the desk. Kitchen, bar, storekeeper
 * and housekeeping get their own sides with the Inventory Tracker.
 *
 * Never: be the only guard. The database (20261215050000_jobs_access.sql)
 * decides the same things; this only keeps the screens honest.
 */

// ===== 1. The jobs ===========================================================
export type Job =
  | 'manager'
  | 'admin'
  | 'supervisor'
  | 'front_desk'
  | 'kitchen'
  | 'bar'
  | 'storekeeper'
  | 'housekeeping'

// The job's name in plain words, as staff say it.
export const JOB_WORDS: Record<Job, string> = {
  manager: 'Manager',
  admin: 'Admin',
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
  // See everything, the team included: admin, manager, supervisor.
  seesAll: boolean
  // Pair and name the TVs. Taking one off needs admin access.
  canPair: boolean
}

// ===== 2a. The five access ticks, each person's own (OPEN.md 45) ============
// Rhema's AccessTicks, studied: a job sets them, an admin may change each.
// The database keeps them and checks them (20261215090000_invite_ticks.sql, 20261230090000_pair_tick.sql).
export type Ticks = {
  desk: boolean
  guests: boolean
  all: boolean
  pair: boolean
  admin: boolean
}

export const TICK_WORDS: [keyof Ticks, string][] = [
  ['desk', 'Check guests in and out, and take payments'],
  ['guests', 'See guests, their stays and Private Opinions'],
  ['all', 'See everything, the team and the activity log too'],
  ['pair', 'Pair TVs'],
  ['admin', 'Admin: set up the venue, invite staff, remove things'],
]

// The jobs that always have every tick (20261215110000_register.sql).
export function hasEverything(job: Job): boolean {
  return job === 'manager' || job === 'admin'
}

// The ticks a job starts with (private.job_ticks in the database).
export function jobTicks(job: Job): Ticks {
  const full = hasEverything(job)
  return {
    desk: full || job === 'front_desk',
    guests: full || job === 'supervisor' || job === 'front_desk',
    all: full || job === 'supervisor',
    pair: full || job === 'front_desk',
    admin: full,
  }
}

// What a person may do, from their job and their ticks. Managers
// and admins always have everything; admin access includes everything;
// seeing everything includes the guests.
export function accessFromTicks(job: Job, ticks: Ticks): Access {
  const canEdit = hasEverything(job) || ticks.admin
  const seesAll = canEdit || ticks.all
  return {
    canEdit,
    canDesk: canEdit || ticks.desk,
    seesGuests: seesAll || ticks.guests,
    seesAll,
    canPair: canEdit || ticks.pair,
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
// There is no owner job. Only the top person deals with managers and
// admins: an admin, or whoever set the venue up (private.is_top,
// 20261221100000_no_owner.sql). top: whether this person is that one.
const TOP_ONLY: Job[] = ['manager', 'admin']

export function jobsToGive(myJob: Job, top: boolean = myJob === 'admin'): Job[] {
  const all: Job[] = [
    'manager',
    'admin',
    'supervisor',
    'front_desk',
    'kitchen',
    'bar',
    'storekeeper',
    'housekeeping',
  ]
  return top ? all : all.filter((j) => !TOP_ONLY.includes(j))
}

// The jobs a person may take for themselves (20261223140000_admin_place.sql):
// any they may give, the one they have, and the one they switched away from,
// so an admin working front desk can always come back.
export function jobsForMe(myJob: Job, top: boolean, homeJob: Job | null | undefined): Job[] {
  const give = jobsToGive(myJob, top)
  return jobsToGive('admin', true).filter((j) => give.includes(j) || j === myJob || j === homeJob)
}

// May someone with admin access change, or take off, a person with this
// job? Never themselves removed (the caller checks that), and a manager
// or an admin only by the top person.
// canEdit: whether the person asking has admin access (accessFromTicks).
export function mayManage(
  myJob: Job,
  canEdit: boolean,
  theirJob: Job,
  top: boolean = myJob === 'admin',
): boolean {
  if (!canEdit) return false
  if (TOP_ONLY.includes(theirJob)) return top
  return true
}

// The job as the team list says it.
// Admin access on a job that does not carry it is said out loud.
export function jobLine(job: Job, adminAccess: boolean): string {
  return !hasEverything(job) && adminAccess ? `${JOB_WORDS[job]}, admin access` : JOB_WORDS[job]
}
