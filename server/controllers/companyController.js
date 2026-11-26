import companyService from '../services/companyService.js'

const JOINT_LIMIT_CODE = 'JOIN_LIMIT_EXCEEDED'

export const cancelRequest = async (req, res, next) => {
  try {
    const user = await companyService.cancelJoinRequest(req.user)
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    next(err)
  }
}

export const joinByCode = async (req, res, next) => {
  try {
    const user = await companyService.joinCompanyByCode(req.user, req.body.inviteCode)
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    if (err.code === JOINT_LIMIT_CODE) {
      return res.status(429).json({ success: false, code: err.code, message: err.message })
    }
    next(err)
  }
}

export const create = async (req, res, next) => {
  try {
    const user = await companyService.createCompanyForUser(req.user, req.body.companyName)
    res.status(201).json({ success: true, data: user })
  } catch (err) {
    next(err)
  }
}

export default {
  cancelRequest,
  joinByCode,
  create,
}
