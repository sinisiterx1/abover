import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { setSoundEnabled } from '../lib/sound'
import type { Profile } from '../lib/types'

/** Usernames are the only credential. Supabase Auth needs an email, so we
 *  derive a private, non-routable one. It is never shown or emailed. */
export const usernameToEmail = (username: string) =>
  `${username.trim().toLowerCase()}@abover.app`

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  signIn: (username: string, password: string) => Promise<{ error: string | null }>
  signUp: (
    username: string,
    password: string,
    displayName: string,
  ) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  updateProfile: (patch: Partial<Profile>) => Promise<{ error: string | null }>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function explainAuthError(message: string) {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) return 'That username or password is not right.'
  if (lower.includes('already registered') || lower.includes('user already')) {
    return 'That username is taken. Try another.'
  }
  if (lower.includes('database error')) {
    return 'That username was just taken. Try another one.'
  }
  if (lower.includes('password')) return message
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) {
      console.error('Failed to load profile', error.message)
      return
    }
    if (!data) {
      // Session for an account that no longer exists.
      await supabase.auth.signOut()
      setProfile(null)
      return
    }
    setProfile(data as Profile)
    if (typeof data.sounds === 'boolean') setSoundEnabled(data.sounds)
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session?.user) {
        void loadProfile(data.session.user.id).finally(() => active && setLoading(false))
      } else {
        setLoading(false)
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user) {
        void loadProfile(nextSession.user.id)
      } else {
        setProfile(null)
      }
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = useCallback(async (username: string, password: string) => {
    const uname = username.trim().toLowerCase()
    if (!uname || !password) return { error: 'Enter your username and password.' }
    const { error } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(uname),
      password,
    })
    return { error: error ? explainAuthError(error.message) : null }
  }, [])

  const signUp = useCallback(
    async (username: string, password: string, displayName: string) => {
      const uname = username.trim().toLowerCase()
      if (!USERNAME_PATTERN.test(uname)) {
        return { error: 'Usernames are 3–20 characters: letters, numbers or underscores.' }
      }
      if (password.length < 8) return { error: 'Use at least 8 characters for your password.' }

      const { data: available, error: checkError } = await supabase.rpc('abover_username_available', {
        p_username: uname,
      })
      if (checkError) return { error: explainAuthError(checkError.message) }
      if (available === false) return { error: 'That username is taken. Try another.' }

      const { data, error } = await supabase.auth.signUp({
        email: usernameToEmail(uname),
        password,
        options: {
          data: {
            username: uname,
            display_name: displayName.trim() || uname,
          },
        },
      })
      if (error) return { error: explainAuthError(error.message) }
      if (!data.session) {
        // Should not happen with auto-confirm on, but keep the door open.
        const retry = await supabase.auth.signInWithPassword({
          email: usernameToEmail(uname),
          password,
        })
        if (retry.error) return { error: 'Account created — try signing in.' }
      }
      return { error: null }
    },
    [],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user) await loadProfile(session.user.id)
  }, [session, loadProfile])

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!session?.user) return { error: 'Not signed in' }
      const clean = { ...patch, updated_at: new Date().toISOString() }
      delete (clean as Record<string, unknown>).id
      const { data, error } = await supabase
        .from('profiles')
        .update(clean)
        .eq('id', session.user.id)
        .select('*')
        .single()
      if (error) return { error: error.message }
      setProfile(data as Profile)
      return { error: null }
    },
    [session],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateProfile,
    }),
    [session, profile, loading, signIn, signUp, signOut, refreshProfile, updateProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
