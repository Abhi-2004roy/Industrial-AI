import Document from '../models/Document.js';
import User from '../models/User.js';
import { normalizeStoredUploadPath, sanitizeUserForResponse } from '../utils/filePaths.js';
import { BadRequestError, NotFoundError } from '../utils/index.js';

const REVIEWER_ROLES = ['CEO', 'CFO', 'MANAGER'];
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

/**
 * Notification feed.
 * - All approved company roles receive document uploads from the last 12 hours
 *   inside `items` (sorted newest first).
 * - Reviewer roles (CEO/CFO/MANAGER) also receive pending join requests.
 */
export async function listNotifications(user) {
  const since = new Date(Date.now() - TWELVE_HOURS_MS);

  const recentDocs = await Document.find({
    company: user.company,
    createdAt: { $gte: since },
  })
    .sort({ createdAt: -1 })
    .populate('uploader', 'name')
    .select('title uploader createdAt')
    .lean();

  const items = recentDocs.map((doc) => ({
    id: String(doc._id),
    type: 'document_upload',
    title: 'A new document uploaded',
    documentTitle: doc.title,
    uploadedBy: doc.uploader?.name || undefined,
    createdAt: doc.createdAt,
  }));

  if (!REVIEWER_ROLES.includes(user.role)) {
    return { pendingRequests: [], items };
  }

  const pending = await User.find({
    company: user.company,
    approvalStatus: 'PENDING',
  })
    .select('name email avatar createdAt')
    .lean();

  const pendingRequests = pending.map((entry) => ({
    _id: entry._id,
    name: entry.name,
    email: entry.email,
    avatar: entry.avatar ? normalizeStoredUploadPath(entry.avatar) : (entry.avatar || ''),
    createdAt: entry.createdAt,
  }));

  return { pendingRequests, items };
}

/**
 * Approve or reject a pending join request from the same company.
 */
export async function resolveJoinRequest(actor, targetId, action, message) {
  const target = await User.findOne({
    _id: targetId,
    company: actor.company,
    approvalStatus: 'PENDING',
  });

  if (!target) {
    throw new NotFoundError('Pending join request not found in your company');
  }

  if (action === 'approve') {
    target.approvalStatus = 'APPROVED';
    target.role = 'EMPLOYEE';
    target.statusMessage = '';
  } else if (action === 'reject') {
    target.approvalStatus = 'REJECTED';
    target.statusMessage = (message || 'Your join request was declined.').trim();
    target.statusUpdatedBy = `${actor.role} (${actor.name})`;
  } else {
    throw new BadRequestError("action must be either 'approve' or 'reject'");
  }

  await target.save();

  return sanitizeUserForResponse(target);
}

export default {
  listNotifications,
  resolveJoinRequest,
};
