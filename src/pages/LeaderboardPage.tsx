import { motion } from 'framer-motion'
import { Crown, Sparkles, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { fetchFriendshipEntries } from '../lib/social'
import type { LeaderboardRow } from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { PageHeader, Segmented, Spinner } from '../components/ui/primitives'
import { cn } from '../lib/utils'

type Scope = 'everyone' | 'friends'
type Metric = 'weekly' | 'all'

export default function LeaderboardPage() {
  const { user } = useAuth()
  const [rows, setRows] = useState<LeaderboardRow[]>([])
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set())
  const [scope, setScope] = useState<Scope>('everyone')
  const [metric, setMetric] = useState<Metric>('weekly')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [board, friends] = await Promise.all([
      supabase.from('leaderboard').select('*').order('weekly_xp', { ascending: false }).limit(100),
      fetchFriendshipEntries(),
    ])
    setRows((board.data ?? []) as LeaderboardRow[])
    setFriendIds(new Set(friends.map((entry) => entry.profile.id)))
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const visible = useMemo(() => {
    const list =
      scope === 'friends'
        ? rows.filter((row) => friendIds.has(row.id) || row.id === user?.id)
        : rows
    return [...list].sort((a, b) =>
      metric === 'weekly' ? b.weekly_xp - a.weekly_xp : b.xp - a.xp,
    )
  }, [rows, scope, metric, friendIds, user?.id])

  const value = (row: LeaderboardRow) => (metric === 'weekly' ? row.weekly_xp : row.xp)
  const podium = visible.slice(0, 3)
  const rest = visible.slice(3)
  const myRank = visible.findIndex((row) => row.id === user?.id) + 1

  return (
    <div>
      <PageHeader
        eyebrow="Leaderboard"
        title="Friendly competition"
        subtitle="Every finished task is 10 XP. No pressure — just momentum, together."
        actions={
          <>
            <Segmented
              value={scope}
              onChange={(next) => {
                playSound('tap')
                setScope(next)
              }}
              options={[
                { value: 'everyone', label: 'Everyone' },
                { value: 'friends', label: 'Friends' },
              ]}
            />
            <Segmented
              value={metric}
              onChange={(next) => {
                playSound('tap')
                setMetric(next)
              }}
              options={[
                { value: 'weekly', label: 'This week' },
                { value: 'all', label: 'All time' },
              ]}
            />
          </>
        }
      />

      {loading ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted">
          <Spinner /> Counting the wins…
        </div>
      ) : visible.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <Trophy className="mx-auto h-6 w-6 text-muted" />
          <p className="mt-3 text-sm font-medium text-ink">No one here yet</p>
          <p className="mt-1 text-[12px] text-muted">
            Complete a task or add a friend, and the board fills up.
          </p>
        </div>
      ) : (
        <>
          {podium.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[podium[1], podium[0], podium[2]].filter(Boolean).map((row, index) => {
                const place = row === podium[0] ? 1 : row === podium[1] ? 2 : 3
                return (
                  <motion.div
                    key={row.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.06 }}
                    className={cn(
                      'card relative flex flex-col items-center px-4 py-6 text-center',
                      place === 1 && 'border-accent/40 bg-accent-soft/30 sm:-mt-2',
                    )}
                  >
                    {place === 1 && <Crown className="h-5 w-5 text-gold" />}
                    <span className="mt-1 text-[11px] font-semibold text-muted">#{place}</span>
                    <div className="mt-2">
                      <Avatar name={row.display_name} url={row.avatar_url} size={place === 1 ? 64 : 52} />
                    </div>
                    <Link
                      to={`/u/${row.username}`}
                      className="mt-2 max-w-full truncate text-[14px] font-semibold text-ink hover:underline"
                    >
                      {row.display_name || row.username}
                    </Link>
                    <p className="text-[11px] text-muted">@{row.username}</p>
                    <p className="mt-2 text-[19px] font-semibold text-accent">{value(row)} XP</p>
                    <p className="text-[10.5px] text-muted">
                      {metric === 'weekly' ? 'this week' : `${row.tasks_done} tasks done`}
                    </p>
                  </motion.div>
                )
              })}
            </div>
          )}

          <div className="card mt-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-line/70 px-5 py-3.5">
              <p className="text-[12px] font-medium text-muted">
                {myRank > 0 ? `You are #${myRank} in this list` : 'Finish a task to join the board'}
              </p>
              <p className="flex items-center gap-1 text-[11px] text-muted">
                <Sparkles className="h-3 w-3 text-accent" /> 10 XP per task
              </p>
            </div>
            <div className="divide-y divide-line/60">
              {rest.map((row, index) => (
                <Link
                  key={row.id}
                  to={`/u/${row.username}`}
                  className={cn(
                    'flex items-center gap-3 px-5 py-3 transition-colors hover:bg-raised/60',
                    row.id === user?.id && 'bg-accent-soft/40',
                  )}
                >
                  <span className="w-5 text-center text-[12px] font-semibold text-muted">
                    {index + 4}
                  </span>
                  <Avatar name={row.display_name} url={row.avatar_url} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ink">
                      {row.display_name || row.username}
                      {row.id === user?.id && <span className="ml-1.5 text-[10px] text-accent">you</span>}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      @{row.username} · {row.tasks_done} tasks
                    </p>
                  </div>
                  <span className="text-[12.5px] font-semibold text-accent">{value(row)} XP</span>
                </Link>
              ))}
              {rest.length === 0 && (
                <p className="px-5 py-6 text-center text-[12px] text-muted">
                  Everyone fits on the podium right now.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
