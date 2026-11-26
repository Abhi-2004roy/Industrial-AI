import express from 'express'
import { protect, requireApproved, requireRoles } from '../middlewares/index.js'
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
  documentController.uploadDocument
)

router.get('/', protect, requireApproved, documentController.getDocuments)

router.get('/:id', protect, requireApproved, documentController.getDocumentById)

router.delete(
  '/:id',
  protect,
  requireApproved,
  requireRoles('CEO', 'CFO', 'MANAGER'),
  documentController.deleteDocument
)

// Profile image stays available to any authenticated user.
router.post(
  '/profile-image',
  protect,
  upload.single('image'),
  documentController.uploadProfileImage
)

export default router
