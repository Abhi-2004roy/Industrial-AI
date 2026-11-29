import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import CompanyRepository from '../repositories/CompanyRepository.js';
import UserRepository from '../repositories/UserRepository.js';
import Document from '../models/Document.js';
import User from '../models/User.js';
import config from '../config/index.js';
import { sanitizeUserForResponse, deleteLocalUploadFile } from '../utils/filePaths.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  TooManyRequestsError,
} from '../utils/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '..', config.uploadPath);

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

/**
 * Permanently delete the caller's company (CEO only).
 *
 * Always removes every document (DB rows + local files). Then:
 * - `deleteAccounts === true`  → also delete every user of the company (files too).
 * - `deleteAccounts === false` → kick the other members (company:null, KICKED) and
 *   reset the CEO to a company-less NONE user, keeping all accounts intact.
 */
export async function deleteCompany(user, confirmName, deleteAccounts) {
  const company = await CompanyRepository.findById(user.company);
  if (!company) {
    throw new NotFoundError('Company not found');
  }

  const provided = String(confirmName || '').trim().toLowerCase();
  const expected = String(company.name || '').trim().toLowerCase();
  if (!provided || provided !== expected) {
    throw new BadRequestError('Company name does not match. Please type the exact company name to confirm.');
  }

  // 1. Remove every document + its local file for this company.
  const documents = await Document.find({ company: company._id }).select('fileName filePath');
  for (const doc of documents) {
    deleteLocalUploadFile(doc.fileName || doc.filePath, uploadsDir);
  }
  await Document.deleteMany({ company: company._id });

  // 2a. Also delete all accounts (and their avatar files).
  if (deleteAccounts === true) {
    const members = await User.find({ company: company._id }).select('avatar');
    for (const member of members) {
      deleteLocalUploadFile(member.avatar, uploadsDir);
    }
    await User.deleteMany({ company: company._id });
    await CompanyRepository.deleteById(company._id);
    return { deletedAccounts: true };
  }

  // 2b. Keep the accounts: kick the other members, reset the CEO to NONE.
  await User.updateMany(
    { company: company._id, _id: { $ne: user._id } },
    {
      $set: {
        company: null,
        role: 'EMPLOYEE',
        approvalStatus: 'KICKED',
        statusMessage: `The company "${company.name}" was deleted by the CEO.`,
        statusUpdatedBy: `CEO (${user.name})`,
      },
    }
  );

  await User.updateMany(
    { _id: user._id },
    {
      $set: {
        company: null,
        role: 'EMPLOYEE',
        approvalStatus: 'NONE',
        statusMessage: '',
        statusUpdatedBy: '',
      },
    }
  );

  await CompanyRepository.deleteById(company._id);

  const populatedCeo = await UserRepository.findByIdWithCompany(user._id);
  return { deletedAccounts: false, user: sanitizeUserForResponse(populatedCeo) };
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
  deleteCompany,
};
