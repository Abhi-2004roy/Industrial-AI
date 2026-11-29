import apiClient from './client'

/**
 * POST /ai/chat
 *
 * Backend contract (`server/controllers/aiController.js`):
 *   body `{ prompt, documentId }` — both are required, otherwise the API replies
 *   `400 Prompt and documentId are required`.
 *   success `{ success: true, data: { text } }`
 *
 * A `503` means the AI provider is warming up / rate limited, so we surface a
 * clean, retry-friendly message instead of a raw Google API error.
 */
export async function sendAIChat(prompt, documentId) {
  try {
    const response = await apiClient.post('/ai/chat', {
      prompt: String(prompt ?? '').trim(),
      documentId,
    })
    return response.data
  } catch (error) {
    if (error.response?.status === 503) {
      const message =
        error.response?.data?.message ||
        'The AI service is temporarily unavailable. Please try again in a moment.'
      throw new Error(message)
    }
    throw error
  }
}
