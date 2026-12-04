import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '../lib/supabase'
import { setSoundEnabled } from '../lib/sound'
import { useAuth } from './AuthContext'
import type { Preferences } from '../lib/types'

const DEFAULTS: Omit<Preferences, 'user_id' | 'updated_at'> = {
  theme: 'light',
  accent: 'plum',
  week_starts_on: 1,
  default_view: 'month',
  animations: true,
  notifications: true,
  reminder_days: 3,
  compact: false,
  sounds: true,
}

interface SettingsContextValue {
  prefs: Preferences
  loading: boolean
  update: (patch: Partial<Preferences>) => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

function applyTheme(theme: Preferences['theme'], accent: string, animations: boolean) {
  const root = document.documentElement
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  root.classList.toggle('dark', dark)
  root.dataset.accent = accent
  root.style.colorScheme = dark ? 'dark' : 'light'
  root.dataset.animations = animations ? 'on' : 'off'
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', dark ? '#121010' : '#FAF8F4')
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [prefs, setPrefs] = useState<Preferences>({
    ...DEFAULTS,
    user_id: '',
    updated_at: new Date().toISOString(),
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    supabase
      .from('preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) console.error('Failed to load preferences', error.message)
        if (data) {
          setPrefs(data as Preferences)
        } else {
          // Create the single preferences row on first load.
          void supabase
            .from('preferences')
            .insert({ user_id: user.id, ...DEFAULTS })
            .select('*')
            .single()
            .then(({ data: created }) => {
              if (active && created) setPrefs(created as Preferences)
            })
        }
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    applyTheme(prefs.theme, prefs.accent, prefs.animations)
  }, [prefs.theme, prefs.accent, prefs.animations])

  useEffect(() => {
    setSoundEnabled(prefs.sounds)
  }, [prefs.sounds])

  useEffect(() => {
    if (prefs.theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => applyTheme('system', prefs.accent, prefs.animations)
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [prefs.theme, prefs.accent, prefs.animations])

  const update = useCallback(
    async (patch: Partial<Preferences>) => {
      if (!user) return
      const next = { ...prefs, ...patch }
      setPrefs(next)
      const { error } = await supabase
        .from('preferences')
        .upsert({ ...next, user_id: user.id, updated_at: new Date().toISOString() })
      if (error) console.error('Failed to save preferences', error.message)
    },
    [prefs, user],
  )

  const value = useMemo(() => ({ prefs, loading, update }), [prefs, loading, update])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider')
  return ctx
}
