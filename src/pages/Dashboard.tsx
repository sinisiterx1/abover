import { motion } from 'framer-motion'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  GraduationCap,
  ListChecks,
  Plus,
  Sparkles,
  StickyNote,
  Table2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  addDays,
  addMonths,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { supabase } from '../lib/supabase'
import type { CalendarEntry, Examination, PersonalList, Task } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useDataRefresh } from '../lib/hooks'
import {
  cn,
  countdownLabel,
  daysUntil,
  friendlyDay,
  greeting,
  todayISO,
} from '../lib/utils'
import { Badge, EmptyState, Spinner } from '../components/ui/primitives'
import { SOURCE_META } from '../components/calendar/EntryDetailModal'

export default function Dashboard() {
  const { profile, user } = useAuth()
  const navigate = useNavigate()
  const [entries, setEntries] = useState<CalendarEntry[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [exams, setExams] = useState<Examination[]>([])
  const [lists, setLists] = useState<PersonalList[]>([])
  const [checklistStats, setChecklistStats] = useState({ total: 0, items: 0, done: 0 })
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [entriesRes, tasksRes, examsRes, listsRes, checklistRes] = await Promise.all([
      supabase.from('calendar_entries').select('*').order('entry_date'),
      supabase.from('tasks').select('*').eq('completed', false).order('due_date', { nullsFirst: false }),
      supabase.from('examinations').select('*').order('exam_date'),
      supabase.from('personal_lists').select('*').order('last_viewed_at', { ascending: false, nullsFirst: false }).limit(6),
      supabase.from('checklists').select('*, checklist_items(completed)'),
    ])
    setEntries((entriesRes.data ?? []) as CalendarEntry[])
    setTasks((tasksRes.data ?? []) as Task[])
    setExams((examsRes.data ?? []) as Examination[])
    setLists((listsRes.data ?? []) as PersonalList[])
    const checklistRows = (checklistRes.data ?? []) as {
      id: string
      checklist_items: { completed: boolean }[]
    }[]
    setChecklistStats({
      total: checklistRows.length,
      items: checklistRows.reduce((sum, row) => sum + (row.checklist_items?.length ?? 0), 0),
      done: checklistRows.reduce(
        (sum, row) => sum + (row.checklist_items?.filter((item) => item.completed).length ?? 0),
        0,
      ),
    })
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  const today = todayISO()
  const todayEntries = useMemo(
    () => entries.filter((entry) => entry.entry_date === today),
    [entries, today],
  )
  const upcomingExams = useMemo(
    () => exams.filter((exam) => exam.exam_date >= today),
    [exams, today],
  )
  const nextExam = upcomingExams[0]
  const datedTasks = useMemo(
    () => tasks.filter((task) => task.due_date && task.due_date <= today),
    [tasks, today],
  )
  const recentLists = useMemo(() => lists.slice(0, 4), [lists])

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'you'
  const checklistPct = checklistStats.items
    ? Math.round((checklistStats.done / checklistStats.items) * 100)
    : 0

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-5 w-5 text-muted" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-line/60 bg-surface p-6 shadow-soft sm:p-8">
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-[0.16] blur-3xl"
          style={{ background: 'radial-gradient(circle, hsl(var(--accent)) 0%, transparent 65%)' }}
        />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_320px]">
          <div>
            <Badge className="bg-accent-soft text-accent">
              <Sparkles className="h-3 w-3" /> {format(new Date(), 'EEEE d MMMM')}
            </Badge>
            <h1 className="mt-4 text-[30px] leading-[1.1] sm:text-[42px]">
              {greeting()}, <span className="text-accent">{displayName}</span>.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
              {todayEntries.length > 0
                ? `${todayEntries.length} ${todayEntries.length === 1 ? 'thing' : 'things'} on your calendar today.`
                : 'Your day is clear. A good moment to get ahead.'}
              {tasks.length > 0 && ` ${tasks.length} open ${tasks.length === 1 ? 'task' : 'tasks'} waiting.`}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Today" value={todayEntries.length} icon={CalendarDays} to="/calendar" />
              <Stat label="Open tasks" value={tasks.length} icon={CheckSquare} to="/tasks" />
              <Stat label="Upcoming exams" value={upcomingExams.length} icon={GraduationCap} to="/examinations" />
              <Stat label="Lists" value={lists.length} icon={Table2} to="/lists" />
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <QuickAction label="New calendar entry" onClick={() => navigate('/calendar')} />
              <QuickAction label="New task" onClick={() => navigate('/tasks')} />
              <QuickAction label="New note" onClick={() => navigate('/notes')} />
              <QuickAction label="New list" onClick={() => navigate('/lists')} />
            </div>
          </div>

          <MiniCalendar
            entries={entries}
            onPickDay={(date) => navigate(`/calendar?date=${format(date, 'yyyy-MM-dd')}`)}
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Today */}
        <section className="card card-pad lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted">Your day</p>
              <h2 className="mt-0.5 text-xl">Today&apos;s entries</h2>
            </div>
            <Link
              to="/calendar"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Calendar <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {todayEntries.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="A quiet day"
              description="Nothing is on the calendar. Add an entry or let a dated task appear here."
              compact
            />
          ) : (
            <div className="space-y-2">
              {todayEntries.map((entry, index) => (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.04 }}
                  className="flex items-center gap-3 rounded-xl border border-line/60 px-3.5 py-3"
                >
                  <span
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                      SOURCE_META[entry.source_type].chip,
                    )}
                  >
                    {entry.source_type === 'examination' ? (
                      <GraduationCap className="h-4 w-4" />
                    ) : entry.source_type === 'task' ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <CalendarDays className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{entry.title}</p>
                    <p className="text-[11px] text-muted">
                      {SOURCE_META[entry.source_type].label}
                      {entry.notes ? ` · ${entry.notes}` : ''}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-raised/50 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-wide text-muted">Checklist progress</p>
                <ListChecks className="h-3.5 w-3.5 text-accent" />
              </div>
              <p className="mt-2 font-display text-2xl">{checklistPct}%</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/70">
                <div className="h-full rounded-full bg-accent" style={{ width: `${checklistPct}%` }} />
              </div>
              <p className="mt-1.5 text-[10px] text-muted">
                {checklistStats.done}/{checklistStats.items} items across {checklistStats.total} checklists
              </p>
            </div>
            <div className="rounded-xl bg-raised/50 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-wide text-muted">Due today or earlier</p>
                <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
              </div>
              <p className="mt-2 font-display text-2xl">{datedTasks.length}</p>
              <p className="mt-1.5 truncate text-[10px] text-muted">
                {datedTasks.slice(0, 2).map((task) => task.title).join(' · ') ||
                  'Nothing overdue — beautifully on top of it.'}
              </p>
            </div>
          </div>
        </section>

        {/* Side column */}
        <div className="space-y-5">
          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted">Next examination</p>
              <GraduationCap className="h-4 w-4 text-accent" />
            </div>
            {nextExam ? (
              <button onClick={() => navigate('/examinations')} className="w-full text-left">
                <p className="font-display text-xl leading-snug">{nextExam.name}</p>
                <p className="mt-1 text-xs text-muted">
                  {format(parseISO(nextExam.exam_date), 'EEEE, d MMMM yyyy')} ·{' '}
                  <span className="text-accent">{countdownLabel(nextExam.exam_date)}</span>
                </p>
                <div className="mt-3 flex items-end gap-1.5">
                  <span className="font-display text-4xl leading-none text-accent">
                    {Math.max(0, daysUntil(nextExam.exam_date))}
                  </span>
                  <span className="mb-0.5 text-[10px] uppercase tracking-wide text-muted">
                    days to go
                  </span>
                </div>
              </button>
            ) : (
              <p className="py-3 text-sm text-muted">
                No examinations scheduled.{' '}
                <Link to="/examinations" className="text-accent hover:underline">
                  Add one
                </Link>
              </p>
            )}
          </section>

          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted">Recent lists</p>
              <Table2 className="h-4 w-4 text-accent" />
            </div>
            {recentLists.length === 0 ? (
              <p className="py-2 text-sm text-muted">
                No lists yet.{' '}
                <Link to="/lists" className="text-accent hover:underline">
                  Build one
                </Link>
              </p>
            ) : (
              <div className="space-y-1">
                {recentLists.map((list) => (
                  <Link
                    key={list.id}
                    to={`/lists/${list.id}`}
                    className="flex items-center justify-between rounded-lg px-2 py-2 text-sm text-ink transition-colors hover:bg-raised"
                  >
                    <span className="truncate">{list.name}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-muted" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted">Open tasks</p>
              <CheckSquare className="h-4 w-4 text-accent" />
            </div>
            {tasks.length === 0 ? (
              <p className="py-2 text-sm text-muted">Inbox zero, in the best way.</p>
            ) : (
              <div className="space-y-2">
                {tasks.slice(0, 4).map((task) => (
                  <Link
                    key={task.id}
                    to="/tasks"
                    className="flex items-start gap-2.5 rounded-lg px-1 py-1 transition-colors hover:bg-raised"
                  >
                    <span className="mt-0.5 h-4 w-4 shrink-0 rounded border border-line" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-ink">{task.title}</span>
                      {task.due_date && (
                        <span
                          className={cn(
                            'text-[10px]',
                            task.due_date < today ? 'text-rose-600 dark:text-rose-400' : 'text-muted',
                          )}
                        >
                          {friendlyDay(task.due_date)}
                        </span>
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            )}
            <Link
              to="/tasks"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
            >
              All tasks <ArrowRight className="h-3 w-3" />
            </Link>
          </section>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ShortcutCard icon={CalendarDays} label="Calendar" detail="Month, week & day" to="/calendar" />
        <ShortcutCard icon={Table2} label="Lists & tables" detail="Your own structure" to="/lists" />
        <ShortcutCard icon={StickyNote} label="Notes" detail="Write it down" to="/notes" />
        <ShortcutCard icon={ListChecks} label="Checklists" detail="Step by step" to="/checklists" />
      </section>
    </div>
  )
}

function Stat({
  label,
  value,
  icon: Icon,
  to,
}: {
  label: string
  value: number
  icon: typeof CalendarDays
  to: string
}) {
  return (
    <Link
      to={to}
      className="group rounded-xl border border-line/60 bg-bg/40 p-3 transition-all hover:border-accent/30 hover:bg-surface"
    >
      <Icon className="h-3.5 w-3.5 text-accent" />
      <p className="mt-2 font-display text-[22px] leading-none">{value}</p>
      <p className="mt-1 text-[10px] uppercase tracking-wide text-muted">{label}</p>
    </Link>
  )
}

function QuickAction({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-muted transition-all hover:border-accent/40 hover:text-accent"
    >
      <Plus className="h-3 w-3" /> {label}
    </button>
  )
}

function MiniCalendar({
  entries,
  onPickDay,
}: {
  entries: CalendarEntry[]
  onPickDay: (date: Date) => void
}) {
  const [cursor, setCursor] = useState(new Date())
  const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 })
  const end = endOfWeek(addMonths(startOfMonth(cursor), 1), { weekStartsOn: 1 })
  const total = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  const days = Array.from({ length: total }, (_, index) => addDays(start, index))
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of entries) {
      map.set(entry.entry_date, (map.get(entry.entry_date) ?? 0) + 1)
    }
    return map
  }, [entries])

  return (
    <div className="rounded-2xl border border-line/70 bg-bg/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-display text-base">{format(cursor, 'MMMM yyyy')}</p>
        <div className="flex gap-0.5">
          <button
            onClick={() => setCursor(addMonths(cursor, -1))}
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-ink"
            aria-label="Previous month"
          >
            ‹
          </button>
          <button
            onClick={() => setCursor(addMonths(cursor, 1))}
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-ink"
            aria-label="Next month"
          >
            ›
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => (
          <span key={index} className="text-[9px] uppercase text-muted/60">
            {label}
          </span>
        ))}
        {days.map((day) => {
          const iso = format(day, 'yyyy-MM-dd')
          const count = counts.get(iso) ?? 0
          return (
            <button
              key={iso}
              onClick={() => onPickDay(day)}
              className={cn(
                'relative mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11px] transition-colors',
                isToday(day)
                  ? 'bg-accent font-semibold text-accent-ink'
                  : isSameMonth(day, cursor)
                    ? 'text-ink hover:bg-raised'
                    : 'text-muted/40',
                isSameDay(day, new Date()) && 'ring-1 ring-accent/30',
              )}
            >
              {format(day, 'd')}
              {count > 0 && !isToday(day) && (
                <span className="absolute bottom-0.5 h-[3px] w-[3px] rounded-full bg-accent" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ShortcutCard({
  icon: Icon,
  label,
  detail,
  to,
}: {
  icon: typeof CalendarDays
  label: string
  detail: string
  to: string
}) {
  return (
    <Link
      to={to}
      className="card group flex items-center gap-3 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-lift"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
      </span>
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="block text-[11px] text-muted">{detail}</span>
      </span>
      <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}
