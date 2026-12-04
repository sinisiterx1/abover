import { Loader2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { playSound } from '../lib/sound'
import { Button } from '../components/ui/primitives'

export default function JoinSpacePage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const [status, setStatus] = useState<'joining' | 'not_found' | 'error'>('joining')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    if (!code) {
      setStatus('not_found')
      return
    }
    void supabase.rpc('abover_join_space', { p_code: code }).then(({ data, error }) => {
      if (!active) return
      if (error) {
        setStatus('error')
        setMessage(error.message)
        return
      }
      const result = data as { status: string; space_id?: string } | null
      if (result?.status === 'joined' && result.space_id) {
        playSound('join')
        navigate(`/spaces/${result.space_id}`, { replace: true })
        return
      }
      setStatus('not_found')
    })
    return () => {
      active = false
    }
  }, [code, navigate])

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-5">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft">
          {status === 'joining' ? (
            <Loader2 className="h-5 w-5 animate-spin text-accent" />
          ) : (
            <Users className="h-5 w-5 text-accent" />
          )}
        </div>
        {status === 'joining' && (
          <>
            <h1 className="mt-4 text-xl">Joining the space…</h1>
            <p className="mt-1.5 text-sm text-muted">One moment.</p>
          </>
        )}
        {status !== 'joining' && (
          <>
            <h1 className="mt-4 text-xl">
              {status === 'not_found' ? 'That invite is not valid' : 'Could not join'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {status === 'not_found'
                ? 'The link may have been reset. Ask the owner for a fresh invite.'
                : message}
            </p>
            <Link to="/spaces">
              <Button className="mt-5 w-full">Back to spaces</Button>
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
