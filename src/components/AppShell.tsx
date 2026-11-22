import { NavLink, Outlet, useMatch } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import Icon, { type IconName } from './Icon'
import Badge from './Badge'
import Avatar from './Avatar'
import CallScreen from './CallScreen'
import { useCall } from '../context/CallContext'

function NavItem({ to, icon, label, badge = 0, end }: { to: string; icon: IconName; label: string; badge?: number; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `relative flex w-full flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-[10px] font-medium transition ${
          isActive ? 'bg-side-2 text-brand-400' : 'text-white/70 hover:bg-side-2 hover:text-white'
        }`
      }
      aria-label={label}
    >
      <Icon name={icon} className="h-6 w-6" />
      <span className="truncate">{label}</span>
      <Badge count={badge} className="absolute right-0.5 top-0.5" />
    </NavLink>
  )
}

export default function AppShell() {
  const { profile, isAdmin } = useAuth()
  const { unreadTotal, missedCalls, online } = useData()
  const { state } = useCall()
  const inChat = useMatch('/chat/:chatId')
  const chatsActive = useMatch('/') || inChat

  return (
    <div className="flex h-full overflow-hidden">
      <nav
        className={`${inChat ? 'hidden md:flex' : 'flex'} w-16 shrink-0 flex-col items-center gap-1 bg-side px-1.5 py-2 text-white`}
        aria-label="Điều hướng chính"
      >
        <img src="/favicon.svg" alt="VHP Chat" className="mb-2 h-9 w-9" />
        <NavLink
          to="/"
          className={`relative flex w-full flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-[10px] font-medium transition ${
            chatsActive ? 'bg-side-2 text-brand-400' : 'text-white/70 hover:bg-side-2 hover:text-white'
          }`}
          aria-label="Trò chuyện"
        >
          <Icon name="chat" className="h-6 w-6" />
          <span>Trò chuyện</span>
          <Badge count={unreadTotal} className="absolute right-0.5 top-0.5" />
        </NavLink>
        <NavItem to="/contacts" icon="users" label="Danh bạ" />
        <NavItem to="/calls" icon="phone" label="Cuộc gọi" badge={missedCalls} />
        <NavItem to="/meetings" icon="meeting" label="Cuộc họp" />
        <div className="flex-1" />
        {isAdmin && <NavItem to="/admin" icon="shield" label="Quản trị" />}
        <NavLink to="/profile" className="mt-1 flex flex-col items-center gap-0.5 text-[10px] text-white/70" aria-label="Hồ sơ">
          <Avatar emoji={profile?.avatar} size="sm" />
          <span>Hồ sơ</span>
        </NavLink>
      </nav>
      <main className="flex min-w-0 flex-1 flex-col bg-white">
        {!online && (
          <div className="bg-amber-100 px-3 py-1 text-center text-xs text-amber-900" role="status">
            Bạn đang ngoại tuyến — đang hiển thị tin nhắn đã lưu.
          </div>
        )}
        <Outlet />
      </main>
      {state.phase !== 'idle' && <CallScreen />}
    </div>
  )
}
