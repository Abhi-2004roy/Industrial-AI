import express from 'express'
import { notificationController } from '../controllers/index.js'
import { protect, requireApproved, requireRoles } from '../middlewares/index.js'

const router = express.Router()

router.use(protect)

router.get('/', requireApproved, notificationController.listNotifications)

router.patch(
  '/requests/:userId',
  requireApproved,
  requireRoles('CEO', 'CFO', 'MANAGER'),
  notificationController.resolveJoinRequest
)

export default router
