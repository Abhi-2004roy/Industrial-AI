import apiClient from './client'

/**
 * GET /users
 * Approved members of the caller's company, sorted CEO → CFO → MANAGER → EMPLOYEE.
 * @returns {Promise<{ company: { _id: string, name: string, inviteCode?: string } | null, users: Array }>}
 */
export async function getCompanyUsers() {
  const response = await apiClient.get('/users')
  return response.data.data
}

/**
 * PATCH /users/:userId/role
 * CEO may assign CFO/MANAGER/EMPLOYEE; CFO may assign MANAGER/EMPLOYEE.
 * Errors: 409 when a role cap (1 CFO · 2 MANAGERs) is exceeded.
 */
export async function updateUserRole(userId, role) {
  const response = await apiClient.patch(`/users/${userId}/role`, { role })
  return response.data.data
}

/**
 * POST /users/:userId/kick
 * `message` is required (trimmed, min 3 chars). Returns the kicked user with
 * `approvalStatus: 'KICKED'`.
 */
export async function kickUser(userId, message) {
  const response = await apiClient.post(`/users/${userId}/lAY-OFF`, { message })
  return response.data.data
}
