import notificationService from '../services/notificationService.js'

export const listNotifications = async (req, res, next) => {
  try {
    const feed = await notificationService.listNotifications(req.user)
    res.status(200).json({ success: true, data: feed })
  } catch (err) {
    next(err)
  }
}

export const resolveJoinRequest = async (req, res, next) => {
  try {
    const { action, message } = req.body
    const user = await notificationService.resolveJoinRequest(
      req.user,
      req.params.userId,
      action,
      message
    )
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    next(err)
  }
}

export default {
  listNotifications,
  resolveJoinRequest,
}
