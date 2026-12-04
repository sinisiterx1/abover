import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  CalendarDays,
  CheckCircle2,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  Search,
  Settings,
  StickyNote,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useSettings } from '../../context/SettingsContext'
import { supabase } from '../../lib/supabase'
import { playSound } from '../../lib/sound'
import { cn } from '../../lib/utils'
import { Avatar } from '../ui/Avatar'
import { IconButton } from '../ui/primitives'
import { GlobalSearch } from './GlobalSearch'
import { QuickAdd } from './QuickAdd'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/tasks', label: 'Tasks', icon: CheckCircle2 },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/notes', label: 'Notes', icon: StickyNote },
  { to: '/spaces', label: 'Spaces', icon: Users },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/friends', label: 'Friends', icon: UserPlus },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
]

const MOBILE_NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/tasks', label: 'Tasks', icon: CheckCircle2 },
  { to: '/spaces', label: 'Spaces', icon: Users },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/profile', label: 'You', icon: UserPlus },
]

export function AppShell() {
  const { profile, user, signOut, refreshProfile } = useAuth()
  const { prefs } = useSettings()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [pendingFriends, setPendingFriends] = useState(0)

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if (meta && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        playSound('open')
        setSearchOpen((open) => !open)
      }
      if (!meta && event.key.toLowerCase() === 'n' && !typing) {
        event.preventDefault()
        playSound('open')
        setQuickOpen(true)
      }
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!user) return
    const touch = () => {
      void supabase
        .from('profiles')
        .update({ last_seen: new Date().toISOString() })
        .eq('id', user.id)
        .then(() => undefined)
    }
    touch()
    const timer = window.setInterval(touch, 120_000)
    return () => window.clearInterval(timer)
  }, [user])

  useEffect(() => {
    if (!user) return
    let active = true
    const load = async () => {
      const { count } = await supabase
        .from('friendships')
        .select('id', { count: 'exact', head: true })
        .eq('addressee', user.id)
        .eq('status', 'pending')
      if (active) setPendingFriends(count ?? 0)
    }
    void load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    if (profile?.last_seen) return
    void refreshProfile()
  }, [profile?.last_seen, refreshProfile, user])

  const displayName = profile?.display_name || profile?.username || 'You'

  const navigateSound = () => playSound('tap')

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={navigateSound}
          className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
        >
          <item.icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
          <span className="flex-1">{item.label}</span>
          {item.to === '/friends' && pendingFriends > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-semibold text-accent-ink">
              {pendingFriends}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  )

  const brand = (
    <NavLink to="/" onClick={navigateSound} className="flex items-center gap-2.5">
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
      <span className="leading-none">
        <span className="block text-[13px] font-semibold tracking-[0.28em] text-ink">ABOVER</span>
        <span className="mt-1 block text-[10px] text-muted">plans, people, progress</span>
      </span>
    </NavLink>
  )

  return (
    <MotionConfig reducedMotion={prefs.animations ? 'never' : 'always'}>
      <div className="min-h-dvh bg-bg">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line/70 bg-surface/60 px-4 py-6 backdrop-blur-xl lg:flex">
          <div className="px-2">{brand}</div>

          <button
            onClick={() => {
              playSound('open')
              setSearchOpen(true)
            }}
            className="mt-7 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-[13px] text-muted transition-colors hover:text-ink"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">Search anything</span>
            <kbd className="rounded-md border border-line bg-raised px-1.5 py-0.5 text-[10px]">⌘K</kbd>
          </button>

          <button
            onClick={() => {
              playSound('open')
              setQuickOpen(true)
            }}
            className="mt-2 flex items-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-[13px] font-medium text-accent-ink transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            <span className="flex-1 text-left">Quick add</span>
            <kbd className="rounded-md bg-black/10 px-1.5 py-0.5 text-[10px]">N</kbd>
          </button>

          <div className="mt-6 flex-1 overflow-y-auto">{nav}</div>

          <div className="mt-3 border-t border-line/70 pt-3">
            <NavLink
              to="/profile"
              onClick={navigateSound}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-xl p-2 transition-colors hover:bg-raised',
                  isActive && 'bg-raised',
                )
              }
            >
              <Avatar name={displayName} url={profile?.avatar_url} size={34} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-medium text-ink">{displayName}</span>
                <span className="block truncate text-[11px] text-muted">@{profile?.username}</span>
              </span>
              <Settings className="h-4 w-4 text-muted" />
            </NavLink>
          </div>
        </aside>

        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line/70 bg-bg/90 px-4 py-3 backdrop-blur-xl lg:hidden">
          <IconButton label="Menu" onClick={() => setDrawerOpen(true)}>
            <Menu className="h-5 w-5" />
          </IconButton>
          <div className="flex-1">{brand}</div>
          <IconButton
            label="Search"
            onClick={() => {
              playSound('open')
              setSearchOpen(true)
            }}
          >
            <Search className="h-[18px] w-[18px]" />
          </IconButton>
          <IconButton
            label="Quick add"
            onClick={() => {
              playSound('open')
              setQuickOpen(true)
            }}
          >
            <Plus className="h-[19px] w-[19px]" />
          </IconButton>
        </header>

        <div className="lg:pl-[248px]">
          <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:pb-12 lg:pt-9">
            <Outlet />
          </main>
        </div>

        {/* Mobile bottom bar */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-surface/95 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-xl lg:hidden">
          <div className="grid grid-cols-5">
            {MOBILE_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={navigateSound}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors',
                    isActive ? 'text-accent' : 'text-muted',
                  )
                }
              >
                <item.icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                {item.label}
              </NavLink>
            ))}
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
                className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
                onClick={() => setDrawerOpen(false)}
              />
              <motion.div
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                className="relative flex h-full w-[272px] flex-col bg-surface px-4 py-5"
              >
                <div className="flex items-center justify-between px-2">
                  {brand}
                  <IconButton label="Close menu" onClick={() => setDrawerOpen(false)}>
                    <X className="h-4 w-4" />
                  </IconButton>
                </div>
                <div className="mt-6 flex-1 overflow-y-auto">{nav}</div>
                <div className="border-t border-line/70 pt-3">
                  <NavLink
                    to="/profile"
                    onClick={navigateSound}
                    className="flex items-center gap-2.5 rounded-xl p-2 hover:bg-raised"
                  >
                    <Avatar name={displayName} url={profile?.avatar_url} size={34} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[13px] font-medium text-ink">{displayName}</span>
                      <span className="block truncate text-[11px] text-muted">@{profile?.username}</span>
                    </span>
                  </NavLink>
                  <NavLink
                    to="/settings"
                    onClick={navigateSound}
                    className="nav-link mt-1"
                  >
                    <Settings className="h-[17px] w-[17px]" /> Settings
                  </NavLink>
                  <button
                    onClick={() => {
                      playSound('tap')
                      void signOut().then(() => navigate('/login', { replace: true }))
                    }}
                    className="nav-link w-full"
                  >
                    <LogOut className="h-[17px] w-[17px]" /> Sign out
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
        <QuickAdd open={quickOpen} onClose={() => setQuickOpen(false)} />
      </div>
    </MotionConfig>
  )
}
