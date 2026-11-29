import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Bell,
  FileText,
  UserPlus,
  Check,
  X,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { useAuthContext } from '@/context/AuthContext'
import { useThemeContext } from '@/context/ThemeContext'
import * as notificationsApi from '@/services/api/notifications'
import { getApiErrorMessage } from '@/services/api/auth'
import { getFileUrl } from '@/utils/fileUrl'
import { canReviewJoinRequests } from '@/constants/roles'

function formatRelativeTime(value) {
  if (!value) return ''
  const diff = Date.now() - new Date(value).getTime()
  if (Number.isNaN(diff)) return ''
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function Avatar({ name, avatar }) {
  const [error, setError] = useState(false)
  const url = avatar && !error ? getFileUrl(avatar) : ''
  if (url) {
    return (
      <img
        src={url}
        alt={name || 'User'}
        className="w-10 h-10 rounded-full object-cover flex-shrink-0"
        onError={() => setError(true)}
      />
    )
  }
  return (
    <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-white font-medium flex-shrink-0">
      {name?.charAt(0)?.toUpperCase() || 'U'}
    </div>
  )
}

export default function Notifications() {
  const { user } = useAuthContext()
  const { isDark } = useThemeContext()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingRequests, setPendingRequests] = useState([])
  const [items, setItems] = useState([])

  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectMessage, setRejectMessage] = useState('')
  const [actionBusy, setActionBusy] = useState(false)

  const canReview = canReviewJoinRequests(user?.role)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await notificationsApi.getNotifications()
      setPendingRequests(data?.pendingRequests || [])
      setItems(data?.items || [])
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load notifications.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleApprove = async (userId) => {
    setActionBusy(true)
    setError('')
    try {
      await notificationsApi.handleJoinRequest(userId, 'approve')
      setPendingRequests((prev) => prev.filter((r) => r._id !== userId))
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to approve request.'))
    } finally {
      setActionBusy(false)
    }
  }

  const handleReject = async () => {
    if (!rejectTarget) return
    setActionBusy(true)
    setError('')
    try {
      const message = rejectMessage.trim()
      await notificationsApi.handleJoinRequest(rejectTarget._id, 'reject', message || undefined)
      setPendingRequests((prev) => prev.filter((r) => r._id !== rejectTarget._id))
      setRejectTarget(null)
      setRejectMessage('')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to reject request.'))
    } finally {
      setActionBusy(false)
    }
  }

  const cardClass = isDark ? 'bg-slate-800 border-slate-700' : ''
  const titleClass = isDark ? 'text-white' : ''
  const mutedClass = isDark ? 'text-slate-400' : 'text-muted'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className={`text-3xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Notifications</h1>
          <p className={`mt-1 ${mutedClass}`}>Stay updated with your team's activities</p>
        </motion.div>
        <Button variant="outline" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
          Refresh
        </Button>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm">{error}</div>
      )}

      {canReview && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className={cardClass}>
            <CardHeader>
              <CardTitle className={`flex items-center gap-2 ${titleClass}`}>
                <UserPlus className="w-5 h-5 text-primary" />
                Pending Join Requests
                {pendingRequests.length > 0 && (
                  <span className="ml-1 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {pendingRequests.length}
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className={`text-sm ${mutedClass}`}>Loading requests...</p>
              ) : pendingRequests.length === 0 ? (
                <p className={`text-sm ${mutedClass}`}>No pending join requests.</p>
              ) : (
                <div className="space-y-3">
                  {pendingRequests.map((request) => (
                    <div
                      key={request._id}
                      className={`flex items-center gap-4 p-4 rounded-lg border ${isDark ? 'border-slate-700' : 'border-border'}`}
                    >
                      <Avatar name={request.name} avatar={request.avatar} />
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate ${titleClass}`}>{request.name}</p>
                        <p className={`text-sm truncate ${mutedClass}`}>{request.email}</p>
                        <p className={`text-xs mt-0.5 ${mutedClass}`}>
                          Requested {formatRelativeTime(request.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <Button size="sm" onClick={() => handleApprove(request._id)} disabled={actionBusy}>
                          <Check className="w-4 h-4 mr-1" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRejectTarget(request)
                            setRejectMessage('')
                          }}
                          disabled={actionBusy}
                        >
                          <X className="w-4 h-4 mr-1" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className={cardClass}>
          <CardHeader>
            <CardTitle className={`flex items-center gap-2 ${titleClass}`}>
              <FileText className="w-5 h-5 text-accent" />
              Recent Document Uploads
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className={`text-sm ${mutedClass}`}>Loading activity...</p>
            ) : items.length === 0 ? (
              <div className={`flex flex-col items-center py-6 ${mutedClass}`}>
                <Bell className="w-8 h-8 mb-2 opacity-60" />
                <p className="text-sm">No document uploads in the last 12 hours.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-4 p-3 rounded-lg ${isDark ? 'hover:bg-slate-700' : 'hover:bg-muted/20'}`}
                  >
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-5 h-5 text-accent" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-medium truncate ${titleClass}`}>{item.title || 'A new document uploaded'}</p>
                      <p className={`text-sm truncate ${mutedClass}`}>
                        {item.documentTitle}
                        {item.uploadedBy ? ` · uploaded by ${item.uploadedBy}` : ''}
                      </p>
                    </div>
                    <span className={`text-xs flex-shrink-0 ${mutedClass}`}>
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      <Dialog open={!!rejectTarget} onOpenChange={(open) => { if (!open) { setRejectTarget(null); setRejectMessage('') } }}>
        <DialogContent className={isDark ? 'bg-slate-800 border-slate-700' : ''}>
          <DialogHeader>
            <DialogTitle className={titleClass}>Reject Join Request</DialogTitle>
            <DialogDescription className={mutedClass}>
              {rejectTarget
                ? `Reject the join request from ${rejectTarget.name}? You can optionally provide a reason.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="rejectMessage" className={isDark ? 'text-slate-200' : ''}>Reason (optional)</Label>
            <Input
              id="rejectMessage"
              placeholder="e.g. Not part of this team"
              value={rejectMessage}
              onChange={(e) => setRejectMessage(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => { setRejectTarget(null); setRejectMessage('') }}
              className={isDark ? 'text-slate-300' : ''}
            >
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleReject} disabled={actionBusy}>
              {actionBusy ? 'Rejecting...' : 'Reject Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
