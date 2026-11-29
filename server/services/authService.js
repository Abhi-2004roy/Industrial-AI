import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BadRequestError,
  UnauthorizedError,
  NotFoundError,
  ConflictError,
} from '../utils/index.js';
import config from '../config/index.js';
import UserRepository from '../repositories/UserRepository.js';
import CompanyRepository from '../repositories/CompanyRepository.js';
import companyService from './companyService.js';
import { sanitizeUserForResponse, deleteLocalUploadFile } from '../utils/filePaths.js';
import { logger } from '../utils/index.js';
import { getDailyLoginWindowKey } from '../utils/dailyWindow.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '..', config.uploadPath);

export const generateTokens = (userId) => {
  const accessToken = jwt.sign({ id: userId }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
  const refreshToken = jwt.sign({ id: userId }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn,
  });

  return { accessToken, refreshToken };
};

export const register = async (userData) => {
  const { name, email, password, mode, companyName, inviteCode } = userData;

  const existingUser = await UserRepository.findByEmail(email);
  if (existingUser) {
    throw new ConflictError('User with this email already exists');
  }

  let user;

  if (mode === 'create') {
    // Founding member: creates the company and becomes its approved CEO.
    const company = await companyService.createCompany({ name: companyName });
    user = await UserRepository.create({
      name,
      email,
      password,
      role: 'CEO',
      approvalStatus: 'APPROVED',
      company: company._id,
    });
    await CompanyRepository.updateById(company._id, { createdBy: user._id });
  } else if (mode === 'join') {
    // Joins an existing company by invite code and awaits approval.
    const company = await companyService.findCompanyByInviteCode(inviteCode);
    user = await UserRepository.create({
      name,
      email,
      password,
      role: 'EMPLOYEE',
      approvalStatus: 'PENDING',
      company: company._id,
      joinAttemptHistory: [{ company: company._id, attemptedAt: new Date() }],
    });
  } else {
    // Company-less signup (legacy): user can create or join a company later.
    user = await UserRepository.create({
      name,
      email,
      password,
    });
  }

  const { accessToken, refreshToken } = generateTokens(user._id);
  await UserRepository.updateRefreshToken(user._id, refreshToken);

  const populatedUser = await UserRepository.findByIdWithCompany(user._id);

  return {
    user: sanitizeUserForResponse(populatedUser || user),
    accessToken,
    refreshToken,
  };
};

export const login = async (email, password) => {
  console.log('[authService.login] Attempting login with email:', email);
  
  const user = await UserRepository.findByEmail(email);
  console.log('[authService.login] Found user:', user ? { _id: user._id, email: user.email } : null);

  if (!user) {
    console.log('[authService.login] No user found for email:', email);
    throw new UnauthorizedError('Invalid credentials');
  }

  const passwordMatch = await user.matchPassword(password);
  console.log('[authService.login] Password match:', passwordMatch);
  
  if (!passwordMatch) {
    console.log('[authService.login] Password mismatch for email:', email);
    throw new UnauthorizedError('Invalid credentials');
  }

  // Company-scoped daily login counter (lazy reset at 00:01 IST). Only approved
  // members of a company are counted, and the counter lives on the Company
  // document so it survives Render free-tier sleeps (no cron / in-memory timer).
  const companyId = user.company?._id || user.company;
  if (companyId && user.approvalStatus === 'APPROVED') {
    const currentKey = getDailyLoginWindowKey();
    const company = await CompanyRepository.findById(companyId);
    if (company) {
      const isNewWindow = company.dailyLoginWindowKey !== currentKey;
      await CompanyRepository.updateById(company._id, {
        dailyLoginCount: isNewWindow ? 1 : (company.dailyLoginCount || 0) + 1,
        dailyLoginWindowKey: currentKey,
      });
    }
  }

  const { accessToken, refreshToken } = generateTokens(user._id);
  await UserRepository.updateRefreshToken(user._id, refreshToken);

  const sanitizedUser = sanitizeUserForResponse(user);
  console.log('[authService.login] Sanitized user:', sanitizedUser);

  return {
    user: sanitizedUser,
    accessToken,
    refreshToken,
  };
};

