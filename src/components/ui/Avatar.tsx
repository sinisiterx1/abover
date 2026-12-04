import type { ReactNode } from 'react'
import { cn, initials } from '../../lib/utils'

export function Avatar({
  name,
  url,
  size = 36,
  className,
  dot,
}: {
  name?: string | null
  url?: string | null
  size?: number
  className?: string
  dot?: 'online' | 'offline' | null
}) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: size, height: size }}>
      {url ? (
        <img
          src={url}
          alt={name ?? 'Profile picture'}
          width={size}
          height={size}
          loading="lazy"
          className="h-full w-full rounded-full border border-line/70 bg-raised object-cover"
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center rounded-full bg-accent-soft font-semibold text-accent"
          style={{ fontSize: Math.max(11, size * 0.36) }}
        >
          {initials(name)}
        </span>
      )}
      {dot && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface',
            dot === 'online' ? 'bg-emerald-500' : 'bg-muted/50',
          )}
        />
      )}
    </span>
  )
}

export function AvatarStack({
  people,
  size = 26,
  max = 4,
}: {
  people: { id: string; display_name: string | null; avatar_url: string | null }[]
  size?: number
  max?: number
}) {
  return (
    <div className="flex items-center">
      {people.slice(0, max).map((person, index) => (
        <span
          key={person.id}
          className="rounded-full border-2 border-surface"
          style={{ marginLeft: index === 0 ? 0 : -8, zIndex: max - index }}
        >
          <Avatar name={person.display_name} url={person.avatar_url} size={size} />
        </span>
      ))}
      {people.length > max && (
        <span
          className="flex items-center justify-center rounded-full border-2 border-surface bg-raised text-[10px] font-medium text-muted"
          style={{ width: size, height: size, marginLeft: -8 }}
        >
          +{people.length - max}
        </span>
      )}
    </div>
  )
}

export function PresenceDot({ online }: { online: boolean }) {
  return (
    <span
      className={cn(
        'inline-block h-2 w-2 rounded-full',
        online ? 'bg-emerald-500' : 'bg-muted/40',
      )}
    />
  )
}

export function Surface({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card', className)}>{children}</div>
}
