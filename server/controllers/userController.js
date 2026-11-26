import userService from '../services/userService.js'

export const listUsers = async (req, res, next) => {
  try {
    const overview = await userService.getCompanyOverview(req.user.company)
    res.status(200).json({ success: true, data: overview })
  } catch (err) {
    next(err)
  }
}

export const changeRole = async (req, res, next) => {
  try {
    const user = await userService.changeUserRole(
      req.user,
      req.params.userId,
      req.body.role
    )
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    next(err)
  }
}

export const kickUser = async (req, res, next) => {
  try {
    const user = await userService.kickUser(req.user, req.params.userId, req.body.message)
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    next(err)
  }
}

export default {
  listUsers,
  changeRole,
  kickUser,
}
