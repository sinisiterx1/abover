import { motion } from 'framer-motion'
import { CalendarDays, CheckSquare, StickyNote, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabase'
import { playSound } from '../../lib/sound'
import { cn, notifyDataChanged, todayISO } from '../../lib/utils'
import { Modal } from '../ui/Modal'
import { Button, Field, Input, Select, Textarea } from '../ui/primitives'

type Kind = 'task' | 'note' | 'event'

const KINDS: { id: Kind; label: string; icon: LucideIcon }[] = [
  { id: 'task', label: 'Task', icon: CheckSquare },
  { id: 'note', label: 'Note', icon: StickyNote },
  { id: 'event', label: 'Calendar', icon: CalendarDays },
]

export function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const [kind, setKind] = useState<Kind>('task')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(todayISO())
  const [details, setDetails] = useState('')
  const [priority, setPriority] = useState('medium')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setTitle('')
      setDetails('')
      setDate(todayISO())
      setKind('task')
      setPriority('medium')
    }
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || !title.trim()) return
    setBusy(true)
    let error: string | null = null

    if (kind === 'task') {
      const res = await supabase.from('tasks').insert({
        user_id: user.id,
        title: title.trim(),
        description: details.trim() || null,
        due_date: date || null,
        priority,
      })
      error = res.error?.message ?? null
    } else if (kind === 'note') {
      const res = await supabase.from('notes').insert({
        user_id: user.id,
        title: title.trim(),
        content: details.trim() ? `<p>${details.trim()}</p>` : '',
      })
      error = res.error?.message ?? null
    } else {
      const res = await supabase.from('calendar_entries').insert({
        user_id: user.id,
        title: title.trim(),
        entry_date: date,
        notes: details.trim() || null,
        source_type: 'manual',
      })
      error = res.error?.message ?? null
    }

    setBusy(false)
    if (error) {
      playSound('error')
      toast('Could not save', error, 'error')
      return
    }
    playSound('success')
    notifyDataChanged()
    toast(kind === 'task' ? 'Task added' : kind === 'note' ? 'Note saved' : 'Added to calendar')
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Quick add" description="Capture it now, tidy it later.">
      <div className="mb-5 grid grid-cols-3 gap-1.5">
        {KINDS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              playSound('tap')
              setKind(item.id)
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[12px] font-medium transition-all',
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
        <Field label={kind === 'note' ? 'Note title' : 'Title'}>
          <motion.div key={kind} initial={{ opacity: 0.7 }} animate={{ opacity: 1 }}>
            <Input
              autoFocus
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                kind === 'task'
                  ? 'What needs doing?'
                  : kind === 'note'
                    ? 'A thought worth keeping'
                    : 'What is happening?'
              }
            />
          </motion.div>
        </Field>

        {kind !== 'note' && (
          <Field label={kind === 'task' ? 'Due date (optional)' : 'Date'}>
            <Input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required={kind === 'event'}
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

        <Field label={kind === 'note' ? 'Start writing (optional)' : 'Details (optional)'}>
          <Textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Anything worth remembering"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add {kind === 'event' ? 'to calendar' : kind}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
