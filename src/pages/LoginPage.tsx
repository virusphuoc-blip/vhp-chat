import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Footer from '../components/Footer'
import Splash from '../components/Splash'

export default function LoginPage() {
  const { user, loading, loginEmail, registerEmail, loginGoogle, blockedMessage } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (loading) return <Splash />
  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(() => (mode === 'login' ? loginEmail(email, password) : registerEmail(name, email, password)))
  }

  return (
    <div className="flex min-h-full flex-col bg-side">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-8">
        <div className="mb-6 flex flex-col items-center text-center text-white">
          <img src="/favicon.svg" alt="" className="mb-3 h-16 w-16" />
          <h1 className="text-2xl font-bold">VHP Chat</h1>
          <p className="text-sm text-white/70">Nhắn tin, gọi điện &amp; họp nhóm miễn phí</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-xl">
          <div className="mb-4 grid grid-cols-2 rounded-xl bg-gray-100 p-1 text-sm font-semibold">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m)
                  setError(null)
                }}
                className={`rounded-lg py-2 ${mode === m ? 'bg-white text-brand-700 shadow' : 'text-gray-500'}`}
              >
                {m === 'login' ? 'Đăng nhập' : 'Đăng ký'}
              </button>
            ))}
          </div>
          {(blockedMessage || error) && (
            <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error || blockedMessage}
            </p>
          )}
          <form onSubmit={submit} className="space-y-3">
            {mode === 'register' && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-600">Tên hiển thị</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoComplete="nickname" />
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">Email</span>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">Mật khẩu</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
            <button className="btn-primary w-full" disabled={busy} type="submit">
              {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-gray-400">
            <span className="h-px flex-1 bg-gray-200" /> hoặc <span className="h-px flex-1 bg-gray-200" />
          </div>
          <button className="btn-ghost w-full border border-gray-200 bg-white" disabled={busy} onClick={() => void run(loginGoogle)}>
            <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z" />
            </svg>
            Tiếp tục với Google
          </button>
          <p className="mt-4 text-center text-[11px] text-gray-500">
            Cần đăng nhập để nhắn tin và gọi. Khách chỉ có thể tham gia cuộc họp nhóm qua đường link.
          </p>
        </div>
      </div>
      <Footer dark />
    </div>
  )
}
