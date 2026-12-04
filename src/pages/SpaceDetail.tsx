import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  LogOut,
  Send,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { fetchMembers, inviteUrl } from '../lib/social'
import type {
  LeaderboardRow,
  Message,
  PublicProfile,
  Space,
  SpaceGoal,
  SpaceMember,
} from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { Button, EmptyState, Field, IconButton, Input, Spinner } from '../components/ui/primitives'
import { ConfirmDialog, Modal } from '../components/ui/Modal'
import { cn, prettyDate, relativeTime } from '../lib/utils'

type Tab = 'chat' | 'goals' | 'members'

interface MemberWithProfile extends SpaceMember {
  profile: PublicProfile
}

export default function SpaceDetail() {
  const { spaceId } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [space, setSpace] = useState<Space | null>(null)
  const [members, setMembers] = useState<MemberWithProfile[]>([])
  const [goals, setGoals] = useState<SpaceGoal[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [leaders, setLeaders] = useState<LeaderboardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [tab, setTab] = useState<Tab>('chat')
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const loadGoals = useCallback(async () => {
    if (!spaceId) return
    const { data } = await supabase
      .from('space_goals')
      .select('*')
      .eq('space_id', spaceId)
      .order('created_at', { ascending: false })
    setGoals((data ?? []) as SpaceGoal[])
  }, [spaceId])

  useEffect(() => {
    if (!spaceId) return
    let active = true
    setLoading(true)

    Promise.all([
      supabase.from('spaces').select('*').eq('id', spaceId).maybeSingle(),
      fetchMembers(spaceId),
      supabase.from('space_goals').select('*').eq('space_id', spaceId).order('created_at', { ascending: false }),
      supabase.from('messages').select('*').eq('space_id', spaceId).order('created_at', { ascending: true }).limit(200),
      supabase.from('space_leaderboard').select('*').eq('space_id', spaceId).order('weekly_xp', { ascending: false }),
    ]).then(([spaceResult, memberList, goalResult, messageResult, leaderResult]) => {
      if (!active) return
      if (spaceResult.error || !spaceResult.data) {
        setMissing(true)
        setLoading(false)
        return
      }
      setSpace(spaceResult.data as Space)
      setMembers(memberList)
      setGoals((goalResult.data ?? []) as SpaceGoal[])
      setMessages((messageResult.data ?? []) as Message[])
      const rows = (leaderResult.data ?? []) as (LeaderboardRow & { user_id: string })[]
      setLeaders(rows.map((row) => ({ ...row, id: row.user_id })))
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [spaceId])

  useEffect(() => {
    if (!spaceId) return
    const channel = supabase
      .channel(`space-room-${spaceId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `space_id=eq.${spaceId}` },
        (payload) => {
          const message = payload.new as Message
          setMessages((current) =>
            current.some((item) => item.id === message.id) ? current : [...current, message],
          )
          if (message.sender_id !== user?.id) playSound('message')
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'space_goals', filter: `space_id=eq.${spaceId}` },
        () => void loadGoals(),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [spaceId, user?.id, loadGoals])

  const isOwner = space?.owner_id === user?.id
  const memberProfiles = useMemo(
    () => Object.fromEntries(members.map((member) => [member.user_id, member.profile])),
    [members],
  )

  async function copyInvite() {
    if (!space) return
    try {
      await navigator.clipboard.writeText(inviteUrl(space.invite_code))
      playSound('success')
      toast('Invite link copied', 'Anyone with the link can join this space.')
    } catch {
      toast('Copy failed', `Share this code instead: ${space.invite_code}`, 'info')
    }
  }

  async function resetInvite() {
    if (!space) return
    const { data, error } = await supabase.rpc('abover_rotate_invite', { p_space: space.id })
    if (error) {
      toast('Could not reset link', error.message, 'error')
      return
    }
    setSpace({ ...space, invite_code: String(data) })
    playSound('success')
    toast('Invite link reset', 'The old link no longer works.')
  }

  async function leaveSpace() {
    if (!space) return
    const { error } = await supabase
      .from('space_members')
      .delete()
      .eq('space_id', space.id)
      .eq('user_id', user?.id ?? '')
    if (error) {
      toast('Could not leave', error.message, 'error')
      return
    }
    playSound('tap')
    navigate('/spaces')
  }

  async function deleteSpace() {
    if (!space) return
    const { error } = await supabase.from('spaces').delete().eq('id', space.id)
    if (error) {
      toast('Could not delete', error.message, 'error')
      return
    }
    playSound('tap')
    toast('Space deleted')
    navigate('/spaces')
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-muted">
        <Spinner /> Opening space…
      </div>
    )
  }

  if (missing || !space) {
    return (
      <div className="card">
        <EmptyState
          icon={Users}
          title="You are not in this space"
          description="The invite may have expired, or this space belongs to someone else."
          action={
            <Link to="/spaces">
              <Button>Back to spaces</Button>
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div>
      <Link
        to="/spaces"
        onClick={() => playSound('tap')}
        className="mb-4 inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All spaces
      </Link>

      <div className="relative overflow-hidden rounded-3xl border border-line/70 bg-surface p-5 sm:p-6">
        <div
          className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full opacity-50 blur-3xl"
          style={{ background: 'radial-gradient(circle, hsl(var(--accent) / 0.25) 0%, transparent 65%)' }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-raised text-3xl">
              {space.emoji}
            </span>
            <div>
              <h1 className="text-[24px] leading-tight sm:text-[28px]">{space.name}</h1>
              <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
                {space.description || 'A shared space for goals and chat.'}
              </p>
              <p className="mt-2 flex items-center gap-2 text-[11px] text-muted">
                <Users className="h-3.5 w-3.5" /> {members.length} member{members.length === 1 ? '' : 's'}
                <span className="h-1 w-1 rounded-full bg-line" />
                {isOwner ? 'You own this space' : `Made by @${memberProfiles[space.owner_id]?.username ?? 'someone'}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void copyInvite()}>
              <Copy className="h-4 w-4" /> Invite link
            </Button>
            {isOwner ? (
              <>
                <Button variant="ghost" size="sm" onClick={() => void resetInvite()}>
                  Reset link
                </Button>
                <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmLeave(true)}>
                <LogOut className="h-4 w-4" /> Leave
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center gap-1 border-b border-line/70 p-2">
            {(
              [
                { id: 'chat', label: 'Chat', count: messages.length },
                { id: 'goals', label: 'Goals', count: goals.length },
                { id: 'members', label: 'Members', count: members.length },
              ] as { id: Tab; label: string; count: number }[]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  playSound('tap')
                  setTab(item.id)
                }}
                className={cn(
                  'flex-1 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors',
                  tab === item.id ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-ink',
                )}
              >
                {item.label}
                <span className="ml-1.5 text-[11px] opacity-70">{item.count}</span>
              </button>
            ))}
          </div>

          {tab === 'chat' && (
            <SpaceChat
              spaceId={space.id}
              messages={messages}
              members={memberProfiles}
              me={user?.id}
              onSent={(message) =>
                setMessages((current) =>
                  current.some((item) => item.id === message.id) ? current : [...current, message],
                )
              }
            />
          )}

          {tab === 'goals' && (
            <GoalsPanel
              spaceId={space.id}
              goals={goals}
              myId={user?.id}
              members={memberProfiles}
              onChanged={loadGoals}
            />
          )}

          {tab === 'members' && (
            <div className="divide-y divide-line/60">
              {members.map((member) => (
                <div key={member.user_id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar
                    name={member.profile.display_name}
                    url={member.profile.avatar_url}
                    size={34}
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/u/${member.profile.username}`}
                      className="block truncate text-[13px] font-medium text-ink hover:underline"
                    >
                      {member.profile.display_name || member.profile.username}
                      {member.user_id === user?.id && ' (you)'}
                    </Link>
                    <p className="truncate text-[11px] text-muted">@{member.profile.username}</p>
                  </div>
                  {member.role === 'owner' && (
                    <span className="chip">
                      <Crown className="h-3 w-3 text-gold" /> Owner
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="card">
            <div className="flex items-center gap-2 border-b border-line/70 px-5 py-4">
              <Trophy className="h-4 w-4 text-accent" />
              <div>
                <h2 className="text-[14px] font-semibold text-ink">Space leaderboard</h2>
                <p className="text-[11px] text-muted">This week’s finished tasks.</p>
              </div>
            </div>
            <div className="space-y-1 p-2">
              {leaders.map((row, index) => (
                <Link
                  key={row.id}
                  to={`/u/${row.username}`}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-raised"
                >
                  <span className="w-4 text-center text-[11px] font-semibold text-muted">{index + 1}</span>
                  <Avatar name={row.display_name} url={row.avatar_url} size={26} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
                    {row.display_name || row.username}
                  </span>
                  <span className="text-[11px] font-semibold text-accent">{row.weekly_xp} XP</span>
                </Link>
              ))}
              {leaders.length === 0 && (
                <p className="px-3 py-5 text-center text-[11.5px] text-muted">
                  Finish a task to put a number here.
                </p>
              )}
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <p className="text-[13px] font-semibold text-ink">How the space works</p>
            </div>
            <ul className="mt-3 space-y-2 text-[12px] leading-relaxed text-muted">
              <li>· Chat is live — messages appear as they are sent.</li>
              <li>· Any member can add and finish goals.</li>
              <li>· Invites are private: share the link, reset it anytime.</li>
            </ul>
            <div className="mt-4 rounded-xl bg-raised/60 px-3 py-2.5">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Invite code</p>
              <p className="mt-0.5 font-mono text-[12px] text-ink">{space.invite_code}</p>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false)
          void leaveSpace()
        }}
        title="Leave this space?"
        description="You will lose access to its chat and goals until someone invites you again."
        confirmLabel="Leave space"
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          void deleteSpace()
        }}
        title="Delete this space?"
        description="The chat, goals and memberships will be removed for everyone. This cannot be undone."
        confirmLabel="Delete space"
      />
    </div>
  )
}

function SpaceChat({
  spaceId,
  messages,
  members,
  me,
  onSent,
}: {
  spaceId: string
  messages: Message[]
  members: Record<string, PublicProfile>
  me?: string
  onSent: (message: Message) => void
}) {
  const toast = useToast()
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!me || !body.trim()) return
    setSending(true)
    const { data, error } = await supabase
      .from('messages')
      .insert({ space_id: spaceId, sender_id: me, body: body.trim() })
      .select('*')
      .single()
    setSending(false)
    if (error) {
      playSound('error')
      toast('Message not sent', error.message, 'error')
      return
    }
    playSound('tap')
    setBody('')
    onSent(data as Message)
  }

  return (
    <div className="flex h-[440px] flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft">
              <Sparkles className="h-5 w-5 text-accent" />
            </div>
            <p className="mt-3 text-sm font-medium text-ink">Start the conversation</p>
            <p className="mt-1 max-w-xs text-[12px] text-muted">
              Say hello, share a win, or post the plan for this week.
            </p>
          </div>
        )}
        <AnimatePresence initial={false}>
          {messages.map((message, index) => {
            const mine = message.sender_id === me
            const sender = members[message.sender_id]
            const previous = messages[index - 1]
            const showName = !mine && previous?.sender_id !== message.sender_id
            return (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn('flex gap-2', mine ? 'justify-end' : 'justify-start')}
              >
                {!mine && (
                  <div className="w-7 shrink-0 self-end">
                    {showName && <Avatar name={sender?.display_name} url={sender?.avatar_url} size={28} />}
                  </div>
                )}
                <div className={cn('max-w-[78%]', mine && 'text-right')}>
                  {showName && (
                    <p className="mb-1 pl-1 text-[10.5px] font-medium text-muted">
                      {sender?.display_name || sender?.username || 'Member'}
                    </p>
                  )}
                  <div
                    className={cn(
                      'inline-block px-3.5 py-2.5 text-[13px] leading-relaxed',
                      mine ? 'bubble-me' : 'bubble-them',
                    )}
                  >
                    {message.body}
                  </div>
                  <p className="mt-1 px-1 text-[10px] text-muted">
                    {format(new Date(message.created_at), 'HH:mm')}
                  </p>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t border-line/70 p-3">
        <Input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Message the space…"
          className="min-h-[42px] resize-none"
          maxLength={2000}
        />
        <Button type="submit" loading={sending} className="h-[42px] shrink-0 px-3.5">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  )
}

function GoalsPanel({
  spaceId,
  goals,
  myId,
  members,
  onChanged,
}: {
  spaceId: string
  goals: SpaceGoal[]
  myId?: string
  members: Record<string, PublicProfile>
  onChanged: () => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!myId || !title.trim()) return
    setBusy(true)
    const { error } = await supabase.from('space_goals').insert({
      space_id: spaceId,
      title: title.trim(),
      target_date: date || null,
      note: note.trim() || null,
      created_by: myId,
    })
    setBusy(false)
    if (error) {
      playSound('error')
      toast('Could not add goal', error.message, 'error')
      return
    }
    playSound('success')
    setTitle('')
    setDate('')
    setNote('')
    setOpen(false)
    onChanged()
  }

  async function toggle(goal: SpaceGoal) {
    const completed = !goal.completed
    const { error } = await supabase
      .from('space_goals')
      .update({
        completed,
        completed_at: completed ? new Date().toISOString() : null,
        completed_by: completed ? myId : null,
      })
      .eq('id', goal.id)
    if (error) {
      toast('Could not update goal', error.message, 'error')
      return
    }
    playSound(completed ? 'success' : 'tap')
    onChanged()
  }

  async function remove(goal: SpaceGoal) {
    const { error } = await supabase.from('space_goals').delete().eq('id', goal.id)
    if (error) {
      toast('Could not delete goal', error.message, 'error')
      return
    }
    playSound('tap')
    onChanged()
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-[13px] font-semibold text-ink">Shared goals</p>
          <p className="text-[11px] text-muted">
            {goals.filter((goal) => goal.completed).length} of {goals.length} done
          </p>
        </div>
        <Button size="sm" variant={open ? 'ghost' : 'soft'} onClick={() => setOpen((value) => !value)}>
          {open ? 'Close' : '+ New goal'}
        </Button>
      </div>

      {open && (
        <form onSubmit={add} className="mb-4 space-y-3 rounded-xl border border-line bg-raised/40 p-4">
          <Field label="Goal">
            <Input
              autoFocus
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Run 20km this week"
              maxLength={160}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Target date">
              <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label="Note">
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Optional"
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={busy}>
              <Target className="h-3.5 w-3.5" /> Add goal
            </Button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        {goals.map((goal) => (
          <div
            key={goal.id}
            className={cn(
              'group flex items-start gap-3 rounded-xl border border-line/80 px-3.5 py-3 transition-colors',
              goal.completed && 'bg-raised/40',
            )}
          >
            <button
              onClick={() => void toggle(goal)}
              aria-label={goal.completed ? 'Reopen goal' : 'Complete goal'}
              className={cn(
                'mt-0.5 flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full border transition-all',
                goal.completed
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line text-transparent hover:border-accent hover:text-accent',
              )}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </button>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-[13px] font-medium leading-snug',
                  goal.completed ? 'text-muted line-through' : 'text-ink',
                )}
              >
                {goal.title}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {goal.target_date ? `Target ${prettyDate(goal.target_date)}` : 'No deadline'}
                {goal.note ? ` · ${goal.note}` : ''}
              </p>
              {goal.completed && goal.completed_by && members[goal.completed_by] && (
                <p className="mt-1 text-[10.5px] text-accent">
                  finished by {members[goal.completed_by].display_name || members[goal.completed_by].username}
                  {goal.completed_at ? ` · ${relativeTime(goal.completed_at)}` : ''}
                </p>
              )}
            </div>
            <IconButton
              label="Delete goal"
              className="opacity-0 transition-opacity group-hover:opacity-100"
              onClick={() => void remove(goal)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        ))}
        {goals.length === 0 && (
          <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center">
            <Target className="mx-auto h-5 w-5 text-muted" />
            <p className="mt-2 text-[12.5px] font-medium text-ink">No goals yet</p>
            <p className="mt-0.5 text-[11.5px] text-muted">Add the first thing this space is chasing.</p>
          </div>
        )}
      </div>
    </div>
  )
}

/* A small modal kept for future goal notes; imported to keep the icon set tidy. */
export function SpaceHelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Space tips">
      <p className="text-sm leading-relaxed text-muted">
        Invite people with the link, add shared goals, and use the leaderboard to keep the week fun.
      </p>
    </Modal>
  )
}
