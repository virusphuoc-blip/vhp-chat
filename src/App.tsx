import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { firebaseConfigured } from './lib/firebase'
import { useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { CallProvider } from './context/CallContext'
import AppShell from './components/AppShell'
import SetupNeeded from './pages/SetupNeeded'
import LoginPage from './pages/LoginPage'
import ChatsPage from './pages/ChatsPage'
import ContactsPage from './pages/ContactsPage'
import CallsPage from './pages/CallsPage'
import MeetingsPage from './pages/MeetingsPage'
import ProfilePage from './pages/ProfilePage'
import Splash from './components/Splash'

const MeetingRoom = lazy(() => import('./pages/MeetingRoom'))
const AdminPage = lazy(() => import('./pages/AdminPage'))

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />
}

export default function App() {
  if (!firebaseConfigured) return <SetupNeeded />
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/m/:roomId" element={<MeetingRoom />} />
        <Route
          element={
            <RequireAuth>
              <DataProvider>
                <CallProvider>
                  <AppShell />
                </CallProvider>
              </DataProvider>
            </RequireAuth>
          }
        >
          <Route index element={<ChatsPage />} />
          <Route path="chat/:chatId" element={<ChatsPage />} />
          <Route path="contacts" element={<ContactsPage />} />
          <Route path="calls" element={<CallsPage />} />
          <Route path="meetings" element={<MeetingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route
            path="admin"
            element={
              <AdminOnly>
                <AdminPage />
              </AdminOnly>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
