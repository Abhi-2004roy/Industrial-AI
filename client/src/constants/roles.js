/**
 * Role / approval-status helpers for the multi-tenant Company system.
 * Mirrors the backend guards documented in `mobile_app/PROGRESS.md`
 * (PART 1 BACKEND API CONTRACT).
 */

export const ROLES = {
  CEO: 'CEO',
  CFO: 'CFO',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
}

export const APPROVAL_STATUS = {
  APPROVED: 'APPROVED',
  PENDING: 'PENDING',
  REJECTED: 'REJECTED',
  KICKED: 'KICKED',
  NONE: 'NONE',
}

/** Highest authority first. */
export const ROLE_ORDER = ['CEO', 'CFO', 'MANAGER', 'EMPLOYEE']

/** Roles allowed to review pending join requests. */
export const REVIEWER_ROLES = ['CEO', 'CFO', 'MANAGER']

/** Slot caps enforced by the backend. */
export const ROLE_CAPS = { CEO: 1, CFO: 1, MANAGER: 2 }

const ROLE_META = {
  CEO: { badgeClass: 'bg-purple-100 text-purple-700', dotClass: 'bg-purple-500' },
  CFO: { badgeClass: 'bg-blue-100 text-blue-700', dotClass: 'bg-blue-500' },
  MANAGER: { badgeClass: 'bg-amber-100 text-amber-700', dotClass: 'bg-amber-500' },
  EMPLOYEE: { badgeClass: 'bg-slate-100 text-slate-700', dotClass: 'bg-slate-500' },
}

export function roleLabel(role) {
  return role || ''
}

export function roleBadgeClass(role) {
  return ROLE_META[role]?.badgeClass || 'bg-slate-100 text-slate-700'
}

export function roleDotClass(role) {
  return ROLE_META[role]?.dotClass || 'bg-slate-500'
}

/** CEO / CFO / MANAGER may upload & delete documents. */
export function canUploadDocuments(role) {
  return ['CEO', 'CFO', 'MANAGER'].includes(role)
}

/** Only CEO / CFO may view the analytics dashboard. */
export function canViewAnalytics(role) {
  return ['CEO', 'CFO'].includes(role)
}

/** Only CEO / CFO may change roles or kick members. */
export function canManageUsers(role) {
  return ['CEO', 'CFO'].includes(role)
}

/** CEO / CFO / MANAGER may approve or reject join requests. */
export function canReviewJoinRequests(role) {
  return REVIEWER_ROLES.includes(role)
}

/** A user with no company yet (approvalStatus === 'NONE') may join/create one. */
export function canJoinOrCreateCompany(approvalStatus) {
  return approvalStatus === 'NONE'
}

/**
 * Roles `actorRole` may assign to a member who currently holds `targetRole`.
 * Mirrors `PATCH /users/:userId/role` backend rules.
 */
export function assignableRoles(actorRole, targetRole) {
  if (!actorRole || !targetRole || targetRole === 'CEO') return []
  if (actorRole === 'CEO') return ['CFO', 'MANAGER', 'EMPLOYEE']
  if (actorRole === 'CFO') {
    if (targetRole === 'CFO') return []
    return ['MANAGER', 'EMPLOYEE']
  }
  return []
}

/** Whether `actorRole` may kick a member holding `targetRole`. */
export function canKickRole(actorRole, targetRole) {
  if (!actorRole || !targetRole || targetRole === 'CEO') return false
  if (actorRole === 'CEO') return ['CFO', 'MANAGER', 'EMPLOYEE'].includes(targetRole)
  if (actorRole === 'CFO') return ['MANAGER', 'EMPLOYEE'].includes(targetRole)
  return false
}
