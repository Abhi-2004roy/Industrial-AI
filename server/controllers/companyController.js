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

/**
 * DELETE /companies/current — CEO-only permanent company deletion.
 * Body: `{ confirmName, deleteAccounts }`.
 */
export const deleteCompany = async (req, res, next) => {
  try {
    const result = await companyService.deleteCompany(
      req.user,
      req.body.confirmName,
      req.body.deleteAccounts
    )

    if (result.deletedAccounts) {
      res.cookie('accessToken', '', { expires: new Date(0), httpOnly: true })
      res.cookie('refreshToken', '', {
        expires: new Date(0),
        httpOnly: true,
        path: '/api/v1/auth/refresh-token',
      })
      return res.status(200).json({ success: true, deletedAccounts: true })
    }

    return res.status(200).json({
      success: true,
      deletedAccounts: false,
      data: { user: result.user },
    })
  } catch (err) {
    next(err)
  }
}

export default {
  cancelRequest,
  joinByCode,
  create,
  deleteCompany,
}
