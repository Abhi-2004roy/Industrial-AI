import express from 'express'
import { protect, requireApproved, requireRoles, logActivity } from '../middlewares/index.js'
import { upload } from '../middlewares/upload.js'
import { documentController } from '../controllers/index.js'

const router = express.Router()

// Upload / delete are restricted to company leadership roles.
router.post(
  '/upload',
  protect,
  requireApproved,
  requireRoles('CEO', 'CFO', 'MANAGER'),
  upload.single('file'),
  logActivity({
    action: 'upload_document',
    resourceType: 'document',
    getMetadata: (req) => ({ title: req.body?.title || req.file?.originalname }),
  }),
  documentController.uploadDocument
)

router.get('/', protect, requireApproved, documentController.getDocuments)

router.get('/:id', protect, requireApproved, documentController.getDocumentById)

router.delete(
  '/:id',
  protect,
  requireApproved,
  requireRoles('CEO', 'CFO', 'MANAGER'),
  logActivity({
    action: 'delete_document',
    resourceType: 'document',
    getResourceId: (req) => req.params.id,
  }),
  documentController.deleteDocument
)

// Profile image stays available to any authenticated user.
router.post(
  '/profile-image',
  protect,
  upload.single('image'),
  logActivity({ action: 'update_profile_image', resourceType: 'user' }),
  documentController.uploadProfileImage
)

export default router
