import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Clock,
  XCircle,
  ShieldAlert,
  Loader2,
  RefreshCw,
  Building2,
  KeyRound,
  LogOut,
} from 'lucide-react'
import { useAuthContext } from '@/context/AuthContext'
import { useThemeContext } from '@/context/ThemeContext'
import * as companiesApi from '@/services/api/companies'
import { getApiErrorMessage } from '@/services/api/auth'
import { APPROVAL_STATUS } from '@/constants/roles'

const STATUS_HEADERS = {
  [APPROVAL_STATUS.PENDING]: {
    icon: Clock,
    iconClass: 'text-warning',
    title: 'Awaiting Approval',
    description: 'Your request to join the company is being reviewed.',
  },
  [APPROVAL_STATUS.REJECTED]: {
    icon: XCircle,
    iconClass: 'text-destructive',
    title: 'Request Declined',
    description: 'Your request to join the company was declined.',
  },
  [APPROVAL_STATUS.KICKED]: {
    icon: ShieldAlert,
    iconClass: 'text-destructive',
    title: 'Removed From Company',
    description: 'You no longer have access to this company.',
  },
  [APPROVAL_STATUS.NONE]: {
    icon: Building2,
    iconClass: 'text-primary',
    title: 'Join or Create a Company',
    description: 'Enter a company invite code, or create a new company as CEO.',
  },
}

