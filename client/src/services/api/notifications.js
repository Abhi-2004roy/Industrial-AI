import apiClient from './client'

/**
 * GET /notifications
 * Reviewers (CEO/CFO/MANAGER) get `pendingRequests` + the 12-hour document
 * upload feed in `items`; EMPLOYEE gets an empty `pendingRequests` and the
 * same `items` feed.
 * @returns {Promise<{ pendingRequests: Array, items: Array }>}
 */
export async function getNotifications() {
  const response = await apiClient.get('/notifications')
  return response.data.data
}

/**
 * PATCH /notifications/requests/:userId
 * `action: 'approve' | 'reject'` with an optional rejection `message`.
 * @returns updated (sanitized) user
 */
export async function handleJoinRequest(userId, action, message) {
  const body = { action }
  if (message !== undefined) body.message = message
  const response = await apiClient.patch(`/notifications/requests/${userId}`, body)
  return response.data.data
}
