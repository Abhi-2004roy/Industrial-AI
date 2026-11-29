import { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell } from 'lucide-react'

const TopToastContext = createContext(null)

const TOAST_DURATION_MS = 2000

/**
 * Lightweight top floating banner. `showToast(...)` renders a banner for
 * exactly 2000ms — used to announce "A new document uploaded".
 * Mirrors `mobile_app/components/ui/TopToastBanner.tsx`.
 */
export function TopToastProvider({ children }) {
  const [toast, setToast] = useState(null)
  const timerRef = useRef(null)
  const lastSeenRef = useRef(null)

  const showToast = useCallback((title, subtitle) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setToast({ id: Date.now(), title, subtitle })
    timerRef.current = setTimeout(() => setToast(null), TOAST_DURATION_MS)
  }, [])

  const showDocumentToast = useCallback((documentTitle, meta) => {
    if (meta?.id) {
      const createdAtMs = meta.createdAt ? new Date(meta.createdAt).getTime() : Date.now()
      lastSeenRef.current = {
        id: meta.id,
        createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
      }
    }
    showToast('A new document uploaded', (documentTitle || 'Untitled document').trim())
  }, [showToast])

  /** Returns true when this document is newer than the last seen one (and updates memory). */
  const checkAndMarkDocument = useCallback((id, createdAt, triggerToast = true) => {
    const createdAtMs = new Date(createdAt).getTime()
    const prev = lastSeenRef.current

    if (!prev) {
      lastSeenRef.current = {
        id,
        createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
      }
      return false
    }

    const isNewer =
      id !== prev.id && Number.isFinite(createdAtMs) && createdAtMs > prev.createdAtMs

    if (isNewer) {
      lastSeenRef.current = { id, createdAtMs }
      return triggerToast
    }
    return false
  }, [])

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current)
  }, [])

  const value = useMemo(
    () => ({ showToast, showDocumentToast, checkAndMarkDocument }),
    [showToast, showDocumentToast, checkAndMarkDocument]
  )

  return (
    <TopToastContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.2 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-xl"
            role="status"
            aria-live="polite"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
              <Bell className="h-4 w-4 text-primary" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-medium text-slate-900">{toast.title}</span>
              {toast.subtitle && (
                <span className="text-xs text-muted truncate max-w-[240px]">{toast.subtitle}</span>
              )}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </TopToastContext.Provider>
  )
}

export function useTopToast() {
  const context = useContext(TopToastContext)
  if (!context) throw new Error('useTopToast must be used within TopToastProvider')
  return context
}
