import { motion } from 'framer-motion'
import { ArrowRight, MoreHorizontal, Pencil, Plus, Table2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { PersonalList } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDataRefresh } from '../lib/hooks'
import { notifyDataChanged, relativeTime } from '../lib/utils'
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

interface ListWithCounts extends PersonalList {
  row_count?: number
  column_count?: number
}

export default function ListsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [lists, setLists] = useState<ListWithCounts[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<PersonalList | null>(null)
  const [deleting, setDeleting] = useState<PersonalList | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', description: '' })

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('personal_lists')
      .select('*, list_rows(count), list_columns(count)')
      .order('position', { ascending: true })
      .order('created_at', { ascending: true })
    if (error) {
      toast('Could not load lists', error.message, 'error')
      setLoading(false)
      return
    }
    const normalized = (data ?? []).map((row: Record<string, unknown>) => {
      const rows = row.list_rows as { count: number }[] | null
      const columns = row.list_columns as { count: number }[] | null
      return {
        ...(row as unknown as PersonalList),
        row_count: rows?.[0]?.count ?? 0,
        column_count: columns?.[0]?.count ?? 0,
      }
    })
    setLists(normalized)
    setLoading(false)
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  function openCreate() {
    setForm({ name: '', description: '' })
    setEditing(null)
    setCreating(true)
  }

  function openEdit(list: PersonalList) {
    setForm({ name: list.name, description: list.description ?? '' })
    setEditing(list)
    setCreating(true)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || !form.name.trim()) return
    setBusy(true)
    const payload = { name: form.name.trim(), description: form.description.trim() || null }
    if (editing) {
      const { error } = await supabase.from('personal_lists').update(payload).eq('id', editing.id)
      setBusy(false)
      if (error) {
        toast('Could not rename list', error.message, 'error')
        return
      }
      toast('List updated')
    } else {
      const { data, error } = await supabase
        .from('personal_lists')
        .insert({ ...payload, user_id: user.id })
        .select('id')
        .single()
      setBusy(false)
      if (error) {
        toast('Could not create list', error.message, 'error')
        return
      }
      toast('List created')
      notifyDataChanged()
      setCreating(false)
      if (data?.id) navigate(`/lists/${data.id}`)
      return
    }
    setCreating(false)
    notifyDataChanged()
    void load()
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    const { error } = await supabase.from('personal_lists').delete().eq('id', deleting.id)
    setBusy(false)
    if (error) {
      toast('Could not delete list', error.message, 'error')
      return
    }
    setDeleting(null)
    toast('List deleted')
    void load()
  }

  return (
    <div>
      <PageHeader
        eyebrow="Lists & tables"
        title="Your own systems"
        subtitle="Any subject, project or collection — with a table shaped exactly how you think."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New list
          </Button>
        }
      />

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-5 w-5 text-muted" />
        </div>
      ) : lists.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Table2}
            title="Build your first table"
            description="Create a list like Accountancy, Books or Personal Projects. Add your own columns and rows — nothing is predefined."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create a list
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lists.map((list, index) => (
            <motion.div
              key={list.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.035 }}
              className="card group relative flex flex-col overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift"
            >
              <div className="mb-4 flex items-start justify-between">
                <Link
                  to={`/lists/${list.id}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent"
                >
                  <Table2 className="h-[18px] w-[18px]" strokeWidth={1.7} />
                </Link>
                <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    className="icon-btn h-8 w-8"
                    onClick={() => openEdit(list)}
                    aria-label="Rename list"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    className="icon-btn h-8 w-8 hover:text-rose-600"
                    onClick={() => setDeleting(list)}
                    aria-label="Delete list"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <Link to={`/lists/${list.id}`} className="flex-1">
                <h2 className="text-[19px] leading-snug transition-colors group-hover:text-accent">
                  {list.name}
                </h2>
                <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13px] leading-relaxed text-muted">
                  {list.description || 'No description yet'}
                </p>
              </Link>

              <div className="mt-5 flex items-center justify-between border-t border-line/60 pt-3.5">
                <p className="text-[11px] text-muted">
                  {list.row_count ?? 0} rows · {list.column_count ?? 0} columns
                </p>
                {list.last_viewed_at && (
                  <p className="text-[10px] text-muted/70">opened {relativeTime(list.last_viewed_at)}</p>
                )}
              </div>

              <Link
                to={`/lists/${list.id}`}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent opacity-0 transition-opacity group-hover:opacity-100"
              >
                Open table <ArrowRight className="h-3 w-3" />
              </Link>
            </motion.div>
          ))}

          <button
            onClick={openCreate}
            className="flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-muted transition-all hover:border-accent/40 hover:bg-accent-soft/30 hover:text-accent"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface">
              <Plus className="h-4 w-4" />
            </span>
            <span className="text-sm font-medium">New list</span>
          </button>
        </div>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-[11px] text-muted/70">
        <MoreHorizontal className="h-3.5 w-3.5" /> Every cell saves automatically as you type.
      </p>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title={editing ? 'Edit list' : 'New list'}
        description={editing ? 'Update the name or description.' : 'Give it any name that makes sense to you.'}
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="List name">
            <Input
              autoFocus
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Business Studies"
            />
          </Field>
          <Field label="Description (optional)">
            <Textarea
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="What is this list for?"
              className="min-h-[70px]"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {editing ? 'Save changes' : 'Create & open'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
        title="Delete this list?"
        description={`“${deleting?.name}” and every row, column and cell inside it will be permanently removed.`}
        confirmLabel="Delete list"
      />
    </div>
  )
}
