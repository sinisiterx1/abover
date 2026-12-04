import { motion } from 'framer-motion'
import { ArrowRight, Copy, Link2, Plus, Sparkles, Users } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { fetchMySpaces, fetchMembers, inviteUrl } from '../lib/social'
import type { PublicProfile, Space } from '../lib/types'
import { AvatarStack } from '../components/ui/Avatar'
import { Button, EmptyState, Field, Input, PageHeader } from '../components/ui/primitives'
import { Modal } from '../components/ui/Modal'
import { Textarea } from '../components/ui/primitives'

interface SpaceCard extends Space {
  members: (PublicProfile & { role: string })[]
  goalsDone: number
  goalsTotal: number
}

export default function SpacesPage() {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [spaces, setSpaces] = useState<SpaceCard[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)

  const load = useCallback(async () => {
    const mine = await fetchMySpaces()
    const enriched = await Promise.all(
      mine.map(async (space) => {
        const [members, goalsResult] = await Promise.all([
          fetchMembers(space.id),
          supabase.from('space_goals').select('completed').eq('space_id', space.id),
        ])
        const goals = (goalsResult.data ?? []) as { completed: boolean }[]
        return {
          ...space,
          members: members.map((member) => ({ ...member.profile, role: member.role })),
          goalsDone: goals.filter((goal) => goal.completed).length,
          goalsTotal: goals.length,
        }
      }),
    )
    setSpaces(enriched)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function copyInvite(space: Space) {
    try {
      await navigator.clipboard.writeText(inviteUrl(space.invite_code))
      playSound('success')
      toast('Invite link copied', 'Send it to anyone you want in this space.')
    } catch {
      toast('Could not copy', `Share this code instead: ${space.invite_code}`, 'info')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Spaces"
        title="Your people, your goals"
        subtitle="Small invite-only groups for the gym, work, study — or whatever you are chasing together."
        actions={
          <>
            <Button variant="outline" onClick={() => setJoinOpen(true)}>
              <Link2 className="h-4 w-4" /> Join with a link
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New space
            </Button>
          </>
        }
      />

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="skeleton h-44 rounded-2xl" />
          ))}
        </div>
      )}

      {!loading && spaces.length === 0 && (
        <div className="card">
          <EmptyState
            icon={Users}
            title="No spaces yet"
            description="Create a space for your group, then share the invite link. Everyone gets the group chat, shared goals and a little leaderboard."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" /> Create a space
                </Button>
                <Button variant="outline" onClick={() => setJoinOpen(true)}>
                  I have an invite link
                </Button>
              </div>
            }
          />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {spaces.map((space, index) => (
          <motion.div
            key={space.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
          >
            <Link
              to={`/spaces/${space.id}`}
              onClick={() => playSound('tap')}
              className="card group flex h-full flex-col p-5 transition-all hover:-translate-y-0.5 hover:shadow-lift"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-raised text-2xl">
                  {space.emoji}
                </span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault()
                    void copyInvite(space)
                  }}
                  className="icon-btn opacity-0 transition-opacity group-hover:opacity-100"
                  aria-label="Copy invite link"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <h3 className="mt-3 text-[17px] font-semibold text-ink">{space.name}</h3>
              <p className="mt-1 line-clamp-2 flex-1 text-[12.5px] leading-relaxed text-muted">
                {space.description || 'A shared space for goals and chat.'}
              </p>

              <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-3">
                <AvatarStack people={space.members} size={24} />
                <span className="text-[11px] text-muted">
                  {space.goalsDone}/{space.goalsTotal} goals
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="chip">{space.owner_id === user?.id ? 'You own it' : 'Member'}</span>
                <span className="flex items-center gap-1 text-[12px] font-medium text-accent">
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>

      <CreateSpaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false)
          navigate(`/spaces/${id}`)
        }}
      />
      <JoinSpaceModal open={joinOpen} onClose={() => setJoinOpen(false)} onJoined={load} />
    </div>
  )
}

function CreateSpaceModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('✨')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setName('')
      setEmoji('✨')
      setDescription('')
    }
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    const { data, error } = await supabase.rpc('abover_create_space', {
      p_name: name.trim(),
      p_description: description.trim() || null,
      p_emoji: emoji || '✨',
    })
    setBusy(false)
    if (error) {
      playSound('error')
      toast('Could not create space', error.message, 'error')
      return
    }
    playSound('join')
    toast('Space created', 'Copy the invite link and bring your people in.')
    onCreated(String(data))
  }

  return (
    <Modal open={open} onClose={onClose} title="New space" description="A room for your group.">
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-3">
          <Field label="Icon" className="w-20">
            <Input
              value={emoji}
              onChange={(event) => setEmoji(event.target.value.slice(0, 4))}
              className="text-center text-lg"
              aria-label="Space emoji"
            />
          </Field>
          <Field label="Name" className="flex-1">
            <Input
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Gym crew, Studio, Finals…"
              maxLength={60}
            />
          </Field>
        </div>
        <Field label="What is it for?" hint="Optional, but helps new members.">
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Train four times a week and keep each other honest."
            maxLength={200}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            <Sparkles className="h-4 w-4" /> Create space
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function JoinSpaceModal({
  open,
  onClose,
  onJoined,
}: {
  open: boolean
  onClose: () => void
  onJoined: () => void
}) {
  const toast = useToast()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) setCode('')
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const clean = code.trim().split('/').filter(Boolean).pop()
    if (!clean) return
    setBusy(true)
    const { data, error } = await supabase.rpc('abover_join_space', { p_code: clean })
    setBusy(false)
    if (error) {
      playSound('error')
      toast('Could not join', error.message, 'error')
      return
    }
    const result = data as { status: string; space_id?: string } | null
    if (!result || result.status !== 'joined' || !result.space_id) {
      playSound('error')
      toast('Invite not found', 'Check the link or ask for a fresh one.', 'error')
      return
    }
    playSound('join')
    toast('You are in', 'Welcome to the space.')
    onJoined()
    onClose()
    navigate(`/spaces/${result.space_id}`)
  }

  return (
    <Modal open={open} onClose={onClose} title="Join a space" description="Paste the invite link or code.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Invite link or code">
          <Input
            autoFocus
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="https://abover…/join/abc123 or abc123"
          />
        </Field>
        <div className="flex items-center gap-2 rounded-xl bg-raised/60 px-3.5 py-3 text-[11.5px] text-muted">
          <Users className="h-4 w-4 shrink-0 text-accent" />
          You will join the group chat, shared goals and leaderboard straight away.
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Join space
          </Button>
        </div>
      </form>
    </Modal>
  )
}