export const logout = async (userId) => {
  await UserRepository.updateRefreshToken(userId, null);
};

/**
 * Permanently delete the caller's own account (allowed for ANY approvalStatus).
 * An APPROVED CEO must delete their company first (see `companyService.deleteCompany`).
 * The user's local avatar file is removed best-effort before the document.
 */
export const deleteAccount = async (user) => {
  if (user.role === 'CEO' && user.approvalStatus === 'APPROVED' && user.company) {
    throw new BadRequestError(
      'As CEO, please use Delete Company in Settings to delete your company first.'
    );
  }

  deleteLocalUploadFile(user.avatar, uploadsDir);
  await UserRepository.deleteById(user._id);
};

export const recordLogin = async (userId, platform = 'web') => {
  const lastLoginPlatform = platform === 'mobile' ? 'mobile' : 'web';
  return UserRepository.updateById(userId, {
    lastLoginAt: new Date(),
    lastLoginPlatform,
  });
};

export const refreshToken = async (token) => {
  if (!token) {
    throw new UnauthorizedError('Refresh token is required');
  }

  const decoded = jwt.verify(token, config.jwt.refreshSecret);
  const user = await UserRepository.findByRefreshToken(token);

  if (!user || user._id.toString() !== decoded.id) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id);
  await UserRepository.updateRefreshToken(user._id, newRefreshToken);

  return { accessToken, refreshToken: newRefreshToken };
};

export const getCurrentUser = async (userId) => {
  const user = await UserRepository.findByIdWithCompany(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }
  return sanitizeUserForResponse(user);
};

export const updateProfile = async (userId, updateData) => {
  const allowedFields = ['name', 'email', 'department'];
  const sanitizedUpdate = {};
  for (const field of allowedFields) {
    if (updateData[field] !== undefined) {
      sanitizedUpdate[field] = updateData[field];
    }
  }

  const { email } = sanitizedUpdate;
  if (email) {
    const existingUser = await UserRepository.findOne({ email, _id: { $ne: userId } });
    if (existingUser) {
      throw new ConflictError('Email already in use');
    }
  }

  const user = await UserRepository.updateById(userId, sanitizedUpdate);
  const populatedUser = await UserRepository.findByIdWithCompany(user._id);
  return sanitizeUserForResponse(populatedUser || user);
};

export const generateVerificationToken = async (userId) => {
  const verificationToken = crypto.randomBytes(32).toString('hex');
  const emailVerificationToken = crypto
    .createHash('sha256')
    .update(verificationToken)
    .digest('hex');
  
  const emailVerificationExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

  await UserRepository.updateById(userId, {
    emailVerificationToken,
    emailVerificationExpire,
  });

  return verificationToken;
};

export const verifyEmail = async (token) => {
  const emailVerificationToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');

  const user = await UserRepository.findOne({
    emailVerificationToken,
    emailVerificationExpire: { $gt: Date.now() },
  });

  if (!user) {
    throw new BadRequestError('Invalid or expired verification token');
  }

  await UserRepository.updateById(user._id, {
    isEmailVerified: true,
    emailVerificationToken: undefined,
    emailVerificationExpire: undefined,
  });

  return { message: 'Email verified successfully' };
};

export const generateResetPasswordToken = async (email) => {
  const user = await UserRepository.findByEmail(email);
  if (!user) {
    throw new NotFoundError('User not found with this email');
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetPasswordToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');
  
  const resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

  await UserRepository.updateById(user._id, {
    resetPasswordToken,
    resetPasswordExpire,
  });

  return resetToken;
};

export const resetPassword = async (token, newPassword) => {
  const resetPasswordToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');

  const user = await UserRepository.findOne({
    resetPasswordToken,
    resetPasswordExpire: { $gt: Date.now() },
  });

  if (!user) {
    throw new BadRequestError('Invalid or expired reset token');
  }

  user.password = newPassword;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  return { message: 'Password reset successfully' };
};

export default {
  register,
  login,
  logout,
  deleteAccount,
  recordLogin,
  refreshToken,
  getCurrentUser,
  updateProfile,
  generateVerificationToken,
  verifyEmail,
  generateResetPasswordToken,
  resetPassword,
};
