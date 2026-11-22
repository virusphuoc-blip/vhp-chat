import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { createMeeting, deleteMeeting, listenMyMeetings } from '../lib/db'
import { formatDay, formatTime } from '../lib/chatLogic'
import { meetingIdFromInput, meetingLink } from '../lib/meeting'
import type { Meeting } from '../lib/types'
import Icon from '../components/Icon'
import Footer from '../components/Footer'

export default function MeetingsPage() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [copied, setCopied] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => listenMyMeetings(user!.uid, setMeetings), [user])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const id = await createMeeting({ uid: user!.uid, displayName: profile?.displayName ?? '' }, name || 'Cuộc họp nhanh')
      navigate(`/m/${id}`)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const join = (e: FormEvent) => {
    e.preventDefault()
    const id = meetingIdFromInput(code)
    if (!id) return setError('Mã hoặc đường link cuộc họp không hợp lệ')
    navigate(`/m/${id}`)
  }

  const copy = async (id: string) => {
    await navigator.clipboard?.writeText(meetingLink(id)).catch(() => {})
    setCopied(id)
    setTimeout(() => setCopied(null), 2000)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="px-4 pb-2 pt-4">
        <h1 className="text-xl font-bold">Cuộc họp</h1>
        <p className="text-xs text-gray-500">Họp nhóm video miễn phí qua Jitsi Meet, ngay trong ứng dụng. Khách có link vẫn tham gia được.</p>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <form onSubmit={create} className="rounded-2xl border p-3">
          <h2 className="mb-2 text-sm font-semibold">Tạo cuộc họp mới</h2>
          <div className="flex gap-2">
            <input className="input" placeholder="Tên cuộc họp" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Tên cuộc họp" />
            <button className="btn-primary shrink-0">
              <Icon name="video" className="h-4 w-4" /> Bắt đầu
            </button>
          </div>
        </form>
        <form onSubmit={join} className="rounded-2xl border p-3">
          <h2 className="mb-2 text-sm font-semibold">Tham gia bằng mã hoặc link</h2>
          <div className="flex gap-2">
            <input className="input" placeholder="Dán link hoặc mã cuộc họp" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Mã cuộc họp" />
            <button className="btn-ghost shrink-0">Tham gia</button>
          </div>
        </form>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <section>
          <h2 className="mb-1 text-xs font-semibold uppercase text-gray-500">Cuộc họp bạn đã tạo</h2>
          {meetings.length === 0 && <p className="py-4 text-sm text-gray-500">Chưa có cuộc họp nào.</p>}
          <ul className="divide-y">
            {meetings.map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{m.name}</p>
                  <p className="text-xs text-gray-500">
                    {formatDay(m.createdAt)} {formatTime(m.createdAt)} · mã {m.id}
                  </p>
                </div>
                <button className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" onClick={() => void copy(m.id)} aria-label="Sao chép link">
                  {copied === m.id ? <Icon name="check" className="h-4 w-4 text-brand-600" /> : <Icon name="copy" className="h-4 w-4" />}
                </button>
                <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => navigate(`/m/${m.id}`)}>
                  Vào họp
                </button>
                <button className="rounded-lg p-2 text-gray-400 hover:bg-gray-100" onClick={() => confirm('Xoá cuộc họp này khỏi danh sách?') && void deleteMeeting(m.id)} aria-label="Xoá cuộc họp">
                  <Icon name="trash" className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Footer />
    </div>
  )
}
