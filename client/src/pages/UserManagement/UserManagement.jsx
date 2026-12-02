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
  Users as UsersIcon,
  Building2,
  Copy,
  Check,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserCog,
  UserMinus,
} from 'lucide-react'
import { useAuthContext } from '@/context/AuthContext'
import { useThemeContext } from '@/context/ThemeContext'
import * as usersApi from '@/services/api/users'
import { getApiErrorMessage } from '@/services/api/auth'
import { getFileUrl } from '@/utils/fileUrl'
import {
  assignableRoles,
  canKickRole,
  canManageUsers,
  roleBadgeClass,
} from '@/constants/roles'

function MemberAvatar({ name, avatar }) {
  const [error, setError] = useState(false)
  const url = avatar && !error ? getFileUrl(avatar) : ''
  if (url) {
    return (
      <img
        src={url}
        alt={name || 'Member'}
        className="w-12 h-12 rounded-full object-cover flex-shrink-0"
        onError={() => setError(true)}
      />
    )
  }
  return (
    <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-white font-medium text-lg flex-shrink-0">
      {name?.charAt(0)?.toUpperCase() || 'U'}
    </div>
  )
}

export default function UserManagement() {
  const { user: currentUser } = useAuthContext()
  const { isDark } = useThemeContext()

  const [company, setCompany] = useState(null)
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const [roleTarget, setRoleTarget] = useState(null)
  const [selectedRole, setSelectedRole] = useState('')
  const [roleBusy, setRoleBusy] = useState(false)
  const [roleError, setRoleError] = useState('')

  const [kickTarget, setKickTarget] = useState(null)
  const [kickReason, setKickReason] = useState('')
  const [kickBusy, setKickBusy] = useState(false)
  const [kickError, setKickError] = useState('')

  const canManage = canManageUsers(currentUser?.role)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await usersApi.getCompanyUsers()
      setCompany(data?.company || null)
      setMembers(data?.users || [])
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load company members.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const handleCopyInviteCode = async () => {
    if (!company?.inviteCode) return
    try {
      await navigator.clipboard.writeText(company.inviteCode)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const openRoleDialog = (member) => {
    const options = assignableRoles(currentUser?.role, member.role)
    setRoleTarget(member)
    setSelectedRole(options[0] || '')
    setRoleError('')
  }

  const handleChangeRole = async () => {
    if (!roleTarget || !selectedRole) return
    setRoleBusy(true)
    setRoleError('')
    try {
      await usersApi.updateUserRole(roleTarget._id, selectedRole)
      setRoleTarget(null)
      await load()
    } catch (err) {
      setRoleError(getApiErrorMessage(err, 'Failed to change role.'))
    } finally {
      setRoleBusy(false)
    }
  }

  const openKickDialog = (member) => {
    setKickTarget(member)
    setKickReason('')
    setKickError('')
  }

  const handleKick = async () => {
    if (!kickTarget) return
    const reason = kickReason.trim()
    if (reason.length < 3) {
      setKickError('Please provide a reason (at least 3 characters).')
      return
    }
    setKickBusy(true)
    setKickError('')
    try {
      await usersApi.kickUser(kickTarget._id, reason)
      setKickTarget(null)
      await load()
    } catch (err) {
      setKickError(getApiErrorMessage(err, 'Failed to remove member.'))
    } finally {
      setKickBusy(false)
    }
  }

  const counts = members.reduce((acc, member) => {
    acc[member.role] = (acc[member.role] || 0) + 1
    return acc
  }, {})

  const cardClass = isDark ? 'bg-slate-800 border-slate-700' : ''
  const titleClass = isDark ? 'text-white' : ''
  const mutedClass = isDark ? 'text-slate-400' : 'text-muted'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className={`text-3xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Users</h1>
          <p className={`mt-1 ${mutedClass}`}>Manage your company members and their roles</p>
        </motion.div>
        <Button variant="outline" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
          Refresh
        </Button>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm">{error}</div>
      )}

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card className={cardClass}>
          <CardContent className="p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-primary" />
                  <span className={`text-lg font-semibold ${titleClass}`}>
                    {company?.name || '—'}
                  </span>
                </div>
                <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm ${mutedClass}`}>
                  <span>CEO {counts.CEO || 0}/1</span>
                  <span>•</span>
                  <span>CFO {counts.CFO || 0}/1</span>
                  <span>•</span>
                  <span>Managers {counts.MANAGER || 0}/2</span>
                </div>
              </div>

              {company?.inviteCode && (
                <button
                  type="button"
                  onClick={handleCopyInviteCode}
                  title="Copy invite code"
                  className={`flex items-center gap-3 rounded-lg border px-4 py-2 transition-colors hover:bg-primary/10 ${isDark ? 'border-slate-700' : 'border-border'}`}
                >
                  <span className="text-left">
                    <span className="block text-xs uppercase tracking-wider text-gray-400">Invite Code</span>
                    <span className={`block font-mono text-sm font-semibold ${titleClass}`}>{company.inviteCode}</span>
                  </span>
                  {copied ? (
                    <Check className="w-4 h-4 text-success" />
                  ) : (
                    <Copy className="w-4 h-4 opacity-70" />
                  )}
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className={cardClass}>
          <CardHeader>
            <CardTitle className={`flex items-center gap-2 ${titleClass}`}>
              <UsersIcon className="w-5 h-5 text-primary" />
              Members
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className={`text-sm ${mutedClass}`}>Loading members...</p>
            ) : members.length === 0 ? (
              <p className={`text-sm ${mutedClass}`}>No approved members yet.</p>
            ) : (
              <div className="space-y-3">
                {members.map((member) => {
                  const isSelf = member._id === currentUser?._id
                  const roleOptions = canManage && !isSelf ? assignableRoles(currentUser?.role, member.role) : []
                  const kickable = canManage && !isSelf ? canKickRole(currentUser?.role, member.role) : false

                  return (
                    <div
                      key={member._id}
                      className={`flex flex-col gap-4 p-4 rounded-lg border sm:flex-row sm:items-center sm:justify-between ${isDark ? 'border-slate-700' : 'border-border'}`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <MemberAvatar name={member.name} avatar={member.avatar} />
                        <div className="min-w-0">
                          <p className={`font-medium truncate ${titleClass}`}>
                            {member.name}
                            {isSelf && <span className={`ml-2 text-xs ${mutedClass}`}>(You)</span>}
                          </p>
                          <p className={`text-sm truncate ${mutedClass}`}>{member.email}</p>
                          <span className={`mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleBadgeClass(member.role)}`}>
                            {member.role}
                          </span>
                        </div>
                      </div>

                      {(roleOptions.length > 0 || kickable) && (
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {roleOptions.length > 0 && (
                            <Button size="sm" variant="outline" onClick={() => openRoleDialog(member)}>
                              <UserCog className="w-4 h-4 mr-1" />
                              Change Role
                            </Button>
                          )}
                          {kickable && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:text-destructive"
                              onClick={() => openKickDialog(member)}
                            >
                              <UserMinus className="w-4 h-4 mr-1" />
                              LAY-OFF
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {!canManage && !loading && (
              <p className={`mt-4 flex items-center gap-2 text-xs ${mutedClass}`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                Your role has read-only access to the member roster.
              </p>
            )}
          </CardContent>
        </Card>
      </motion.div>

      <Dialog open={!!roleTarget} onOpenChange={(open) => { if (!open) setRoleTarget(null) }}>
        <DialogContent className={isDark ? 'bg-slate-800 border-slate-700' : ''}>
          <DialogHeader>
            <DialogTitle className={titleClass}>Change Role</DialogTitle>
            <DialogDescription className={mutedClass}>
              {roleTarget ? `Choose a new role for ${roleTarget.name}.` : ''}
            </DialogDescription>
          </DialogHeader>

          {roleError && (
            <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm">{roleError}</div>
          )}

          <div className="space-y-2">
            {roleTarget && assignableRoles(currentUser?.role, roleTarget.role).map((role) => (
              <label
                key={role}
                className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${
                  selectedRole === role
                    ? 'border-primary bg-primary/5'
                    : isDark ? 'border-slate-700' : 'border-border'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={role}
                  checked={selectedRole === role}
                  onChange={() => setSelectedRole(role)}
                />
                <span className={`font-medium ${titleClass}`}>{role}</span>
                {role === 'CFO' && (
                  <span className={`ml-auto text-xs ${mutedClass}`}>Limit: 1</span>
                )}
                {role === 'MANAGER' && (
                  <span className={`ml-auto text-xs ${mutedClass}`}>Limit: 2</span>
                )}
              </label>
            ))}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRoleTarget(null)}
              className={isDark ? 'text-slate-300' : ''}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleChangeRole} disabled={roleBusy || !selectedRole}>
              {roleBusy ? 'Saving...' : 'Save Role'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!kickTarget} onOpenChange={(open) => { if (!open) setKickTarget(null) }}>
        <DialogContent className={isDark ? 'bg-slate-800 border-slate-700' : ''}>
          <DialogHeader>
            <DialogTitle className={titleClass}>Remove Member</DialogTitle>
            <DialogDescription className={mutedClass}>
              {kickTarget ? `Remove ${kickTarget.name} from the company? They will lose access immediately.` : ''}
            </DialogDescription>
          </DialogHeader>

          {kickError && (
            <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm">{kickError}</div>
          )}

          <div className="space-y-2">
            <Label htmlFor="kickReason" className={isDark ? 'text-slate-200' : ''}>
              Reason (required)
            </Label>
            <Input
              id="kickReason"
              placeholder="e.g. Left the organisation"
              value={kickReason}
              onChange={(e) => setKickReason(e.target.value)}
            />
            <p className={`text-xs ${mutedClass}`}>Minimum 3 characters.</p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setKickTarget(null)}
              className={isDark ? 'text-slate-300' : ''}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleKick}
              disabled={kickBusy || kickReason.trim().length < 3}
            >
              {kickBusy ? 'Removing...' : 'Remove Member'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
