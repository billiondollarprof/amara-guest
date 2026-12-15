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

export function accessFor(job: Job, adminAccess: boolean): Access {
  const canEdit = job === 'owner' || job === 'manager' || (job === 'supervisor' && adminAccess)
  return {
    canEdit,
    canDesk: canEdit || job === 'front_desk',
    seesGuests: canEdit || job === 'supervisor' || job === 'front_desk',
    seesAll: canEdit || job === 'supervisor',
  }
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
export function mayManage(myJob: Job, adminAccess: boolean, theirJob: Job): boolean {
  if (!accessFor(myJob, adminAccess).canEdit) return false
  if (theirJob === 'owner') return false
  if (theirJob === 'manager') return myJob === 'owner'
  return true
}

// The job as the team list says it.
export function jobLine(job: Job, adminAccess: boolean): string {
  return job === 'supervisor' && adminAccess ? 'Supervisor, admin access' : JOB_WORDS[job]
}
