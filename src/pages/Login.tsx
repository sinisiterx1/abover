import { motion } from 'framer-motion'
import { ArrowRight, Eye, EyeOff, Sparkles, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { playSound } from '../lib/sound'
import { cn } from '../lib/utils'
import { Button, Field, Input } from '../components/ui/primitives'

type Mode = 'signin' | 'signup'

export default function Login() {
  const { signIn, signUp } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [mode, setMode] = useState<Mode>('signin')
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isSignup = mode === 'signup'

  function switchMode(next: Mode) {
    playSound('tap')
    setMode(next)
    setError(null)
    setPassword('')
    setConfirm('')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    if (isSignup) {
      if (password !== confirm) {
        setError('Those passwords do not match.')
        return
      }
      setBusy(true)
      const result = await signUp(username, password, displayName)
      setBusy(false)
      if (result.error) {
        playSound('error')
        setError(result.error)
        return
      }
      playSound('join')
      navigate(from && from !== '/login' ? from : '/', { replace: true })
      return
    }

    setBusy(true)
    const result = await signIn(username, password)
    setBusy(false)
    if (result.error) {
      playSound('error')
      setError(result.error)
      return
    }
    playSound('success')
    navigate(from && from !== '/login' ? from : '/', { replace: true })
  }

  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[1.02fr_1fr]">
      {/* Story panel */}
      <div className="relative hidden overflow-hidden bg-ink p-12 text-[#F6F3EC] lg:flex lg:flex-col lg:justify-between">
        <div
          className="absolute -right-24 -top-24 h-[30rem] w-[30rem] rounded-full opacity-70 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(122,90,248,0.55) 0%, transparent 65%)' }}
        />
        <div
          className="absolute -bottom-32 -left-20 h-[26rem] w-[26rem] rounded-full opacity-50 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(242,193,120,0.35) 0%, transparent 65%)' }}
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
              <path
                d="M5 18 12 5l7 13M8.6 14.4h6.8"
                stroke="#F4EADB"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="text-sm font-semibold tracking-[0.32em]">ABOVER</span>
        </div>

        <div className="relative max-w-md">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-[11px] uppercase tracking-[0.28em] text-[#C9BFB0]"
          >
            Plans, people, progress
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.6 }}
            className="mt-5 text-[44px] font-semibold leading-[1.06] tracking-[-0.03em]"
          >
            Get things done,
            <br />
            <span className="text-[#CDBDF5]">together.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16, duration: 0.6 }}
            className="mt-5 text-sm leading-relaxed text-[#BFB7AE]"
          >
            One calm place for your tasks, calendar and notes — with spaces where friends
            chase the same goals, talk it out and keep each other going.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.26, duration: 0.6 }}
            className="mt-9 space-y-2.5"
          >
            {[
              { icon: Sparkles, text: 'Daily streaks, XP and a friendly leaderboard' },
              { icon: Users, text: 'Invite-only spaces with group chat and shared goals' },
            ].map((item) => (
              <div
                key={item.text}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-[12.5px] text-[#D9D2C8]"
              >
                <item.icon className="h-4 w-4 text-[#CDBDF5]" />
                {item.text}
              </div>
            ))}
          </motion.div>
        </div>

        <p className="relative text-[11px] text-[#8F8579]">
          No email, no noise. Just a username and a password.
        </p>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[380px]">
          <div className="mb-9 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
                <path
                  d="M5 18 12 5l7 13M8.6 14.4h6.8"
                  stroke="#F4F1EA"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-sm font-semibold tracking-[0.3em] text-ink">ABOVER</span>
          </div>

          <div className="mb-7">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
              <Sparkles className="h-3 w-3" />
              {isSignup ? 'New here' : 'Welcome back'}
            </p>
            <h1 className="mt-3 text-[30px] leading-tight">
              {isSignup ? 'Make your account' : 'Sign in'}
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              {isSignup
                ? 'Pick a username — it is how friends find you.'
                : 'Your tasks, spaces and people are waiting.'}
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 rounded-xl bg-raised p-1">
            {(['signin', 'signup'] as Mode[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => switchMode(option)}
                className={cn(
                  'rounded-lg py-2 text-[13px] font-medium transition-all',
                  mode === option ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink',
                )}
              >
                {option === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignup && (
              <Field label="Display name">
                <Input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="What should friends call you?"
                  autoComplete="name"
                  maxLength={40}
                />
              </Field>
            )}

            <Field label="Username">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">
                  @
                </span>
                <Input
                  required
                  value={username}
                  onChange={(event) =>
                    setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                  }
                  placeholder="yourname"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={20}
                  className="pl-8"
                />
              </div>
            </Field>

            <Field label="Password">
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  className="pr-11"
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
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
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="One more time"
                  autoComplete="new-password"
                  minLength={8}
                />
              </Field>
            )}

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] leading-snug text-rose-600 dark:text-rose-300"
              >
                {error}
              </motion.p>
            )}

            <Button type="submit" loading={busy} className="group w-full py-3">
              {isSignup ? 'Create account' : 'Sign in'}
              {!busy && (
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-[11px] leading-relaxed text-muted">
            Usernames are public. Passwords are never shown to anyone, including us.
          </p>
        </div>
      </div>
    </div>
  )
}
