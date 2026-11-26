import express from 'express'
import { userController } from '../controllers/index.js'
import { protect, requireApproved, requireRoles } from '../middlewares/index.js'

const router = express.Router()

router.use(protect)

router.get('/', requireApproved, userController.listUsers)

router.patch(
  '/:userId/role',
  requireApproved,
  requireRoles('CEO', 'CFO'),
  userController.changeRole
)

router.post(
  '/:userId/kick',
  requireApproved,
  requireRoles('CEO', 'CFO'),
  userController.kickUser
)

export default router
