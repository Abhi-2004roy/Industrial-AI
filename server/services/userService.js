import User from '../models/User.js';
import CompanyRepository from '../repositories/CompanyRepository.js';
import { sanitizeUserForResponse } from '../utils/filePaths.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/index.js';

const ROLE_ORDER = { CEO: 0, CFO: 1, MANAGER: 2, EMPLOYEE: 3 };
const ASSIGNABLE_ROLES = ['CFO', 'MANAGER', 'EMPLOYEE'];
const MAX_MANAGERS = 2;

/**
 * Company overview: the company identity plus every APPROVED member, sorted by
 * role rank (CEO -> CFO -> MANAGER -> EMPLOYEE).
 */
export async function getCompanyOverview(companyId) {
  const [company, members] = await Promise.all([
    CompanyRepository.findById(companyId),
    User.find({ company: companyId, approvalStatus: 'APPROVED' }),
  ]);

  const users = members
    .map((member) => sanitizeUserForResponse(member))
    .sort((a, b) => (ROLE_ORDER[a.role] ?? 99) - (ROLE_ORDER[b.role] ?? 99));

  return {
    company: company
      ? { _id: company._id, name: company.name, inviteCode: company.inviteCode }
      : null,
    users,
  };
}

async function findApprovedMember(actor, targetId) {
  const target = await User.findOne({ _id: targetId, company: actor.company });
  if (!target || target.approvalStatus !== 'APPROVED') {
    throw new NotFoundError('Approved member not found in your company');
  }
  return target;
}

/**
 * Change a member's role, enforcing the strict company caps:
 * max 1 CEO, max 1 CFO, max 2 MANAGERs. A second CEO can never be assigned.
 */
export async function changeUserRole(actor, targetId, newRole) {
  if (!ASSIGNABLE_ROLES.includes(newRole)) {
    throw new BadRequestError('Role must be one of CFO, MANAGER or EMPLOYEE');
  }

  const target = await findApprovedMember(actor, targetId);

  if (target._id.toString() === actor._id.toString()) {
    throw new BadRequestError('You cannot change your own role');
  }

  if (target.role === 'CEO') {
    throw new ForbiddenError('The CEO role cannot be modified');
  }

  if (actor.role === 'CFO') {
    if (target.role === 'CFO') {
      throw new ForbiddenError('A CFO cannot modify another CFO');
    }
    if (!['MANAGER', 'EMPLOYEE'].includes(newRole)) {
      throw new ForbiddenError('A CFO can only assign the MANAGER or EMPLOYEE role');
    }
  }

  if (newRole === 'CFO') {
    const otherCfos = await User.countDocuments({
      company: actor.company,
      approvalStatus: 'APPROVED',
      role: 'CFO',
      _id: { $ne: target._id },
    });
    if (otherCfos >= 1) {
      throw new ConflictError('This company already has a CFO');
    }
  }

  if (newRole === 'MANAGER') {
    const otherManagers = await User.countDocuments({
      company: actor.company,
      approvalStatus: 'APPROVED',
      role: 'MANAGER',
      _id: { $ne: target._id },
    });
    if (otherManagers >= MAX_MANAGERS) {
      throw new ConflictError('This company already has the maximum of 2 Managers');
    }
  }

  target.role = newRole;
  await target.save();

  return sanitizeUserForResponse(target);
}

/**
 * Kick an approved member. CEO may kick CFO/MANAGER/EMPLOYEE; a CFO may only
 * kick MANAGER/EMPLOYEE. The company reference is kept so the kicked user can
 * still see the reason until they cancel/switch.
 */
export async function kickUser(actor, targetId, message) {
  const trimmedMessage = String(message ?? '').trim();
  if (trimmedMessage.length < 3) {
    throw new BadRequestError('A kick message of at least 3 characters is required');
  }

  const target = await findApprovedMember(actor, targetId);

  if (target._id.toString() === actor._id.toString()) {
    throw new ForbiddenError('You cannot kick yourself');
  }

  if (actor.role === 'CFO' && !['MANAGER', 'EMPLOYEE'].includes(target.role)) {
    throw new ForbiddenError('A CFO can only kick Managers or Employees');
  }

  target.approvalStatus = 'KICKED';
  target.role = 'EMPLOYEE';
  target.statusMessage = trimmedMessage;
  target.statusUpdatedBy = `${actor.role} (${actor.name})`;
  await target.save();

  return sanitizeUserForResponse(target);
}

export default {
  getCompanyOverview,
  changeUserRole,
  kickUser,
};
