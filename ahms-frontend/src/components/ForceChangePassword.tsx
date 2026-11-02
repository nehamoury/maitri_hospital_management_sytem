import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, errorMessage, saveAuth, type LoginResponse } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Card, Field, Input, Button } from './ui'
import { ShieldAlert, LogOut, Lock, CheckCircle2, AlertCircle } from 'lucide-react'

export default function ForceChangePassword() {
  const { user, updateUser, logout } = useAuth()
  const navigate = useNavigate()

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgOk, setMsgOk] = useState(false)

  if (!user) return <Navigate to="/login" replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    if (newPassword.length < 6) {
      setMsgOk(false)
      setMsg('New password must be at least 6 characters')
      return
    }
    if (newPassword !== confirmPassword) {
      setMsgOk(false)
      setMsg('New passwords do not match')
      return
    }
    setSaving(true)
    try {
      const res = await api.post<{ data: LoginResponse }>('/auth/change-password', {
        old_password: oldPassword,
        new_password: newPassword,
      })
      saveAuth(res.data.data)
      updateUser({ must_change_password: false })
      setMsgOk(true)
      setMsg('Password updated. Redirecting...')
      setTimeout(() => navigate('/admin', { replace: true }), 800)
    } catch (err) {
      setMsgOk(false)
      setMsg(errorMessage(err, 'Failed to change password'))
    } finally {
      setSaving(false)
    }
  }

  const signOut = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] dark:bg-slate-950 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/40">
            <ShieldAlert className="h-7 w-7 text-amber-600 dark:text-amber-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50" style={{ fontFamily: "'Poppins', sans-serif" }}>
            Change Your Password
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Your account is using a temporary password. You must set a new password before you can continue.
          </p>
        </div>

        <Card className="p-6">
          <div className="mb-5 flex items-center gap-2 rounded-xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Logged in as <span className="font-semibold text-foreground">{user.full_name}</span> ({user.email})
            </span>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <Field label="Current (temporary) password">
              <Input
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </Field>
            <Field label="New password" hint="Minimum 6 characters.">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirm new password">
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </Field>

            {msg && (
              <div
                className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${
                  msgOk
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
                    : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400'
                }`}
              >
                {msgOk ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                {msg}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="ghost" onClick={signOut} disabled={saving} className="!px-3">
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Set new password'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
