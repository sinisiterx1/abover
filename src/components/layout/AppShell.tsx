import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  Bell,
  CalendarDays,
  CheckSquare,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  StickyNote,
  Table2,
  UserRound,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useSettings } from '../../context/SettingsContext'
import { cn, initials, todayISO } from '../../lib/utils'
import { IconButton } from '../ui/primitives'
import { GlobalSearch } from './GlobalSearch'
import { QuickAdd } from './QuickAdd'
import { NotificationsPopover } from './NotificationsPopover'
import { format } from 'date-fns'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/lists', label: 'Lists & tables', icon: Table2 },
  { to: '/examinations', label: 'Examinations', icon: GraduationCap },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/checklists', label: 'Checklists', icon: ListChecks },
  { to: '/notes', label: 'Notes', icon: StickyNote },
]

const MOBILE_NAV = NAV.slice(0, 5)

export function AppShell() {
  const { profile, user, signOut } = useAuth()
  const { prefs } = useSettings()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    setDrawerOpen(false)
    setNotificationsOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey
      if (meta && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((open) => !open)
      }
      if (!meta && event.key.toLowerCase() === 'n' && !isTyping()) {
        event.preventDefault()
        setQuickOpen(true)
      }
      if (event.key === 'Escape') {
        setDrawerOpen(false)
        setNotificationsOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'You'

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
        >
          <item.icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  )

  const brand = (
    <div className="flex items-center gap-2.5">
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
      <div>
        <p className="font-display text-[13px] tracking-[0.3em] text-ink">ABOVER</p>
        <p className="text-[10px] tracking-[0.08em] text-muted">your quiet space</p>
      </div>
    </div>
  )

  return (
    <MotionConfig reducedMotion={prefs.animations ? 'never' : 'always'}>
    <div className="min-h-dvh bg-bg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-line/80 bg-bg/80 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="px-2">{brand}</div>

        <button
          onClick={() => setQuickOpen(true)}
          className="group mt-7 flex items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-muted shadow-soft transition-all hover:border-accent/40 hover:text-ink"
        >
          <span className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            Quick add
          </span>
          <kbd className="rounded-md border border-line bg-raised px-1.5 py-0.5 text-[10px] text-muted">
            N
          </kbd>
        </button>

        <div className="mt-6 flex-1 overflow-y-auto">{nav}</div>

        <div className="mt-4 space-y-1 border-t border-line/70 pt-4">
          <NavLink
            to="/profile"
            className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
          >
            <UserRound className="h-[17px] w-[17px]" strokeWidth={1.8} />
            Profile
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
          >
            <Settings className="h-[17px] w-[17px]" strokeWidth={1.8} />
            Settings
          </NavLink>
          <button
            onClick={() => void signOut()}
            className="nav-link w-full text-left hover:text-rose-600 dark:hover:text-rose-400"
          >
            <LogOut className="h-[17px] w-[17px]" strokeWidth={1.8} />
            Sign out
          </button>
        </div>

        <NavLink
          to="/profile"
          className="mt-4 flex items-center gap-3 rounded-2xl border border-line/70 bg-surface/70 p-2.5 transition-colors hover:bg-surface"
        >
          <Avatar name={displayName} url={profile?.avatar_url} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-ink">{displayName}</p>
            <p className="truncate text-[11px] text-muted">
              {profile?.username ? `@${profile.username}` : user?.email}
            </p>
          </div>
        </NavLink>
      </aside>

      <div className="lg:pl-[252px]">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-line/60 bg-bg/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1360px] items-center gap-2 px-4 sm:px-6 lg:px-10">
            <button className="lg:hidden" onClick={() => setDrawerOpen(true)} aria-label="Open menu">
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
            </button>

            <div className="hidden sm:block">
              <p className="text-[11px] uppercase tracking-[0.16em] text-muted">
                {format(new Date(), 'EEEE')}
              </p>
              <p className="font-display text-[15px] text-ink">
                {format(new Date(), 'd MMMM yyyy')}
              </p>
            </div>

            <div className="ml-auto flex items-center gap-1">
              <button
                onClick={() => setSearchOpen(true)}
                className="flex h-9 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-[13px] text-muted transition-colors hover:border-accent/40 hover:text-ink"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Search anything</span>
                <kbd className="hidden rounded border border-line bg-raised px-1 text-[10px] sm:inline">
                  ⌘K
                </kbd>
              </button>

              <div className="relative">
                <IconButton
                  label="Notifications"
                  onClick={() => setNotificationsOpen((open) => !open)}
                  className="relative"
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                      <span className="relative h-2 w-2 rounded-full bg-accent" />
                    </span>
                  )}
                </IconButton>
                <AnimatePresence>
                  {notificationsOpen && (
                    <NotificationsPopover
                      onClose={() => setNotificationsOpen(false)}
                      onUnreadChange={setUnread}
                    />
                  )}
                </AnimatePresence>
              </div>

              <button
                onClick={() => setQuickOpen(true)}
                className="btn btn-primary ml-1 h-9 px-3 sm:px-3.5"
                aria-label="Quick add"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add</span>
              </button>

              <button
                onClick={() => navigate('/profile')}
                className="ml-1 hidden rounded-full ring-offset-2 ring-offset-bg transition hover:opacity-90 sm:block"
                aria-label="Profile"
              >
                <Avatar name={displayName} url={profile?.avatar_url} size={34} />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1360px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-14 lg:pt-9">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-surface/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="flex items-stretch justify-between px-2">
          {MOBILE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors',
                  isActive ? 'text-accent' : 'text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-8 w-12 items-center justify-center rounded-xl transition-all duration-200',
                      isActive && 'bg-accent-soft',
                    )}
                  >
                    <item.icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.1 : 1.8} />
                  </span>
                  {item.label.split(' ')[0]}
                </>
              )}
            </NavLink>
          ))}
          <button
            onClick={() => setDrawerOpen(true)}
            className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium text-muted"
          >
            <span className="flex h-8 w-12 items-center justify-center rounded-xl">
              <Menu className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </span>
            More
          </button>
        </div>
      </nav>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative flex h-full w-[280px] flex-col border-r border-line bg-bg px-4 py-5"
            >
              <div className="flex items-center justify-between px-1">
                {brand}
                <IconButton label="Close menu" onClick={() => setDrawerOpen(false)}>
                  <X className="h-4 w-4" />
                </IconButton>
              </div>
              <div className="mt-6 flex-1 overflow-y-auto">{nav}</div>
              <div className="space-y-1 border-t border-line/70 pt-3">
                <NavLink to="/profile" className="nav-link">
                  <UserRound className="h-4 w-4" /> Profile
                </NavLink>
                <NavLink to="/settings" className="nav-link">
                  <Settings className="h-4 w-4" /> Settings
                </NavLink>
                <button
                  onClick={() => void signOut()}
                  className="nav-link w-full text-left text-rose-600 dark:text-rose-400"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
              <p className="mt-4 px-2 text-[10px] text-muted/60">Today · {todayISO()}</p>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      <QuickAdd open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
    </MotionConfig>
  )
}

function Avatar({
  name,
  url,
  size = 36,
}: {
  name: string
  url?: string | null
  size?: number
}) {
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full object-cover"
      />
    )
  }
  return (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent"
    >
      {initials(name)}
    </span>
  )
}

function isTyping() {
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || (el as HTMLElement).isContentEditable
}

export { Avatar }
