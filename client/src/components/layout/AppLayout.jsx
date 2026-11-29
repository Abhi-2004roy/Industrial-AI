import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/components/navigation/Sidebar'
import { Navbar } from '@/components/navigation/Navbar'
import { TopToastProvider, useTopToast } from '@/components/common/TopToast'
import { useAuthContext } from '@/context/AuthContext'
import * as notificationsApi from '@/services/api/notifications'

/**
 * Background poller that fires the top banner when a newer document upload
 * notification appears. Mirrors `DocumentNotificationWatcher` on mobile.
 */
function DocumentNotificationWatcher() {
  const { isApproved } = useAuthContext()
  const { showDocumentToast, checkAndMarkDocument } = useTopToast()

  useEffect(() => {
    if (!isApproved) return

    let cancelled = false
    const poll = async () => {
      try {
        const res = await notificationsApi.getNotifications()
        if (cancelled) return
        const newest = res?.items?.[0]
        if (newest && checkAndMarkDocument(newest.id, newest.createdAt)) {
          showDocumentToast(newest.documentTitle)
        }
      } catch {
        // Silent background poll — ignore transient network errors.
      }
    }

    poll()
    const interval = setInterval(poll, 20_000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [isApproved, showDocumentToast, checkAndMarkDocument])

  return null
}

export function AppLayout() {
  return (
    <TopToastProvider>
      <DocumentNotificationWatcher />
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Navbar />
          <main className="flex-1 overflow-y-auto p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </TopToastProvider>
  )
}
