import { ArrowLeft, MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Button, Field, Input } from '../components/ui/primitives'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)
    if (resetError) {
      setError(resetError.message)
      return
    }
    setSent(true)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-[380px]">
        <Link
          to="/login"
          className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>

        {sent ? (
          <div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft">
              <MailCheck className="h-6 w-6 text-accent" />
            </div>
            <h1 className="mt-5 text-2xl">Check your inbox</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              If an account exists for {email}, a password reset link is on its way. The link opens a
              page where you can choose a new password.
            </p>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h1 className="text-2xl">Reset your password</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Enter the email for your ABOVER account and we&apos;ll send a secure reset link.
            </p>
            <Field label="Email" className="mt-6">
              <Input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </Field>
            {error && (
              <p className="mt-3 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-600 dark:text-rose-300">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy} className="mt-5 w-full py-3">
              Send reset link
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
