import {
  Check,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Volume2,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { ACCENTS, cn } from '../lib/utils'
import { Button, Field, Input } from '../components/ui/primitives'

export default function SettingsPage() {
  const { user, profile, signOut } = useAuth()
  const { prefs, update, loading } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    if (password.length < 8) {
      toast('Too short', 'Use at least 8 characters.', 'error')
      return
    }
    if (password !== confirm) {
      toast('Passwords differ', 'Type the same password twice.', 'error')
      return
    }
    setSavingPassword(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSavingPassword(false)
    if (error) {
      playSound('error')
      toast('Could not change password', error.message, 'error')
      return
    }
    playSound('success')
    setPassword('')
    setConfirm('')
    toast('Password changed', 'Use it the next time you sign in.')
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">Settings</p>
        <h1 className="mt-1 text-[26px] leading-tight">Make it feel right</h1>
        <p className="mt-1 text-sm text-muted">
          Signed in as <span className="text-ink">@{profile?.username}</span>
          {loading ? ' · syncing preferences' : ' · preferences saved'}
        </p>
      </div>

      <section className="card p-5 sm:p-6">
        <div className="flex items-center gap-2 border-b border-line/60 pb-4">
          <Palette className="h-4 w-4 text-accent" />
          <h2 className="text-[14px] font-semibold text-ink">Appearance</h2>
        </div>

        <div className="mt-4 space-y-5">
          <div>
            <p className="label">Theme</p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ].map((theme) => (
                <button
                  key={theme.id}
                  onClick={() => {
                    playSound('tap')
                    void update({ theme: theme.id as 'light' | 'dark' | 'system' })
                  }}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[11.5px] font-medium transition-all',
                    prefs.theme === theme.id
                      ? 'border-accent bg-accent-soft/60 text-accent'
                      : 'border-line text-muted hover:border-accent/40 hover:text-ink',
                  )}
                >
                  <theme.icon className="h-4 w-4" />
                  {theme.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="label">Accent colour</p>
            <div className="flex flex-wrap gap-2">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.id}
                  onClick={() => {
                    playSound('tap')
                    void update({ accent: accent.id })
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-all',
                    prefs.accent === accent.id
                      ? 'border-accent text-ink'
                      : 'border-line text-muted hover:text-ink',
                  )}
                >
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded-full"
                    style={{ background: accent.color }}
                  >
                    {prefs.accent === accent.id && <Check className="h-2.5 w-2.5 text-white" />}
                  </span>
                  {accent.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 border-t border-line/60 pt-4">
            <ToggleRow
              title="Animations"
              description="Soft motion across the app."
              checked={prefs.animations}
              onChange={(value) => {
                playSound(value ? 'success' : 'tap')
                void update({ animations: value })
              }}
            />
            <ToggleRow
              title="Sound effects"
              description="Tiny clicks, pops and chimes."
              checked={prefs.sounds}
              onChange={(value) => {
                if (value) playSound('success')
                void update({ sounds: value })
              }}
            />
          </div>
        </div>
      </section>

      <section className="card mt-4 p-5 sm:p-6">
        <div className="flex items-center gap-2 border-b border-line/60 pb-4">
          <KeyRound className="h-4 w-4 text-accent" />
          <h2 className="text-[14px] font-semibold text-ink">Password</h2>
        </div>
        <form onSubmit={changePassword} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New password">
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
              />
            </Field>
            <Field label="Confirm">
              <Input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="One more time"
                autoComplete="new-password"
                minLength={8}
              />
            </Field>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-muted">You stay signed in on this device.</p>
            <Button
              type="submit"
              variant="outline"
              loading={savingPassword}
              disabled={!password || !confirm}
            >
              Update password
            </Button>
          </div>
        </form>
      </section>

      <section className="card mt-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
              <Volume2 className="h-3.5 w-3.5 text-accent" /> Signed in
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              @{profile?.username} · {user?.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString() : 'this session'}
            </p>
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              playSound('tap')
              void signOut().then(() => navigate('/login', { replace: true }))
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
      </section>

      <p className="mt-5 flex items-center justify-center gap-1.5 pb-4 text-[10.5px] text-muted">
        <Sparkles className="h-3 w-3" /> ABOVER 2.0 · made for people, not inboxes
      </p>
    </div>
  )
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-[13px] font-medium text-ink">{title}</p>
        <p className="text-[11px] text-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  )
}
