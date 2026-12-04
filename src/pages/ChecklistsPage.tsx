import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Checklist, ChecklistItem } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDataRefresh } from '../lib/hooks'
import { cn, notifyDataChanged } from '../lib/utils'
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

export default function ChecklistsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [checklists, setChecklists] = useState<Checklist[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Checklist | null>(null)
  const [form, setForm] = useState({ title: '', description: '' })
  const [busy, setBusy] = useState(false)
  const [openChecklist, setOpenChecklist] = useState<Checklist | null>(null)
  const [deleting, setDeleting] = useState<Checklist | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('checklists')
      .select('*, checklist_items(*)')
      .order('created_at', { ascending: false })
    if (error) {
      toast('Could not load checklists', error.message, 'error')
      setLoading(false)
      return
    }
    const normalized = ((data ?? []) as Checklist[]).map((checklist) => ({
      ...checklist,
      items: ((checklist.items ?? (checklist as unknown as { checklist_items: ChecklistItem[] }).checklist_items) ?? []).sort(
        (a, b) => a.position - b.position,
      ),
    }))
    setChecklists(normalized)
    setOpenChecklist((current) =>
      current ? normalized.find((item) => item.id === current.id) ?? null : null,
    )
    setLoading(false)
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  function openCreate() {
    setEditing(null)
    setForm({ title: '', description: '' })
    setFormOpen(true)
  }

  function openEdit(checklist: Checklist) {
    setEditing(checklist)
    setForm({ title: checklist.title, description: checklist.description ?? '' })
    setFormOpen(true)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || !form.title.trim()) return
    setBusy(true)
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
    }
    const result = editing
      ? await supabase.from('checklists').update(payload).eq('id', editing.id)
      : await supabase.from('checklists').insert({ ...payload, user_id: user.id })
    setBusy(false)
    if (result.error) {
      toast('Could not save checklist', result.error.message, 'error')
      return
    }
    toast(editing ? 'Checklist updated' : 'Checklist created')
    setFormOpen(false)
    notifyDataChanged()
    void load()
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    const { error } = await supabase.from('checklists').delete().eq('id', deleting.id)
    setBusy(false)
    if (error) {
      toast('Could not delete checklist', error.message, 'error')
      return
    }
    setDeleting(null)
    setOpenChecklist(null)
    notifyDataChanged()
    void load()
    toast('Checklist deleted')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Checklists"
        title="Step by step"
        subtitle="For anything that needs order — packing, routines, revision, moving house."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New checklist
          </Button>
        }
      />

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-5 w-5 text-muted" />
        </div>
      ) : checklists.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ListChecks}
            title="No checklists yet"
            description="Create one for anything with steps. Tick items off as you go and watch the progress fill."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create a checklist
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {checklists.map((checklist, index) => {
            const items = checklist.items ?? []
            const done = items.filter((item) => item.completed).length
            const pct = items.length ? Math.round((done / items.length) * 100) : 0
            return (
              <motion.div
                key={checklist.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                className="card group flex flex-col p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="flex items-start justify-between gap-2">
                  <button onClick={() => setOpenChecklist(checklist)} className="min-w-0 flex-1 text-left">
                    <h2 className="truncate text-[18px] leading-snug transition-colors group-hover:text-accent">
                      {checklist.title}
                    </h2>
                    {checklist.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted">{checklist.description}</p>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      className="icon-btn h-8 w-8"
                      onClick={() => openEdit(checklist)}
                      aria-label="Edit checklist"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="icon-btn h-8 w-8 hover:text-rose-600"
                      onClick={() => setDeleting(checklist)}
                      aria-label="Delete checklist"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5">
                  {items.slice(0, 3).map((item) => (
                    <div key={item.id} className="flex items-center gap-2 text-xs">
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          item.completed
                            ? 'border-accent bg-accent text-accent-ink'
                            : 'border-line',
                        )}
                      >
                        {item.completed && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                      </span>
                      <span className={cn('truncate text-muted', item.completed && 'line-through opacity-60')}>
                        {item.content}
                      </span>
                    </div>
                  ))}
                  {items.length === 0 && <p className="text-xs text-muted/70">No items yet.</p>}
                  {items.length > 3 && (
                    <p className="text-[10px] text-muted/70">+{items.length - 3} more</p>
                  )}
                </div>

                <div className="mt-auto pt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted">
                    <span>
                      {done}/{items.length} complete
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line/70">
                    <motion.div
                      className="h-full rounded-full bg-accent"
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                    />
                  </div>
                  <button
                    onClick={() => setOpenChecklist(checklist)}
                    className="mt-3 text-[11px] font-medium text-accent hover:underline"
                  >
                    Open checklist
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit checklist' : 'New checklist'}
        size="sm"
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="Name">
            <Input
              autoFocus
              required
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="e.g. Exam morning routine"
            />
          </Field>
          <Field label="Description (optional)">
            <Textarea
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              className="min-h-[70px]"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {editing ? 'Save' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      {openChecklist && (
        <ChecklistDetail
          checklist={openChecklist}
          onClose={() => setOpenChecklist(null)}
          onEdit={() => {
            openEdit(openChecklist)
            setOpenChecklist(null)
          }}
          onDelete={() => setDeleting(openChecklist)}
          onChanged={() => void load()}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
        title="Delete this checklist?"
        description={`“${deleting?.title}” and all of its items will be permanently removed.`}
        confirmLabel="Delete checklist"
      />
    </div>
  )
}

function ChecklistDetail({
  checklist,
  onClose,
  onEdit,
  onDelete,
  onChanged,
}: {
  checklist: Checklist
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
  onChanged: () => void
}) {
  const toast = useToast()
  const [items, setItems] = useState<ChecklistItem[]>(checklist.items ?? [])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setItems(checklist.items ?? [])
  }, [checklist])

  const done = items.filter((item) => item.completed).length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0

  async function addItem(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    setBusy(true)
    const { data, error } = await supabase
      .from('checklist_items')
      .insert({
        checklist_id: checklist.id,
        content: draft.trim(),
        position: items.length ? Math.max(...items.map((item) => item.position)) + 1 : 0,
      })
      .select('*')
      .single()
    setBusy(false)
    if (error) {
      toast('Could not add item', error.message, 'error')
      return
    }
    setItems((current) => [...current, data as ChecklistItem])
    setDraft('')
    onChanged()
  }

  async function toggle(item: ChecklistItem) {
    const completed = !item.completed
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, completed } : row)),
    )
    await supabase.from('checklist_items').update({ completed }).eq('id', item.id)
    onChanged()
  }

  async function removeItem(item: ChecklistItem) {
    setItems((current) => current.filter((row) => row.id !== item.id))
    await supabase.from('checklist_items').delete().eq('id', item.id)
    onChanged()
  }

  async function move(item: ChecklistItem, direction: -1 | 1) {
    const index = items.findIndex((row) => row.id === item.id)
    const swap = items[index + direction]
    if (!swap) return
    const next = [...items]
    next[index] = { ...swap, position: item.position }
    next[index + direction] = { ...item, position: swap.position }
    setItems(next.sort((a, b) => a.position - b.position))
    await Promise.all([
      supabase.from('checklist_items').update({ position: swap.position }).eq('id', item.id),
      supabase.from('checklist_items').update({ position: item.position }).eq('id', swap.id),
    ])
    onChanged()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={checklist.title}
      description={checklist.description ?? undefined}
    >
      <div className="space-y-5">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
            <span>
              {done} of {items.length} complete
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line/70">
            <motion.div
              className="h-full rounded-full bg-accent"
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 20 }}
            />
          </div>
        </div>

        <div className="space-y-1">
          {items.length === 0 && (
            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              This checklist is empty. Add your first step below.
            </p>
          )}
          {items.map((item, index) => (
            <motion.div
              key={item.id}
              layout
              className="group flex items-center gap-2.5 rounded-xl border border-line/60 bg-surface px-2.5 py-2"
            >
              <button
                onClick={() => void toggle(item)}
                aria-label={item.completed ? 'Uncheck item' : 'Check item'}
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all active:scale-90',
                  item.completed
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line hover:border-accent/60',
                )}
              >
                {item.completed && <Check className="h-3 w-3" strokeWidth={3} />}
              </button>
              <span
                className={cn(
                  'flex-1 text-sm text-ink',
                  item.completed && 'text-muted line-through',
                )}
              >
                {item.content}
              </span>
              <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  disabled={index === 0}
                  onClick={() => void move(item, -1)}
                  className="rounded p-1 text-muted hover:text-ink disabled:opacity-30"
                  aria-label="Move up"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  disabled={index === items.length - 1}
                  onClick={() => void move(item, 1)}
                  className="rounded p-1 text-muted hover:text-ink disabled:opacity-30"
                  aria-label="Move down"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  onClick={() => void removeItem(item)}
                  className="rounded p-1 text-muted hover:text-rose-600"
                  aria-label="Delete item"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        <form onSubmit={addItem} className="flex gap-2">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add an item"
          />
          <Button type="submit" loading={busy}>
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        </form>

        <div className="flex items-center justify-between border-t border-line pt-4">
          <button
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <Pencil className="h-3.5 w-3.5" /> Edit details
          </button>
          <button
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete checklist
          </button>
        </div>
      </div>
    </Modal>
  )
}
