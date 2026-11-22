import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useCall } from '../context/CallContext'
import { addContact, openDirectChat, removeContact, searchUsers } from '../lib/db'
import { formatLastSeen, isOnline } from '../lib/chatLogic'
import type { UserProfile } from '../lib/types'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import Footer from '../components/Footer'

export default function ContactsPage() {
  const { user } = useAuth()
  const { contacts, users } = useData()
  const { startCall } = useCall()
  const navigate = useNavigate()
  const uid = user!.uid
  const [q, setQ] = useState('')
  const [results, setResults] = useState<UserProfile[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const search = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (q.trim().length < 2) return setError('Nhập ít nhất 2 ký tự')
    setBusy(true)
    try {
      setResults(await searchUsers(q, uid))
    } catch (err) {
      setError('Không tìm được: ' + (err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const chat = async (other: string) => navigate(`/chat/${await openDirectChat(uid, other)}`)

  const list = contacts
    .map((c) => users[c])
    .filter((u): u is UserProfile => !!u)
    .sort((a, b) => Number(isOnline(b)) - Number(isOnline(a)) || a.displayName.localeCompare(b.displayName, 'vi'))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="px-4 pb-2 pt-4">
        <h1 className="text-xl font-bold">Danh bạ</h1>
      </header>
      <form onSubmit={search} className="flex gap-2 px-4">
        <input className="input" placeholder="Tìm theo tên hoặc email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm người dùng" />
        <button className="btn-primary" disabled={busy} aria-label="Tìm">
          <Icon name="search" className="h-4 w-4" />
        </button>
      </form>
      {error && <p className="px-4 pt-2 text-sm text-red-600">{error}</p>}
      <div className="flex-1 overflow-y-auto">
        {results && (
          <section className="px-4 pt-3">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase text-gray-500">Kết quả tìm kiếm</h2>
              <button className="text-xs text-gray-500 underline" onClick={() => setResults(null)}>
                Đóng
              </button>
            </div>
            {results.length === 0 && <p className="py-3 text-sm text-gray-500">Không tìm thấy người dùng nào.</p>}
            <ul className="divide-y rounded-xl border" data-testid="search-results">
              {results.map((u) => {
                const isContact = contacts.includes(u.uid)
                return (
                  <li key={u.uid} className="flex items-center gap-3 px-3 py-2">
                    <Avatar emoji={u.avatar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{u.displayName}</p>
                      <p className="truncate text-xs text-gray-500">{u.email}</p>
                    </div>
                    {isContact ? (
                      <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => void chat(u.uid)}>
                        Nhắn tin
                      </button>
                    ) : (
                      <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => void addContact(uid, u.uid).catch((e) => setError(e.message))}>
                        <Icon name="userPlus" className="h-4 w-4" /> Kết bạn
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        <section className="px-4 pt-4">
          <h2 className="mb-1 text-xs font-semibold uppercase text-gray-500">
            Liên hệ của bạn ({list.length}) · {list.filter((u) => isOnline(u)).length} đang hoạt động
          </h2>
          {list.length === 0 && <p className="py-6 text-center text-sm text-gray-500">Chưa có liên hệ. Tìm bạn bè bằng tên hoặc email ở trên.</p>}
          <ul className="divide-y" data-testid="contact-list">
            {list.map((u) => (
              <li key={u.uid} className="flex items-center gap-3 py-2">
                <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => void chat(u.uid)}>
                  <Avatar emoji={u.avatar} online={isOnline(u)} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{u.deleted ? 'Người dùng đã xoá' : u.displayName}</span>
                    <span className={`block truncate text-xs ${isOnline(u) ? 'text-brand-600' : 'text-gray-500'}`}>{formatLastSeen(u)}</span>
                  </span>
                </button>
                <button className="rounded-full p-2 text-brand-700 hover:bg-gray-100" aria-label={`Gọi thoại ${u.displayName}`} onClick={() => void startCall({ uid: u.uid, name: u.displayName, avatar: u.avatar }, 'audio')}>
                  <Icon name="phone" />
                </button>
                <button className="rounded-full p-2 text-brand-700 hover:bg-gray-100" aria-label={`Gọi video ${u.displayName}`} onClick={() => void startCall({ uid: u.uid, name: u.displayName, avatar: u.avatar }, 'video')}>
                  <Icon name="video" />
                </button>
                <button
                  className="rounded-full p-2 text-gray-400 hover:bg-gray-100"
                  aria-label={`Xoá liên hệ ${u.displayName}`}
                  onClick={() => confirm(`Xoá ${u.displayName} khỏi danh bạ?`) && void removeContact(uid, u.uid)}
                >
                  <Icon name="x" className="h-4 w-4" />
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
