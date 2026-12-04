import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Button, Field, Input } from '../components/ui/primitives'

export default function ResetPassword() {
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    // Supabase places the recovery token in the URL hash and exchanges it for a session.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady(true)
    })
    supabase.auth.getSession().then(({ data: current }) => {
      if (current.session) setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    setDone(true)
    window.setTimeout(() => navigate('/', { replace: true }), 1400)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-[380px]">
        <AnimatePresence mode="wait">
          {done ? (
            <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              <h1 className="mt-4 text-2xl">Password updated</h1>
              <p className="mt-2 text-sm text-muted">Taking you to your space…</p>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={submit} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <h1 className="text-2xl">Choose a new password</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {ready
                  ? 'Make it memorable and at least 8 characters long.'
                  : 'Open this page from the reset link in your email to continue.'}
              </p>
              <div className="mt-6 space-y-4">
                <Field label="New password">
                  <Input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="New password"
                    autoComplete="new-password"
                    disabled={!ready}
                  />
                </Field>
                <Field label="Confirm password">
                  <Input
                    type="password"
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="Repeat password"
                    autoComplete="new-password"
                    disabled={!ready}
                  />
                </Field>
              </div>
              {error && (
                <p className="mt-3 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-600 dark:text-rose-300">
                  {error}
                </p>
              )}
              <Button type="submit" loading={busy} disabled={!ready} className="mt-5 w-full py-3">
                Update password
              </Button>
              <Link
                to="/login"
                className="mt-6 block text-center text-xs font-medium text-muted hover:text-ink"
              >
                Return to sign in
              </Link>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
