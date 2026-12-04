export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="space-y-3">
        <div className="skeleton h-3 w-20" />
        <div className="skeleton h-8 w-56" />
        <div className="skeleton h-3.5 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="skeleton h-72 rounded-2xl lg:col-span-2" />
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    </div>
  )
}

export function AppBootScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg">
      <div className="relative">
        <div className="absolute inset-0 -z-10 animate-pulse rounded-full bg-accent-soft blur-2xl" />
        <div className="font-display text-3xl tracking-[0.28em] text-ink">ABOVER</div>
      </div>
      <div className="mt-6 h-[2px] w-28 overflow-hidden rounded-full bg-line">
        <div className="h-full w-1/3 animate-[shimmer_1.4s_linear_infinite] rounded-full bg-accent" />
      </div>
    </div>
  )
}
