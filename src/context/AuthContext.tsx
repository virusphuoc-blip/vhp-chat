import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { firebaseConfigured, getFirebase } from '../lib/firebase'
import { ensureProfile, listenProfile, setPresence } from '../lib/db'
import { clearCache } from '../lib/cache'
import type { UserProfile } from '../lib/types'
import { ADMIN_EMAIL } from '../version'
import { authErrorMessage } from '../lib/authErrors'

interface AuthValue {
  user: User | null
  profile: UserProfile | null
  loading: boolean
  isAdmin: boolean
  blockedMessage: string | null
  loginEmail: (email: string, password: string) => Promise<void>
  registerEmail: (name: string, email: string, password: string) => Promise<void>
  loginGoogle: () => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)
  const [isAdmin, setIsAdmin] = useState(false)
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null)
  const pendingName = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!firebaseConfigured) return
    const { auth } = getFirebase()
    let unsubProfile: (() => void) | null = null
    const unsub = onAuthStateChanged(auth, async (u) => {
      unsubProfile?.()
      unsubProfile = null
      if (!u) {
        setUser(null)
        setProfile(null)
        setIsAdmin(false)
        setLoading(false)
        return
      }
      try {
        const p = await ensureProfile(u, pendingName.current)
        pendingName.current = undefined
        if (p.locked || p.deleted) {
          setBlockedMessage(
            p.deleted ? 'Tài khoản này đã bị quản trị viên xoá.' : 'Tài khoản của bạn đã bị khoá do vi phạm. Liên hệ quản trị viên.',
          )
          await signOut(auth)
          return
        }
        const token = await u.getIdTokenResult()
        setIsAdmin(u.email?.toLowerCase() === ADMIN_EMAIL && u.emailVerified && token.signInProvider === 'google.com')
        setBlockedMessage(null)
        setUser(u)
        setProfile(p)
        unsubProfile = listenProfile(u.uid, (np) => {
          if (!np) return
          if (np.locked || np.deleted) {
            setBlockedMessage('Tài khoản của bạn đã bị khoá bởi quản trị viên.')
            void signOut(auth)
            return
          }
          setProfile(np)
        })
      } catch (e) {
        // Offline: keep the signed-in user and show cached data.
        setUser(u)
        setProfile((prev) => prev ?? { uid: u.uid, displayName: u.displayName || u.email || 'Tôi', displayNameLower: '', email: u.email || '', emailLower: '', avatar: '🙂' })
        console.warn('ensureProfile failed', e)
      } finally {
        setLoading(false)
      }
    })
    return () => {
      unsub()
      unsubProfile?.()
    }
  }, [])

  // Presence heartbeat while the app is visible.
  const uid = user?.uid
  useEffect(() => {
    if (!uid) return
    const beat = () => void setPresence(uid, document.visibilityState === 'visible').catch(() => {})
    beat()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') beat()
    }, 60_000)
    const onVis = () => beat()
    const onHide = () => void setPresence(uid, false).catch(() => {})
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onHide)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onHide)
    }
  }, [uid])

  const loginEmail = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(getFirebase().auth, email.trim(), password)
    } catch (e) {
      throw new Error(authErrorMessage(e))
    }
  }, [])

  const registerEmail = useCallback(async (name: string, email: string, password: string) => {
    const displayName = name.trim()
    if (!displayName) throw new Error('Vui lòng nhập tên hiển thị')
    pendingName.current = displayName
    try {
      const cred = await createUserWithEmailAndPassword(getFirebase().auth, email.trim(), password)
      await updateProfile(cred.user, { displayName })
    } catch (e) {
      pendingName.current = undefined
      throw new Error(authErrorMessage(e))
    }
  }, [])

  const loginGoogle = useCallback(async () => {
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(getFirebase().auth, provider)
    } catch (e) {
      throw new Error(authErrorMessage(e))
    }
  }, [])

  const logout = useCallback(async () => {
    if (uid) await setPresence(uid, false).catch(() => {})
    clearCache()
    await signOut(getFirebase().auth)
  }, [uid])

  const value = useMemo(
    () => ({ user, profile, loading, isAdmin, blockedMessage, loginEmail, registerEmail, loginGoogle, logout }),
    [user, profile, loading, isAdmin, blockedMessage, loginEmail, registerEmail, loginGoogle, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
