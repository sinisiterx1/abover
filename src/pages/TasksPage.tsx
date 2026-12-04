import { motion } from 'framer-motion'
import {
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  FolderPlus,
  ListFilter,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Priority, Subtask, Task, TaskCategory } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDataRefresh } from '../lib/hooks'
import { cn, friendlyDay, notifyDataChanged, PRIORITIES, PRIORITY_STYLE, todayISO } from '../lib/utils'
import {
  Button,
  Checkbox,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Segmented,
  Select,
  Spinner,
  Textarea,
} from '../components/ui/primitives'
import { ConfirmDialog, Modal } from '../components/ui/Modal'

type Filter = 'pending' | 'completed' | 'all'

export default function TasksPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [tasks, setTasks] = useState<Task[]>([])
  const [categories, setCategories] = useState<TaskCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('pending')
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [tasksRes, categoriesRes] = await Promise.all([
      supabase.from('tasks').select('*, subtasks(*)').order('position', { ascending: true }).order('created_at', { ascending: false }),
      supabase.from('task_categories').select('*').order('name'),
    ])
    if (tasksRes.error) {
      toast('Could not load tasks', tasksRes.error.message, 'error')
      setLoading(false)
      return
    }
    const normalized = ((tasksRes.data ?? []) as Task[]).map((task) => ({
      ...task,
      subtasks: (task.subtasks ?? []).sort((a, b) => a.position - b.position),
    }))
    setTasks(normalized)
    setCategories((categoriesRes.data ?? []) as TaskCategory[])
    setLoading(false)
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tasks.filter((task) => {
      if (filter === 'pending' && task.completed) return false
      if (filter === 'completed' && !task.completed) return false
      if (categoryFilter !== 'all' && task.category_id !== categoryFilter) return false
      if (q && !`${task.title} ${task.description ?? ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [tasks, filter, query, categoryFilter])

  const grouped = useMemo(() => {
    const groups: { label: string; key: string; tasks: Task[] }[] = []
    const order = ['overdue', 'today', 'week', 'later', 'unscheduled', 'completed']
    const labels: Record<string, string> = {
      overdue: 'Overdue',
      today: 'Today',
      week: 'Next 7 days',
      later: 'Later',
      unscheduled: 'No date',
      completed: 'Completed',
    }
    const buckets: Record<string, Task[]> = {}
    const today = todayISO()
    const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    for (const task of filtered) {
      let key: string
      if (task.completed) key = 'completed'
      else if (!task.due_date) key = 'unscheduled'
      else if (task.due_date < today) key = 'overdue'
      else if (task.due_date === today) key = 'today'
      else if (task.due_date <= weekEnd) key = 'week'
      else key = 'later'
      buckets[key] = buckets[key] ? [...buckets[key], task] : [task]
    }
    for (const key of order) {
      if (buckets[key]?.length) groups.push({ key, label: labels[key], tasks: buckets[key] })
    }
    return groups
  }, [filtered])

  const counts = useMemo(
    () => ({
      pending: tasks.filter((task) => !task.completed).length,
      completed: tasks.filter((task) => task.completed).length,
      all: tasks.length,
    }),
    [tasks],
  )

  async function toggleTask(task: Task) {
    const next = !task.completed
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id
          ? { ...item, completed: next, completed_at: next ? new Date().toISOString() : null }
          : item,
      ),
    )
    const { error } = await supabase
      .from('tasks')
      .update({ completed: next, completed_at: next ? new Date().toISOString() : null })
      .eq('id', task.id)
    if (error) {
      toast('Could not update task', error.message, 'error')
      void load()
      return
    }
    notifyDataChanged()
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    const { error } = await supabase.from('tasks').delete().eq('id', deleting.id)
    setBusy(false)
    if (error) {
      toast('Could not delete task', error.message, 'error')
      return
    }
    setDeleting(null)
    notifyDataChanged()
    void load()
    toast('Task deleted')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Tasks"
        title="Things to do"
        subtitle="Dated tasks flow onto your calendar. Everything else stays here, out of the way."
        actions={
          <>
            <Button variant="outline" onClick={() => setCategoryOpen(true)}>
              <FolderPlus className="h-4 w-4" /> Categories
            </Button>
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> New task
            </Button>
          </>
        }
      />

      <div className="card mb-5 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
        <Segmented
          value={filter}
          onChange={(next) => setFilter(next)}
          options={[
            { value: 'pending', label: `Pending ${counts.pending}` },
            { value: 'completed', label: `Completed ${counts.completed}` },
            { value: 'all', label: 'All' },
          ]}
        />
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks"
            className="w-full rounded-xl border border-line bg-surface py-2 pl-9 pr-8 text-[13px] outline-none transition-colors focus:border-accent/50"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <ListFilter className="h-3.5 w-3.5 text-muted" />
          <Select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="min-w-[140px] py-2 text-[13px]"
          >
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-5 w-5 text-muted" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CheckSquare}
            title={filter === 'completed' ? 'Nothing completed yet' : 'No tasks here'}
            description={
              query
                ? 'Nothing matches that search. Try another word.'
                : filter === 'completed'
                  ? 'Finished tasks will collect here, quietly.'
                  : 'A short list beats a long one. Add what truly matters today.'
            }
            action={
              query ? undefined : (
                <Button
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  <Plus className="h-4 w-4" /> Add a task
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.key}>
              <div className="mb-2 flex items-center gap-2 px-1">
                <h2 className="text-sm font-semibold text-ink">{group.label}</h2>
                <span className="rounded-full bg-raised px-1.5 py-0.5 text-[10px] text-muted">
                  {group.tasks.length}
                </span>
              </div>
              <div className="card overflow-hidden">
                {group.tasks.map((task) => {
                  const category = categories.find((item) => item.id === task.category_id)
                  const subtasks = task.subtasks ?? []
                  const doneSubtasks = subtasks.filter((item) => item.completed).length
                  const isExpanded = expanded === task.id
                  return (
                    <div
                      key={task.id}
                      className="border-b border-line/50 last:border-0"
                    >
                      <div
                        className={cn(
                          'group flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-raised/30 sm:px-4',
                          task.completed && 'opacity-60',
                        )}
                      >
                        <button
                          onClick={() => void toggleTask(task)}
                          aria-label={task.completed ? 'Mark pending' : 'Mark complete'}
                          className={cn(
                            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all active:scale-90',
                            task.completed
                              ? 'border-accent bg-accent text-accent-ink'
                              : 'border-line bg-surface hover:border-accent/60',
                          )}
                        >
                          {task.completed && <Check className="h-3 w-3" strokeWidth={3} />}
                        </button>

                        <button
                          onClick={() => {
                            setEditing(task)
                            setFormOpen(true)
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                'text-sm font-medium text-ink',
                                task.completed && 'line-through decoration-muted/60',
                              )}
                            >
                              {task.title}
                            </span>
                            <span
                              className={cn(
                                'rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                                PRIORITY_STYLE[task.priority],
                              )}
                            >
                              {task.priority}
                            </span>
                            {category && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ background: category.color }}
                                />
                                {category.name}
                              </span>
                            )}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-muted">
                            {task.due_date && (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1',
                                  task.due_date < todayISO() && !task.completed && 'text-rose-600 dark:text-rose-400',
                                )}
                              >
                                <CalendarDays className="h-3 w-3" />
                                {friendlyDay(task.due_date)}
                              </span>
                            )}
                            {subtasks.length > 0 && (
                              <span>
                                {doneSubtasks}/{subtasks.length} subtasks
                              </span>
                            )}
                            {task.description && <span className="hidden sm:inline">· notes</span>}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            onClick={() => setExpanded(isExpanded ? null : task.id)}
                            className="icon-btn h-8 w-8"
                            aria-label="Toggle details"
                          >
                            <ChevronDown
                              className={cn('h-3.5 w-3.5 transition-transform', isExpanded && 'rotate-180')}
                            />
                          </button>
                          <button
                            onClick={() => setDeleting(task)}
                            className="icon-btn h-8 w-8 opacity-0 transition-opacity group-hover:opacity-100 hover:text-rose-600"
                            aria-label="Delete task"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          className="overflow-hidden border-t border-line/40 bg-raised/30 px-11 py-3"
                        >
                          {task.description && (
                            <p className="mb-2 whitespace-pre-wrap text-xs leading-relaxed text-muted">
                              {task.description}
                            </p>
                          )}
                          {subtasks.length > 0 ? (
                            <ul className="space-y-1.5">
                              {subtasks.map((subtask) => (
                                <SubtaskRow key={subtask.id} subtask={subtask} onChange={() => void load()} />
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs text-muted/70">
                              No subtasks. Open the task to add a checklist.
                            </p>
                          )}
                        </motion.div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <TaskForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        task={editing}
        categories={categories}
        userId={user?.id}
        onSaved={() => {
          setFormOpen(false)
          notifyDataChanged()
          void load()
        }}
        onCategoriesChanged={() => void load()}
      />

      <CategoriesModal
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
        categories={categories}
        userId={user?.id}
        onChange={() => void load()}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
        title="Delete this task?"
        description={`“${deleting?.title}” and its subtasks will be removed from your task list and calendar.`}
        confirmLabel="Delete task"
      />
    </div>
  )
}

function SubtaskRow({ subtask, onChange }: { subtask: Subtask; onChange: () => void }) {
  const [checked, setChecked] = useState(subtask.completed)

  async function toggle(next: boolean) {
    setChecked(next)
    await supabase.from('subtasks').update({ completed: next }).eq('id', subtask.id)
    onChange()
  }

  return (
    <li className="flex items-center gap-2">
      <button
        onClick={() => void toggle(!checked)}
        className={cn(
          'flex h-4 w-4 items-center justify-center rounded border transition-colors',
          checked ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface',
        )}
        aria-label={checked ? 'Uncheck subtask' : 'Check subtask'}
      >
        {checked && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      </button>
      <span className={cn('text-xs text-muted', checked && 'line-through opacity-60')}>
        {subtask.title}
      </span>
    </li>
  )
}

function TaskForm({
  open,
  onClose,
  task,
  categories,
  userId,
  onSaved,
  onCategoriesChanged,
}: {
  open: boolean
  onClose: () => void
  task: Task | null
  categories: TaskCategory[]
  userId?: string
  onSaved: () => void
  onCategoriesChanged: () => void
}) {
  const toast = useToast()
  const [form, setForm] = useState({
    title: '',
    description: '',
    due_date: '',
    priority: 'medium' as Priority,
    category_id: '',
  })
  const [subtasks, setSubtasks] = useState<Subtask[]>([])
  const [newSubtask, setNewSubtask] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm({
      title: task?.title ?? '',
      description: task?.description ?? '',
      due_date: task?.due_date ?? '',
      priority: task?.priority ?? 'medium',
      category_id: task?.category_id ?? '',
    })
    setSubtasks(task?.subtasks ?? [])
    setNewSubtask('')
  }, [open, task])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!userId || !form.title.trim()) return
    setBusy(true)
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      due_date: form.due_date || null,
      priority: form.priority,
      category_id: form.category_id || null,
    }
    if (task) {
      const { error } = await supabase.from('tasks').update(payload).eq('id', task.id)
      setBusy(false)
      if (error) {
        toast('Could not save task', error.message, 'error')
        return
      }
      toast('Task updated', 'Calendar dates stay in sync.')
    } else {
      const { data, error } = await supabase
        .from('tasks')
        .insert({ ...payload, user_id: userId })
        .select('id')
        .single()
      if (error || !data) {
        setBusy(false)
        toast('Could not create task', error?.message ?? 'Unknown error', 'error')
        return
      }
      if (subtasks.length > 0) {
        await supabase.from('subtasks').insert(
          subtasks.map((subtask, index) => ({
            task_id: data.id,
            title: subtask.title,
            completed: subtask.completed,
            position: index,
          })),
        )
      }
      setBusy(false)
      toast('Task added')
    }
    onSaved()
  }

  async function addSubtask() {
    if (!newSubtask.trim()) return
    if (!task) {
      setSubtasks((current) => [
        ...current,
        {
          id: `draft-${Date.now()}`,
          task_id: '',
          title: newSubtask.trim(),
          completed: false,
          position: current.length,
          created_at: new Date().toISOString(),
        },
      ])
      setNewSubtask('')
      return
    }
    const { data, error } = await supabase
      .from('subtasks')
      .insert({
        task_id: task.id,
        title: newSubtask.trim(),
        position: subtasks.length,
      })
      .select('*')
      .single()
    if (error) {
      toast('Could not add subtask', error.message, 'error')
      return
    }
    setSubtasks((current) => [...current, data as Subtask])
    setNewSubtask('')
  }

  async function toggleSubtask(subtask: Subtask, completed: boolean) {
    setSubtasks((current) =>
      current.map((item) => (item.id === subtask.id ? { ...item, completed } : item)),
    )
    if (subtask.id.startsWith('draft-')) return
    await supabase.from('subtasks').update({ completed }).eq('id', subtask.id)
  }

  async function removeSubtask(subtask: Subtask) {
    setSubtasks((current) => current.filter((item) => item.id !== subtask.id))
    if (!subtask.id.startsWith('draft-')) {
      await supabase.from('subtasks').delete().eq('id', subtask.id)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      description={task ? 'Adjust anything — the calendar follows automatically.' : 'Small, clear, doable.'}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Task">
          <Input
            autoFocus
            required
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            placeholder="e.g. Finish economics past paper"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Due date (optional)">
            <Input
              type="date"
              value={form.due_date}
              onChange={(event) => setForm({ ...form, due_date: event.target.value })}
            />
          </Field>
          <Field label="Priority">
            <Select
              value={form.priority}
              onChange={(event) => setForm({ ...form, priority: event.target.value as Priority })}
            >
              {PRIORITIES.map((priority) => (
                <option key={priority.id} value={priority.id}>
                  {priority.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Category (optional)">
          <div className="flex gap-2">
            <Select
              value={form.category_id}
              onChange={(event) => setForm({ ...form, category_id: event.target.value })}
            >
              <option value="">No category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                if (!userId) return
                const name = window.prompt('New category name')
                if (!name?.trim()) return
                const { error } = await supabase
                  .from('task_categories')
                  .insert({ user_id: userId, name: name.trim() })
                if (error) {
                  toast('Could not add category', error.message, 'error')
                  return
                }
                onCategoriesChanged()
                toast('Category added')
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Field>
        <Field label="Description (optional)">
          <Textarea
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            placeholder="Notes, links, context"
            className="min-h-[80px]"
          />
        </Field>

        <div>
          <p className="label">Subtasks</p>
          <div className="space-y-1.5">
            {subtasks.map((subtask) => (
              <div key={subtask.id} className="flex items-center gap-2 rounded-lg bg-raised/60 px-2.5 py-1.5">
                <Checkbox
                  checked={subtask.completed}
                  onChange={(next) => void toggleSubtask(subtask, next)}
                />
                <span
                  className={cn(
                    'flex-1 text-xs text-ink',
                    subtask.completed && 'text-muted line-through',
                  )}
                >
                  {subtask.title}
                </span>
                <button
                  type="button"
                  onClick={() => void removeSubtask(subtask)}
                  className="rounded p-0.5 text-muted hover:text-rose-600"
                  aria-label="Remove subtask"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                value={newSubtask}
                onChange={(event) => setNewSubtask(event.target.value)}
                placeholder="Add a subtask"
                className="py-2 text-[13px]"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void addSubtask()
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={() => void addSubtask()}>
                Add
              </Button>
            </div>
            {!task && subtasks.length > 0 && (
              <p className="text-[10px] text-muted/70">Subtasks save when you create the task.</p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {task ? 'Save changes' : 'Create task'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function CategoriesModal({
  open,
  onClose,
  categories,
  userId,
  onChange,
}: {
  open: boolean
  onClose: () => void
  categories: TaskCategory[]
  userId?: string
  onChange: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [color, setColor] = useState('#9A6B7B')
  const [busy, setBusy] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!userId || !name.trim()) return
    setBusy(true)
    const { error } = await supabase
      .from('task_categories')
      .insert({ user_id: userId, name: name.trim(), color })
    setBusy(false)
    if (error) {
      toast('Could not add category', error.message, 'error')
      return
    }
    setName('')
    onChange()
  }

  async function remove(category: TaskCategory) {
    const { error } = await supabase.from('task_categories').delete().eq('id', category.id)
    if (error) {
      toast('Could not delete category', error.message, 'error')
      return
    }
    onChange()
  }

  return (
    <Modal open={open} onClose={onClose} title="Task categories" size="sm">
      <form onSubmit={add} className="flex gap-2">
        <input
          type="color"
          value={color}
          onChange={(event) => setColor(event.target.value)}
          className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-line bg-surface p-1"
          aria-label="Category colour"
        />
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Revision"
        />
        <Button type="submit" loading={busy}>
          Add
        </Button>
      </form>
      <div className="mt-4 space-y-1">
        {categories.length === 0 && (
          <p className="py-4 text-center text-xs text-muted">No categories yet.</p>
        )}
        {categories.map((category) => (
          <div
            key={category.id}
            className="flex items-center gap-2 rounded-lg border border-line/60 px-2.5 py-2"
          >
            <span className="h-2 w-2 rounded-full" style={{ background: category.color }} />
            <span className="flex-1 text-sm text-ink">{category.name}</span>
            <button
              onClick={() => void remove(category)}
              className="rounded p-1 text-muted hover:text-rose-600"
              aria-label="Delete category"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  )
}
