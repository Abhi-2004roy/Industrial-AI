import type { ApiRole } from '@/services/api';

/**
 * Company role helpers shared by the drawer, documents/upload/analytics guards
 * and the Users management screen. Mirrors the backend's `requireRoles` guards
 * (see `mobile_app/PROGRESS.md` → "PART 1 BACKEND API CONTRACT").
 */

export type Role = ApiRole;

export const ROLES: Role[] = ['CEO', 'CFO', 'MANAGER', 'EMPLOYEE'];

/** Display order (CEO → CFO → MANAGER → EMPLOYEE), matching the backend sort. */
export const ROLE_ORDER: Record<Role, number> = {
  CEO: 0,
  CFO: 1,
  MANAGER: 2,
  EMPLOYEE: 3,
};

/** Fixed brand colors per role — legible on both light and dark surfaces. */
export const ROLE_META: Record<Role, { label: string; color: string }> = {
  CEO: { label: 'CEO', color: '#ef4444' },
  CFO: { label: 'CFO', color: '#f97316' },
  MANAGER: { label: 'MANAGER', color: '#3b82f6' },
  EMPLOYEE: { label: 'EMPLOYEE', color: '#22c55e' },
};

export function roleLabel(role?: string | null): string {
  if (!role) return 'EMPLOYEE';
  return ROLE_META[role as Role]?.label ?? role.toUpperCase();
}

export function roleColor(role?: string | null): string {
  if (!role) return ROLE_META.EMPLOYEE.color;
  return ROLE_META[role as Role]?.color ?? '#64748b';
}

// --- Feature permissions (mirror the backend guards) -----------------------

/** `POST /documents/upload` + `DELETE /documents/:id` → requireRoles(CEO, CFO, MANAGER). */
export function canUploadDocuments(role?: string | null): boolean {
  return role === 'CEO' || role === 'CFO' || role === 'MANAGER';
}

/** Analytics screen (metrics + PDF analysis) → requireRoles(CEO, CFO). */
export function canViewAnalytics(role?: string | null): boolean {
  return role === 'CEO' || role === 'CFO';
}

/** Role changes + kicks → requireRoles(CEO, CFO). */
export function canManageUsers(role?: string | null): boolean {
  return role === 'CEO' || role === 'CFO';
}

/** Approve/reject join requests → requireRoles(CEO, CFO, MANAGER). */
export function canReviewJoinRequests(role?: string | null): boolean {
  return role === 'CEO' || role === 'CFO' || role === 'MANAGER';
}

// --- Per-target action permissions -----------------------------------------

/** Roles the actor may assign to the given target, or `[]` when not allowed. */
export function assignableRoles(actor: Role, target: Role): Role[] {
  if (actor === 'CEO') {
    // CEO may promote anyone except themselves to CFO/MANAGER/EMPLOYEE.
    return target === 'CEO' ? [] : ['CFO', 'MANAGER', 'EMPLOYEE'];
  }
  if (actor === 'CFO') {
    // CFO may only re-assign MANAGER/EMPLOYEE and never touch a CEO/CFO.
    return target === 'MANAGER' || target === 'EMPLOYEE' ? ['MANAGER', 'EMPLOYEE'] : [];
  }
  return [];
}

/** Whether the actor may kick the given target role. */
export function canKickRole(actor: Role, target: Role): boolean {
  if (actor === 'CEO') return target !== 'CEO';
  if (actor === 'CFO') return target === 'MANAGER' || target === 'EMPLOYEE';
  return false;
}
