import express from 'express'
import authRouter from './auth.js'
import documentRouter from './documents.js'
import aiRouter from './ai.js'
import analyticsRouter from './analytics.js'
import companiesRouter from './companies.js'
import notificationsRouter from './notifications.js'
import usersRouter from './users.js'

const router = express.Router()

router.use('/auth', authRouter)
router.use('/documents', documentRouter)
router.use('/ai', aiRouter)
router.use('/analytics', analyticsRouter)
router.use('/companies', companiesRouter)
router.use('/notifications', notificationsRouter)
router.use('/users', usersRouter)

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is up and running!',
    timestamp: new Date().toISOString(),
  })
})

export default router;
