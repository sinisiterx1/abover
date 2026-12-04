import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AuthProvider, useAuth } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { ToastProvider } from './context/ToastContext'
import { AppShell } from './components/layout/AppShell'
import { AppBootScreen, PageSkeleton } from './components/ui/PageSkeleton'
import Login from './pages/Login'

const Home = lazy(() => import('./pages/Home'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const TasksPage = lazy(() => import('./pages/TasksPage'))
const NotesPage = lazy(() => import('./pages/NotesPage'))
const SpacesPage = lazy(() => import('./pages/SpacesPage'))
const SpaceDetail = lazy(() => import('./pages/SpaceDetail'))
const ChatPage = lazy(() => import('./pages/ChatPage'))
const FriendsPage = lazy(() => import('./pages/FriendsPage'))
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'))
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const JoinSpacePage = lazy(() => import('./pages/JoinSpacePage'))

function Protected({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <AppBootScreen />
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <>{children}</>
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  if (loading) return <AppBootScreen />
  if (session) return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  return <>{children}</>
}

function PageFade({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

function Lazy({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="pt-2">
          <PageSkeleton />
        </div>
      }
    >
      {children}
    </Suspense>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <PageFade>
      <Lazy>{children}</Lazy>
    </PageFade>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />
      <Route
        path="/join/:code"
        element={
          <Protected>
            <Lazy>
              <JoinSpacePage />
            </Lazy>
          </Protected>
        }
      />
      <Route
        element={
          <Protected>
            <SettingsProvider>
              <AppShell />
            </SettingsProvider>
          </Protected>
        }
      >
        <Route index element={<Page><Home /></Page>} />
        <Route path="tasks" element={<Page><TasksPage /></Page>} />
        <Route path="calendar" element={<Page><CalendarPage /></Page>} />
        <Route path="notes" element={<Page><NotesPage /></Page>} />
        <Route path="spaces" element={<Page><SpacesPage /></Page>} />
        <Route path="spaces/:spaceId" element={<Page><SpaceDetail /></Page>} />
        <Route path="chat" element={<Page><ChatPage /></Page>} />
        <Route path="chat/:thread" element={<Page><ChatPage /></Page>} />
        <Route path="friends" element={<Page><FriendsPage /></Page>} />
        <Route path="u/:username" element={<Page><UserProfilePage /></Page>} />
        <Route path="leaderboard" element={<Page><LeaderboardPage /></Page>} />
        <Route path="profile" element={<Page><ProfilePage /></Page>} />
        <Route path="settings" element={<Page><SettingsPage /></Page>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  )
}
