import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { updateMyProfile } from '../lib/db'
import Avatar from '../components/Avatar'
import EmojiPicker, { AVATAR_EMOJIS } from '../components/EmojiPicker'
import Icon from '../components/Icon'
import Footer from '../components/Footer'
import { APP_VERSION } from '../version'

export default function ProfilePage() {
  const { user, profile, isAdmin, logout } = useAuth()
  const [name, setName] = useState(profile?.displayName ?? '')
  const [avatar, setAvatar] = useState(profile?.avatar ?? '🙂')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const save = async () => {
    try {
      await updateMyProfile(user!.uid, { displayName: name, avatar })
      setMsg({ ok: true, text: 'Đã lưu hồ sơ' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="px-4 pb-2 pt-4">
        <h1 className="text-xl font-bold">Hồ sơ</h1>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <div className="flex items-center gap-4">
          <Avatar emoji={avatar} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{profile?.displayName}</p>
            <p className="truncate text-xs text-gray-500">{user?.email}</p>
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600">Tên hiển thị</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        <div>
          <p className="mb-1 text-xs font-medium text-gray-600">Ảnh đại diện (biểu tượng)</p>
          <div className="rounded-xl border p-2">
            <EmojiPicker emojis={AVATAR_EMOJIS} onPick={setAvatar} label="Chọn ảnh đại diện" />
          </div>
        </div>
        {msg && <p className={`text-sm ${msg.ok ? 'text-brand-700' : 'text-red-600'}`} role="status">{msg.text}</p>}
        <button className="btn-primary w-full" onClick={() => void save()}>
          Lưu thay đổi
        </button>
        {isAdmin && (
          <Link to="/admin" className="btn-ghost w-full">
            <Icon name="shield" className="h-4 w-4" /> Trang Quản trị
          </Link>
        )}
        <button className="btn-ghost w-full text-red-600" onClick={() => void logout()}>
          <Icon name="logout" className="h-4 w-4" /> Đăng xuất
        </button>
        <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-500">
          <p className="font-semibold text-gray-700">Quyền riêng tư</p>
          <p className="mt-1">
            Tin nhắn và cuộc gọi chỉ dành cho người tham gia. Ứng dụng không có quảng cáo, không theo dõi và chỉ lưu dữ liệu cần cho tính năng (tên, email,
            biểu tượng, tin nhắn, lịch sử cuộc gọi). Quản trị viên chỉ có thể khoá/xoá tài khoản vi phạm.
          </p>
          <p className="mt-2">VHP Chat phiên bản {APP_VERSION}</p>
        </div>
      </div>
      <Footer />
    </div>
  )
}
