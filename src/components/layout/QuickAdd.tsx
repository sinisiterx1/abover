import { motion } from 'framer-motion'
import {
  CalendarDays,
  CheckSquare,
  GraduationCap,
  ListChecks,
  StickyNote,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabase'
import { cn, notifyDataChanged, todayISO } from '../../lib/utils'
import { Modal } from '../ui/Modal'
import { Button, Field, Input, Select, Textarea } from '../ui/primitives'

type Kind = 'entry' | 'task' | 'exam' | 'note' | 'checklist'

const KINDS: { id: Kind; label: string; icon: LucideIcon }[] = [
  { id: 'entry', label: 'Calendar entry', icon: CalendarDays },
  { id: 'task', label: 'Task', icon: CheckSquare },
  { id: 'exam', label: 'Examination', icon: GraduationCap },
  { id: 'note', label: 'Note', icon: StickyNote },
  { id: 'checklist', label: 'Checklist', icon: ListChecks },
]

export function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const [kind, setKind] = useState<Kind>('entry')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [priority, setPriority] = useState('medium')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setTitle('')
      setNotes('')
      setDate(todayISO())
      setKind('entry')
    }
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || !title.trim()) return
    setBusy(true)
    let error: string | null = null

    if (kind === 'entry') {
      const res = await supabase.from('calendar_entries').insert({
        user_id: user.id,
        title: title.trim(),
        entry_date: date,
        notes: notes.trim() || null,
        source_type: 'manual',
      })
      error = res.error?.message ?? null
    } else if (kind === 'task') {
      const res = await supabase.from('tasks').insert({
        user_id: user.id,
        title: title.trim(),
        description: notes.trim() || null,
        due_date: date || null,
        priority,
      })
      error = res.error?.message ?? null
    } else if (kind === 'exam') {
      const res = await supabase.from('examinations').insert({
        user_id: user.id,
        name: title.trim(),
        exam_date: date,
        description: notes.trim() || null,
      })
      error = res.error?.message ?? null
    } else if (kind === 'note') {
      const res = await supabase.from('notes').insert({
        user_id: user.id,
        title: title.trim(),
        content: notes.trim() ? `<p>${notes.trim()}</p>` : '',
      })
      error = res.error?.message ?? null
    } else {
      const res = await supabase.from('checklists').insert({
        user_id: user.id,
        title: title.trim(),
        description: notes.trim() || null,
      })
      error = res.error?.message ?? null
    }

    setBusy(false)
    if (error) {
      toast('Could not save', error, 'error')
      return
    }
    notifyDataChanged()
    toast(
      kind === 'entry'
        ? 'Entry added to your calendar'
        : kind === 'exam'
          ? 'Examination added to your calendar'
          : 'Saved',
    )
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Quick add" description="Capture it now, refine anytime.">
      <div className="no-scrollbar -mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1">
        {KINDS.map((item) => (
          <button
            key={item.id}
            onClick={() => setKind(item.id)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all',
              kind === item.id
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-line text-muted hover:text-ink',
            )}
          >
            <item.icon className="h-3.5 w-3.5" />
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4">
        <Field label={kind === 'note' ? 'Note title' : kind === 'exam' ? 'Examination name' : 'Title'}>
          <motion.div key={kind} initial={{ opacity: 0.6 }} animate={{ opacity: 1 }}>
            <Input
              autoFocus
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                kind === 'exam'
                  ? 'e.g. Accountancy Examination'
                  : kind === 'task'
                    ? 'What needs doing?'
                    : 'A short, clear title'
              }
            />
          </motion.div>
        </Field>

        {(kind === 'entry' || kind === 'task' || kind === 'exam') && (
          <Field label={kind === 'task' ? 'Due date (optional)' : 'Date'}>
            <Input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required={kind !== 'task'}
            />
          </Field>
        )}

        {kind === 'task' && (
          <Field label="Priority">
            <Select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </Field>
        )}

        <Field label={kind === 'entry' ? 'Notes (optional)' : 'Details (optional)'}>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Anything worth remembering"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add {KINDS.find((k) => k.id === kind)?.label.toLowerCase()}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
