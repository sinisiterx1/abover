import { motion } from 'framer-motion'
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Plus,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDataRefresh } from '../lib/hooks'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import {
  fetchFriendActivity,
  fetchMySpaces,
  fetchProfiles,
} from '../lib/social'
import type { LeaderboardRow, PublicProfile, Space, Task } from '../lib/types'
import { Avatar } from '../components/ui/Avatar'
import { Button, Input } from '../components/ui/primitives'
import { cn, friendlyDay, greeting, prettyDate, relativeTime, todayISO } from '../lib/utils'

interface ActivityRow {
  id: string
  user_id: string
  title: string
  completed_at: string | null
}

interface HomeState {
  tasks: Task[]
  spaces: Space[]
  activity: ActivityRow[]
  people: Record<string, PublicProfile>
  leaders: LeaderboardRow[]
  streak: number
}

const EMPTY: HomeState = {
  tasks: [],
  spaces: [],
  activity: [],
  people: {},
  leaders: [],
  streak: 0,
}

export default function Home() {
  const { user, profile } = useAuth()
  const toast = useToast()
  const [state, setState] = useState<HomeState>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [newTask, setNewTask] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    if (!user) return
    const [tasksResult, spaces, activity, leadersResult] = await Promise.all([
      supabase
        .from('tasks')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300),
      fetchMySpaces(),
      fetchFriendActivity(),
      supabase.from('leaderboard').select('*').order('weekly_xp', { ascending: false }).limit(3),
    ])

    const tasks = (tasksResult.data ?? []) as Task[]
    const people = await fetchProfiles(activity.map((row) => row.user_id))

    const completedDays = new Set(
      tasks
        .filter((task) => task.completed_at)
        .map((task) => task.completed_at!.slice(0, 10)),
    )
    const cursor = new Date()
    cursor.setHours(0, 0, 0, 0)
    if (!completedDays.has(todayISO()) && completedDays.size > 0) {
      cursor.setDate(cursor.getDate() - 1)
    }
    let streak = 0
    while (completedDays.has(format(cursor, 'yyyy-MM-dd'))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }

    setState({
      tasks,
      spaces,
      activity: activity as ActivityRow[],
      people,
      leaders: (leadersResult.data ?? []) as LeaderboardRow[],
      streak,
    })
    setLoading(false)
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  useDataRefresh(() => {
    void load()
  })

  const today = todayISO()
  const stats = useMemo(() => {
    const weekStart = new Date()
    weekStart.setHours(0, 0, 0, 0)
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
    const doneWeek = state.tasks.filter(
      (task) => task.completed_at && new Date(task.completed_at) >= weekStart,
    ).length
    const doneToday = state.tasks.filter((task) => task.completed_at?.slice(0, 10) === today).length
    const dueToday = state.tasks.filter((task) => !task.completed && task.due_date === today)
    const overdue = state.tasks.filter(
      (task) => !task.completed && task.due_date && task.due_date < today,
    )
    return {
      doneWeek,
      doneToday,
      dueToday,
      overdue,
      weekXp: doneWeek * 10,
      open: state.tasks.filter((task) => !task.completed).length,
    }
  }, [state.tasks, today])

  const focus = [...stats.overdue, ...stats.dueToday].slice(0, 6)
  const displayName = profile?.display_name || profile?.username || 'there'

  async function addTask(event: FormEvent) {
    event.preventDefault()
    if (!user || !newTask.trim()) return
    setAdding(true)
    const { error } = await supabase.from('tasks').insert({
      user_id: user.id,
      title: newTask.trim(),
      due_date: today,
      priority: 'medium',
    })
    setAdding(false)
    if (error) {
      playSound('error')
      toast('Could not add task', error.message, 'error')
      return
    }
    playSound('success')
    setNewTask('')
    void load()
  }

  async function toggleTask(task: Task) {
    const completed = !task.completed
    const { error } = await supabase
      .from('tasks')
      .update({ completed, completed_at: completed ? new Date().toISOString() : null })
      .eq('id', task.id)
    if (error) {
      toast('Could not update task', error.message, 'error')
      return
    }
    playSound(completed ? 'success' : 'tap')
    void load()
  }

  return (
    <div className="space-y-5">
      {/* Greeting */}
      <section className="relative overflow-hidden rounded-3xl border border-line/70 bg-surface px-5 py-6 sm:px-8 sm:py-8">
        <div
          className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(circle, hsl(var(--accent) / 0.28) 0%, transparent 65%)' }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-accent">
              {format(new Date(), 'EEEE, d MMMM')}
            </p>
            <h1 className="mt-2 text-[28px] leading-tight sm:text-[34px]">
              {greeting()}, {displayName}.
            </h1>
            <p className="mt-1.5 max-w-lg text-sm text-muted">
              {stats.dueToday.length > 0
                ? `${stats.dueToday.length} thing${stats.dueToday.length === 1 ? '' : 's'} for today. Small steps still count.`
                : 'Nothing due today — good time to get ahead or start something with your people.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="chip">
              <Flame className="h-3.5 w-3.5 text-accent" />
              {state.streak} day streak
            </span>
            <span className="chip">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              {stats.weekXp} XP this week
            </span>
          </div>
        </div>

        <form onSubmit={addTask} className="relative mt-6 flex gap-2">
          <Input
            value={newTask}
            onChange={(event) => setNewTask(event.target.value)}
            placeholder="Add something for today…"
            className="h-11 bg-surface"
          />
          <Button type="submit" loading={adding} className="shrink-0">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Add</span>
          </Button>
        </form>
      </section>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Due today', value: stats.dueToday.length, note: 'to finish' },
          { label: 'Done today', value: stats.doneToday, note: 'little wins' },
          { label: 'This week', value: stats.doneWeek, note: `${stats.weekXp} XP` },
          { label: 'Open tasks', value: stats.open, note: 'in total' },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            className="card px-4 py-4"
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{stat.label}</p>
            <p className="mt-1.5 text-[26px] font-semibold leading-none text-ink">{stat.value}</p>
            <p className="mt-1 text-[11px] text-muted">{stat.note}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        {/* Focus list */}
        <div className="space-y-5">
          <section className="card">
            <div className="flex items-center justify-between border-b border-line/70 px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Today’s focus</h2>
                <p className="text-[11px] text-muted">Overdue first, then what is due today.</p>
              </div>
              <Link to="/tasks" className="text-[12px] font-medium text-accent hover:underline">
                All tasks
              </Link>
            </div>
            <div className="divide-y divide-line/60">
              {focus.map((task) => (
                <div key={task.id} className="flex items-start gap-3 px-5 py-3.5">
                  <button
                    onClick={() => void toggleTask(task)}
                    aria-label={`Complete ${task.title}`}
                    className="mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-md border border-line text-transparent transition-all hover:border-accent hover:text-accent"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug text-ink">{task.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {task.due_date ? friendlyDay(task.due_date) : 'No date'}
                      {task.due_date && task.due_date < today && (
                        <span className="ml-1.5 text-rose-500">overdue</span>
                      )}
                      {task.priority === 'high' && <span className="ml-1.5 text-accent">high priority</span>}
                    </p>
                  </div>
                </div>
              ))}
              {!loading && focus.length === 0 && (
                <div className="px-5 py-10 text-center">
                  <CheckCircle2 className="mx-auto h-6 w-6 text-accent" />
                  <p className="mt-2 text-sm font-medium text-ink">All clear for today</p>
                  <p className="mt-0.5 text-[12px] text-muted">Add something small above, or enjoy the space.</p>
                </div>
              )}
              {loading && <div className="skeleton mx-5 my-4 h-16" />}
            </div>
          </section>

          <section className="card">
            <div className="flex items-center justify-between border-b border-line/70 px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Friend wins</h2>
                <p className="text-[11px] text-muted">Little things your people finished.</p>
              </div>
              <Link to="/friends" className="text-[12px] font-medium text-accent hover:underline">
                Friends
              </Link>
            </div>
            <div className="divide-y divide-line/60">
              {state.activity.slice(0, 5).map((row) => {
                const person = state.people[row.user_id]
                if (!person) return null
                return (
                  <div key={row.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={person.display_name} url={person.avatar_url} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] text-ink">
                        <Link to={`/u/${person.username}`} className="font-medium hover:underline">
                          {person.display_name || person.username}
                        </Link>{' '}
                        finished {row.title}
                      </p>
                      <p className="text-[11px] text-muted">
                        {row.completed_at ? relativeTime(row.completed_at) : ''}
                      </p>
                    </div>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  </div>
                )
              })}
              {!loading && state.activity.length === 0 && (
                <div className="px-5 py-8 text-center">
                  <Users className="mx-auto h-5 w-5 text-muted" />
                  <p className="mt-2 text-[12px] text-muted">
                    Add a friend to see their wins here.
                  </p>
                  <Link to="/friends">
                    <Button size="sm" variant="soft" className="mt-3">
                      Find people
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <section className="card">
            <div className="flex items-center justify-between border-b border-line/70 px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Your spaces</h2>
                <p className="text-[11px] text-muted">Shared goals and group chat.</p>
              </div>
              <Link to="/spaces" className="text-[12px] font-medium text-accent hover:underline">
                See all
              </Link>
            </div>
            <div className="space-y-1 p-2">
              {state.spaces.slice(0, 3).map((space) => (
                <Link
                  key={space.id}
                  to={`/spaces/${space.id}`}
                  onClick={() => playSound('tap')}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-raised"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-raised text-lg">
                    {space.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{space.name}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {space.description || 'A shared space'}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted" />
                </Link>
              ))}
              {!loading && state.spaces.length === 0 && (
                <div className="px-3 py-6 text-center">
                  <Users className="mx-auto h-5 w-5 text-muted" />
                  <p className="mt-2 text-[12px] text-muted">No spaces yet.</p>
                  <Link to="/spaces">
                    <Button size="sm" variant="soft" className="mt-3">
                      Create a space
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <div className="flex items-center justify-between border-b border-line/70 px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Weekly leaderboard</h2>
                <p className="text-[11px] text-muted">Every finished task is 10 XP.</p>
              </div>
              <Link to="/leaderboard" className="text-[12px] font-medium text-accent hover:underline">
                Full list
              </Link>
            </div>
            <div className="space-y-1 p-2">
              {state.leaders.map((row, index) => (
                <Link
                  key={row.id}
                  to={`/u/${row.username}`}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-raised',
                    row.id === user?.id && 'bg-accent-soft/50',
                  )}
                >
                  <span className="w-4 text-center text-[11px] font-semibold text-muted">{index + 1}</span>
                  <Avatar name={row.display_name} url={row.avatar_url} size={28} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                    {row.display_name || row.username}
                  </span>
                  <span className="text-[11px] font-semibold text-accent">{row.weekly_xp} XP</span>
                </Link>
              ))}
              {!loading && state.leaders.length === 0 && (
                <div className="px-3 py-6 text-center">
                  <Trophy className="mx-auto h-5 w-5 text-muted" />
                  <p className="mt-2 text-[12px] text-muted">Finished tasks appear here.</p>
                </div>
              )}
            </div>
          </section>

          <section className="card p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Jump back in</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { to: '/notes', label: 'Notes' },
                { to: '/calendar', label: 'Calendar' },
                { to: '/spaces', label: 'Spaces' },
                { to: '/chat', label: 'Chat' },
              ].map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => playSound('tap')}
                  className="rounded-xl border border-line bg-surface px-3 py-2.5 text-[12px] font-medium text-ink transition-colors hover:border-accent/40 hover:bg-raised"
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-muted">
              Member since {prettyDate(profile?.created_at ?? null, 'MMMM yyyy')}
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
