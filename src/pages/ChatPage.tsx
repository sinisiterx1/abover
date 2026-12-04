import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, MessagesSquare, Search, Send, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format, isToday } from 'date-fns'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { fetchFriendshipEntries, fetchMySpaces } from '../lib/social'
import type { FriendEntry } from '../lib/social'
import type { Message, Space } from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { Button, EmptyState, Input, Spinner } from '../components/ui/primitives'
import { cn } from '../lib/utils'

interface Thread {
  key: string
  kind: 'dm' | 'space'
  id: string
  title: string
  subtitle: string
  avatarUrl?: string | null
  emoji?: string
  lastAt: string | null
  lastBody: string | null
}

export default function ChatPage() {
  const { thread: threadParam } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [friends, setFriends] = useState<FriendEntry[]>([])
  const [spaces, setSpaces] = useState<Space[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const [friendList, spaceList, messageResult] = await Promise.all([
      fetchFriendshipEntries(),
      fetchMySpaces(),
      supabase.from('messages').select('*').order('created_at', { ascending: true }).limit(600),
    ])
    setFriends(friendList)
    setSpaces(spaceList)
    setMessages((messageResult.data ?? []) as Message[])
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel('abover-chat-inbox')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const message = payload.new as Message
          const mine =
            message.sender_id === user.id ||
            message.recipient_id === user.id ||
            (message.space_id !== null && spaces.some((space) => space.id === message.space_id))
          if (!mine) return
          if (message.sender_id !== user.id) playSound('message')
          setMessages((current) =>
            current.some((item) => item.id === message.id) ? current : [...current, message],
          )
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user, spaces])

  const parsed = useMemo(() => {
    if (!threadParam?.startsWith('dm-')) {
      if (threadParam?.startsWith('space-')) return { kind: 'space' as const, id: threadParam.slice(6) }
      return null
    }
    return { kind: 'dm' as const, id: threadParam.slice(3) }
  }, [threadParam])

  const activeFriend = parsed?.kind === 'dm' ? friends.find((entry) => entry.profile.id === parsed.id) : undefined
  const activeSpace = parsed?.kind === 'space' ? spaces.find((space) => space.id === parsed.id) : undefined

  const threads = useMemo<Thread[]>(() => {
    const list: Thread[] = []

    for (const entry of friends) {
      const other = entry.profile.id
      const threadMessages = messages.filter(
        (message) =>
          message.space_id === null &&
          ((message.sender_id === user?.id && message.recipient_id === other) ||
            (message.recipient_id === user?.id && message.sender_id === other)),
      )
      const last = threadMessages[threadMessages.length - 1]
      list.push({
        key: `dm-${other}`,
        kind: 'dm',
        id: other,
        title: entry.profile.display_name || entry.profile.username,
        subtitle: last?.body ?? `@${entry.profile.username}`,
        avatarUrl: entry.profile.avatar_url,
        lastAt: last?.created_at ?? null,
        lastBody: last?.body ?? null,
      })
    }

    for (const space of spaces) {
      const threadMessages = messages.filter((message) => message.space_id === space.id)
      const last = threadMessages[threadMessages.length - 1]
      list.push({
        key: `space-${space.id}`,
        kind: 'space',
        id: space.id,
        title: space.name,
        subtitle: last?.body ?? 'Group chat',
        emoji: space.emoji,
        lastAt: last?.created_at ?? null,
        lastBody: last?.body ?? null,
      })
    }

    return list
      .filter((item) => item.title.toLowerCase().includes(filter.trim().toLowerCase()))
      .sort((a, b) => {
        if (!a.lastAt && !b.lastAt) return a.title.localeCompare(b.title)
        if (!a.lastAt) return 1
        if (!b.lastAt) return -1
        return b.lastAt.localeCompare(a.lastAt)
      })
  }, [friends, spaces, messages, user?.id, filter])

  const conversation = useMemo(() => {
    if (!parsed) return []
    if (parsed.kind === 'space') return messages.filter((message) => message.space_id === parsed.id)
    return messages.filter(
      (message) =>
        message.space_id === null &&
        ((message.sender_id === user?.id && message.recipient_id === parsed.id) ||
          (message.recipient_id === user?.id && message.sender_id === parsed.id)),
    )
  }, [messages, parsed, user?.id])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [conversation.length, parsed?.id])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!user || !parsed || !body.trim()) return
    setSending(true)
    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: user.id,
        body: body.trim(),
        ...(parsed.kind === 'space' ? { space_id: parsed.id } : { recipient_id: parsed.id }),
      })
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
    setMessages((current) => [...current, data as Message])
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-muted">
        <Spinner /> Loading your chats…
      </div>
    )
  }

  const title = activeSpace
    ? `${activeSpace.emoji} ${activeSpace.name}`
    : activeFriend
      ? activeFriend.profile.display_name || activeFriend.profile.username
      : null

  return (
    <div>
      <div className="mb-4 flex items-end justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">Chat</p>
          <h1 className="mt-1 text-[26px] leading-tight">Talk it out</h1>
        </div>
        <Link to="/friends" className="text-[12px] font-medium text-accent hover:underline">
          Find friends
        </Link>
      </div>

      <div className="card overflow-hidden">
        <div className="grid h-[calc(100dvh-250px)] min-h-[430px] lg:h-[calc(100dvh-210px)] lg:grid-cols-[290px_1fr]">
          {/* Inbox */}
          <div className={cn('flex-col border-r border-line/70', parsed ? 'hidden lg:flex' : 'flex')}>
            <div className="border-b border-line/70 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <Input
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Search chats"
                  className="h-9 pl-9 text-[12.5px]"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {threads.map((item) => (
                <button
                  key={item.key}
                  onClick={() => {
                    playSound('tap')
                    navigate(`/chat/${item.key}`)
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-raised',
                    threadParam === item.key && 'bg-accent-soft/60',
                  )}
                >
                  {item.kind === 'space' ? (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised text-lg">
                      {item.emoji}
                    </span>
                  ) : (
                    <Avatar name={item.title} url={item.avatarUrl} size={36} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-medium text-ink">{item.title}</span>
                      {item.lastAt && (
                        <span className="shrink-0 text-[10px] text-muted">
                          {isToday(new Date(item.lastAt)) ? format(new Date(item.lastAt), 'HH:mm') : format(new Date(item.lastAt), 'd MMM')}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                      {item.lastBody ?? item.subtitle}
                    </span>
                  </span>
                </button>
              ))}
              {threads.length === 0 && (
                <p className="px-3 py-8 text-center text-[12px] text-muted">
                  No chats yet. Add a friend or join a space.
                </p>
              )}
            </div>
          </div>

          {/* Conversation */}
          {parsed ? (
            <div className="flex min-h-0 flex-col">
              <div className="flex items-center gap-2 border-b border-line/70 px-3 py-2.5">
                <button
                  onClick={() => navigate('/chat')}
                  className="icon-btn lg:hidden"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                {activeSpace ? (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-base">
                    {activeSpace.emoji}
                  </span>
                ) : (
                  <Avatar
                    name={activeFriend?.profile.display_name}
                    url={activeFriend?.profile.avatar_url}
                    size={32}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">{title}</p>
                  <p className="truncate text-[11px] text-muted">
                    {activeSpace
                      ? 'Space chat'
                      : activeFriend
                        ? `@${activeFriend.profile.username}`
                        : 'Friend'}
                  </p>
                </div>
                {activeSpace && (
                  <Link to={`/spaces/${activeSpace.id}`} className="chip">
                    <Users className="h-3 w-3" /> Space
                  </Link>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {conversation.length === 0 && (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft">
                      <MessagesSquare className="h-5 w-5 text-accent" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-ink">Say hi</p>
                    <p className="mt-1 max-w-[16rem] text-[12px] text-muted">
                      No messages yet. Send the first one and get the week moving.
                    </p>
                  </div>
                )}
                <AnimatePresence initial={false}>
                  {conversation.map((message, index) => {
                    const mine = message.sender_id === user?.id
                    const previous = conversation[index - 1]
                    const gap =
                      !previous ||
                      new Date(message.created_at).getTime() - new Date(previous.created_at).getTime() >
                        10 * 60 * 1000
                    return (
                      <motion.div
                        key={message.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}
                      >
                        {gap && (
                          <p className="mb-1 px-1 text-[10px] text-muted">
                            {isToday(new Date(message.created_at))
                              ? format(new Date(message.created_at), 'HH:mm')
                              : format(new Date(message.created_at), 'd MMM, HH:mm')}
                          </p>
                        )}
                        <div
                          className={cn(
                            'max-w-[78%] px-3.5 py-2.5 text-[13px] leading-relaxed',
                            mine ? 'bubble-me' : 'bubble-them',
                          )}
                        >
                          {message.body}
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
                  placeholder={`Message ${activeSpace ? 'the space' : title ?? ''}…`}
                  className="h-11"
                  maxLength={2000}
                />
                <Button type="submit" loading={sending} className="h-11 shrink-0 px-4">
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          ) : (
            <div className="hidden lg:block">
              <EmptyState
                icon={MessagesSquare}
                title="Your conversations"
                description="Pick a friend or a space on the left. Messages arrive in real time."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
