import { motion } from 'framer-motion'
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  addDays,
  addMonths,
  addWeeks,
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
import type { CalendarEntry } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useSettings } from '../context/SettingsContext'
import { useDataRefresh } from '../lib/hooks'
import { cn, notifyDataChanged, prettyDate, toISODate, todayISO } from '../lib/utils'
import { PageHeader, Button, EmptyState, Field, Input, Segmented, Textarea } from '../components/ui/primitives'
import { Modal } from '../components/ui/Modal'
import { EntryDetailModal, SOURCE_META } from '../components/calendar/EntryDetailModal'

type View = 'month' | 'week' | 'day'

const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'day', label: 'Day' },
]

export default function CalendarPage() {
  const { user } = useAuth()
  const { prefs } = useSettings()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const [view, setView] = useState<View>(prefs.default_view ?? 'month')
  const [cursor, setCursor] = useState<Date>(() => {
    const dateParam = params.get('date')
    return dateParam ? parseISO(dateParam) : new Date()
  })
  const [selected, setSelected] = useState<Date>(() => {
    const dateParam = params.get('date')
    return dateParam ? parseISO(dateParam) : new Date()
  })
  const [entries, setEntries] = useState<CalendarEntry[]>([])
  const [, setLoading] = useState(true)
  const [detail, setDetail] = useState<CalendarEntry | null>(null)
  const [editing, setEditing] = useState<CalendarEntry | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<CalendarEntry | null>(null)

  const weekStartsOn = (prefs.week_starts_on === 0 ? 0 : 1) as 0 | 1

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('calendar_entries')
      .select('*')
      .order('entry_date', { ascending: true })
    if (error) {
      toast('Could not load calendar', error.message, 'error')
    } else {
      setEntries((data ?? []) as CalendarEntry[])
    }
    setLoading(false)
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel('calendar-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calendar_entries', filter: `user_id=eq.${user.id}` },
        () => void load(),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user, load])

  // Apply the saved default view once preferences have loaded.
  const appliedDefaultView = useRef(false)
  useEffect(() => {
    if (appliedDefaultView.current) return
    appliedDefaultView.current = true
    setView(prefs.default_view ?? 'month')
  }, [prefs.default_view])

  useEffect(() => {
    const dateParam = params.get('date')
    if (dateParam) {
      setCursor(parseISO(dateParam))
      setSelected(parseISO(dateParam))
    }
  }, [params])

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>()
    for (const entry of entries) {
      const list = map.get(entry.entry_date) ?? []
      list.push(entry)
      map.set(entry.entry_date, list)
    }
    return map
  }, [entries])

  const days = useMemo(() => {
    if (view === 'day') return [cursor]
    if (view === 'week') {
      const start = startOfWeek(cursor, { weekStartsOn })
      return Array.from({ length: 7 }, (_, i) => addDays(start, i))
    }
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn })
    const end = endOfWeek(addMonths(startOfMonth(cursor), 1), { weekStartsOn })
    const count = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
    return Array.from({ length: Math.max(35, count) }, (_, i) => addDays(start, i))
  }, [view, cursor, weekStartsOn])

  const weekdayLabels = useMemo(() => {
    const start = startOfWeek(new Date(), { weekStartsOn })
    return Array.from({ length: 7 }, (_, i) => format(addDays(start, i), 'EEEEE'))
  }, [weekStartsOn])

  const selectedEntries = byDate.get(toISODate(selected)) ?? []

  function shift(direction: -1 | 1) {
    if (view === 'month') return setCursor(addMonths(cursor, direction))
    if (view === 'week') return setCursor(addWeeks(cursor, direction))
    const next = addDays(cursor, direction)
    setCursor(next)
    setSelected(next)
    setParams({ date: toISODate(next) })
  }

  function goToday() {
    setCursor(new Date())
    setSelected(new Date())
    setParams({})
  }

  function pickDate(date: Date) {
    setSelected(date)
    if (!isSameMonth(date, cursor) && view === 'month') setCursor(date)
    setParams({ date: toISODate(date) })
  }

  function openCreate(date?: Date) {
    setEditing(null)
    setSelected(date ?? selected)
    setFormOpen(true)
  }

  async function removeEntry(entry: CalendarEntry) {
    const { error } = await supabase.from('calendar_entries').delete().eq('id', entry.id)
    if (error) {
      toast('Could not delete', error.message, 'error')
      return
    }
    setDeleting(null)
    setDetail(null)
    notifyDataChanged()
    void load()
    toast('Entry removed')
  }

  const heading =
    view === 'month'
      ? format(cursor, 'MMMM yyyy')
      : view === 'week'
        ? `${format(startOfWeek(cursor, { weekStartsOn }), 'd MMM')} – ${format(endOfWeek(cursor, { weekStartsOn }), 'd MMM yyyy')}`
        : format(cursor, 'EEEE, d MMMM yyyy')

  return (
    <div>
      <PageHeader
        eyebrow="Calendar"
        title={view === 'day' ? 'Your day' : heading}
        subtitle="Everything dated lives here — created by hand or synced from your tasks and examinations."
        actions={
          <>
            <Segmented value={view} options={VIEW_OPTIONS} onChange={(next) => setView(next)} />
            <Button onClick={() => openCreate()}>
              <Plus className="h-4 w-4" /> Add entry
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-1">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Next">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <p className="ml-1 hidden text-sm font-medium text-ink sm:block">{heading}</p>
          <button
            onClick={goToday}
            className="rounded-xl border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/40 hover:text-ink"
          >
            Today
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-3 text-[10px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Entry
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" /> Exam
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Task
            </span>
          </div>
        </div>

        {view !== 'day' && (
          <div className="grid grid-cols-7 border-b border-line/70 bg-raised/30">
            {weekdayLabels.map((label, index) => (
              <div
                key={index}
                className="py-2 text-center text-[10px] font-medium uppercase tracking-[0.12em] text-muted"
              >
                {label}
              </div>
            ))}
          </div>
        )}

        {view === 'month' && (
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const iso = toISODate(day)
              const dayEntries = byDate.get(iso) ?? []
              const outside = !isSameMonth(day, cursor)
              const active = isSameDay(day, selected)
              return (
                <button
                  key={iso}
                  onClick={() => pickDate(day)}
                  onDoubleClick={() => openCreate(day)}
                  className={cn(
                    'group relative flex min-h-[76px] flex-col gap-1 border-b border-r border-line/50 p-1.5 text-left transition-colors last:border-r-0 sm:min-h-[104px] sm:p-2',
                    outside && 'bg-bg/40 text-muted/60',
                    active ? 'bg-accent-soft/60' : 'hover:bg-raised/70',
                  )}
                >
                  <span className="flex items-center justify-between">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-medium sm:h-7 sm:w-7 sm:text-xs',
                        isToday(day)
                          ? 'bg-accent font-semibold text-accent-ink'
                          : outside
                            ? 'text-muted/50'
                            : 'text-ink',
                      )}
                    >
                      {format(day, 'd')}
                    </span>
                    {dayEntries.length > 0 && (
                      <span className="text-[9px] text-muted/60 sm:hidden">{dayEntries.length}</span>
                    )}
                  </span>

                  <span className="hidden flex-1 flex-col gap-0.5 sm:flex">
                    {dayEntries.slice(0, 2).map((entry) => (
                      <span
                        key={entry.id}
                        className={cn(
                          'flex items-center gap-1 truncate rounded-md px-1 py-0.5 text-[10px] font-medium leading-tight',
                          SOURCE_META[entry.source_type].chip,
                        )}
                      >
                        <span
                          className={cn(
                            'h-1 w-1 shrink-0 rounded-full',
                            SOURCE_META[entry.source_type].dot,
                          )}
                        />
                        <span className="truncate">{entry.title}</span>
                      </span>
                    ))}
                    {dayEntries.length > 2 && (
                      <span className="px-1 text-[9px] text-muted">+{dayEntries.length - 2} more</span>
                    )}
                  </span>

                  <span className="flex gap-0.5 sm:hidden">
                    {dayEntries.slice(0, 4).map((entry) => (
                      <span
                        key={entry.id}
                        className={cn('h-1 w-1 rounded-full', SOURCE_META[entry.source_type].dot)}
                      />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {view === 'week' && (
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const iso = toISODate(day)
              const dayEntries = byDate.get(iso) ?? []
              return (
                <div
                  key={iso}
                  className={cn(
                    'min-h-[240px] border-r border-line/50 p-2 last:border-r-0 sm:min-h-[340px]',
                    isToday(day) && 'bg-accent-soft/25',
                  )}
                >
                  <button
                    onClick={() => pickDate(day)}
                    className="mb-2 flex w-full flex-col items-center gap-0.5 rounded-lg py-1 transition-colors hover:bg-raised"
                  >
                    <span
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-full text-sm',
                        isToday(day) ? 'bg-accent text-accent-ink' : 'text-ink',
                      )}
                    >
                      {format(day, 'd')}
                    </span>
                    <span className="text-[10px] uppercase tracking-wide text-muted">
                      {format(day, 'EEE')}
                    </span>
                  </button>
                  <div className="space-y-1">
                    {dayEntries.map((entry) => (
                      <button
                        key={entry.id}
                        onClick={() => setDetail(entry)}
                        className={cn(
                          'w-full truncate rounded-lg px-1.5 py-1 text-left text-[10px] font-medium leading-tight transition-transform hover:scale-[1.02] sm:text-[11px]',
                          SOURCE_META[entry.source_type].chip,
                        )}
                      >
                        {entry.title}
                      </button>
                    ))}
                    <button
                      onClick={() => openCreate(day)}
                      className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-line py-1 text-[10px] text-muted opacity-0 transition-opacity hover:opacity-100 focus:opacity-100"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {view === 'day' && (
          <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1fr_320px]">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <p className="font-display text-2xl">{prettyDate(toISODate(cursor), 'd MMMM')}</p>
                <span className="chip">{selectedEntries.length} entries</span>
              </div>
              {selectedEntries.length === 0 ? (
                <EmptyState
                  icon={CalendarPlus}
                  title="A clear day"
                  description="Nothing is scheduled for this date yet. Add an entry, or let tasks and examinations fill it."
                  action={
                    <Button onClick={() => openCreate(cursor)}>
                      <Plus className="h-4 w-4" /> Add to this day
                    </Button>
                  }
                  compact
                />
              ) : (
                <div className="space-y-2">
                  {selectedEntries.map((entry, index) => (
                    <motion.button
                      key={entry.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.03 }}
                      onClick={() => setDetail(entry)}
                      className="flex w-full items-center gap-3 rounded-xl border border-line/70 bg-surface p-3.5 text-left transition-all hover:border-accent/30 hover:shadow-soft"
                    >
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                          SOURCE_META[entry.source_type].chip,
                        )}
                      >
                        <Clock className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">
                          {entry.title}
                        </span>
                        {entry.notes && (
                          <span className="mt-0.5 block truncate text-xs text-muted">
                            {entry.notes}
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] uppercase tracking-wide text-muted">
                        {SOURCE_META[entry.source_type].label}
                      </span>
                    </motion.button>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-line/70 bg-raised/40 p-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
                This week
              </p>
              <div className="mt-3 space-y-2">
                {days.map((day) => {
                  const list = byDate.get(toISODate(day)) ?? []
                  return (
                    <div key={toISODate(day)} className="flex items-start gap-3">
                      <span className="w-12 shrink-0 text-[11px] text-muted">
                        {format(day, 'EEE d')}
                      </span>
                      <span className="flex-1 text-xs text-ink">
                        {list.length === 0 ? (
                          <span className="text-muted/60">—</span>
                        ) : (
                          list.map((e) => e.title).join(' · ')
                        )}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {view !== 'day' && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="card card-pad">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted">Selected date</p>
                <h2 className="mt-0.5 text-xl">{prettyDate(toISODate(selected), 'EEEE d MMMM')}</h2>
              </div>
              <Button size="sm" variant="soft" onClick={() => openCreate(selected)}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
            {selectedEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                No entries on this date. Double-click any day to add one.
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedEntries.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => setDetail(entry)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-raised"
                  >
                    <span
                      className={cn('h-1.5 w-1.5 rounded-full', SOURCE_META[entry.source_type].dot)}
                    />
                    <span className="flex-1 truncate text-sm text-ink">{entry.title}</span>
                    <span className="text-[10px] uppercase tracking-wide text-muted">
                      {SOURCE_META[entry.source_type].label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted">Coming up</p>
            <div className="mt-3 space-y-2">
              {entries
                .filter((entry) => entry.entry_date >= todayISO())
                .slice(0, 6)
                .map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => {
                      pickDate(parseISO(entry.entry_date))
                      setDetail(entry)
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-line/60 px-3 py-2 text-left transition-colors hover:bg-raised"
                  >
                    <span className="w-10 shrink-0 text-center">
                      <span className="block font-display text-lg leading-none text-ink">
                        {format(parseISO(entry.entry_date), 'd')}
                      </span>
                      <span className="block text-[9px] uppercase tracking-wide text-muted">
                        {format(parseISO(entry.entry_date), 'MMM')}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{entry.title}</span>
                      <span className="text-[10px] uppercase tracking-wide text-muted">
                        {SOURCE_META[entry.source_type].label}
                      </span>
                    </span>
                  </button>
                ))}
              {entries.filter((entry) => entry.entry_date >= todayISO()).length === 0 && (
                <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                  Nothing ahead yet — a blank page.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <EntryForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        entry={editing}
        initialDate={toISODate(selected)}
        onSaved={() => {
          setFormOpen(false)
          notifyDataChanged()
          void load()
        }}
      />

      <EntryDetailModal
        entry={detail}
        onClose={() => setDetail(null)}
        onEdit={(entry) => {
          setDetail(null)
          setEditing(entry)
          setFormOpen(true)
        }}
        onDelete={(entry) => {
          setDetail(null)
          setDeleting(entry)
        }}
        onChanged={() => {
          notifyDataChanged()
          void load()
        }}
      />

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this entry?"
        size="sm"
      >
        <p className="text-sm leading-relaxed text-muted">
          “{deleting?.title}” will be removed from your calendar. This cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => deleting && void removeEntry(deleting)}>
            <Trash2 className="h-4 w-4" /> Delete entry
          </Button>
        </div>
      </Modal>
    </div>
  )
}

function EntryForm({
  open,
  onClose,
  entry,
  initialDate,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  entry: CalendarEntry | null
  initialDate: string
  onSaved: () => void
}) {
  const { user } = useAuth()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(initialDate)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(entry?.title ?? '')
    setDate(entry?.entry_date ?? initialDate)
    setNotes(entry?.notes ?? '')
  }, [open, entry, initialDate])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || !title.trim()) return
    setBusy(true)
    const payload = {
      title: title.trim(),
      entry_date: date,
      notes: notes.trim() || null,
    }
    const result = entry
      ? await supabase.from('calendar_entries').update(payload).eq('id', entry.id)
      : await supabase.from('calendar_entries').insert({
          ...payload,
          user_id: user.id,
          source_type: 'manual',
        })
    setBusy(false)
    if (result.error) {
      toast('Could not save entry', result.error.message, 'error')
      return
    }
    toast(entry ? 'Entry updated' : 'Entry added')
    onSaved()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entry ? 'Edit entry' : 'New calendar entry'}
      description={entry ? 'Update the details below.' : 'An entry belongs to a date — no times needed.'}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title">
          <Input
            autoFocus
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Accountancy revision"
          />
        </Field>
        <Field label="Date">
          <Input
            type="date"
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="Notes (optional)">
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Details, chapters, links — anything"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {entry ? 'Save changes' : 'Add entry'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
