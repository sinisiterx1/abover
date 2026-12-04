import {
  Bell,
  CalendarDays,
  Check,
  Database,
  Download,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react'
import { useState } from 'react'
import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useToast } from '../context/ToastContext'
import { ACCENTS, cn, downloadFile } from '../lib/utils'
import { Button, PageHeader, Segmented, Select } from '../components/ui/primitives'

export default function SettingsPage() {
  const { user, signOut } = useAuth()
  const { prefs, update, loading } = useSettings()
  const toast = useToast()
  const [exporting, setExporting] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  async function exportData() {
    setExporting(true)
    try {
      const tables = [
        'profiles',
        'preferences',
        'calendar_entries',
        'examinations',
        'task_categories',
        'tasks',
        'subtasks',
        'checklists',
        'checklist_items',
        'notes',
        'personal_lists',
        'list_columns',
        'list_rows',
        'list_cells',
        'notifications',
      ]
      const payload: Record<string, unknown> = {
        app: 'ABOVER',
        exported_at: new Date().toISOString(),
        account: user?.email ?? null,
      }
      for (const table of tables) {
        const { data, error } = await supabase.from(table).select('*')
        if (error) throw new Error(`${table}: ${error.message}`)
        payload[table] = data ?? []
      }
      downloadFile(
        `abover-backup-${format(new Date(), 'yyyy-MM-dd')}.json`,
        JSON.stringify(payload, null, 2),
      )
      toast('Backup downloaded', 'A complete JSON copy of your ABOVER data.')
    } catch (error) {
      toast('Export failed', error instanceof Error ? error.message : 'Unknown error', 'error')
    } finally {
      setExporting(false)
    }
  }

  async function sendReset() {
    if (!user?.email) return
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      toast('Could not send link', error.message, 'error')
      return
    }
    setResetSent(true)
    toast('Reset link sent', 'Check your inbox.')
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Settings"
        title="Make it yours"
        subtitle="Appearance, calendar behaviour, reminders and your data — all stored with your account."
      />

      <div className="space-y-5">
        {/* Appearance */}
        <section className="card card-pad">
          <SectionTitle icon={Palette} title="Appearance" subtitle="Light, dark, or follow your device." />

          <div className="mt-5 space-y-5">
            <div>
              <p className="label">Theme</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ].map((theme) => (
                  <button
                    key={theme.id}
                    onClick={() => void update({ theme: theme.id as 'light' | 'dark' | 'system' })}
                    className={cn(
                      'flex flex-col items-center gap-2 rounded-xl border p-3 transition-all',
                      prefs.theme === theme.id
                        ? 'border-accent bg-accent-soft/60 text-accent'
                        : 'border-line text-muted hover:border-accent/30 hover:text-ink',
                    )}
                  >
                    <theme.icon className="h-4 w-4" />
                    <span className="text-[11px] font-medium">{theme.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="label">Accent colour</p>
              <div className="flex flex-wrap gap-2">
                {ACCENTS.map((accent) => (
                  <button
                    key={accent.id}
                    onClick={() => void update({ accent: accent.id })}
                    className={cn(
                      'flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-all',
                      prefs.accent === accent.id
                        ? 'border-accent text-ink'
                        : 'border-line text-muted hover:text-ink',
                    )}
                  >
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded-full"
                      style={{ background: accent.color }}
                    >
                      {prefs.accent === accent.id && <Check className="h-2.5 w-2.5 text-white" />}
                    </span>
                    {accent.label}
                  </button>
                ))}
              </div>
            </div>

            <ToggleRow
              title="Interface animations"
              description="Soft transitions and micro-interactions."
              checked={prefs.animations}
              onChange={(value) => void update({ animations: value })}
            />
          </div>
        </section>

        {/* Calendar */}
        <section className="card card-pad">
          <SectionTitle icon={CalendarDays} title="Calendar" subtitle="How your weeks and defaults are arranged." />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="label">Week starts on</p>
              <Segmented
                value={String(prefs.week_starts_on)}
                onChange={(value) => void update({ week_starts_on: Number(value) })}
                options={[
                  { value: '1', label: 'Monday' },
                  { value: '0', label: 'Sunday' },
                ]}
              />
            </div>
            <div>
              <p className="label">Default view</p>
              <Select
                value={prefs.default_view}
                onChange={(event) =>
                  void update({ default_view: event.target.value as typeof prefs.default_view })
                }
              >
                <option value="month">Month</option>
                <option value="week">Week</option>
                <option value="day">Day</option>
              </Select>
            </div>
          </div>
        </section>

        {/* Notifications */}
        <section className="card card-pad">
          <SectionTitle icon={Bell} title="Reminders" subtitle="Gentle nudges, never noise." />
          <div className="mt-5 space-y-4">
            <ToggleRow
              title="Examination & task reminders"
              description="Show countdowns and due-task reminders in your notification centre."
              checked={prefs.notifications}
              onChange={(value) => void update({ notifications: value })}
            />
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-ink">Remind me before examinations</p>
                <p className="text-[11px] text-muted">Used for the notification centre preview.</p>
              </div>
              <Select
                value={String(prefs.reminder_days)}
                onChange={(event) => void update({ reminder_days: Number(event.target.value) })}
                className="w-32"
                disabled={!prefs.notifications}
              >
                {[1, 2, 3, 5, 7, 14].map((days) => (
                  <option key={days} value={days}>
                    {days} {days === 1 ? 'day' : 'days'}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </section>

        {/* Data */}
        <section className="card card-pad">
          <SectionTitle
            icon={Database}
            title="Data & backup"
            subtitle="Your data lives in your private Supabase database."
          />
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-line bg-raised/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-ink">Download a full backup</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                Every list, table, task, note, examination and setting as a single JSON file.
              </p>
            </div>
            <Button variant="outline" onClick={() => void exportData()} loading={exporting}>
              <Download className="h-4 w-4" /> Export JSON
            </Button>
          </div>
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-muted/80">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            Row Level Security ensures only your signed-in account can read or write these rows.
            Autosave protects edits in real time.
          </p>
        </section>

        {/* Account */}
        <section className="card card-pad">
          <SectionTitle icon={KeyRound} title="Account & security" subtitle="Single-account, protected by Supabase Auth." />
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
              <div>
                <p className="text-sm text-ink">{user?.email}</p>
                <p className="text-[11px] text-muted">
                  Last sign-in: {user?.last_sign_in_at ? format(new Date(user.last_sign_in_at), 'd MMM yyyy, HH:mm') : '—'}
                </p>
              </div>
              <span className="chip">Owner</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void sendReset()} disabled={resetSent}>
                {resetSent ? <Check className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
                {resetSent ? 'Reset link sent' : 'Change password'}
              </Button>
              <Button variant="ghost" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </div>
          </div>
        </section>

        <div className="flex items-center justify-between px-1 pb-4 text-[10px] text-muted/70">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3 w-3" /> ABOVER 1.0
          </span>
          <span>{loading ? 'Syncing preferences…' : 'Preferences saved to your account'}</span>
        </div>
      </div>
    </div>
  )
}

function SectionTitle({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: typeof Palette
  title: string
  subtitle: string
}) {
  return (
    <div className="flex items-start gap-3 border-b border-line/60 pb-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <Icon className="h-4 w-4" strokeWidth={1.8} />
      </span>
      <div>
        <h2 className="text-base font-medium text-ink">{title}</h2>
        <p className="text-[11px] text-muted">{subtitle}</p>
      </div>
    </div>
  )
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="text-[11px] text-muted">{description}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  )
}
