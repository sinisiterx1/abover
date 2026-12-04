import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check as CheckIcon,
  Columns3,
  GripVertical,
  Plus,
  Settings2,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { ColumnType, ListCell, ListColumn, ListRow, PersonalList } from '../lib/types'
import { useToast } from '../context/ToastContext'
import { notifyDataChanged, sortByPosition, cn } from '../lib/utils'
import {
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from '../components/ui/primitives'
import { ConfirmDialog, Modal } from '../components/ui/Modal'

const COLUMN_TYPES: { value: ColumnType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
]

export default function ListDetail() {
  const { listId } = useParams<{ listId: string }>()
  const toast = useToast()

  const [list, setList] = useState<PersonalList | null>(null)
  const [columns, setColumns] = useState<ListColumn[]>([])
  const [rows, setRows] = useState<ListRow[]>([])
  const [cells, setCells] = useState<Record<string, ListCell>>({})
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [saving, setSaving] = useState(0)

  const [columnModal, setColumnModal] = useState<'new' | 'edit' | null>(null)
  const [activeColumn, setActiveColumn] = useState<ListColumn | null>(null)
  const [columnForm, setColumnForm] = useState({ name: '', type: 'text' as ColumnType })
  const [deleteColumn, setDeleteColumn] = useState<ListColumn | null>(null)
  const [deleteRow, setDeleteRow] = useState<ListRow | null>(null)
  const [listSettings, setListSettings] = useState(false)
  const [settingsForm, setSettingsForm] = useState({ name: '', description: '' })
  const [busy, setBusy] = useState(false)

  const timers = useRef<Record<string, number>>({})

  const load = useCallback(async () => {
    if (!listId) return
    const { data: listData, error } = await supabase
      .from('personal_lists')
      .select('*')
      .eq('id', listId)
      .maybeSingle()
    if (error || !listData) {
      setNotFound(true)
      setLoading(false)
      return
    }
    setList(listData as PersonalList)

    const [columnsRes, rowsRes] = await Promise.all([
      supabase.from('list_columns').select('*').eq('list_id', listId).order('position'),
      supabase.from('list_rows').select('*').eq('list_id', listId).order('position'),
    ])
    const columnData = (columnsRes.data ?? []) as ListColumn[]
    const rowData = (rowsRes.data ?? []) as ListRow[]
    setColumns(sortByPosition(columnData))
    setRows(sortByPosition(rowData))

    if (rowData.length > 0) {
      const { data: cellData } = await supabase
        .from('list_cells')
        .select('*')
        .in(
          'row_id',
          rowData.map((row) => row.id),
        )
      const map: Record<string, ListCell> = {}
      for (const cell of (cellData ?? []) as ListCell[]) {
        map[`${cell.row_id}:${cell.column_id}`] = cell
      }
      setCells(map)
    } else {
      setCells({})
    }
    setLoading(false)
    void supabase
      .from('personal_lists')
      .update({ last_viewed_at: new Date().toISOString() })
      .eq('id', listId)
  }, [listId])

  useEffect(() => {
    setLoading(true)
    setNotFound(false)
    void load()
  }, [load])

  useEffect(() => {
    return () => {
      Object.values(timers.current).forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  const cellValue = useCallback(
    (rowId: string, columnId: string) => cells[`${rowId}:${columnId}`] ?? null,
    [cells],
  )

  async function persistCell(rowId: string, columnId: string, patch: Partial<ListCell>) {
    const key = `${rowId}:${columnId}`
    const existing = cells[key]
    const next: ListCell = {
      id: existing?.id ?? `temp-${key}`,
      row_id: rowId,
      column_id: columnId,
      value: patch.value ?? existing?.value ?? '',
      checked: patch.checked ?? existing?.checked ?? false,
    }
    setCells((current) => ({ ...current, [key]: next }))

    const alreadySaving = Boolean(timers.current[key])
    if (timers.current[key]) window.clearTimeout(timers.current[key])
    if (!alreadySaving) setSaving((count) => count + 1)

    timers.current[key] = window.setTimeout(async () => {
      const { data, error } = await supabase
        .from('list_cells')
        .upsert(
          {
            row_id: rowId,
            column_id: columnId,
            value: next.value,
            checked: next.checked,
          },
          { onConflict: 'row_id,column_id' },
        )
        .select('*')
        .single()
      setSaving((count) => Math.max(0, count - 1))
      if (error) {
        toast('Could not save cell', error.message, 'error')
        return
      }
      if (data) setCells((current) => ({ ...current, [key]: data as ListCell }))
    }, 500)
  }

  async function addRow() {
    if (!listId) return
    setBusy(true)
    const position = rows.length ? Math.max(...rows.map((row) => row.position)) + 1 : 0
    const { data, error } = await supabase
      .from('list_rows')
      .insert({ list_id: listId, position })
      .select('*')
      .single()
    setBusy(false)
    if (error) {
      toast('Could not add row', error.message, 'error')
      return
    }
    setRows((current) => [...current, data as ListRow])
    notifyDataChanged()
  }

  async function removeRow(row: ListRow) {
    setBusy(true)
    const { error } = await supabase.from('list_rows').delete().eq('id', row.id)
    setBusy(false)
    if (error) {
      toast('Could not delete row', error.message, 'error')
      return
    }
    setRows((current) => current.filter((item) => item.id !== row.id))
    setDeleteRow(null)
    notifyDataChanged()
    toast('Row deleted')
  }

  async function moveRow(row: ListRow, direction: -1 | 1) {
    const index = rows.findIndex((item) => item.id === row.id)
    const swapWith = rows[index + direction]
    if (!swapWith) return
    const next = [...rows]
    next[index] = { ...swapWith, position: row.position }
    next[index + direction] = { ...row, position: swapWith.position }
    setRows(sortByPosition(next))
    await Promise.all([
      supabase.from('list_rows').update({ position: swapWith.position }).eq('id', row.id),
      supabase.from('list_rows').update({ position: row.position }).eq('id', swapWith.id),
    ])
    notifyDataChanged()
  }

  function openNewColumn() {
    setColumnForm({ name: '', type: 'text' })
    setActiveColumn(null)
    setColumnModal('new')
  }

  function openEditColumn(column: ListColumn) {
    setColumnForm({ name: column.name, type: column.type })
    setActiveColumn(column)
    setColumnModal('edit')
  }

  async function submitColumn(event: FormEvent) {
    event.preventDefault()
    if (!listId || !columnForm.name.trim()) return
    setBusy(true)
    if (columnModal === 'new') {
      const position = columns.length ? Math.max(...columns.map((column) => column.position)) + 1 : 0
      const { data, error } = await supabase
        .from('list_columns')
        .insert({ list_id: listId, name: columnForm.name.trim(), type: columnForm.type, position })
        .select('*')
        .single()
      setBusy(false)
      if (error) {
        toast('Could not add column', error.message, 'error')
        return
      }
      setColumns((current) => [...current, data as ListColumn])
      toast('Column added')
    } else if (activeColumn) {
      const { error } = await supabase
        .from('list_columns')
        .update({ name: columnForm.name.trim(), type: columnForm.type })
        .eq('id', activeColumn.id)
      setBusy(false)
      if (error) {
        toast('Could not update column', error.message, 'error')
        return
      }
      setColumns((current) =>
        current.map((column) =>
          column.id === activeColumn.id
            ? { ...column, name: columnForm.name.trim(), type: columnForm.type }
            : column,
        ),
      )
      toast('Column updated')
    }
    setColumnModal(null)
    notifyDataChanged()
  }

  async function removeColumn() {
    if (!deleteColumn) return
    setBusy(true)
    const { error } = await supabase.from('list_columns').delete().eq('id', deleteColumn.id)
    setBusy(false)
    if (error) {
      toast('Could not delete column', error.message, 'error')
      return
    }
    setColumns((current) => current.filter((column) => column.id !== deleteColumn.id))
    setDeleteColumn(null)
    setColumnModal(null)
    notifyDataChanged()
    toast('Column deleted')
  }

  async function moveColumn(column: ListColumn, direction: -1 | 1) {
    const index = columns.findIndex((item) => item.id === column.id)
    const swapWith = columns[index + direction]
    if (!swapWith) return
    const next = [...columns]
    next[index] = { ...swapWith, position: column.position }
    next[index + direction] = { ...column, position: swapWith.position }
    setColumns(sortByPosition(next))
    setColumnModal(null)
    await Promise.all([
      supabase.from('list_columns').update({ position: swapWith.position }).eq('id', column.id),
      supabase.from('list_columns').update({ position: column.position }).eq('id', swapWith.id),
    ])
    notifyDataChanged()
  }

  async function saveListSettings(event: FormEvent) {
    event.preventDefault()
    if (!list) return
    setBusy(true)
    const { error } = await supabase
      .from('personal_lists')
      .update({
        name: settingsForm.name.trim() || list.name,
        description: settingsForm.description.trim() || null,
      })
      .eq('id', list.id)
    setBusy(false)
    if (error) {
      toast('Could not save', error.message, 'error')
      return
    }
    setList({ ...list, name: settingsForm.name.trim() || list.name, description: settingsForm.description.trim() || null })
    setListSettings(false)
    notifyDataChanged()
    toast('List updated')
  }

  const progress = useMemo(() => {
    const checkboxColumns = columns.filter((column) => column.type === 'checkbox')
    if (!checkboxColumns.length || !rows.length) return null
    let checked = 0
    let total = 0
    for (const row of rows) {
      for (const column of checkboxColumns) {
        total += 1
        if (cellValue(row.id, column.id)?.checked) checked += 1
      }
    }
    return { checked, total, pct: Math.round((checked / total) * 100) }
  }, [columns, rows, cellValue])

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-5 w-5 text-muted" />
      </div>
    )
  }

  if (notFound || !list) {
    return (
      <div className="card">
        <EmptyState
          icon={Columns3}
          title="This list is not here"
          description="It may have been deleted. Head back to your lists to find another."
          action={
            <Link to="/lists">
              <Button variant="soft">
                <ArrowLeft className="h-4 w-4" /> All lists
              </Button>
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4">
        <Link
          to="/lists"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Lists & tables
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[28px] leading-tight sm:text-[34px]">{list.name}</h1>
              <button
                className="icon-btn h-8 w-8"
                aria-label="List settings"
                onClick={() => {
                  setSettingsForm({ name: list.name, description: list.description ?? '' })
                  setListSettings(true)
                }}
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-sm text-muted">
              {list.description || 'A table of your own design.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={openNewColumn}>
              <Columns3 className="h-4 w-4" /> Add column
            </Button>
            <Button onClick={() => void addRow()} loading={busy}>
              <Plus className="h-4 w-4" /> Add row
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
          <span>
            {rows.length} row{rows.length === 1 ? '' : 's'} · {columns.length} column
            {columns.length === 1 ? '' : 's'}
          </span>
          {progress && (
            <>
              <span className="h-1 w-1 rounded-full bg-line" />
              <span>
                {progress.pct}% checked ({progress.checked}/{progress.total})
              </span>
              <span className="h-1.5 w-24 overflow-hidden rounded-full bg-line/70">
                <span
                  className="block h-full rounded-full bg-accent transition-all duration-500"
                  style={{ width: `${progress.pct}%` }}
                />
              </span>
            </>
          )}
          <span
            className={cn(
              'ml-auto flex items-center gap-1.5 transition-opacity',
              saving > 0 ? 'opacity-100' : 'opacity-0',
            )}
          >
            <Spinner className="h-3 w-3" /> Saving
          </span>
        </div>
      </div>

      {columns.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Columns3}
            title="Give your table some shape"
            description="Add your first column — Chapter, Task, Topic, anything. Then add rows."
            action={
              <Button onClick={openNewColumn}>
                <Plus className="h-4 w-4" /> Add first column
              </Button>
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-raised/50">
                  <th className="w-10 border-b border-line/70 px-2 py-2.5" />
                  {columns.map((column) => (
                    <th
                      key={column.id}
                      className="min-w-[170px] border-b border-l border-line/60 px-2 py-1.5 text-left"
                    >
                      <button
                        onClick={() => openEditColumn(column)}
                        className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface"
                      >
                        <span className="truncate text-[12px] font-semibold uppercase tracking-[0.06em] text-ink">
                          {column.name}
                        </span>
                        <span className="flex items-center gap-1 text-[9px] uppercase tracking-wide text-muted/70">
                          {column.type !== 'text' && column.type}
                          <Settings2 className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>
                      </button>
                    </th>
                  ))}
                  <th className="w-10 border-b border-l border-line/60 px-1" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={columns.length + 2} className="px-6 py-14 text-center">
                      <p className="text-sm text-muted">
                        No rows yet. Add one to start filling in your table.
                      </p>
                      <Button variant="soft" className="mt-3" onClick={() => void addRow()}>
                        <Plus className="h-3.5 w-3.5" /> Add first row
                      </Button>
                    </td>
                  </tr>
                )}
                {rows.map((row, rowIndex) => (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="group border-b border-line/50 last:border-0 hover:bg-raised/25"
                  >
                    <td className="px-1 py-1 align-middle">
                      <div className="flex flex-col items-center">
                        <span className="text-[10px] tabular-nums text-muted/60">{rowIndex + 1}</span>
                        <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            className="rounded p-0.5 text-muted hover:text-ink"
                            aria-label="Move row up"
                            onClick={() => void moveRow(row, -1)}
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            className="rounded p-0.5 text-muted hover:text-ink"
                            aria-label="Move row down"
                            onClick={() => void moveRow(row, 1)}
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </td>
                    {columns.map((column) => {
                      const cell = cellValue(row.id, column.id)
                      return (
                        <td
                          key={column.id}
                          className="border-l border-line/40 p-0 align-middle"
                        >
                          <CellEditor
                            type={column.type}
                            value={cell?.value ?? ''}
                            checked={cell?.checked ?? false}
                            onText={(value) => void persistCell(row.id, column.id, { value })}
                            onCheck={(checked) => void persistCell(row.id, column.id, { checked })}
                          />
                        </td>
                      )
                    })}
                    <td className="border-l border-line/40 px-1">
                      <button
                        onClick={() => setDeleteRow(row)}
                        aria-label="Delete row"
                        className="rounded-lg p-1.5 text-muted opacity-0 transition-all hover:bg-rose-500/10 hover:text-rose-600 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line/60 px-3 py-2">
            <span className="flex items-center gap-1.5 text-[10px] text-muted/70">
              <GripVertical className="h-3 w-3" /> Use the arrows on a row to reorder it
            </span>
            <button
              onClick={() => void addRow()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-accent hover:bg-accent-soft"
            >
              <Plus className="h-3 w-3" /> Add row
            </button>
          </div>
        </div>
      )}

      {/* Column modal */}
      <Modal
        open={columnModal !== null}
        onClose={() => setColumnModal(null)}
        title={columnModal === 'new' ? 'New column' : 'Column settings'}
        description={
          columnModal === 'new'
            ? 'Choose a name and how its cells behave.'
            : 'Rename it, change its type, reorder or remove it.'
        }
      >
        <form onSubmit={submitColumn} className="space-y-4">
          <Field label="Column name">
            <Input
              autoFocus
              required
              value={columnForm.name}
              onChange={(event) => setColumnForm({ ...columnForm, name: event.target.value })}
              placeholder="e.g. Revision"
            />
          </Field>
          <Field label="Cell type">
            <Select
              value={columnForm.type}
              onChange={(event) =>
                setColumnForm({ ...columnForm, type: event.target.value as ColumnType })
              }
            >
              {COLUMN_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </Select>
          </Field>

          {columnModal === 'edit' && activeColumn && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-raised/40 p-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void moveColumn(activeColumn, -1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Move left
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void moveColumn(activeColumn, 1)}
              >
                Move right <ArrowRightIcon />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                className="ml-auto"
                onClick={() => setDeleteColumn(activeColumn)}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setColumnModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {columnModal === 'new' ? 'Add column' : 'Save column'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={listSettings}
        onClose={() => setListSettings(false)}
        title="List settings"
        size="sm"
      >
        <form onSubmit={saveListSettings} className="space-y-4">
          <Field label="Name">
            <Input
              value={settingsForm.name}
              onChange={(event) => setSettingsForm({ ...settingsForm, name: event.target.value })}
              required
            />
          </Field>
          <Field label="Description">
            <Textarea
              value={settingsForm.description}
              onChange={(event) =>
                setSettingsForm({ ...settingsForm, description: event.target.value })
              }
              className="min-h-[70px]"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setListSettings(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Save
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteColumn)}
        onClose={() => setDeleteColumn(null)}
        onConfirm={() => void removeColumn()}
        title="Delete this column?"
        description={`“${deleteColumn?.name}” and all values in it will be removed.`}
        confirmLabel="Delete column"
        loading={busy}
      />

      <ConfirmDialog
        open={Boolean(deleteRow)}
        onClose={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && void removeRow(deleteRow)}
        title="Delete this row?"
        description="Every cell in this row will be removed."
        confirmLabel="Delete row"
        loading={busy}
      />
    </div>
  )
}

function CellEditor({
  type,
  value,
  checked,
  onText,
  onCheck,
}: {
  type: ColumnType
  value: string
  checked: boolean
  onText: (value: string) => void
  onCheck: (checked: boolean) => void
}) {
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setDraft(value)
  }, [value])

  if (type === 'checkbox') {
    return (
      <div className="flex items-center justify-center py-2.5">
        <button
          onClick={() => onCheck(!checked)}
          aria-label={checked ? 'Uncheck' : 'Check'}
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded-lg border transition-all duration-200 active:scale-90',
            checked
              ? 'border-accent bg-accent text-accent-ink'
              : 'border-line bg-surface text-transparent hover:border-accent/50',
          )}
        >
          <CheckIcon className="h-3.5 w-3.5" strokeWidth={3} />
        </button>
      </div>
    )
  }

  return (
    <input
      type={type === 'number' ? 'number' : type === 'date' ? 'date' : 'text'}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value)
        onText(event.target.value)
      }}
      onFocus={() => {
        focused.current = true
      }}
      onBlur={() => {
        focused.current = false
      }}
      className="w-full bg-transparent px-3 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted/40 focus:bg-accent-soft/30"
      placeholder="—"
    />
  )
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
