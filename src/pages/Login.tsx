import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Eye, EyeOff, KeyRound, Loader2, Mail, Sparkles } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { cn } from '../lib/utils'
import { Button, Field, Input } from '../components/ui/primitives'

type Mode = 'login' | 'signup' | 'check-email'

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('login')
  const [hasAccount, setHasAccount] = useState<boolean | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .rpc('abover_has_account')
      .then(({ data, error: rpcError }) => {
        if (rpcError) {
          setHasAccount(true)
          return
        }
        setHasAccount(Boolean(data))
        setMode(data ? 'login' : 'signup')
      })
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Choose a password of at least 8 characters.')
        return
      }
      if (password !== confirm) {
        setError('Passwords do not match.')
        return
      }
      setBusy(true)
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: name.trim() || email.split('@')[0] },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      })
      setBusy(false)
      if (signUpError) {
        setError(signUpError.message)
        return
      }
      if (data.session) {
        navigate('/', { replace: true })
      } else {
        setMode('check-email')
      }
      return
    }

    setBusy(true)
    const result = await signIn(email.trim(), password)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    navigate('/', { replace: true })
  }

  const isSignup = mode === 'signup'

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#211B19] p-12 text-[#F6EFE7] lg:flex lg:flex-col lg:justify-between">
        <div
          className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, #9A6B7B 0%, transparent 65%)' }}
        />
        <div
          className="absolute -bottom-40 -left-24 h-[26rem] w-[26rem] rounded-full opacity-30 blur-3xl"
          style={{ background: 'radial-gradient(circle, #C9A227 0%, transparent 65%)' }}
        />
        <div className="relative flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
              <path
                d="M5 18 12 5l7 13M8.6 14.4h6.8"
                stroke="#EFD9C4"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="font-display text-sm tracking-[0.34em]">ABOVER</span>
        </div>

        <div className="relative max-w-md">
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="text-[11px] uppercase tracking-[0.3em] text-[#C9A9A2]"
          >
            For a calmer mind
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18, duration: 0.7 }}
            className="mt-4 font-display text-[46px] leading-[1.08] tracking-[-0.02em]"
          >
            Everything you have to hold, <em className="text-[#DCC0B6]">beautifully</em> in one place.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.7 }}
            className="mt-5 text-sm leading-relaxed text-[#C7BDB6]"
          >
            A calendar, lists, examinations, tasks, checklists and notes — designed to feel quiet,
            personal and entirely yours.
          </motion.p>
        </div>

        <div className="relative flex items-center gap-6 text-[11px] uppercase tracking-[0.18em] text-[#9B9089]">
          <span>Calendar</span>
          <span className="h-1 w-1 rounded-full bg-[#6B615B]" />
          <span>Lists</span>
          <span className="h-1 w-1 rounded-full bg-[#6B615B]" />
          <span>Focus</span>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[380px]">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
                <path
                  d="M5 18 12 5l7 13M8.6 14.4h6.8"
                  stroke="#EFD9C4"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className="font-display text-sm tracking-[0.3em] text-ink">ABOVER</span>
          </div>

          <AnimatePresence mode="wait">
            {mode === 'check-email' ? (
              <motion.div
                key="check"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-center"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft">
                  <Mail className="h-6 w-6 text-accent" />
                </div>
                <h1 className="mt-5 text-2xl">Confirm your email</h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  We sent a confirmation link to <span className="text-ink">{email}</span>. Open it,
                  then return here to sign in.
                </p>
                <Button className="mt-6 w-full" onClick={() => setMode('login')}>
                  Back to sign in
                </Button>
              </motion.div>
            ) : (
              <motion.form
                key={mode}
                onSubmit={handleSubmit}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
              >
                <div className="mb-7">
                  <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
                    <Sparkles className="h-3 w-3" />
                    {isSignup ? 'First-time setup' : 'Welcome back'}
                  </p>
                  <h1 className="text-[30px] leading-tight">
                    {isSignup ? 'Create your account' : 'Sign in to ABOVER'}
                  </h1>
                  <p className="mt-2 text-sm text-muted">
                    {isSignup
                      ? 'This space is private and belongs to one person — you.'
                      : 'Your space is exactly as you left it.'}
                  </p>
                </div>

                <div className="space-y-4">
                  {isSignup && (
                    <Field label="Display name">
                      <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        autoComplete="name"
                      />
                    </Field>
                  )}

                  <Field label="Email">
                    <Input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </Field>

                  <Field label="Password">
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
                        autoComplete={isSignup ? 'new-password' : 'current-password'}
                        className="pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted hover:text-ink"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </Field>

                  {isSignup && (
                    <Field label="Confirm password">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        placeholder="Repeat your password"
                        autoComplete="new-password"
                      />
                    </Field>
                  )}
                </div>

                {!isSignup && (
                  <div className="mt-3 flex justify-end">
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                )}

                <AnimatePresence>
                  {error && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-4 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] leading-snug text-rose-600 dark:text-rose-300"
                    >
                      {error}
                    </motion.p>
                  )}
                  {notice && (
                    <motion.p className="mt-4 rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-[13px] text-emerald-700 dark:text-emerald-300">
                      {notice}
                    </motion.p>
                  )}
                </AnimatePresence>

                <Button type="submit" loading={busy} className="group mt-6 w-full py-3">
                  {isSignup ? 'Create account' : 'Sign in'}
                  {!busy && (
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  )}
                </Button>

                <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-line bg-raised/50 p-3 text-[12px] leading-relaxed text-muted">
                  <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>
                    ABOVER is a single-account space. Registration closes after the first account, and
                    you stay signed in on this device.
                  </span>
                </div>

                {hasAccount && !isSignup && (
                  <p className="mt-6 text-center text-[11px] text-muted/70">
                    {hasAccount ? 'One account · encrypted sessions' : ''}
                  </p>
                )}
              </motion.form>
            )}
          </AnimatePresence>

          <div className="mt-8 flex items-center justify-center gap-1.5 text-[11px] text-muted/70">
            <Check className="h-3 w-3" />
            Protected by Supabase Auth
          </div>
          {hasAccount === null && (
            <div className="mt-3 flex justify-center">
              <Loader2 className={cn('h-4 w-4 animate-spin text-muted')} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
