import { useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useForm } from 'react-hook-form'
import { useThemeContext } from '@/context/ThemeContext'
import { useAuthContext } from '@/context/AuthContext'
import { deleteAccount, getApiErrorMessage } from '@/services/api/auth'
import { deleteCompany } from '@/services/api/companies'

export default function Settings() {
  const { register, handleSubmit } = useForm()
  const { isDark } = useThemeContext()
  const { user, logout, refreshUser } = useAuthContext()
  const navigate = useNavigate()

  const isCeo = user?.role === 'CEO'
  const companyName = user?.company?.name || ''

  // Delete-account modal
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)

  // Delete-company modal (CEO only)
  const [companyModalOpen, setCompanyModalOpen] = useState(false)
  const [confirmName, setConfirmName] = useState('')
  const [alsoDeleteAccounts, setAlsoDeleteAccounts] = useState(false)
  const [deletingCompany, setDeletingCompany] = useState(false)
  const [companyError, setCompanyError] = useState('')

  const nameMatches =
    companyName.trim().length > 0 &&
    confirmName.trim().toLowerCase() === companyName.trim().toLowerCase()

  const onSubmit = (data) => {
    console.log('Saving settings:', data)
    alert('Settings saved!')
  }

  const handleDeleteAccount = async () => {
    setDeletingAccount(true)
    try {
      await deleteAccount()
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      alert(getApiErrorMessage(error, 'Could not delete your account. Please try again.'))
    } finally {
      setDeletingAccount(false)
    }
  }

  const openCompanyModal = () => {
    setConfirmName('')
    setAlsoDeleteAccounts(false)
    setCompanyError('')
    setCompanyModalOpen(true)
  }

  const handleDeleteCompany = async () => {
    if (!nameMatches) return
    setDeletingCompany(true)
    setCompanyError('')
    try {
      const result = await deleteCompany(confirmName.trim(), alsoDeleteAccounts)
      setCompanyModalOpen(false)
      if (result.deletedAccounts) {
        await logout()
        navigate('/login', { replace: true })
      } else {
        // Account kept but company-less (approvalStatus NONE) → guard routes to the gate.
        await refreshUser()
      }
    } catch (error) {
      setCompanyError(getApiErrorMessage(error, 'Could not delete the company. Please try again.'))
    } finally {
      setDeletingCompany(false)
    }
  }

  const titleClass = isDark ? 'text-white' : 'text-slate-900'
  const mutedClass = isDark ? 'text-slate-400' : 'text-muted'
  const modalCardClass = isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-border'

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className={`text-3xl font-bold ${titleClass}`}>Settings</h1>
        <p className={`mt-1 ${mutedClass}`}>Manage your account and application preferences</p>
      </motion.div>

      <div className="space-y-6">
        <Card className={`${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
          <CardHeader>
            <CardTitle className={`${isDark ? 'text-white' : ''}`}>Account Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className={isDark ? 'text-slate-200' : ''}>Email Notifications</Label>
                <div className="flex items-center justify-between">
                  <span className={`text-sm ${isDark ? 'text-slate-300' : ''}`}>Receive email updates</span>
                  <Switch defaultChecked />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="language" className={isDark ? 'text-slate-200' : ''}>Language</Label>
                <Input id="language" placeholder="English" {...register('language')} />
              </div>
              <Button type="submit">Save Changes</Button>
            </form>
          </CardContent>
        </Card>

        <Card className={`${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
          <CardHeader>
            <CardTitle className={`${isDark ? 'text-white' : ''}`}>Security</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className={`font-medium ${isDark ? 'text-white' : ''}`}>Two-Factor Authentication</p>
                <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-muted'}`}>Add an extra layer of security</p>
              </div>
              <Switch />
            </div>
            <div className={`pt-4 border-t ${isDark ? 'border-slate-700' : 'border-border'}`}>
              <Button variant="destructive" onClick={() => setAccountModalOpen(true)}>
                Delete Account
              </Button>
            </div>
          </CardContent>
        </Card>

        {isCeo && (
          <Card className={`border-destructive/60 ${isDark ? 'bg-slate-800' : ''}`}>
            <CardHeader>
              <CardTitle className="text-destructive">Danger Zone</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className={`font-medium ${isDark ? 'text-white' : ''}`}>Delete Company</p>
                <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-muted'}`}>
                  Permanently delete “{companyName || 'your company'}” and all of its documents. This
                  action cannot be undone.
                </p>
              </div>
              <Button variant="destructive" onClick={openCompanyModal}>
                Delete Company
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Delete Account confirmation modal */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`w-full max-w-md rounded-2xl border p-5 space-y-4 ${modalCardClass}`}
          >
            <h2 className={`text-lg font-bold ${titleClass}`}>Delete Account</h2>
            {isCeo ? (
              <p className={`text-sm ${mutedClass}`}>
                As CEO, please use “Delete Company” above to delete your company first. Your account
                cannot be deleted on its own while you still own a company.
              </p>
            ) : (
              <p className={`text-sm ${mutedClass}`}>
                This permanently deletes your account and cannot be undone. You will be signed out
                immediately.
              </p>
            )}
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                disabled={deletingAccount}
                onClick={() => setAccountModalOpen(false)}
              >
                Cancel
              </Button>
              {!isCeo && (
                <Button
                  variant="destructive"
                  className="flex-1"
                  disabled={deletingAccount}
                  onClick={handleDeleteAccount}
                >
                  {deletingAccount ? 'Deleting…' : 'Delete Account'}
                </Button>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* Delete Company confirmation modal (CEO only) */}
      {companyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`w-full max-w-md rounded-2xl border p-5 space-y-4 ${modalCardClass}`}
          >
            <h2 className={`text-lg font-bold ${titleClass}`}>Delete Company</h2>
            <p className={`text-sm ${mutedClass}`}>
              This permanently deletes “{companyName}” and all of its documents. This action cannot
              be undone.
            </p>

            <div className="space-y-2">
              <Label htmlFor="confirm-company" className={isDark ? 'text-slate-200' : ''}>
                Type the exact company name to confirm
              </Label>
              <Input
                id="confirm-company"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={companyName}
                autoComplete="off"
                disabled={deletingCompany}
              />
            </div>

            <label className={`flex items-start gap-3 text-sm ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-red-500"
                checked={alsoDeleteAccounts}
                onChange={(e) => setAlsoDeleteAccounts(e.target.checked)}
                disabled={deletingCompany}
              />
              <span>
                <span className="font-medium">Also permanently delete all company accounts (including mine)</span>
                <span className={`mt-1 block text-xs ${mutedClass}`}>
                  Unticked: all members are removed from the company but keep their accounts (they see
                  a “company deleted” notice). Ticked: every account in the company is permanently
                  deleted.
                </span>
              </span>
            </label>

            {companyError && <p className="text-sm text-destructive">{companyError}</p>}

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                disabled={deletingCompany}
                onClick={() => setCompanyModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                disabled={!nameMatches || deletingCompany}
                onClick={handleDeleteCompany}
              >
                {deletingCompany ? 'Deleting…' : 'Confirm Delete'}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