export default function PendingApproval() {
  const navigate = useNavigate()
  const { user, refreshUser, logout } = useAuthContext()
  const { isDark } = useThemeContext()

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [limitReached, setLimitReached] = useState(false)

  const [mode, setMode] = useState('join')
  const [inviteCode, setInviteCode] = useState('')
  const [companyName, setCompanyName] = useState('')

  const status = user?.approvalStatus || APPROVAL_STATUS.NONE
  const header = STATUS_HEADERS[status] || STATUS_HEADERS[APPROVAL_STATUS.NONE]
  const HeaderIcon = header.icon

  const run = async (fn) => {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const handleCheckStatus = () =>
    run(async () => {
      const updated = await refreshUser()
      if (updated?.approvalStatus === APPROVAL_STATUS.APPROVED) {
        navigate('/dashboard', { replace: true })
      } else {
        setNotice('Still awaiting a decision from your company admin.')
      }
    })

  const handleCancelRequest = () =>
    run(async () => {
      await companiesApi.cancelRequest()
      await refreshUser()
    })

  const handleJoin = async () => {
    setError('')
    setNotice('')
    setLimitReached(false)
    const code = inviteCode.trim().toUpperCase()
    if (!code) {
      setError('Invite code is required')
      return
    }
    setBusy(true)
    try {
      await companiesApi.joinByCode(code)
      await refreshUser()
    } catch (err) {
      const isLimit =
        err?.response?.status === 429 || err?.response?.data?.code === 'JOIN_LIMIT_EXCEEDED'
      if (isLimit) {
        setLimitReached(true)
        setError(
          err?.response?.data?.message ||
            'Maximum 3 join requests per company in 24 hours reached. Please try again tomorrow.'
        )
      } else {
        setError(getApiErrorMessage(err, 'Could not send your join request. Please try again.'))
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = () => {
    setError('')
    setNotice('')
    setLimitReached(false)
    const name = companyName.trim()
    if (!name) {
      setError('Company name is required')
      return
    }
    return run(async () => {
      await companiesApi.createCompany(name)
      await refreshUser()
    })
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const cardClass = isDark ? 'bg-slate-800 border-slate-700' : ''
  const titleClass = isDark ? 'text-white' : ''
  const mutedClass = isDark ? 'text-slate-400' : 'text-muted'

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <Card className={cardClass}>
          <CardHeader className="text-center">
            <div className="flex items-center justify-center mb-4">
              <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${isDark ? 'bg-slate-700' : 'bg-primary/10'}`}>
                <HeaderIcon className={`w-6 h-6 ${header.iconClass}`} />
              </div>
            </div>
            <CardTitle className={`text-2xl ${titleClass}`}>{header.title}</CardTitle>
            <CardDescription className={mutedClass}>{header.description}</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {error && (
              <div
                className={`p-3 rounded-lg text-sm ${
                  limitReached ? 'bg-warning/10 text-warning' : 'bg-destructive/10 text-destructive'
                }`}
              >
                {error}
              </div>
            )}
            {notice && (
              <div className={`p-3 rounded-lg text-sm ${isDark ? 'bg-slate-700 text-slate-200' : 'bg-muted/20 text-slate-700'}`}>
                {notice}
              </div>
            )}

            {status === APPROVAL_STATUS.PENDING && (
              <div className="space-y-3">
                <p className={`text-sm ${mutedClass}`}>
                  Signed in as <span className={`font-medium ${titleClass}`}>{user?.email}</span>
                </p>
                <Button className="w-full" onClick={handleCheckStatus} disabled={busy}>
                  {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                  Check Status
                </Button>
                <Button variant="outline" className="w-full" onClick={handleCancelRequest} disabled={busy}>
                  Cancel &amp; Try Another Company
                </Button>
              </div>
            )}

            {status === APPROVAL_STATUS.REJECTED && (
              <div className="space-y-3">
                <div className={`rounded-lg border p-4 ${isDark ? 'border-slate-700 bg-slate-900/40' : 'border-border bg-muted/10'}`}>
                  <p className={`text-sm ${titleClass}`}>
                    {user?.statusMessage || 'Your join request was declined.'}
                  </p>
                  {user?.statusUpdatedBy && (
                    <p className={`mt-2 text-xs ${mutedClass}`}>Reviewed by {user.statusUpdatedBy}</p>
                  )}
                </div>
                <Button className="w-full" onClick={handleCancelRequest} disabled={busy}>
                  Try Another Company
                </Button>
              </div>
            )}

            {status === APPROVAL_STATUS.KICKED && (
              <div className="space-y-3">
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-destructive">
                        {user?.statusMessage || 'You were removed from this company.'}
                      </p>
                      {user?.statusUpdatedBy && (
                        <p className="mt-2 text-xs text-destructive/80">Removed by {user.statusUpdatedBy}</p>
                      )}
                    </div>
                  </div>
                </div>
                <Button className="w-full" onClick={handleCancelRequest} disabled={busy}>
                  Join Another Company
                </Button>
              </div>
            )}

            {status === APPROVAL_STATUS.NONE && (
              <Tabs value={mode} onValueChange={setMode}>
                <TabsList className={`grid w-full grid-cols-2 ${isDark ? 'bg-slate-700' : ''}`}>
                  <TabsTrigger value="join">Join with Code</TabsTrigger>
                  <TabsTrigger value="create">Create Company</TabsTrigger>
                </TabsList>

                <TabsContent value="join" className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="inviteCode" className={isDark ? 'text-slate-200' : ''}>Invite Code</Label>
                    <Input
                      id="inviteCode"
                      placeholder="IAI-XXXXXX"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      autoComplete="off"
                    />
                    <p className={`text-xs ${mutedClass}`}>
                      Ask your company admin for the code (format IAI-XXXXXX).
                    </p>
                  </div>
                  <Button className="w-full" onClick={handleJoin} disabled={busy}>
                    {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                    Send Join Request
                  </Button>
                </TabsContent>

                <TabsContent value="create" className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="companyName" className={isDark ? 'text-slate-200' : ''}>Company Name</Label>
                    <Input
                      id="companyName"
                      placeholder="Acme Industrial Ltd."
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                    <p className={`text-xs ${mutedClass}`}>
                      You will become the CEO of this company and can invite others with your code.
                    </p>
                  </div>
                  <Button className="w-full" onClick={handleCreate} disabled={busy}>
                    {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Building2 className="w-4 h-4 mr-2" />}
                    Create Company
                  </Button>
                </TabsContent>
              </Tabs>
            )}

            <div className={`pt-2 border-t ${isDark ? 'border-slate-700' : 'border-border'}`}>
              <Button variant="ghost" className="w-full" onClick={handleLogout} disabled={busy}>
                <LogOut className="w-4 h-4 mr-2" />
                Log Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
