import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { chatTitle, formatListTime, isOnline, otherMember, unreadFor } from '../lib/chatLogic'
import Avatar from '../components/Avatar'
import Badge from '../components/Badge'
import Icon from '../components/Icon'
import Footer from '../components/Footer'
import ChatView from '../components/ChatView'
import NewGroupModal from '../components/NewGroupModal'

export default function ChatsPage() {
  const { chatId } = useParams()
  const { user } = useAuth()
  const { chats, users, chatsLoaded } = useData()
  const uid = user!.uid
  const [filter, setFilter] = useState('')
  const [showNewGroup, setShowNewGroup] = useState(false)

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase()
    return chats
      .filter((c) => c.type === 'group' || c.lastMessage || c.id === chatId)
      .filter((c) => !f || chatTitle(c, uid, users).toLowerCase().includes(f))
  }, [chats, filter, uid, users, chatId])

  return (
    <div className="flex min-h-0 flex-1">
      <section className={`${chatId ? 'hidden md:flex' : 'flex'} w-full flex-col border-r md:w-80 md:shrink-0`} aria-label="Danh sách trò chuyện">
        <header className="flex items-center justify-between px-4 pb-2 pt-4">
          <h1 className="text-xl font-bold">Trò chuyện</h1>
          <button className="btn-primary px-3 py-2" onClick={() => setShowNewGroup(true)} aria-label="Tạo nhóm mới">
            <Icon name="plus" className="h-4 w-4" /> Nhóm mới
          </button>
        </header>
        <div className="px-4 pb-2">
          <label className="relative block">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input className="input pl-9" placeholder="Tìm cuộc trò chuyện" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {visible.map((c) => {
            const other = c.type === 'direct' ? users[otherMember(c, uid) ?? ''] : undefined
            const unread = unreadFor(c, uid)
            return (
              <li key={c.id}>
                <Link
                  to={`/chat/${c.id}`}
                  className={`flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 ${c.id === chatId ? 'bg-brand-50' : ''}`}
                  data-testid="chat-item"
                >
                  <Avatar emoji={c.type === 'group' ? c.avatar || '👥' : other?.avatar} online={c.type === 'direct' ? isOnline(other) : undefined} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={`truncate text-sm ${unread ? 'font-bold' : 'font-semibold'}`}>{chatTitle(c, uid, users)}</p>
                      <span className="shrink-0 text-[11px] text-gray-400">{formatListTime(c.lastMessage?.at ?? c.updatedAt)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate text-xs ${unread ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
                        {c.lastMessage
                          ? `${c.lastMessage.senderId === uid ? 'Bạn: ' : c.type === 'group' ? c.lastMessage.senderName + ': ' : ''}${c.lastMessage.text}`
                          : c.type === 'group'
                            ? `${c.members.length} thành viên`
                            : 'Bắt đầu trò chuyện'}
                      </p>
                      <Badge count={unread} />
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
          {chatsLoaded && visible.length === 0 && (
            <li className="px-6 py-10 text-center text-sm text-gray-500">
              Chưa có cuộc trò chuyện nào.
              <br />
              <Link to="/contacts" className="font-semibold text-brand-600">
                Thêm bạn bè trong Danh bạ
              </Link>{' '}
              để bắt đầu.
            </li>
          )}
        </ul>
        <Footer />
      </section>
      <section className={`${chatId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
        {chatId ? (
          <ChatView key={chatId} chatId={chatId} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 bg-gray-50 text-gray-500">
            <img src="/favicon.svg" alt="" className="h-16 w-16 opacity-80" />
            <p className="text-sm">Chọn một cuộc trò chuyện để bắt đầu</p>
          </div>
        )}
      </section>
      {showNewGroup && <NewGroupModal onClose={() => setShowNewGroup(false)} />}
    </div>
  )
}
