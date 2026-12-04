import { CalendarDays, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { CalendarEntry, Examination, Task } from '../../lib/types'
import { cn, countdownLabel, prettyDate, PRIORITY_STYLE } from '../../lib/utils'
import { Modal } from '../ui/Modal'
import { Badge, Button, Spinner } from '../ui/primitives'

export const SOURCE_META: Record<
  CalendarEntry['source_type'],
  { label: string; dot: string; chip: string }
> = {
  manual: {
    label: 'Entry',
    dot: 'bg-accent',
    chip: 'bg-accent-soft text-accent',
  },
  examination: {
    label: 'Examination',
    dot: 'bg-gold',
    chip: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  },
  task: {
    label: 'Task',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
}

export function EntryDetailModal({
  entry,
  onClose,
  onEdit,
  onDelete,
  onChanged,
}: {
  entry: CalendarEntry | null
  onClose: () => void
  onEdit: (entry: CalendarEntry) => void
  onDelete: (entry: CalendarEntry) => void
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const [exam, setExam] = useState<Examination | null>(null)
  const [task, setTask] = useState<Task | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setExam(null)
    setTask(null)
    if (!entry?.source_id) return
    let active = true
    setLoading(true)
    const query =
      entry.source_type === 'examination'
        ? supabase.from('examinations').select('*').eq('id', entry.source_id).maybeSingle()
        : entry.source_type === 'task'
          ? supabase.from('tasks').select('*').eq('id', entry.source_id).maybeSingle()
          : null
    query?.then(({ data }) => {
      if (!active) return
      if (entry.source_type === 'examination') setExam(data as Examination | null)
      if (entry.source_type === 'task') setTask(data as Task | null)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [entry])

  if (!entry) return null
  const meta = SOURCE_META[entry.source_type]

  async function toggleTask() {
    if (!task) return
    const next = !task.completed
    await supabase
      .from('tasks')
      .update({ completed: next, completed_at: next ? new Date().toISOString() : null })
      .eq('id', task.id)
    setTask({ ...task, completed: next })
    onChanged()
  }

  return (
    <Modal
      open={Boolean(entry)}
      onClose={onClose}
      title={entry.title}
      description={prettyDate(entry.entry_date, 'EEEE, d MMMM yyyy')}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={meta.chip}>{meta.label}</Badge>
          {entry.source_type === 'examination' && (
            <Badge className="bg-raised text-muted">{countdownLabel(entry.entry_date)}</Badge>
          )}
          {task && (
            <Badge className={PRIORITY_STYLE[task.priority]}>{task.priority} priority</Badge>
          )}
          {task && (
            <Badge className={task.completed ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' : 'bg-raised text-muted'}>
              {task.completed ? 'Completed' : 'Open'}
            </Badge>
          )}
        </div>

        {loading && (
          <div className="flex justify-center py-4">
            <Spinner className="text-muted" />
          </div>
        )}

        {entry.notes && (
          <div>
            <p className="label">Notes</p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">{entry.notes}</p>
          </div>
        )}

        {exam && exam.details && (
          <div>
            <p className="label">Additional details</p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">{exam.details}</p>
          </div>
        )}

        {task?.description && (
          <div>
            <p className="label">Description</p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">{task.description}</p>
          </div>
        )}

        {entry.source_type === 'examination' && (
          <div className="rounded-xl border border-line bg-raised/50 p-3.5 text-xs leading-relaxed text-muted">
            This entry is linked to your Examination Centre. Edit it there and the calendar updates
            automatically — no duplicates.
          </div>
        )}
        {entry.source_type === 'task' && (
          <div className="rounded-xl border border-line bg-raised/50 p-3.5 text-xs leading-relaxed text-muted">
            This entry is linked to a dated task. Change the task&apos;s date or title and the calendar
            follows.
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {entry.source_type === 'manual' && (
            <>
              <Button variant="soft" onClick={() => onEdit(entry)}>
                <Pencil className="h-4 w-4" /> Edit entry
              </Button>
              <Button variant="danger" onClick={() => onDelete(entry)}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            </>
          )}

          {entry.source_type === 'examination' && (
            <Button
              variant="soft"
              onClick={() => {
                navigate('/examinations')
                onClose()
              }}
            >
              <ExternalLink className="h-4 w-4" /> Open examination centre
            </Button>
          )}

          {entry.source_type === 'task' && (
            <>
              <Button variant="soft" onClick={() => void toggleTask()}>
                <CheckIcon /> {task?.completed ? 'Mark as open' : 'Mark complete'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  navigate('/tasks')
                  onClose()
                }}
              >
                <ExternalLink className="h-4 w-4" /> Open task
              </Button>
            </>
          )}

          <Button variant="ghost" onClick={onClose} className="ml-auto">
            Close
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function CheckIcon() {
  return (
    <span className={cn('inline-flex h-4 w-4 items-center justify-center')}>
      <CalendarDays className="h-4 w-4" />
    </span>
  )
}
