import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { adminDeleteUser, adminListGroups, adminListUsers, adminSetLocked, disbandGroup, getAdminStats, type AdminStats } from '../lib/db'
import { formatDay, isOnline } from '../lib/chatLogic'
import type { Chat, UserProfile } from '../lib/types'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import Footer from '../components/Footer'
import { ADMIN_EMAIL } from '../version'

const STAT_LABELS: [keyof AdminStats, string][] = [
  ['users', 'Tổng người dùng'],
  ['messages', 'Tổng tin nhắn'],
  ['calls', 'Tổng cuộc gọi'],
  ['meetings', 'Phòng họp'],
  ['online', 'Đang trực tuyến'],
  ['newToday', 'Người dùng mới hôm nay'],
]

export default function AdminPage() {
  const { isAdmin, user } = useAuth()
  const [tab, setTab] = useState<'stats' | 'users' | 'groups'>('stats')
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<UserProfile[]>([])
  const [groups, setGroups] = useState<Chat[]>([])
  const [filter, setFilter] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    () =>
      Promise.all([getAdminStats(), adminListUsers(), adminListGroups()]).then(
        ([s, u, g]) => {
          setStats(s)
          setUsers(u)
          setGroups(g)
          setError(null)
        },
        (e: { code?: string; message: string }) => setError('Không tải được dữ liệu quản trị: ' + (e.code ?? e.message)),
      ),
    [],
  )

  useEffect(() => {
    if (!isAdmin) return
    Promise.all([getAdminStats(), adminListUsers(), adminListGroups()]).then(
      ([s, u, g]) => {
        setStats(s)
        setUsers(u)
        setGroups(g)
      },
      (e: { code?: string; message: string }) => setError('Không tải được dữ liệu quản trị: ' + (e.code ?? e.message)),
    )
  }, [isAdmin])

  if (!isAdmin) return null

  const act = async (fn: () => Promise<void>) => {
    try {
      await fn()
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const f = filter.trim().toLowerCase()
  const shownUsers = users.filter((u) => !f || u.displayNameLower?.includes(f) || u.emailLower?.includes(f))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between px-4 pb-2 pt-4">
        <div>
          <h1 className="text-xl font-bold">Quản trị</h1>
          <p className="text-xs text-gray-500">Chỉ dành cho {ADMIN_EMAIL}</p>
        </div>
        <button className="rounded-full p-2 hover:bg-gray-100" onClick={() => void load()} aria-label="Tải lại">
          <Icon name="refresh" />
        </button>
      </header>
      <div className="mx-4 mb-2 grid grid-cols-3 rounded-xl bg-gray-100 p-1 text-xs font-semibold">
        {(
          [
            ['stats', 'Thống kê'],
            ['users', 'Người dùng'],
            ['groups', 'Nhóm chat'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} className={`rounded-lg py-2 ${tab === k ? 'bg-white text-brand-700 shadow' : 'text-gray-500'}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="mx-4 rounded-lg bg-red-50 p-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {tab === 'stats' && (
          <div className="grid grid-cols-2 gap-2" data-testid="admin-stats">
            {STAT_LABELS.map(([k, label]) => (
              <div key={k} className="rounded-2xl border bg-brand-50/50 p-3">
                <p className="text-2xl font-bold text-brand-700">{stats ? stats[k] : '…'}</p>
                <p className="text-xs text-gray-600">{label}</p>
              </div>
            ))}
          </div>
        )}
        {tab === 'users' && (
          <>
            <input className="input mb-2" placeholder="Lọc theo tên hoặc email" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <p className="mb-2 text-[11px] text-gray-500">
              “Xoá” xoá hồ sơ và danh bạ, giữ khoá vĩnh viễn để tài khoản không dùng lại được. Để xoá hẳn tài khoản đăng nhập, vào Firebase Console → Authentication.
            </p>
            <ul className="divide-y" data-testid="admin-users">
              {shownUsers.map((u) => (
                <li key={u.uid} className="flex items-center gap-2 py-2">
                  <Avatar emoji={u.avatar} online={isOnline(u)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {u.displayName}
                      {u.locked && !u.deleted && <span className="ml-1 rounded bg-red-100 px-1 text-[10px] text-red-700">Đã khoá</span>}
                    </p>
                    <p className="truncate text-[11px] text-gray-500">
                      {u.email || '—'} · tham gia {u.createdAt ? formatDay(u.createdAt) : '—'}
                    </p>
                  </div>
                  {!u.deleted && u.uid !== user?.uid && (
                    <>
                      <button
                        className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
                        aria-label={u.locked ? `Mở khoá ${u.displayName}` : `Khoá ${u.displayName}`}
                        title={u.locked ? 'Mở khoá' : 'Khoá'}
                        onClick={() => void act(() => adminSetLocked(u.uid, !u.locked))}
                      >
                        <Icon name={u.locked ? 'unlock' : 'lock'} className="h-4 w-4" />
                      </button>
                      <button
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                        aria-label={`Xoá ${u.displayName}`}
                        title="Xoá"
                        onClick={() => confirm(`Xoá người dùng ${u.displayName}?`) && void act(() => adminDeleteUser(u.uid))}
                      >
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === 'groups' && (
          <ul className="divide-y" data-testid="admin-groups">
            {groups.length === 0 && <li className="py-6 text-center text-sm text-gray-500">Chưa có nhóm nào.</li>}
            {groups.map((g) => (
              <li key={g.id} className="flex items-center gap-2 py-2">
                <Avatar emoji={g.avatar || '👥'} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{g.name}</p>
                  <p className="text-[11px] text-gray-500">{g.members.length} thành viên</p>
                </div>
                <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => confirm(`Giải tán nhóm “${g.name}”?`) && void act(() => disbandGroup(g.id))}>
                  Giải tán
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Footer />
    </div>
  )
}
