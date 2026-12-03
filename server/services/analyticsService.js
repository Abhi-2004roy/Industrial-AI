import Groq from 'groq-sdk'
import mongoose from 'mongoose'
import ActivityLog from '../models/ActivityLog.js'
import User from '../models/User.js'
import Document from '../models/Document.js'
import Company from '../models/Company.js'
import config from '../config/index.js'
import { BadRequestError, InternalServerError, ServiceUnavailableError } from '../utils/index.js'
import { getDailyLoginWindowKey, getNextResetTimestamp } from '../utils/dailyWindow.js'

const groq = new Groq({ apiKey: config.groq.apiKey })

// Exponential backoff delays (ms) applied to each model before falling back.
const BACKOFF_MS = [1500, 3000]
// Lighter/alternate Groq model used when the primary keeps returning 503/429.
const FALLBACK_MODEL = 'llama-3.1-8b-instant'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Detect transient "high demand" / rate-limit failures from the Groq SDK.
function isRetryableAiError(error) {
  const status =
    error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.error?.status
  if (status === 503 || status === 429) return true

  const message = `${error?.message || ''} ${error?.error?.message || ''}`.toLowerCase()
  return [
    'high demand',
    'overloaded',
    'service unavailable',
    'rate limit',
    'temporarily unavailable',
    '503',
    '429',
  ].some((needle) => message.includes(needle))
}

// Retry the primary model, then automatically fall back to an alternate model.
async function createCompletionWithRetry(params) {
  const models = [...new Set([config.groq.model, FALLBACK_MODEL].filter(Boolean))]
  let lastError

  for (const model of models) {
    // Initial attempt + up to 2 retries (backoff 1500ms, then 3000ms).
    for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
      try {
        return await groq.chat.completions.create({ ...params, model })
      } catch (error) {
        lastError = error
        if (!isRetryableAiError(error)) throw error
        if (attempt < BACKOFF_MS.length) await sleep(BACKOFF_MS[attempt])
      }
    }
  }

  throw lastError
}

async function resolvePdfParser() {
  const pdfModule = await import('pdf-parse-new')
  let parsePdf = pdfModule
  if (typeof parsePdf !== 'function') parsePdf = pdfModule.default
  if (typeof parsePdf !== 'function') parsePdf = pdfModule.default?.default
  if (typeof parsePdf !== 'function') {
    parsePdf =
      Object.values(pdfModule).find((val) => typeof val === 'function') ||
      Object.values(pdfModule.default || {}).find((val) => typeof val === 'function')
  }
  if (typeof parsePdf !== 'function') {
    throw new InternalServerError('PDF parser is unavailable')
  }
  return parsePdf
}

export async function extractPdfText(buffer) {
  const parsePdf = await resolvePdfParser()
  const data = await parsePdf(buffer)
  return data.text || ''
}

function truncateText(text, maxLength = 12000) {
  if (text.length <= maxLength) return text
  return `${text.slice(0, maxLength)}\n\n[Document truncated due to length.]`
}

function parseGroqJson(content) {
  const jsonMatch = content.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new InternalServerError('Failed to parse AI analysis response')
  }
  return JSON.parse(jsonMatch[0])
}

export async function getMetrics(companyId) {
  const companyObjectId = new mongoose.Types.ObjectId(companyId)

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const [activeUsers, totalDocuments, uploadsToday, viewsThisWeek] = await Promise.all([
    User.countDocuments({ company: companyObjectId }),
    Document.countDocuments({ company: companyObjectId }),
    Document.countDocuments({ company: companyObjectId, createdAt: { $gte: startOfToday } }),
    Document.aggregate([
      { $match: { company: companyObjectId } },
      { $group: { _id: null, total: { $sum: '$views' } } },
    ]).then((result) => result[0]?.total || 0),
  ])

  // Company-scoped daily login counter. If the stored window is stale (e.g. the
  // server was asleep across the 00:01 IST boundary), lazily reset it to 0 and
  // persist the new window — no cron job or in-memory timer required.
  const currentKey = getDailyLoginWindowKey()
  const company = await Company.findById(companyObjectId)
  let dailyLogins = 0
  if (company) {
    if (company.dailyLoginWindowKey !== currentKey) {
      await Company.findByIdAndUpdate(company._id, {
        dailyLoginCount: 0,
        dailyLoginWindowKey: currentKey,
      })
      dailyLogins = 0
    } else {
      dailyLogins = company.dailyLoginCount || 0
    }
  }

  return {
    // `totalLogins` is retained so the Dashboard keeps working; it now reflects
    // the company-scoped daily count (starts at 0 for a brand-new company).
    totalLogins: dailyLogins,
    dailyLogins,
    activeUsers,
    totalDocuments,
    uploadsToday,
    viewsThisWeek,
    nextResetAt: getNextResetTimestamp(),
  }
}

