import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useCall } from '../context/CallContext'
import { createMeeting, listenChat, listenMessages, markChatRead, sendMessage, type OutgoingMessage } from '../lib/db'
import { cacheMessages, cachedMessages } from '../lib/cache'
import { chatTitle, formatLastSeen, formatTime, groupMessages, isEmojiOnly, isOnline, otherMember, validateImageDataUrl, validateMessageText, MAX_TEXT_LENGTH } from '../lib/chatLogic'
import { compressImage } from '../lib/image'
import type { Chat, Message } from '../lib/types'
import Avatar from './Avatar'
import Icon from './Icon'
import EmojiPicker from './EmojiPicker'
import GroupInfoModal from './GroupInfoModal'
import Footer from './Footer'

function Bubble({ m, mine, showHeader, onImage }: { m: Message; mine: boolean; showHeader: boolean; onImage: (src: string) => void }) {
  const emojiOnly = m.type === 'text' && isEmojiOnly(m.text)
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${showHeader ? 'mt-3' : 'mt-0.5'}`} data-testid="message">
      {showHeader && !mine && <span className="mb-0.5 px-1 text-[11px] font-medium text-gray-500">{m.senderName}</span>}
      <div
        className={`max-w-[80%] break-words ${
          emojiOnly ? 'text-4xl' : `rounded-2xl px-3 py-2 text-sm ${mine ? 'rounded-br-md bg-brand-500 text-white' : 'rounded-bl-md bg-gray-100 text-gray-900'}`
        } ${m.pending ? 'opacity-60' : ''}`}
      >
        {m.type === 'image' && m.image && (
          <button type="button" onClick={() => onImage(m.image!)} className="block" aria-label="Xem ảnh">
            <img src={m.image} alt="Ảnh đã gửi" className="max-h-52 max-w-[200px] rounded-xl object-cover" loading="lazy" data-testid="message-image" />
          </button>
        )}
        {m.type === 'meeting' && m.meetingId ? (
          <Link to={`/m/${m.meetingId}`} className={`flex items-center gap-2 font-semibold underline ${mine ? 'text-white' : 'text-brand-700'}`}>
            <Icon name="meeting" /> {m.text || 'Tham gia cuộc họp'}
          </Link>
        ) : (
          m.text && m.type !== 'image' && <p className="whitespace-pre-wrap">{m.text}</p>
        )}
      </div>
      <span className="px-1 text-[10px] text-gray-400">{m.pending ? 'Đang gửi…' : formatTime(m.createdAt)}</span>
    </div>
  )
}

export default function ChatView({ chatId }: { chatId: string }) {
  const { user, profile } = useAuth()
  const { users, chats, online } = useData()
  const { startCall } = useCall()
  const navigate = useNavigate()
  const uid = user!.uid
  const [chat, setChat] = useState<Chat | null | undefined>(() => chats.find((c) => c.id === chatId))
  const [messages, setMessages] = useState<Message[]>(() => cachedMessages(uid, chatId))
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showEmoji, setShowEmoji] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => listenChat(chatId, (c) => setChat((prev) => (c ? c : online ? null : prev))), [chatId, online])

  useEffect(
    () =>
      listenMessages(chatId, (msgs) => {
        setMessages(msgs)
        cacheMessages(uid, chatId, msgs)
      }),
    [chatId, uid],
  )

  const unread = chat?.unread?.[uid] ?? 0
  useEffect(() => {
    if (unread > 0 && document.visibilityState === 'visible') void markChatRead(chatId, uid).catch(() => {})
  }, [unread, chatId, uid, messages.length])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  const items = useMemo(() => groupMessages(messages, uid), [messages, uid])

  if (chat === null)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-gray-500">
        Không tìm thấy cuộc trò chuyện hoặc bạn không còn là thành viên.
        <Link to="/" className="btn-ghost">
          Quay lại
        </Link>
      </div>
    )

  const isGroup = chat?.type === 'group'
  const peerUid = chat && !isGroup ? otherMember(chat, uid) : undefined
  const peer = peerUid ? users[peerUid] : undefined
  const title = chat ? chatTitle(chat, uid, users) : 'Đang tải…'

  const send = async (msg: OutgoingMessage) => {
    if (!chat || !profile) return
    setSending(true)
    try {
      await sendMessage(chat, { uid, displayName: profile.displayName }, msg)
    } catch (e) {
      setError('Không gửi được tin nhắn: ' + ((e as { code?: string }).code ?? (e as Error).message))
    } finally {
      setSending(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = validateMessageText(text)
    if (!v.ok) return setError(v.error)
    setError(null)
    setText('')
    setShowEmoji(false)
    void send({ type: 'text', text: v.value })
  }

  const pickImage = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const dataUrl = await compressImage(file)
      const v = validateImageDataUrl(dataUrl)
      if (!v.ok) return setError(v.error)
      setNotice(`Ảnh đã được nén còn ~${Math.round((dataUrl.length * 0.75) / 1024)} KB để lưu miễn phí (gói Spark, không dùng Firebase Storage).`)
      await send({ type: 'image', text: '', image: dataUrl })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const startGroupMeeting = async () => {
    if (!chat || !profile) return
    const meetingId = await createMeeting({ uid, displayName: profile.displayName }, chat.name || 'Họp nhóm')
    await send({ type: 'meeting', text: `${profile.displayName} đã bắt đầu cuộc họp — bấm để tham gia`, meetingId })
    navigate(`/m/${meetingId}`)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <header className="flex items-center gap-2 border-b px-2 py-2">
        <Link to="/" className="rounded-full p-2 hover:bg-gray-100 md:hidden" aria-label="Quay lại">
          <Icon name="back" />
        </Link>
        <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => isGroup && setShowInfo(true)} disabled={!isGroup}>
          <Avatar emoji={isGroup ? chat?.avatar || '👥' : peer?.avatar} online={isGroup ? undefined : isOnline(peer)} size="sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold" data-testid="chat-title">{title}</span>
            <span className="block truncate text-[11px] text-gray-500">{isGroup ? `${chat?.members.length ?? 0} thành viên · Xem thông tin` : formatLastSeen(peer)}</span>
          </span>
        </button>
        {isGroup ? (
          <button className="rounded-full p-2 text-brand-700 hover:bg-gray-100" onClick={() => void startGroupMeeting()} aria-label="Họp nhóm" title="Họp nhóm">
            <Icon name="video" />
          </button>
        ) : (
          peer && (
            <>
              <button className="rounded-full p-2 text-brand-700 hover:bg-gray-100" onClick={() => void startCall({ uid: peer.uid, name: peer.displayName, avatar: peer.avatar }, 'audio')} aria-label="Gọi thoại" title="Gọi thoại">
                <Icon name="phone" />
              </button>
              <button className="rounded-full p-2 text-brand-700 hover:bg-gray-100" onClick={() => void startCall({ uid: peer.uid, name: peer.displayName, avatar: peer.avatar }, 'video')} aria-label="Gọi video" title="Gọi video">
                <Icon name="video" />
              </button>
            </>
          )
        )}
      </header>
      <div className="flex-1 overflow-y-auto bg-gray-50 px-3 pb-2" aria-live="polite">
        {items.map(({ message, mine, showHeader, dayDivider }) => (
          <div key={message.id}>
            {dayDivider && <div className="my-3 text-center text-[11px] font-medium text-gray-400">{dayDivider}</div>}
            {message.type === 'system' ? (
              <p className="my-2 text-center text-xs text-gray-500">{message.text}</p>
            ) : (
              <Bubble m={message} mine={mine} showHeader={showHeader} onImage={setLightbox} />
            )}
          </div>
        ))}
        {messages.length === 0 && <p className="py-10 text-center text-sm text-gray-400">Hãy gửi lời chào đầu tiên 👋</p>}
        <div ref={bottomRef} />
      </div>
      {(error || notice) && (
        <div className={`px-3 py-1.5 text-xs ${error ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`} role={error ? 'alert' : 'status'}>
          {error || notice}
          <button className="ml-2 underline" onClick={() => (error ? setError(null) : setNotice(null))}>
            Ẩn
          </button>
        </div>
      )}
      {showEmoji && (
        <div className="border-t bg-white p-2">
          <EmojiPicker onPick={(e) => setText((t) => t + e)} />
        </div>
      )}
      <form onSubmit={submit} className="flex items-end gap-1 border-t bg-white px-2 py-2">
        <button type="button" className="rounded-full p-2 text-gray-500 hover:bg-gray-100" onClick={() => setShowEmoji((s) => !s)} aria-label="Biểu tượng cảm xúc">
          <Icon name="smile" />
        </button>
        <button type="button" className="rounded-full p-2 text-gray-500 hover:bg-gray-100" onClick={() => fileRef.current?.click()} aria-label="Gửi ảnh" disabled={!online}>
          <Icon name="image" />
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickImage(e.target.files?.[0])} data-testid="image-input" />
        <textarea
          className="input max-h-28 min-h-10 flex-1 resize-none py-2"
          rows={1}
          placeholder="Nhập tin nhắn"
          value={text}
          maxLength={MAX_TEXT_LENGTH}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit(e as unknown as FormEvent)
            }
          }}
          aria-label="Nội dung tin nhắn"
        />
        <button type="submit" className="rounded-full bg-brand-500 p-2.5 text-white hover:bg-brand-600 disabled:opacity-50" disabled={!text.trim() || sending || !chat} aria-label="Gửi">
          <Icon name="send" />
        </button>
      </form>
      <Footer />
      {lightbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setLightbox(null)} role="dialog" aria-label="Xem ảnh">
          <img src={lightbox} alt="Ảnh" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
      {showInfo && chat && <GroupInfoModal chat={chat} onClose={() => setShowInfo(false)} />}
    </div>
  )
}
