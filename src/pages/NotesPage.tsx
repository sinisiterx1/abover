import { motion } from 'framer-motion'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Pin,
  PinOff,
  Plus,
  Quote,
  Redo2,
  Search,
  StickyNote,
  Strikethrough,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { supabase } from '../lib/supabase'
import type { Note } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDataRefresh } from '../lib/hooks'
import { cn, notifyDataChanged, relativeTime, stripHtml, truncate } from '../lib/utils'
import { Button, EmptyState, PageHeader, Segmented, Spinner } from '../components/ui/primitives'
import { ConfirmDialog } from '../components/ui/Modal'

export default function NotesPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'active' | 'archived'>('active')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Note | null>(null)
  const [mobileEditor, setMobileEditor] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [deleting, setDeleting] = useState<Note | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false })
    if (error) {
      toast('Could not load notes', error.message, 'error')
      setLoading(false)
      return
    }
    setNotes((data ?? []) as Note[])
    setLoading(false)
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])
  useDataRefresh(() => void load())

  useEffect(() => {
    const id = params.get('note')
    if (!id || notes.length === 0) return
    const found = notes.find((note) => note.id === id)
    if (found) {
      setSelected(found)
      setMobileEditor(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, params])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return notes
      .filter((note) => (tab === 'archived' ? note.archived : !note.archived))
      .filter((note) => !q || `${note.title} ${stripHtml(note.content)}`.toLowerCase().includes(q))
  }, [notes, tab, query])

  async function createNote() {
    if (!user) return
    const { data, error } = await supabase
      .from('notes')
      .insert({ user_id: user.id, title: 'Untitled note', content: '' })
      .select('*')
      .single()
    if (error || !data) {
      toast('Could not create note', error?.message ?? 'Unknown error', 'error')
      return
    }
    setNotes((current) => [data as Note, ...current])
    selectNote(data as Note)
    notifyDataChanged()
  }

  function selectNote(note: Note) {
    setSelected(note)
    setMobileEditor(true)
    setDirty(false)
    setParams({ note: note.id }, { replace: true })
  }

  async function saveNote(note: Note) {
    const { error } = await supabase
      .from('notes')
      .update({
        title: note.title.trim() || 'Untitled note',
        content: note.content,
        updated_at: new Date().toISOString(),
      })
      .eq('id', note.id)
    if (error) {
      toast('Autosave failed', error.message, 'error')
      return
    }
    setNotes((current) =>
      current.map((row) => (row.id === note.id ? { ...row, ...note } : row)).sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return b.updated_at.localeCompare(a.updated_at)
      }),
    )
  }

  useEffect(() => {
    if (!selected || !dirty) return
    const timer = window.setTimeout(async () => {
      setSaving(true)
      await saveNote(selected)
      setSaving(false)
      setDirty(false)
    }, 700)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.title, selected?.content, dirty])

  function patchSelected(patch: Partial<Note>) {
    if (!selected) return
    setSelected({ ...selected, ...patch })
    setDirty(true)
  }

  async function togglePin() {
    if (!selected) return
    const pinned = !selected.pinned
    setSelected({ ...selected, pinned })
    setNotes((current) =>
      current.map((row) => (row.id === selected.id ? { ...row, pinned } : row)),
    )
    await supabase.from('notes').update({ pinned }).eq('id', selected.id)
    notifyDataChanged()
  }

  async function toggleArchive() {
    if (!selected) return
    const archived = !selected.archived
    await supabase.from('notes').update({ archived }).eq('id', selected.id)
    setNotes((current) =>
      current.map((row) => (row.id === selected.id ? { ...row, archived } : row)),
    )
    setSelected({ ...selected, archived })
    notifyDataChanged()
    toast(archived ? 'Note archived' : 'Note restored')
  }

  async function remove() {
    if (!deleting) return
    const { error } = await supabase.from('notes').delete().eq('id', deleting.id)
    if (error) {
      toast('Could not delete note', error.message, 'error')
      return
    }
    setNotes((current) => current.filter((row) => row.id !== deleting.id))
    if (selected?.id === deleting.id) setSelected(null)
    setDeleting(null)
    notifyDataChanged()
    toast('Note deleted')
  }

  return (
    <div>
      <div className={cn(mobileEditor && 'hidden lg:block')}>
        <PageHeader
          eyebrow="Notes"
          title="A place to think"
          subtitle="Write freely with rich text. Everything saves as you type."
          actions={
            <Button onClick={() => void createNote()}>
              <Plus className="h-4 w-4" /> New note
            </Button>
          }
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className={cn('space-y-3', mobileEditor && 'hidden lg:block')}>
          <div className="flex items-center gap-2">
            <Segmented
              value={tab}
              onChange={(next) => {
                setTab(next)
                setSelected(null)
              }}
              options={[
                { value: 'active', label: 'Notes' },
                { value: 'archived', label: 'Archive' },
              ]}
            />
            <Button className="ml-auto lg:hidden" size="sm" onClick={() => void createNote()}>
              <Plus className="h-3.5 w-3.5" /> New
            </Button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search notes"
              className="w-full rounded-xl border border-line bg-surface py-2 pl-9 pr-3 text-[13px] outline-none transition-colors focus:border-accent/50"
            />
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <Spinner className="h-4 w-4 text-muted" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={StickyNote}
                title={query ? 'No matches' : tab === 'archived' ? 'Archive is empty' : 'No notes yet'}
                description={
                  query
                    ? 'Try a different search.'
                    : tab === 'archived'
                      ? 'Notes you archive will rest here.'
                      : 'Capture a thought — it saves itself.'
                }
                compact
              />
            </div>
          ) : (
            <div className="max-h-[calc(100dvh-260px)] space-y-1.5 overflow-y-auto pr-1">
              {filtered.map((note) => (
                <button
                  key={note.id}
                  onClick={() => selectNote(note)}
                  className={cn(
                    'w-full rounded-xl border p-3 text-left transition-all',
                    selected?.id === note.id
                      ? 'border-accent/40 bg-accent-soft/50 shadow-soft'
                      : 'border-line/60 bg-surface hover:border-accent/25 hover:bg-raised/40',
                  )}
                >
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                      {note.title || 'Untitled note'}
                    </p>
                    {note.pinned && <Pin className="mt-0.5 h-3 w-3 shrink-0 fill-accent text-accent" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">
                    {truncate(stripHtml(note.content), 80) || 'Empty note'}
                  </p>
                  <p className="mt-1.5 text-[10px] text-muted/70">{relativeTime(note.updated_at)}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={cn('min-h-[60vh]', !mobileEditor && 'hidden lg:block')}>
          {selected ? (
            <NoteEditor
              key={selected.id}
              note={selected}
              saving={saving}
              onChange={patchSelected}
              onBack={() => {
                setMobileEditor(false)
                setParams({}, { replace: true })
              }}
              onPin={() => void togglePin()}
              onArchive={() => void toggleArchive()}
              onDelete={() => setDeleting(selected)}
            />
          ) : (
            <div className="card flex min-h-[60vh] items-center justify-center">
              <EmptyState
                icon={StickyNote}
                title="Choose a note"
                description="Pick something from the list, or start a new note to write freely."
                action={
                  <Button variant="soft" onClick={() => void createNote()}>
                    <Plus className="h-4 w-4" /> Start writing
                  </Button>
                }
              />
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        title="Delete this note?"
        description={`“${deleting?.title || 'Untitled note'}” will be permanently deleted.`}
        confirmLabel="Delete note"
      />
    </div>
  )
}

function NoteEditor({
  note,
  saving,
  onChange,
  onBack,
  onPin,
  onArchive,
  onDelete,
}: {
  note: Note
  saving: boolean
  onChange: (patch: Partial<Note>) => void
  onBack: () => void
  onPin: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: 'Begin anywhere…' }),
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: note.content || '',
    editorProps: {
      attributes: { class: 'prose-abover focus:outline-none' },
    },
    onUpdate: ({ editor: instance }) => {
      onChange({ content: instance.getHTML() })
    },
  })

  useEffect(() => {
    if (!editor) return
    if (editor.getHTML() !== (note.content || '<p></p>')) {
      editor.commands.setContent(note.content || '', false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id, editor])

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="card flex min-h-[70vh] flex-col overflow-hidden"
    >
      <div className="flex items-center gap-1.5 border-b border-line/70 px-3 py-2">
        <button onClick={onBack} className="icon-btn lg:hidden" aria-label="Back to notes">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex flex-1 items-center gap-1.5 text-[10px] text-muted">
          {saving ? (
            <>
              <Spinner className="h-3 w-3" /> Saving…
            </>
          ) : (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Saved ·{' '}
              {relativeTime(note.updated_at)}
            </>
          )}
        </div>
        <button
          onClick={onPin}
          className={cn('icon-btn h-8 w-8', note.pinned && 'text-accent')}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
        >
          {note.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
        </button>
        <button onClick={onArchive} className="icon-btn h-8 w-8" aria-label="Archive note">
          {note.archived ? (
            <ArchiveRestore className="h-3.5 w-3.5" />
          ) : (
            <Archive className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          onClick={onDelete}
          className="icon-btn h-8 w-8 hover:text-rose-600"
          aria-label="Delete note"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="border-b border-line/60 px-4 py-3">
        <input
          value={note.title}
          onChange={(event) => onChange({ title: event.target.value })}
          placeholder="Untitled note"
          className="w-full bg-transparent font-display text-2xl text-ink outline-none placeholder:text-muted/40"
        />
      </div>

      <Toolbar editor={editor} />
      <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-7">
        <EditorContent editor={editor} />
      </div>
    </motion.div>
  )
}

function Toolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return <div className="h-11 border-b border-line/60" />
  const buttons = [
    { icon: Bold, action: () => editor.chain().focus().toggleBold().run(), active: editor.isActive('bold'), label: 'Bold' },
    { icon: Italic, action: () => editor.chain().focus().toggleItalic().run(), active: editor.isActive('italic'), label: 'Italic' },
    { icon: Strikethrough, action: () => editor.chain().focus().toggleStrike().run(), active: editor.isActive('strike'), label: 'Strikethrough' },
    { icon: Heading1, action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), active: editor.isActive('heading', { level: 1 }), label: 'Heading 1' },
    { icon: Heading2, action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), active: editor.isActive('heading', { level: 2 }), label: 'Heading 2' },
    { icon: List, action: () => editor.chain().focus().toggleBulletList().run(), active: editor.isActive('bulletList'), label: 'Bullet list' },
    { icon: ListOrdered, action: () => editor.chain().focus().toggleOrderedList().run(), active: editor.isActive('orderedList'), label: 'Numbered list' },
    { icon: ListChecks, action: () => editor.chain().focus().toggleTaskList().run(), active: editor.isActive('taskList'), label: 'Task list' },
    { icon: Quote, action: () => editor.chain().focus().toggleBlockquote().run(), active: editor.isActive('blockquote'), label: 'Quote' },
  ]

  return (
    <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto border-b border-line/60 px-3 py-1.5">
      {buttons.map((button) => (
        <button
          key={button.label}
          onClick={button.action}
          aria-label={button.label}
          title={button.label}
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
            button.active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-ink',
          )}
        >
          <button.icon className="h-4 w-4" />
        </button>
      ))}
      <span className="mx-1 h-5 w-px shrink-0 bg-line" />
      <button
        onClick={() => editor.chain().focus().undo().run()}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
        aria-label="Undo"
      >
        <Undo2 className="h-4 w-4" />
      </button>
      <button
        onClick={() => editor.chain().focus().redo().run()}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
        aria-label="Redo"
      >
        <Redo2 className="h-4 w-4" />
      </button>
    </div>
  )
}
