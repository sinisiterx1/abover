import { motion } from 'framer-motion'
import { BellOff, CheckCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSettings } from '../../context/SettingsContext'
import { supabase } from '../../lib/supabase'
import type { AppNotification } from '../../lib/types'
import { cn, relativeTime } from '../../lib/utils'

export function NotificationsPopover({
  onClose,
  onUnreadChange,
}: {
  onClose: () => void
  onUnreadChange: (count: number) => void
}) {
  const navigate = useNavigate()
  const { prefs } = useSettings()
  const [items, setItems] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(25)
    if (error) {
      console.error(error.message)
      setLoading(false)
      return
    }
    setItems((data ?? []) as AppNotification[])
    onUnreadChange((data ?? []).filter((item: AppNotification) => !item.read).length)
    setLoading(false)
  }, [onUnreadChange])

  useEffect(() => {
    if (!prefs.notifications) {
      void load()
      return
    }
    void supabase
      .rpc('abover_sync_reminders', { p_days: prefs.reminder_days })
      .then(() => load())
  }, [load, prefs.notifications, prefs.reminder_days])

  async function markAllRead() {
    const unread = items.filter((item) => !item.read)
    if (!unread.length) return
    setItems((list) => list.map((item) => ({ ...item, read: true })))
    onUnreadChange(0)
    await supabase
      .from('notifications')
      .update({ read: true })
      .in(
        'id',
        unread.map((item) => item.id),
      )
  }

  async function openItem(item: AppNotification) {
    if (!item.read) {
      setItems((list) => list.map((row) => (row.id === item.id ? { ...row, read: true } : row)))
      onUnreadChange(Math.max(0, items.filter((row) => !row.read).length - 1))
      await supabase.from('notifications').update({ read: true }).eq('id', item.id)
    }
    if (item.link) navigate(item.link)
    onClose()
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.16 }}
      className="absolute right-0 top-11 z-40 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
    >
      <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
        <p className="text-sm font-medium text-ink">Notifications</p>
        <button
          onClick={() => void markAllRead()}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
        >
          <CheckCheck className="h-3.5 w-3.5" /> Mark all read
        </button>
      </div>

      <div className="max-h-[22rem] overflow-y-auto">
        {loading && <p className="px-4 py-8 text-center text-xs text-muted">Loading…</p>}
        {!loading && items.length === 0 && (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <BellOff className="h-6 w-6 text-muted/60" />
            <p className="mt-2 text-sm text-muted">All quiet for now.</p>
            <p className="mt-0.5 text-[11px] text-muted/70">
              Reminders for upcoming exams and due tasks appear here.
            </p>
          </div>
        )}
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => void openItem(item)}
            className={cn(
              'flex w-full gap-3 border-b border-line/50 px-4 py-3 text-left transition-colors last:border-0 hover:bg-raised',
              !item.read && 'bg-accent-soft/40',
            )}
          >
            <span
              className={cn(
                'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                item.read ? 'bg-transparent' : 'bg-accent',
              )}
            />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink">{item.title}</span>
              {item.body && <span className="mt-0.5 block text-xs text-muted">{item.body}</span>}
              <span className="mt-1 block text-[10px] text-muted/70">
                {relativeTime(item.created_at)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </motion.div>
  )
}
