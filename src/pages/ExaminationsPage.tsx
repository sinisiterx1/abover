import { motion } from 'framer-motion'
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { supabase } from '../lib/supabase'
import type { Examination } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDataRefresh } from '../lib/hooks'
import { countdownLabel, daysUntil, notifyDataChanged, prettyDate, todayISO } from '../lib/utils'
import {
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Spinner,
  Textarea,
} from '../components/ui/primitives'
import { ConfirmDialog, Modal } from '../components/ui/Modal'

export default function ExaminationsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [exams, setExams] = useState<Examination[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Examination | null>(null)
  const [deleting, setDeleting] = useState<Examination | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('examinations')
      .select('*')
      .order('exam_date', { ascending: true })
    if (error) {
      toast('Could not load examinations', error.message, 'error')
      setLoading(false)
      return
    }
    setExams((data ?? []) as Examination[])
    setLoading(false)
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  const { upcoming, past } = useMemo(() => {
    const today = todayISO()
    return {
      upcoming: exams.filter((exam) => exam.exam_date >= today),
      past: exams.filter((exam) => exam.exam_date < today).reverse(),
    }
  }, [exams])

  const next = upcoming[0]

  async function remove() {
    if (!deleting) return
    setBusy(true)
    const { error } = await supabase.from('examinations').delete().eq('id', deleting.id)
    setBusy(false)
    if (error) {
      toast('Could not delete examination', error.message, 'error')
      return
    }
    setDeleting(null)
    notifyDataChanged()
    void load()
    toast('Examination deleted', 'Its calendar entry was removed too.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Examination centre"
        title="What's ahead"
        subtitle="Dates, countdowns and details. Every examination appears on your calendar automatically."
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" /> Add examination
          </Button>
        }
      />

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-5 w-5 text-muted" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="space-y-4">
            {next ? (
              <div className="relative overflow-hidden rounded-2xl bg-ink p-6 text-[#F5EDE6] shadow-lift">
                <div
                  className="absolute -right-12 -top-12 h-40 w-40 rounded-full opacity-40 blur-2xl"
                  style={{ background: 'radial-gradient(circle, #C79A9F 0%, transparent 65%)' }}
                />
                <p className="relative text-[10px] uppercase tracking-[0.24em] text-[#C9B9AE]">
                  Next examination
                </p>
                <p className="relative mt-3 font-display text-[26px] leading-tight">{next.name}</p>
                <p className="relative mt-1 text-sm text-[#C9B9AE]">
                  {prettyDate(next.exam_date, 'EEEE, d MMMM yyyy')}
                </p>
                <div className="relative mt-6 flex items-end gap-2">
                  <span className="font-display text-[52px] leading-none text-[#EFD9C4]">
                    {Math.max(0, daysUntil(next.exam_date))}
                  </span>
                  <span className="mb-1.5 text-xs uppercase tracking-[0.18em] text-[#C9B9AE]">
                    day{Math.abs(daysUntil(next.exam_date)) === 1 ? '' : 's'} left
                  </span>
                </div>
                <button
                  onClick={() => {
                    setEditing(next)
                    setFormOpen(true)
                  }}
                  className="relative mt-6 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-[#EFD9C4] transition-colors hover:bg-white/10"
                >
                  View details <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="card card-pad">
                <CalendarClock className="h-5 w-5 text-accent" />
                <p className="mt-3 text-sm font-medium text-ink">No examinations scheduled</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Add your next examination and a countdown will live here.
                </p>
              </div>
            )}

            <div className="card card-pad">
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted">At a glance</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-raised/60 p-3">
                  <p className="font-display text-2xl">{upcoming.length}</p>
                  <p className="text-[10px] uppercase tracking-wide text-muted">Upcoming</p>
                </div>
                <div className="rounded-xl bg-raised/60 p-3">
                  <p className="font-display text-2xl">{past.length}</p>
                  <p className="text-[10px] uppercase tracking-wide text-muted">Completed</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/calendar')}
                className="mt-4 flex w-full items-center justify-between rounded-xl border border-line px-3 py-2 text-[11px] font-medium text-muted transition-colors hover:border-accent/40 hover:text-ink"
              >
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" /> See them on the calendar
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-8">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg">Upcoming</h2>
                <span className="chip">{upcoming.length}</span>
              </div>
              {upcoming.length === 0 ? (
                <div className="card">
                  <EmptyState
                    icon={GraduationCap}
                    title="Nothing scheduled"
                    description="Add an examination to begin a calm countdown."
                    action={
                      <Button
                        onClick={() => {
                          setEditing(null)
                          setFormOpen(true)
                        }}
                      >
                        <Plus className="h-4 w-4" /> Add examination
                      </Button>
                    }
                    compact
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  {upcoming.map((exam, index) => (
                    <motion.div
                      key={exam.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.04 }}
                      className="card group flex items-center gap-4 p-4 transition-all hover:border-accent/30 hover:shadow-lift sm:p-5"
                    >
                      <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-accent-soft text-accent">
                        <span className="font-display text-xl leading-none">
                          {format(parseISO(exam.exam_date), 'd')}
                        </span>
                        <span className="mt-0.5 text-[9px] uppercase tracking-[0.1em]">
                          {format(parseISO(exam.exam_date), 'MMM')}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setEditing(exam)
                          setFormOpen(true)
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-medium text-ink">{exam.name}</p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">
                          {exam.description || exam.details || prettyDate(exam.exam_date, 'EEEE, d MMMM yyyy')}
                        </p>
                      </button>
                      <div className="hidden shrink-0 text-right sm:block">
                        <p className="text-xs font-medium text-accent">{countdownLabel(exam.exam_date)}</p>
                        <p className="text-[10px] text-muted">on your calendar</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          className="icon-btn h-8 w-8"
                          aria-label="Edit examination"
                          onClick={() => {
                            setEditing(exam)
                            setFormOpen(true)
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="icon-btn h-8 w-8 hover:text-rose-600"
                          aria-label="Delete examination"
                          onClick={() => setDeleting(exam)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </section>

            {past.length > 0 && (
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg">Past</h2>
                  <span className="chip">{past.length}</span>
                </div>
                <div className="card divide-y divide-line/60">
                  {past.map((exam) => (
                    <div key={exam.id} className="group flex items-center gap-3 px-4 py-3">
                      <span className="h-1.5 w-1.5 rounded-full bg-line" />
                      <button
                        onClick={() => {
                          setEditing(exam)
                          setFormOpen(true)
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate text-sm text-ink">{exam.name}</span>
                        <span className="text-[11px] text-muted">
                          {prettyDate(exam.exam_date)} · {countdownLabel(exam.exam_date)}
                        </span>
                      </button>
                      <button
                        className="icon-btn h-8 w-8 opacity-0 transition-opacity group-hover:opacity-100 hover:text-rose-600"
                        aria-label="Delete examination"
                        onClick={() => setDeleting(exam)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      <ExamForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        exam={editing}
        onSaved={() => {
          setFormOpen(false)
          notifyDataChanged()
          void load()
        }}
        userId={user?.id}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
        title="Delete this examination?"
        description={`“${deleting?.name}” and its calendar entry will be permanently removed.`}
        confirmLabel="Delete examination"
      />
    </div>
  )
}

function ExamForm({
  open,
  onClose,
  exam,
  onSaved,
  userId,
}: {
  open: boolean
  onClose: () => void
  exam: Examination | null
  onSaved: () => void
  userId?: string
}) {
  const toast = useToast()
  const [form, setForm] = useState({
    name: '',
    exam_date: todayISO(),
    description: '',
    details: '',
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm({
      name: exam?.name ?? '',
      exam_date: exam?.exam_date ?? todayISO(),
      description: exam?.description ?? '',
      details: exam?.details ?? '',
    })
  }, [open, exam])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!userId || !form.name.trim()) return
    setBusy(true)
    const payload = {
      name: form.name.trim(),
      exam_date: form.exam_date,
      description: form.description.trim() || null,
      details: form.details.trim() || null,
    }
    const result = exam
      ? await supabase.from('examinations').update(payload).eq('id', exam.id)
      : await supabase.from('examinations').insert({ ...payload, user_id: userId })
    setBusy(false)
    if (result.error) {
      toast('Could not save examination', result.error.message, 'error')
      return
    }
    toast(exam ? 'Examination updated' : 'Examination added', 'Your calendar is in sync.')
    onSaved()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={exam ? 'Examination details' : 'Add examination'}
      description="No subjects or chapters to assign — just the essentials."
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Examination name">
          <Input
            autoFocus
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="e.g. English Examination"
          />
        </Field>
        <Field label="Date">
          <Input
            type="date"
            required
            value={form.exam_date}
            onChange={(event) => setForm({ ...form, exam_date: event.target.value })}
          />
        </Field>
        <Field label="Description (optional)">
          <Textarea
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            placeholder="Paper, room, syllabus…"
            className="min-h-[80px]"
          />
        </Field>
        <Field label="Additional details (optional)">
          <Textarea
            value={form.details}
            onChange={(event) => setForm({ ...form, details: event.target.value })}
            placeholder="Anything else you want beside this exam"
            className="min-h-[80px]"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {exam ? 'Save changes' : 'Add examination'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
