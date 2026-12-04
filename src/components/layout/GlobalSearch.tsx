import { motion } from 'framer-motion'
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  Search,
  StickyNote,
  UserRound,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { prettyDate, truncate } from '../../lib/utils'
import { Modal } from '../ui/Modal'
import { Avatar } from '../ui/Avatar'
import { Spinner } from '../ui/primitives'

interface Result {
  id: string
  title: string
  subtitle: string
  to: string
  icon: typeof Search
  group: string
  avatar?: string | null
}

interface PersonRow {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
}

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [people, setPeople] = useState<PersonRow[]>([])
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setQuery('')
      setPeople([])
      return
    }
    window.setTimeout(() => inputRef.current?.focus(), 100)
    let active = true
    setLoading(true)
    Promise.all([
      supabase.from('tasks').select('id,title,description,due_date').limit(200),
      supabase.from('notes').select('id,title,content').limit(200),
      supabase.from('spaces').select('id,name,description,emoji').limit(100),
      supabase
        .from('calendar_entries')
        .select('id,title,entry_date,source_type')
        .eq('source_type', 'manual')
        .order('entry_date', { ascending: false })
        .limit(150),
    ]).then(([tasks, notes, spaces, entries]) => {
      if (!active) return
      const all: Result[] = []

      for (const row of tasks.data ?? []) {
        all.push({
          id: row.id,
          title: row.title,
          subtitle: row.due_date ? `Task · due ${prettyDate(row.due_date)}` : 'Task · no due date',
          to: '/tasks',
          icon: CheckSquare,
          group: 'Tasks',
        })
      }
      for (const row of notes.data ?? []) {
        all.push({
          id: row.id,
          title: row.title || 'Untitled note',
          subtitle: 'Note',
          to: `/notes?note=${row.id}`,
          icon: StickyNote,
          group: 'Notes',
        })
      }
      for (const row of spaces.data ?? []) {
        all.push({
          id: row.id,
          title: `${row.emoji} ${row.name}`,
          subtitle: truncate(row.description || 'Space', 60),
          to: `/spaces/${row.id}`,
          icon: Users,
          group: 'Spaces',
        })
      }
      for (const row of entries.data ?? []) {
        all.push({
          id: row.id,
          title: row.title,
          subtitle: `Calendar · ${prettyDate(row.entry_date)}`,
          to: `/calendar?date=${row.entry_date}`,
          icon: CalendarDays,
          group: 'Calendar',
        })
      }

      setResults(all)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (q.length < 2) {
      setPeople([])
      return
    }
    const timer = window.setTimeout(() => {
      void supabase
        .from('public_profiles')
        .select('id,username,display_name,avatar_url')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .limit(6)
        .then(({ data }) => setPeople((data ?? []) as PersonRow[]))
    }, 220)
    return () => window.clearTimeout(timer)
  }, [query, open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return results.slice(0, 7)
    return results
      .filter((result) => `${result.title} ${result.subtitle}`.toLowerCase().includes(q))
      .slice(0, 18)
  }, [query, results])

  const groups = useMemo(() => {
    const map = new Map<string, Result[]>()
    for (const result of filtered) {
      const list = map.get(result.group) ?? []
      list.push(result)
      map.set(result.group, list)
    }
    return [...map.entries()]
  }, [filtered])

  function go(to: string) {
    navigate(to)
    onClose()
  }

  const personResults: Result[] = people.map((person) => ({
    id: person.id,
    title: person.display_name || person.username,
    subtitle: `@${person.username}`,
    to: `/u/${person.username}`,
    icon: UserRound,
    group: 'People',
    avatar: person.avatar_url,
  }))

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <div className="-mt-2">
        <div className="flex items-center gap-3 border-b border-line pb-4">
          <Search className="h-[18px] w-[18px] text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks, notes, spaces, people…"
            className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-muted/60"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                const first = personResults[0] ?? filtered[0]
                if (first) go(first.to)
              }
            }}
          />
          {loading && <Spinner className="text-muted" />}
        </div>

        <div className="mt-4 max-h-[56vh] overflow-y-auto">
          {!loading && filtered.length === 0 && personResults.length === 0 && (
            <p className="py-10 text-center text-sm text-muted">
              {query ? `Nothing matches “${query}” yet.` : 'Start typing to search your world.'}
            </p>
          )}

          {[...groups.map(([group, items]) => [group, items] as const), ...(personResults.length ? [['People', personResults] as const] : [])].map(
            ([group, items]) => (
              <div key={group} className="mb-4">
                <p className="mb-1.5 px-1 text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => (
                    <motion.button
                      key={`${item.group}-${item.id}`}
                      onClick={() => go(item.to)}
                      whileHover={{ x: 2 }}
                      className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-raised"
                    >
                      {item.avatar !== undefined ? (
                        <Avatar name={item.title} url={item.avatar} size={32} />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft/70 text-accent">
                          <item.icon className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                        <span className="block truncate text-xs text-muted">{item.subtitle}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                    </motion.button>
                  ))}
                </div>
              </div>
            ),
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-line pt-3 text-[10px] text-muted">
          <span>
            <kbd className="rounded border border-line bg-raised px-1 py-0.5">Enter</kbd> open first
          </span>
          <span>
            <kbd className="rounded border border-line bg-raised px-1 py-0.5">Esc</kbd> close
          </span>
        </div>
      </div>
    </Modal>
  )
}
