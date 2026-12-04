import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AuthProvider, useAuth } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { ToastProvider } from './context/ToastContext'
import { AppShell } from './components/layout/AppShell'
import { AppBootScreen, PageSkeleton } from './components/ui/PageSkeleton'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const ListsPage = lazy(() => import('./pages/ListsPage'))
const ListDetail = lazy(() => import('./pages/ListDetail'))
const ExaminationsPage = lazy(() => import('./pages/ExaminationsPage'))
const TasksPage = lazy(() => import('./pages/TasksPage'))
const ChecklistsPage = lazy(() => import('./pages/ChecklistsPage'))
const NotesPage = lazy(() => import('./pages/NotesPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))

function Protected({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <AppBootScreen />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <AppBootScreen />
  if (session) return <Navigate to="/" replace />
  return <>{children}</>
}

function PageFade({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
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
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        element={
          <Protected>
            <SettingsProvider>
              <AppShell />
            </SettingsProvider>
          </Protected>
        }
      >
        <Route
          index
          element={
            <PageFade>
              <Lazy>
                <Dashboard />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="calendar"
          element={
            <PageFade>
              <Lazy>
                <CalendarPage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="lists"
          element={
            <PageFade>
              <Lazy>
                <ListsPage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="lists/:listId"
          element={
            <PageFade>
              <Lazy>
                <ListDetail />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="examinations"
          element={
            <PageFade>
              <Lazy>
                <ExaminationsPage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="tasks"
          element={
            <PageFade>
              <Lazy>
                <TasksPage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="checklists"
          element={
            <PageFade>
              <Lazy>
                <ChecklistsPage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="notes"
          element={
            <PageFade>
              <Lazy>
                <NotesPage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="profile"
          element={
            <PageFade>
              <Lazy>
                <ProfilePage />
              </Lazy>
            </PageFade>
          }
        />
        <Route
          path="settings"
          element={
            <PageFade>
              <Lazy>
                <SettingsPage />
              </Lazy>
            </PageFade>
          }
        />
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
