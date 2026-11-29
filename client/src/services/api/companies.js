import apiClient from './client'

/**
 * POST /companies/cancel-request
 * Withdraws the caller's pending join request (or clears a REJECTED/KICKED
 * state) and returns them to `approvalStatus: 'NONE'` with `company: null`.
 */
export async function cancelRequest() {
  const response = await apiClient.post('/companies/cancel-request')
  return response.data.data
}

/**
 * POST /companies/join-by-code
 * Joins a company by invite code → `approvalStatus: 'PENDING'`, `role: 'EMPLOYEE'`.
 * Errors: 404 invalid code · 429 { code: 'JOIN_LIMIT_EXCEEDED' }.
 */
export async function joinByCode(inviteCode) {
  const response = await apiClient.post('/companies/join-by-code', { inviteCode })
  return response.data.data
}

/**
 * POST /companies/create
 * Creates a new company and promotes the caller to CEO (`approvalStatus: 'APPROVED'`).
 * Errors: 409 duplicate company name.
 */
export async function createCompany(companyName) {
  const response = await apiClient.post('/companies/create', { companyName })
  return response.data.data
}

/**
 * DELETE /companies/current
 * CEO-only permanent company deletion. `deleteAccounts: true` removes every
 * account (response has no `data`); `false` kicks members and returns
 * `{ deletedAccounts, data: { user } }` with the reset CEO.
 */
export async function deleteCompany(confirmName, deleteAccounts) {
  const response = await apiClient.delete('/companies/current', {
    data: { confirmName, deleteAccounts },
  })
  return response.data
}