export async function analyzeDocument(fileBuffer) {
  if (!fileBuffer?.length) {
    throw new BadRequestError('PDF file is required')
  }

  if (!config.groq.apiKey) {
    throw new InternalServerError('Groq API key is not configured')
  }

  let documentText = ''
  try {
    documentText = await extractPdfText(fileBuffer)
  } catch {
    throw new BadRequestError('Failed to parse PDF file')
  }

  if (!documentText.trim()) {
    throw new BadRequestError('No text could be extracted from the PDF')
  }

  documentText = truncateText(documentText)

  const prompt = `You are an industrial document analyst. Read the entire document carefully and extract the actual figures, metrics, and trends it contains before answering. Respond with ONLY valid JSON (no markdown, no code fences, no extra commentary) in this exact shape:
{
  "summary": "A concise 3-4 sentence summary grounded in the document's key facts and figures.",
  "pieChartData": [
    { "name": "Risks", "value": <number 0-100> },
    { "name": "Benefits", "value": <number 0-100> },
    { "name": "ROI", "value": <number 0-100> },
    { "name": "Maintenance/Skill Gap", "value": <number 0-100> }
  ],
  "growthAndDegradationData": [
    { "year": "Year 1", "valueDegradation": <number>, "companyGrowth": <number> },
    { "year": "Year 2", "valueDegradation": <number>, "companyGrowth": <number> },
    { "year": "Year 3", "valueDegradation": <number>, "companyGrowth": <number> },
    { "year": "Year 4", "valueDegradation": <number>, "companyGrowth": <number> },
    { "year": "Year 5", "valueDegradation": <number>, "companyGrowth": <number> }
  ]
}

Rules:
- Read the whole document first and base every value on the figures, metrics, and statements it actually contains.
- When the document states explicit numbers, use them (rounded to at most 2 decimals) instead of generic estimates.
- pieChartData values represent the percentage breakdown across the four categories and must sum to approximately 100. Use decimals where useful for finer detail rather than only whole numbers.
- valueDegradation should reflect asset/value decline trends (higher = more degradation); report the actual magnitude or rate where the document provides it.
- companyGrowth should reflect projected company growth percentage or index per year; prefer the document's own figures when available.
- Only fall back to reasonable industrial estimates when the document is silent, and keep them consistent with any partial data present.
- Always return the exact keys and structure shown above; do not add, rename, or omit any field.

Document:
${documentText}`

  try {
    const completion = await createCompletionWithRetry({
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    })

    const content = completion.choices[0]?.message?.content
    if (!content) {
      throw new InternalServerError('Empty response from Groq')
    }

    const parsed = parseGroqJson(content)

    return {
      summary: parsed.summary || 'Summary unavailable.',
      pieChartData: Array.isArray(parsed.pieChartData) ? parsed.pieChartData : [],
      growthAndDegradationData: Array.isArray(parsed.growthAndDegradationData)
        ? parsed.growthAndDegradationData
        : [],
    }
  } catch (err) {
    if (
      err instanceof BadRequestError ||
      err instanceof InternalServerError ||
      err instanceof ServiceUnavailableError
    ) {
      throw err
    }
    if (isRetryableAiError(err)) {
      throw new ServiceUnavailableError(
        'AI service is currently busy. Please try again in a moment.'
      )
    }
    throw new InternalServerError('Failed to analyze document with Groq')
  }
}

export async function logAuthActivity(userId, action, req, companyId = null) {
  try {
    await ActivityLog.create({
      user: userId,
      company: companyId || null,
      action,
      resourceType: 'auth',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    })
  } catch {
    // Non-blocking
  }
}

/**
 * Company-scoped Team Activity feed for the dashboard.
 *
 * Returns the `limit` most recent activity entries (newest first) for the
 * company. Older entries are intentionally retained in the ActivityLog
 * collection — this only trims the *visible* list, it never deletes records,
 * so the full audit history remains queryable.
 */
export async function getRecentActivity(companyId, limit = 5) {
  if (!companyId) return []

  const companyObjectId = new mongoose.Types.ObjectId(companyId)

  const logs = await ActivityLog.find({ company: companyObjectId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('user', 'name avatar')
    .lean()

  return logs.map((log) => ({
    id: String(log._id),
    action: log.action,
    resourceType: log.resourceType || null,
    metadata: log.metadata || null,
    user: log.user
      ? { id: String(log.user._id), name: log.user.name, avatar: log.user.avatar || null }
      : null,
    createdAt: log.createdAt,
  }))
}

export default {
  getMetrics,
  analyzeDocument,
  extractPdfText,
  logAuthActivity,
  getRecentActivity,
}
