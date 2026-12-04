import { Camera, Check, KeyRound, LogOut, Mail, UserRound } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button, Field, Input, PageHeader, Textarea } from '../components/ui/primitives'
import { Avatar } from '../components/layout/AppShell'

export default function ProfilePage() {
  const { profile, user, updateProfile, signOut } = useAuth()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({ display_name: '', username: '', bio: '', avatar_url: '' })
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  useEffect(() => {
    if (!profile) return
    setForm({
      display_name: profile.display_name ?? '',
      username: profile.username ?? '',
      bio: profile.bio ?? '',
      avatar_url: profile.avatar_url ?? '',
    })
  }, [profile])

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const result = await updateProfile({
      display_name: form.display_name.trim() || null,
      username: form.username.trim() ? form.username.trim().toLowerCase().replace(/\s+/g, '') : null,
      bio: form.bio.trim() || null,
    })
    setBusy(false)
    if (result.error) {
      toast(
        'Could not save profile',
        result.error.includes('duplicate')
          ? 'That username is already taken.'
          : result.error,
        'error',
      )
      return
    }
    toast('Profile updated')
  }

  async function uploadAvatar(file: File) {
    if (!user) return
    if (file.size > 4 * 1024 * 1024) {
      toast('Image too large', 'Choose an image under 4 MB.', 'error')
      return
    }
    setUploading(true)
    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${user.id}/avatar-${Date.now()}.${extension}`
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true })
    if (error) {
      setUploading(false)
      toast('Upload failed', error.message, 'error')
      return
    }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const result = await updateProfile({ avatar_url: data.publicUrl })
    setUploading(false)
    if (result.error) {
      toast('Could not save photo', result.error, 'error')
      return
    }
    setForm((current) => ({ ...current, avatar_url: data.publicUrl }))
    toast('Photo updated')
  }

  async function sendReset() {
    if (!user?.email) return
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      toast('Could not send reset link', error.message, 'error')
      return
    }
    setResetSent(true)
    toast('Reset link sent', 'Check your inbox to choose a new password.')
  }

  const displayName = form.display_name || user?.email?.split('@')[0] || 'You'

  return (
    <div>
      <PageHeader
        eyebrow="Profile"
        title="About you"
        subtitle="How ABOVER greets you, and the small details that make this space yours."
      />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-5">
          <div className="card card-pad text-center">
            <div className="relative mx-auto w-fit">
              <Avatar name={displayName} url={form.avatar_url || profile?.avatar_url} size={96} />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-accent shadow-soft transition-transform hover:scale-105 disabled:opacity-50"
                aria-label="Change profile picture"
              >
                {uploading ? (
                  <span className="h-3 w-3 animate-spin rounded-full border border-accent border-t-transparent" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void uploadAvatar(file)
                  event.target.value = ''
                }}
              />
            </div>
            <h2 className="mt-4 text-xl">{displayName}</h2>
            <p className="text-xs text-muted">
              {form.username ? `@${form.username}` : 'Set a username below'}
            </p>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted">
              <Mail className="h-3 w-3" /> {user?.email}
            </p>
            <div className="mt-4 border-t border-line/60 pt-4 text-left">
              <p className="flex items-center justify-between text-[11px] text-muted">
                <span>Member since</span>
                <span className="text-ink">
                  {profile ? format(new Date(profile.created_at), 'd MMM yyyy') : '—'}
                </span>
              </p>
              <p className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                <span>Account type</span>
                <span className="text-ink">Single owner</span>
              </p>
            </div>
          </div>

          <div className="card card-pad">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <KeyRound className="h-4 w-4 text-accent" /> Security
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Change your password by email. Your session stays active on this device.
            </p>
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => void sendReset()}
              disabled={resetSent}
            >
              {resetSent ? (
                <>
                  <Check className="h-4 w-4" /> Reset link sent
                </>
              ) : (
                'Send password reset link'
              )}
            </Button>
            <Button variant="ghost" className="mt-2 w-full" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>

        <form onSubmit={save} className="card card-pad space-y-5">
          <div className="flex items-center gap-2 border-b border-line/60 pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <UserRound className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">Personal details</p>
              <p className="text-[11px] text-muted">Visible only to you.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Display name">
              <Input
                value={form.display_name}
                onChange={(event) => setForm({ ...form, display_name: event.target.value })}
                placeholder="Your name"
              />
            </Field>
            <Field label="Username" hint="Letters and numbers, no spaces.">
              <Input
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                placeholder="e.g. alex"
              />
            </Field>
          </div>

          <Field label="Bio">
            <Textarea
              value={form.bio}
              onChange={(event) => setForm({ ...form, bio: event.target.value })}
              placeholder="A line about you, if you like"
              className="min-h-[90px]"
            />
          </Field>

          <Field label="Email" hint="Your email is managed by Supabase Auth and cannot be changed here.">
            <Input value={user?.email ?? ''} readOnly className="opacity-70" />
          </Field>

          <div className="flex justify-end border-t border-line/60 pt-4">
            <Button type="submit" loading={busy}>
              Save profile
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
