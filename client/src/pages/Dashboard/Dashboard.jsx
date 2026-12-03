import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FileText, Upload, Users, TrendingUp, Activity } from 'lucide-react'
import { mockDocuments } from '@/constants/mockData'
import { useDocuments } from '@/hooks/useDocuments'
import { useAnalyticsMetrics, useRecentActivity } from '@/hooks/useAnalytics'
import { useThemeContext } from '@/context/ThemeContext'
import { getFileUrl } from '@/utils/fileUrl'

// Human-readable labels for the raw activity `action` codes stored in the log.
const ACTIVITY_LABELS = {
  register: 'joined the company',
  login: 'logged in',
  logout: 'logged out',
  update_profile: 'updated their profile',
  update_profile_image: 'updated their profile photo',
  upload_document: 'uploaded a document',
  delete_document: 'deleted a document',
  request_email_verification: 'requested email verification',
}

function describeActivity(entry) {
  const label = ACTIVITY_LABELS[entry.action] || 'performed an action'
  const title = entry.metadata?.title
  if (entry.action === 'upload_document' && title) return `${label}: ${title}`
  return label
}

function timeAgo(date) {
  const diff = Date.now() - new Date(date).getTime()
  if (!Number.isFinite(diff)) return ''
  const seconds = Math.max(0, Math.floor(diff / 1000))
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export default function Dashboard() {
  const { data } = useDocuments()
  const { data: metrics, isLoading: metricsLoading } = useAnalyticsMetrics()
  const { data: activity, isLoading: activityLoading } = useRecentActivity()
  const docs = data?.data || mockDocuments
  const { isDark } = useThemeContext()

  // Only the most recent 5 entries are shown; the rest stay logged on the
  // server (the API already caps the response, this guards the client too).
  const activityList = useMemo(() => (activity || []).slice(0, 5), [activity])

  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const loginResetCountdown = useMemo(() => {
    if (!metrics?.nextResetAt) return ''
    const diff = new Date(metrics.nextResetAt).getTime() - now
    if (Number.isNaN(diff) || diff <= 0) return '00:00:00'
    const totalSeconds = Math.floor(diff / 1000)
    const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0')
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0')
    const seconds = String(totalSeconds % 60).padStart(2, '0')
    return `${hours}:${minutes}:${seconds}`
  }, [metrics?.nextResetAt, now])

  const stats = [
    {
      title: 'Total Documents',
      value: metrics?.totalDocuments ?? docs?.length ?? 0,
      icon: FileText,
      color: 'text-primary',
      bgColor: 'bg-primary/10'
    },
    {
      title: 'Active Users',
      value: metrics?.activeUsers ?? 0,
      icon: Users,
      color: 'text-success',
      bgColor: 'bg-success/10'
    },
    {
      title: 'Uploads Today',
      value: metrics?.uploadsToday ?? 0,
      icon: Upload,
      color: 'text-accent',
      bgColor: 'bg-accent/10'
    },
    {
      title: "Today's Logins",
      value: metrics?.dailyLogins ?? 0,
      icon: TrendingUp,
      color: 'text-warning',
      bgColor: 'bg-warning/10',
      subtitle: loginResetCountdown ? `Resets in ${loginResetCountdown}` : ''
    }
  ]

  const dashboardImages = [
    { id: 1, src: '/industrial-1.jpg', alt: 'Industrial facility' },
    { id: 2, src: '/industrial-2.jpg', alt: 'Power plant' },
    { id: 3, src: '/industrial-3.jpg', alt: 'Workers in factory' }
  ]

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className={`text-3xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Dashboard</h1>
        <p className={`mt-1 ${isDark ? 'text-slate-400' : 'text-muted'}`}>Welcome back! Here's what's happening today.</p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, idx) => (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.1 }}
          >
            <Card className={`${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-muted'}`}>{stat.title}</CardTitle>
                <div className={`${stat.bgColor} p-2 rounded-lg`}>
                  <stat.icon className={`w-5 h-5 ${stat.color}`} />
                </div>
              </CardHeader>
              <CardContent>
                <div className={`text-3xl font-bold ${isDark ? 'text-white' : ''}`}>
                  {metricsLoading ? '...' : stat.value}
                </div>
                {stat.subtitle && (
                  <p className={`mt-1 text-xs font-mono ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                    {stat.subtitle}
                  </p>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Image Gallery Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card className={`${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
          <CardHeader>
            <CardTitle className={`${isDark ? 'text-white' : ''}`}>Facility Gallery</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {dashboardImages.map((image, idx) => (
                <motion.div
                  key={image.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.1 }}
                  className="relative rounded-lg overflow-hidden aspect-video group"
                >
                  <img
                    src={image.src}
                    alt={image.alt}
                    className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-4">
                    <p className="text-white font-medium">{image.alt}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <Card className={`${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
            <CardHeader>
              <CardTitle className={`${isDark ? 'text-white' : ''}`}>Recent Documents</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {(docs.length ? docs : mockDocuments).slice(0, 5).map((doc) => (
                  <div key={doc._id || doc.id} className={`flex items-center gap-4 p-3 rounded-lg ${isDark ? 'hover:bg-slate-700' : 'hover:bg-muted/20'}`}>
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <FileText className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-medium truncate ${isDark ? 'text-white' : ''}`}>{doc.title}</p>
                      <p className={`text-sm truncate ${isDark ? 'text-slate-400' : 'text-muted'}`}>{doc.category?.name || doc.category || 'Uncategorized'}</p>
                    </div>
                    <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                      {doc.uploadDate || (doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : '')}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <Card className={`${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
            <CardHeader>
              <CardTitle className={`${isDark ? 'text-white' : ''}`}>Team Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {activityLoading ? (
                <p className={`py-6 text-center text-sm ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                  Loading activity...
                </p>
              ) : activityList.length === 0 ? (
                <div className="py-6 text-center">
                  <Activity className={`w-8 h-8 mx-auto mb-2 ${isDark ? 'text-slate-500' : 'text-muted'}`} />
                  <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                    No team activity yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {activityList.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-center gap-4 p-3 rounded-lg ${isDark ? 'hover:bg-slate-700' : 'hover:bg-muted/20'}`}
                    >
                      {entry.user?.avatar ? (
                        <img
                          src={getFileUrl(entry.user.avatar)}
                          alt={entry.user.name}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center text-white font-medium">
                          {(entry.user?.name || '?').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate ${isDark ? 'text-white' : ''}`}>
                          {entry.user?.name || 'Unknown user'}
                        </p>
                        <p className={`text-sm truncate ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                          {describeActivity(entry)}
                        </p>
                      </div>
                      <span className={`text-xs whitespace-nowrap ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                        {timeAgo(entry.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}
