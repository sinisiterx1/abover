import { motion } from 'framer-motion'
import {
  CalendarDays,
  CheckCircle2,
  Lock,
  MessageCircle,
  Sparkles,
  Trophy,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { isOnline } from '../lib/social'
import type { FriendActivity, Friendship, LeaderboardRow, PublicProfile } from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { PageSkeleton } from '../components/ui/PageSkeleton'
import { Button, EmptyState } from '../components/ui/primitives'
import { relativeTime } from '../lib/utils'

type Relation = 'none' | 'friends' | 'incoming' | 'outgoing' | 'self'

export default function UserProfilePage() {
  const { username } = useParams()
  const { user } = useAuth()
  const toast = useToast()

  const [person, setPerson] = useState<PublicProfile | null>(null)
  const [stats, setStats] = useState<LeaderboardRow | null>(null)
  const [wins, setWins] = useState<FriendActivity[]>([])
  const [relation, setRelation] = useState<Relation>('none')
  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [missing, setMissing] = useState(false)

  const load = useCallback(async () => {
    if (!username || !user) return
    setLoading(true)
    const { data, error } = await supabase
      .from('public_profiles')
      .select('*')
      .eq('username', username.toLowerCase())
      .maybeSingle()
    if (error || !data) {
      setMissing(true)
      setLoading(false)
      return
    }
    const profile = data as PublicProfile
    setPerson(profile)

    if (profile.id === user.id) {
      setRelation('self')
      setLoading(false)
      return
    }

    const [statsResult, friendshipResult] = await Promise.all([
      supabase.from('leaderboard').select('*').eq('id', profile.id).maybeSingle(),
      supabase
        .from('friendships')
        .select('*')
        .or(`requester.eq.${user.id},addressee.eq.${user.id}`),
    ])

    setStats((statsResult.data ?? null) as LeaderboardRow | null)
    const rows = (friendshipResult.data ?? []) as Friendship[]
    const found =
      rows.find((row) => row.requester === profile.id || row.addressee === profile.id) ?? null
    setFriendship(found)

    if (found?.status === 'accepted') {
      setRelation('friends')
      const { data: activity } = await supabase
        .from('friend_activity')
        .select('*')
        .eq('user_id', profile.id)
        .order('completed_at', { ascending: false })
        .limit(8)
      setWins((activity ?? []) as FriendActivity[])
    } else if (found?.status === 'pending') {
      setRelation(found.requester === user.id ? 'outgoing' : 'incoming')
    } else {
      setRelation('none')
    }
    setLoading(false)
  }, [username, user])

  useEffect(() => {
    void load()
  }, [load])

  async function addFriend() {
    if (!person) return
    setBusy(true)
    const { data, error } = await supabase.rpc('abover_send_friend_request', {
      p_username: person.username,
    })
    setBusy(false)
    if (error) {
      playSound('error')
      toast('Could not add friend', error.message, 'error')
      return
    }
    const status = String(data)
    playSound(status === 'accepted' || status === 'friends' ? 'join' : 'success')
    toast(
      status === 'accepted'
        ? `You and ${person.display_name || person.username} are friends`
        : status === 'friends'
          ? 'Already friends'
          : status === 'pending'
            ? 'Request already sent'
            : 'Request sent',
    )
    void load()
  }

  async function acceptRequest() {
    if (!friendship) return
    setBusy(true)
    const { error } = await supabase.rpc('abover_respond_friend_request', {
      p_id: friendship.id,
      p_accept: true,
    })
    setBusy(false)
    if (error) {
      toast('Could not accept', error.message, 'error')
      return
    }
    playSound('join')
    toast('Friend added')
    void load()
  }

  async function removeFriend() {
    if (!friendship) return
    setBusy(true)
    const { error } = await supabase.from('friendships').delete().eq('id', friendship.id)
    setBusy(false)
    if (error) {
      toast('Could not remove', error.message, 'error')
      return
    }
    playSound('tap')
    toast('Removed from friends')
    void load()
  }

  if (loading) return <PageSkeleton />
  if (missing || !person) {
    return (
      <div className="card">
        <EmptyState
          icon={UserPlus}
          title="Profile not found"
          description="This username may have been changed, or the account no longer exists."
          action={
            <Link to="/friends">
              <Button>Find people</Button>
            </Link>
          }
        />
      </div>
    )
  }

  if (relation === 'self') return <Navigate to="/profile" replace />

  const displayName = person.display_name || person.username

  return (
    <div className="mx-auto max-w-3xl">
      <div className="card overflow-hidden">
        <div className="relative h-28 bg-gradient-to-br from-accent-soft via-raised to-surface sm:h-36">
          <div
            className="absolute inset-0 opacity-60"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 20%, hsl(var(--accent) / 0.25), transparent 45%), radial-gradient(circle at 80% 10%, hsl(var(--gold) / 0.25), transparent 40%)',
            }}
          />
        </div>
        <div className="px-5 pb-5 sm:px-7 sm:pb-7">
          <div className="-mt-10 flex flex-col gap-3 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <span className="rounded-full border-4 border-surface">
                <Avatar name={displayName} url={person.avatar_url} size={88} />
              </span>
              <div className="pb-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-[22px] leading-tight sm:text-[26px]">{displayName}</h1>
                  <span className="chip">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${isOnline(person.last_seen) ? 'bg-emerald-500' : 'bg-muted/40'}`}
                    />
                    {isOnline(person.last_seen) ? 'online' : 'offline'}
                  </span>
                </div>
                <p className="text-[12px] text-muted">@{person.username}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {relation === 'friends' && (
                <>
                  <Link to={`/chat/dm-${person.id}`}>
                    <Button onClick={() => playSound('tap')}>
                      <MessageCircle className="h-4 w-4" /> Message
                    </Button>
                  </Link>
                  <Button variant="ghost" onClick={() => void removeFriend()} loading={busy}>
                    <UserMinus className="h-4 w-4" />
                  </Button>
                </>
              )}
              {relation === 'none' && (
                <Button onClick={() => void addFriend()} loading={busy}>
                  <UserPlus className="h-4 w-4" /> Add friend
                </Button>
              )}
              {relation === 'outgoing' && <span className="chip py-2">Request pending</span>}
              {relation === 'incoming' && (
                <Button onClick={() => void acceptRequest()} loading={busy}>
                  <CheckCircle2 className="h-4 w-4" /> Accept request
                </Button>
              )}
            </div>
          </div>

          {person.status_text && (
            <p className="mt-4 text-[13.5px] text-ink">{person.status_text}</p>
          )}
          {person.bio && (
            <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">{person.bio}</p>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
            <CalendarDays className="h-3.5 w-3.5" />
            Joined {format(new Date(person.created_at), 'MMMM yyyy')}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {[
          { label: 'XP this week', value: stats?.weekly_xp ?? 0 },
          { label: 'Total XP', value: stats?.xp ?? 0 },
          { label: 'Tasks done', value: stats?.tasks_done ?? 0 },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="card px-4 py-4 text-center"
          >
            <p className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted">{stat.label}</p>
            <p className="mt-1 text-[22px] font-semibold text-ink">{stat.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-4 card">
        <div className="flex items-center gap-2 border-b border-line/70 px-5 py-4">
          <Trophy className="h-4 w-4 text-accent" />
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Recent wins</h2>
            <p className="text-[11px] text-muted">What they finished lately.</p>
          </div>
        </div>

        {relation === 'friends' ? (
          <div className="divide-y divide-line/60">
            {wins.map((win) => (
              <div key={win.id} className="flex items-center gap-3 px-5 py-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <p className="min-w-0 flex-1 truncate text-[13px] text-ink">{win.title}</p>
                <span className="shrink-0 text-[11px] text-muted">
                  {win.completed_at ? relativeTime(win.completed_at) : ''}
                </span>
              </div>
            ))}
            {wins.length === 0 && (
              <p className="px-5 py-8 text-center text-[12px] text-muted">
                No completed tasks yet — send some encouragement.
              </p>
            )}
          </div>
        ) : (
          <div className="px-5 py-9 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-raised text-muted">
              <Lock className="h-4 w-4" />
            </div>
            <p className="mt-3 text-[13px] font-medium text-ink">Friends only</p>
            <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-muted">
              Add {displayName} as a friend to see what they have been finishing.
            </p>
            {relation === 'none' && (
              <Button size="sm" variant="soft" className="mt-3" onClick={() => void addFriend()} loading={busy}>
                <Sparkles className="h-3.5 w-3.5" /> Send request
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
