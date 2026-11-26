import express from 'express'
import { companyController } from '../controllers/index.js'
import { protect } from '../middlewares/index.js'

const router = express.Router()

// Available to ANY authenticated user (regardless of approvalStatus): used by
// PENDING / REJECTED / KICKED / NONE users to cancel, join or create a company.
router.use(protect)

router.post('/cancel-request', companyController.cancelRequest)

router.post('/join-by-code', companyController.joinByCode)

router.post('/create', companyController.create)

export default router
