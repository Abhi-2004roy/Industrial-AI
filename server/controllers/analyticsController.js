import analyticsService from '../services/analyticsService.js'
import { BadRequestError } from '../utils/index.js'

export const getMetrics = async (req, res, next) => {
  try {
    const metrics = await analyticsService.getMetrics(req.user.company)
    res.status(200).json({ success: true, data: metrics })
  } catch (err) {
    next(err)
  }
}

// GET /analytics/activity — company-scoped Team Activity feed (latest 5).
export const getRecentActivity = async (req, res, next) => {
  try {
    const activity = await analyticsService.getRecentActivity(req.user.company, 5)
    res.status(200).json({ success: true, data: activity })
  } catch (err) {
    next(err)
  }
}

export const analyzeDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new BadRequestError('PDF file is required')
    }

    if (req.file.mimetype !== 'application/pdf') {
      throw new BadRequestError('Only PDF files are supported')
    }

    const analysis = await analyticsService.analyzeDocument(req.file.buffer)

    res.status(200).json({
      success: true,
      data: analysis,
    })
  } catch (err) {
    next(err)
  }
}

export default {
  getMetrics,
  getRecentActivity,
  analyzeDocument,
}
