import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getMeeting } from '../lib/db'
import { JITSI_DOMAIN, jitsiRoomName, meetingLink, sanitizeGuestName } from '../lib/meeting'
import Footer from '../components/Footer'
import Icon from '../components/Icon'

interface JitsiApi {
  addListener: (event: string, fn: () => void) => void
  dispose: () => void
}
declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiApi
  }
}

let scriptPromise: Promise<void> | null = null
function loadJitsi(): Promise<void> {
  if (window.JitsiMeetExternalAPI) return Promise.resolve()
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = `https://${JITSI_DOMAIN}/external_api.js`
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      scriptPromise = null
      reject(new Error('Không tải được Jitsi Meet'))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}

export default function MeetingRoom() {
  const { roomId = '' } = useParams()
  const { user, profile, loading } = useAuth()
  const navigate = useNavigate()
  const [title, setTitle] = useState('Cuộc họp')
  const [guestName, setGuestName] = useState(() => localStorage.getItem('vhp-guest-name') ?? '')
  const [joinedAs, setJoinedAs] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void getMeeting(roomId).then((m) => m && setTitle(m.name))
  }, [roomId])

  const displayName = joinedAs ?? (!loading && user && profile ? profile.displayName : null)
  const titleRef = useRef(title)
  useEffect(() => {
    titleRef.current = title
  }, [title])

  useEffect(() => {
    if (!displayName || !containerRef.current) return
    let api: JitsiApi | null = null
    let cancelled = false
    loadJitsi()
      .then(() => {
        if (cancelled || !containerRef.current || !window.JitsiMeetExternalAPI) return
        api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, {
          roomName: jitsiRoomName(roomId),
          parentNode: containerRef.current,
          width: '100%',
          height: '100%',
          lang: 'vi',
          userInfo: { displayName, email: user?.email ?? undefined },
          configOverwrite: {
            prejoinPageEnabled: false,
            prejoinConfig: { enabled: false },
            disableDeepLinking: true,
            startWithAudioMuted: false,
            startWithVideoMuted: false,
            subject: titleRef.current,
            toolbarButtons: ['microphone', 'camera', 'desktop', 'chat', 'raisehand', 'tileview', 'participants-pane', 'settings', 'hangup'],
          },
          interfaceConfigOverwrite: { MOBILE_APP_PROMO: false, SHOW_JITSI_WATERMARK: false },
        })
        setLoaded(true)
        const leave = () => navigate(user ? '/meetings' : '/login')
        api.addListener('readyToClose', leave)
        api.addListener('videoConferenceLeft', leave)
      })
      .catch((e: Error) => setError(e.message))
    return () => {
      cancelled = true
      api?.dispose()
    }
  }, [displayName, roomId, navigate, user])

  const copy = async () => {
    await navigator.clipboard?.writeText(meetingLink(roomId)).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const joinGuest = (e: FormEvent) => {
    e.preventDefault()
    const n = sanitizeGuestName(guestName)
    if (!n) return setError('Vui lòng nhập tên của bạn')
    localStorage.setItem('vhp-guest-name', n)
    setError(null)
    setJoinedAs(`${n} (khách)`)
  }

  return (
    <div className="flex h-full flex-col bg-side text-white">
      <header className="flex items-center gap-2 px-2 py-2">
        <Link to={user ? '/meetings' : '/login'} className="rounded-full p-2 hover:bg-white/10" aria-label="Rời cuộc họp">
          <Icon name="back" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{title}</h1>
          <p className="truncate text-[11px] text-white/60">Mã: {roomId}</p>
        </div>
        <button className="btn bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20" onClick={() => void copy()}>
          <Icon name={copied ? 'check' : 'link'} className="h-4 w-4" /> {copied ? 'Đã chép' : 'Chép link'}
        </button>
      </header>
      {!displayName ? (
        loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-white/70">Đang tải…</div>
        ) : (
          <form onSubmit={joinGuest} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-3 px-5">
            <img src="/favicon.svg" alt="" className="mx-auto h-14 w-14" />
            <h2 className="text-center text-lg font-semibold">Tham gia “{title}”</h2>
            <label className="block">
              <span className="mb-1 block text-xs text-white/70">Tên của bạn</span>
              <input className="input text-gray-900" value={guestName} onChange={(e) => setGuestName(e.target.value)} maxLength={40} autoFocus aria-label="Tên của bạn" />
            </label>
            {error && <p className="text-sm text-red-300">{error}</p>}
            <button className="btn-primary">Tham gia với tư cách khách</button>
            <p className="text-center text-xs text-white/60">
              Đã có tài khoản?{' '}
              <Link to="/login" state={{ from: `/m/${roomId}` }} className="font-semibold text-brand-400">
                Đăng nhập
              </Link>
            </p>
          </form>
        )
      ) : (
        <div className="relative flex-1 bg-black">
          {!loaded && !error && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/70">Đang kết nối Jitsi Meet…</p>}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm">
              <p className="text-red-300">{error}</p>
              <a className="btn-primary" href={`https://${JITSI_DOMAIN}/${jitsiRoomName(roomId)}`} target="_blank" rel="noreferrer">
                Mở trong tab mới
              </a>
            </div>
          )}
          <div ref={containerRef} className="absolute inset-0" data-testid="jitsi-container" />
        </div>
      )}
      <Footer dark />
    </div>
  )
}
