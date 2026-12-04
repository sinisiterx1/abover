import { Camera, CheckCircle2, LogOut, Settings, Sparkles, Trophy } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { uploadAvatar } from '../lib/social'
import type { LeaderboardRow } from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { Button, Field, Input, Textarea } from '../components/ui/primitives'

export default function ProfilePage() {
  const { profile, user, updateProfile, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState('')
  const [statusText, setStatusText] = useState('')
  const [bio, setBio] = useState('')
  const [stats, setStats] = useState<LeaderboardRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!profile) return
    setDisplayName(profile.display_name ?? '')
    setStatusText(profile.status_text ?? '')
    setBio(profile.bio ?? '')
  }, [profile])

  useEffect(() => {
    if (!user) return
    void supabase
      .from('leaderboard')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => setStats((data ?? null) as LeaderboardRow | null))
  }, [user])

  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    const result = await updateProfile({
      display_name: displayName.trim() || profile?.username || 'Me',
      status_text: statusText.trim() || null,
      bio: bio.trim() || null,
    })
    setSaving(false)
    if (result.error) {
      playSound('error')
      toast('Could not save', result.error, 'error')
      return
    }
    playSound('success')
    toast('Profile saved')
  }

  async function onPickFile(file: File) {
    if (!user) return
    setUploading(true)
    const result = await uploadAvatar(user.id, file, profile?.avatar_url ?? null)
    if (result.error || !result.url) {
      setUploading(false)
      playSound('error')
      toast('Photo not updated', result.error ?? 'Try another image.', 'error')
      return
    }
    const saved = await updateProfile({ avatar_url: result.url })
    setUploading(false)
    if (saved.error) {
      toast('Could not save photo', saved.error, 'error')
      return
    }
    playSound('success')
    toast('Photo updated', 'Your old picture has been removed.')
  }

  const name = displayName || profile?.username || 'You'

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-end justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">Profile</p>
          <h1 className="mt-1 text-[26px] leading-tight">This is you</h1>
        </div>
        <Link to="/settings">
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4" /> Settings
          </Button>
        </Link>
      </div>

      <div className="card overflow-hidden">
        <div className="relative h-24 bg-gradient-to-br from-accent-soft via-raised to-surface sm:h-28" />
        <div className="px-5 pb-6 sm:px-7">
          <div className="-mt-9 flex items-end gap-4">
            <div className="relative">
              <span className="block rounded-full border-4 border-surface">
                <Avatar name={name} url={profile?.avatar_url} size={80} />
              </span>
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
                  if (file) void onPickFile(file)
                  event.target.value = ''
                }}
              />
            </div>
            <div className="pb-1">
              <h2 className="text-[20px] leading-tight">{name}</h2>
              <p className="text-[12px] text-muted">@{profile?.username}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="chip">
              <Trophy className="h-3 w-3 text-accent" /> {stats?.xp ?? 0} XP
            </span>
            <span className="chip">
              <Sparkles className="h-3 w-3 text-accent" /> {stats?.weekly_xp ?? 0} this week
            </span>
            <span className="chip">
              <CheckCircle2 className="h-3 w-3 text-accent" /> {stats?.tasks_done ?? 0} tasks done
            </span>
          </div>

          <p className="mt-4 text-[11px] text-muted">
            With ABOVER since {profile ? format(new Date(profile.created_at), 'MMMM yyyy') : '—'}
          </p>
        </div>
      </div>

      <form onSubmit={save} className="card mt-4 space-y-4 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Display name">
            <Input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Your name"
              maxLength={40}
            />
          </Field>
          <Field label="Username" hint="Your login handle — ask support to change it.">
            <Input value={profile?.username ?? ''} readOnly className="opacity-70" />
          </Field>
        </div>

        <Field label="Status" hint="A short line shown on your profile.">
          <Input
            value={statusText}
            onChange={(event) => setStatusText(event.target.value)}
            placeholder="Chasing small wins this week"
            maxLength={80}
          />
        </Field>

        <Field label="About you">
          <Textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="What are you working on? What keeps you going?"
            maxLength={280}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4">
          <p className="text-[11px] text-muted">Your email is never collected or shown.</p>
          <Button type="submit" loading={saving}>
            Save profile
          </Button>
        </div>
      </form>

      <div className="card mt-4 p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-ink">Session</p>
            <p className="text-[11px] text-muted">Signed in as @{profile?.username}</p>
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
      </div>
    </div>
  )
}
