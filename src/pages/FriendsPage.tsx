import { motion } from 'framer-motion'
import { Check, MessageCircle, Search, UserPlus, Users, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import {
  fetchFriendshipEntries,
  fetchIncomingRequests,
  fetchOutgoingRequests,
  type FriendEntry,
} from '../lib/social'
import type { PublicProfile } from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { Button, EmptyState, Input } from '../components/ui/primitives'
import { cn } from '../lib/utils'

type Tab = 'friends' | 'requests' | 'find'

export default function FriendsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [tab, setTab] = useState<Tab>('friends')
  const [friends, setFriends] = useState<FriendEntry[]>([])
  const [incoming, setIncoming] = useState<FriendEntry[]>([])
  const [outgoing, setOutgoing] = useState<FriendEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PublicProfile[]>([])
  const [searching, setSearching] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [friendList, incomingList, outgoingList] = await Promise.all([
      fetchFriendshipEntries(),
      fetchIncomingRequests(),
      fetchOutgoingRequests(),
    ])
    setFriends(friendList)
    setIncoming(incomingList)
    setOutgoing(outgoingList)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    let active = true
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    setSearching(true)
    const timer = window.setTimeout(() => {
      void supabase
        .from('public_profiles')
        .select('*')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .neq('id', user?.id ?? '')
        .limit(12)
        .then(({ data, error }) => {
          if (!active) return
          setSearching(false)
          if (error) {
            toast('Search failed', error.message, 'error')
            return
          }
          setResults((data ?? []) as PublicProfile[])
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, toast, user?.id])

  async function addFriend(username: string) {
    setBusyId(username)
    const { data, error } = await supabase.rpc('abover_send_friend_request', { p_username: username })
    setBusyId(null)
    if (error) {
      playSound('error')
      toast('Could not send request', error.message, 'error')
      return
    }
    const status = String(data)
    if (status === 'friends') {
      playSound('tap')
      toast('Already friends', `You and @${username} are connected.`)
    } else if (status === 'pending') {
      playSound('tap')
      toast('Request already sent', 'Waiting for them to accept.')
    } else if (status === 'accepted') {
      playSound('join')
      toast('You are friends now', `@${username} had already asked you.`)
    } else if (status === 'requested') {
      playSound('success')
      toast('Request sent', `We will let you know when @${username} accepts.`)
    } else {
      playSound('error')
      toast('Account not found', 'Check the username and try again.', 'error')
    }
    void load()
  }

  async function respond(id: string, accept: boolean) {
    setBusyId(id)
    const { error } = await supabase.rpc('abover_respond_friend_request', {
      p_id: id,
      p_accept: accept,
    })
    setBusyId(null)
    if (error) {
      playSound('error')
      toast('Could not update request', error.message, 'error')
      return
    }
    playSound(accept ? 'join' : 'tap')
    toast(accept ? 'Friend added' : 'Request declined')
    void load()
  }

  async function removeFriend(entry: FriendEntry) {
    const { error } = await supabase.from('friendships').delete().eq('id', entry.friendship.id)
    if (error) {
      toast('Could not remove friend', error.message, 'error')
      return
    }
    playSound('tap')
    toast('Removed', `@${entry.profile.username} is no longer in your friends.`)
    void load()
  }

  const friendIds = new Set(friends.map((entry) => entry.profile.id))
  const outgoingIds = new Set(outgoing.map((entry) => entry.profile.id))

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">Friends</p>
          <h1 className="mt-1 text-[28px] leading-tight">Your circle</h1>
          <p className="mt-1 text-sm text-muted">
            {friends.length} friend{friends.length === 1 ? '' : 's'}
            {incoming.length > 0 ? ` · ${incoming.length} request${incoming.length === 1 ? '' : 's'} waiting` : ''}
          </p>
        </div>
        <div className="flex rounded-xl bg-raised p-1">
          {(
            [
              { id: 'friends', label: 'Friends' },
              { id: 'requests', label: `Requests${incoming.length ? ` (${incoming.length})` : ''}` },
              { id: 'find', label: 'Find people' },
            ] as { id: Tab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => {
                playSound('tap')
                setTab(item.id)
              }}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-all',
                tab === item.id ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'friends' && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {friends.map((entry, index) => (
            <motion.div
              key={entry.friendship.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className="card p-4"
            >
              <div className="flex items-start gap-3">
                <Avatar
                  name={entry.profile.display_name}
                  url={entry.profile.avatar_url}
                  size={44}
                  dot={entry.profile.last_seen && Date.now() - new Date(entry.profile.last_seen).getTime() < 300_000 ? 'online' : 'offline'}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/u/${entry.profile.username}`}
                    className="block truncate text-[14px] font-semibold text-ink hover:underline"
                  >
                    {entry.profile.display_name || entry.profile.username}
                  </Link>
                  <p className="truncate text-[11.5px] text-muted">@{entry.profile.username}</p>
                  {entry.profile.status_text && (
                    <p className="mt-1 line-clamp-1 text-[11.5px] text-muted">{entry.profile.status_text}</p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  size="sm"
                  variant="soft"
                  className="flex-1"
                  onClick={() => {
                    playSound('tap')
                    navigate(`/chat/dm-${entry.profile.id}`)
                  }}
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Message
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void removeFriend(entry)}
                  aria-label={`Remove ${entry.profile.username}`}
                >
                  Remove
                </Button>
              </div>
            </motion.div>
          ))}
          {!loading && friends.length === 0 && (
            <div className="card sm:col-span-2 xl:col-span-3">
              <EmptyState
                icon={Users}
                title="No friends yet"
                description="Find someone by their username. Once you are friends you can chat and see each other's wins."
                action={<Button onClick={() => setTab('find')}>Find people</Button>}
              />
            </div>
          )}
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-4">
          <div className="card">
            <div className="border-b border-line/70 px-5 py-4">
              <h2 className="text-[14px] font-semibold text-ink">Waiting for you</h2>
              <p className="text-[11px] text-muted">Accept to start chatting.</p>
            </div>
            <div className="divide-y divide-line/60">
              {incoming.map((entry) => (
                <div key={entry.friendship.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={entry.profile.display_name} url={entry.profile.avatar_url} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/u/${entry.profile.username}`} className="block text-[13px] font-medium text-ink hover:underline">
                      {entry.profile.display_name || entry.profile.username}
                    </Link>
                    <p className="text-[11px] text-muted">@{entry.profile.username}</p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => void respond(entry.friendship.id, true)}
                    loading={busyId === entry.friendship.id}
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void respond(entry.friendship.id, false)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              {incoming.length === 0 && (
                <p className="px-5 py-8 text-center text-[12px] text-muted">No requests right now.</p>
              )}
            </div>
          </div>

          {outgoing.length > 0 && (
            <div className="card">
              <div className="border-b border-line/70 px-5 py-4">
                <h2 className="text-[14px] font-semibold text-ink">Sent by you</h2>
                <p className="text-[11px] text-muted">Waiting on an answer.</p>
              </div>
              <div className="divide-y divide-line/60">
                {outgoing.map((entry) => (
                  <div key={entry.friendship.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={entry.profile.display_name} url={entry.profile.avatar_url} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-ink">
                        {entry.profile.display_name || entry.profile.username}
                      </p>
                      <p className="text-[11px] text-muted">@{entry.profile.username}</p>
                    </div>
                    <span className="chip">Pending</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'find' && (
        <div>
          <div className="card p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by username or name…"
                className="h-11 pl-10"
                autoFocus
              />
            </div>
            <p className="mt-2 text-[11px] text-muted">
              Usernames are unique. Ask a friend for theirs if you cannot find them.
            </p>
          </div>

          <div className="mt-4 space-y-2">
            {!searching && query.trim().length >= 2 && results.length === 0 && (
              <div className="card">
                <EmptyState
                  icon={Search}
                  title="No one found"
                  description="Usernames are short and unique — try the exact one."
                  compact
                />
              </div>
            )}
            {results.map((person) => {
              const isFriend = friendIds.has(person.id)
              const requested = outgoingIds.has(person.id)
              return (
                <div key={person.id} className="card flex items-center gap-3 p-3.5">
                  <Avatar name={person.display_name} url={person.avatar_url} size={40} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/u/${person.username}`} className="block truncate text-[13.5px] font-medium text-ink hover:underline">
                      {person.display_name || person.username}
                    </Link>
                    <p className="truncate text-[11.5px] text-muted">
                      @{person.username}
                      {person.status_text ? ` · ${person.status_text}` : ''}
                    </p>
                  </div>
                  {isFriend ? (
                    <span className="chip">
                      <Check className="h-3 w-3 text-emerald-500" /> Friends
                    </span>
                  ) : requested ? (
                    <span className="chip">Requested</span>
                  ) : (
                    <Button
                      size="sm"
                      variant="soft"
                      loading={busyId === person.username}
                      onClick={() => void addFriend(person.username)}
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Add
                    </Button>
                  )}
                </div>
              )
            })}
            {query.trim().length < 2 && (
              <div className="card">
                <EmptyState
                  icon={UserPlus}
                  title="Find your people"
                  description="Type at least two characters of a username or name to search."
                  compact
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
