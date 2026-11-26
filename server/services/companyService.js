import crypto from 'crypto';
import CompanyRepository from '../repositories/CompanyRepository.js';
import UserRepository from '../repositories/UserRepository.js';
import { sanitizeUserForResponse } from '../utils/filePaths.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  TooManyRequestsError,
} from '../utils/index.js';

// Unambiguous alphabet: excludes 0/O and 1/I to avoid transcription mistakes.
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 6;
const JOIN_WINDOW_MS = 24 * 60 * 60 * 1000;
const JOIN_MAX_ATTEMPTS = 3;

export function generateInviteCode() {
  const bytes = crypto.randomBytes(INVITE_CODE_LENGTH);
  let suffix = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    suffix += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
  }
  return `IAI-${suffix}`;
}

async function generateUniqueInviteCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateInviteCode();
    const existing = await CompanyRepository.findOne({ inviteCode: candidate });
    if (!existing) return candidate;
  }
  throw new AppError('Could not generate a unique invite code, please try again', 500);
}

/**
 * Count how many join attempts this user has recorded for a given company in
 * the trailing 24 hours. History is never deleted when a request is cancelled.
 */
export function countRecentJoinAttempts(user, companyId) {
  const history = user?.joinAttemptHistory || [];
  if (!history.length || !companyId) return 0;

  const cutoff = Date.now() - JOIN_WINDOW_MS;
  const targetCompanyId = companyId.toString();

  return history.filter((entry) => {
    const entryCompanyId = entry.company?._id?.toString?.() || entry.company?.toString?.();
    const attemptedAt = entry.attemptedAt ? new Date(entry.attemptedAt).getTime() : 0;
    return entryCompanyId === targetCompanyId && attemptedAt >= cutoff;
  }).length;
}

export function assertJoinRateLimit(user, companyId) {
  if (countRecentJoinAttempts(user, companyId) >= JOIN_MAX_ATTEMPTS) {
    throw new TooManyRequestsError(
      'Maximum 3 join requests per company in 24 hours reached. Please try again tomorrow.',
      'JOIN_LIMIT_EXCEEDED'
    );
  }
}

export async function createCompany({ name, createdBy = null }) {
  const trimmedName = String(name || '').trim();
  if (!trimmedName) {
    throw new BadRequestError('Company name is required');
  }

  const normalizedName = trimmedName.toLowerCase();
  const existing = await CompanyRepository.findByNormalizedName(normalizedName);
  if (existing) {
    throw new ConflictError('A company with this name already exists');
  }

  const inviteCode = await generateUniqueInviteCode();

  return CompanyRepository.create({
    name: trimmedName,
    normalizedName,
    inviteCode,
    createdBy,
  });
}

export async function findCompanyByInviteCode(inviteCode) {
  const company = await CompanyRepository.findByInviteCode(inviteCode);
  if (!company) {
    throw new NotFoundError('Invalid company invite code');
  }
  return company;
}

async function loadSanitizedUser(userId) {
  const populated = await UserRepository.findById(userId, { populate: 'company' });
  return sanitizeUserForResponse(populated);
}

/**
 * Promote an existing (company-less / pending / kicked) user to CEO by creating
 * a brand new company for them.
 */
export async function createCompanyForUser(user, companyName) {
  const company = await createCompany({ name: companyName });

  await UserRepository.updateById(user._id, {
    $set: {
      company: company._id,
      role: 'CEO',
      approvalStatus: 'APPROVED',
      statusMessage: '',
      statusUpdatedBy: '',
    },
  });

  await CompanyRepository.updateById(company._id, { createdBy: user._id });

  return loadSanitizedUser(user._id);
}

/**
 * Join (or switch to) a company by invite code. Enforces the 3x/24h anti-spam
 * limit and always appends to the join history.
 */
export async function joinCompanyByCode(user, inviteCode) {
  const company = await findCompanyByInviteCode(inviteCode);

  assertJoinRateLimit(user, company._id);

  await UserRepository.updateById(user._id, {
    $set: {
      company: company._id,
      role: 'EMPLOYEE',
      approvalStatus: 'PENDING',
      statusMessage: '',
      statusUpdatedBy: '',
    },
    $push: {
      joinAttemptHistory: { company: company._id, attemptedAt: new Date() },
    },
  });

  return loadSanitizedUser(user._id);
}

/**
 * Cancel a pending/current company request. Keeps the join history intact so
 * the 3x/24h limit cannot be bypassed by cancelling.
 */
export async function cancelJoinRequest(user) {
  await UserRepository.updateById(user._id, {
    $set: {
      company: null,
      approvalStatus: 'NONE',
      statusMessage: '',
      statusUpdatedBy: '',
    },
  });

  return loadSanitizedUser(user._id);
}

export default {
  generateInviteCode,
  countRecentJoinAttempts,
  assertJoinRateLimit,
  createCompany,
  findCompanyByInviteCode,
  createCompanyForUser,
  joinCompanyByCode,
  cancelJoinRequest,
};
