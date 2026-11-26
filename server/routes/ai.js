import express from 'express'
import aiController from '../controllers/aiController.js'
import { protect, requireApproved } from '../middlewares/index.js'

const router = express.Router()

// All routes require an approved company member.
router.use(protect)

router.post('/chat', requireApproved, aiController.chatWithAI)

export default router
