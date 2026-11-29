import fs from 'fs'
import path from 'path'

/**
 * Normalize a stored upload reference to a web-safe `/uploads/<filename>` path.
 * Handles legacy absolute OS paths and bare filenames.
 */
export function normalizeStoredUploadPath(value) {
  if (!value) return value
  if (value.startsWith('http://') || value.startsWith('https://')) return value
  if (value.startsWith('/uploads/')) return value

  const fileName = value.split(/[/\\]/).pop()
  return fileName ? `/uploads/${fileName}` : value
}

export function getUploadFileName(storedPath) {
  if (!storedPath) return ''
  return storedPath.split(/[/\\]/).pop() || ''
}

export function resolveUploadAbsolutePath(storedPath, uploadsDir) {
  const fileName = getUploadFileName(storedPath)
  return fileName ? path.join(uploadsDir, fileName) : null
}

/**
 * Best-effort removal of a locally-stored upload (avatar, document, ...).
 * Never throws: missing files / permission errors are ignored so a deletion
 * request always succeeds even when the file is already gone.
 */
export function deleteLocalUploadFile(storedPath, uploadsDir) {
  try {
    const absolutePath = resolveUploadAbsolutePath(storedPath, uploadsDir)
    if (absolutePath && fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath)
    }
  } catch {
    // Ignore ENOENT and any other unlink failure.
  }
}

export function sanitizeUserForResponse(user) {
  if (!user) return user

  const plainUser = typeof user.toObject === 'function' ? user.toObject() : { ...user }

  delete plainUser.password
  delete plainUser.refreshToken
  delete plainUser.resetPasswordToken
  delete plainUser.resetPasswordExpire
  delete plainUser.emailVerificationToken
  delete plainUser.emailVerificationExpire
  // Never expose the anti-sabotage join history to clients.
  delete plainUser.joinAttemptHistory

  if (plainUser.avatar) {
    plainUser.avatar = normalizeStoredUploadPath(plainUser.avatar)
  }

  // Expose a minimal company shape. The invite code is only returned to
  // approved members; the name is included when the company is populated.
  const company = plainUser.company
  if (company && typeof company === 'object' && company._id) {
    const safeCompany = { _id: company._id }
    if (company.name) safeCompany.name = company.name
    if (plainUser.approvalStatus === 'APPROVED' && company.inviteCode) {
      safeCompany.inviteCode = company.inviteCode
    }
    plainUser.company = safeCompany
  } else if (company) {
    plainUser.company = { _id: company }
  } else {
    plainUser.company = null
  }

  return plainUser
}
