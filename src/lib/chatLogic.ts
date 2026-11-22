import type { Chat, Message, UserProfile } from './types'

export const MAX_TEXT_LENGTH = 2000
/** Max length of a base64 image data URL stored in Firestore (Spark plan, no Storage). */
export const MAX_IMAGE_DATA_URL = 380_000
export const ONLINE_WINDOW_MS = 150_000
export const GROUP_GAP_MS = 5 * 60_000

export function normalizeText(input: string): string {
  return input.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

export type Validation = { ok: true; value: string } | { ok: false; error: string }

export function validateMessageText(input: string): Validation {
  const value = normalizeText(input)
  if (!value) return { ok: false, error: 'Tin nhắn trống' }
  if (value.length > MAX_TEXT_LENGTH) return { ok: false, error: `Tin nhắn tối đa ${MAX_TEXT_LENGTH} ký tự` }
  return { ok: true, value }
}

export function validateImageDataUrl(dataUrl: string): { ok: true } | { ok: false; error: string } {
  if (!/^data:image\/(jpeg|png|webp|gif);base64,/.test(dataUrl)) return { ok: false, error: 'Tệp không phải ảnh hợp lệ' }
  if (dataUrl.length > MAX_IMAGE_DATA_URL) return { ok: false, error: 'Ảnh quá lớn sau khi nén (tối đa ~280 KB)' }
  return { ok: true }
}

export function directChatId(a: string, b: string): string {
  return [a, b].sort().join('_')
}

export function sortedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

const EMOJI_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u

export function isEmojiOnly(text: string): boolean {
  const t = text.trim()
  if (!t || /^[\d#*\s]+$/.test(t)) return false
  return EMOJI_RE.test(t) && [...t.replace(/\s/g, '')].length <= 8
}

export interface MessageGroupItem {
  message: Message
  mine: boolean
  showHeader: boolean
  dayDivider: string | null
}

export function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function groupMessages(messages: Message[], myUid: string, now = Date.now()): MessageGroupItem[] {
  const sorted = [...messages].sort((a, b) => a.createdAt - b.createdAt)
  return sorted.map((message, i) => {
    const prev = sorted[i - 1]
    const newDay = !prev || dayKey(prev.createdAt) !== dayKey(message.createdAt)
    const showHeader =
      newDay || !prev || prev.senderId !== message.senderId || message.createdAt - prev.createdAt > GROUP_GAP_MS || prev.type === 'system'
    return {
      message,
      mine: message.senderId === myUid,
      showHeader,
      dayDivider: newDay ? formatDay(message.createdAt, now) : null,
    }
  })
}

const pad = (n: number) => String(n).padStart(2, '0')

export function formatTime(ms: number): string {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatDay(ms: number, now = Date.now()): string {
  if (dayKey(ms) === dayKey(now)) return 'Hôm nay'
  if (dayKey(ms) === dayKey(now - 86_400_000)) return 'Hôm qua'
  const d = new Date(ms)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Short timestamp for chat lists: time today, otherwise date. */
export function formatListTime(ms: number, now = Date.now()): string {
  if (!ms) return ''
  if (dayKey(ms) === dayKey(now)) return formatTime(ms)
  if (dayKey(ms) === dayKey(now - 86_400_000)) return 'Hôm qua'
  const d = new Date(ms)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}

export function isOnline(user: Pick<UserProfile, 'online' | 'lastActive'> | undefined, now = Date.now()): boolean {
  if (!user || !user.online || !user.lastActive) return false
  return now - user.lastActive < ONLINE_WINDOW_MS
}

export function formatLastSeen(user: Pick<UserProfile, 'online' | 'lastActive'> | undefined, now = Date.now()): string {
  if (isOnline(user, now)) return 'Đang hoạt động'
  if (!user?.lastActive) return 'Ngoại tuyến'
  const mins = Math.floor((now - user.lastActive) / 60_000)
  if (mins < 60) return `Hoạt động ${Math.max(1, mins)} phút trước`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Hoạt động ${hours} giờ trước`
  return `Hoạt động ${formatDay(user.lastActive, now)}`
}

export function messagePreview(m: Pick<Message, 'type' | 'text'>): string {
  if (m.type === 'image') return '📷 Hình ảnh'
  if (m.type === 'meeting') return '📹 Lời mời họp nhóm'
  return m.text.length > 80 ? m.text.slice(0, 80) + '…' : m.text
}

export function unreadFor(chat: Pick<Chat, 'unread'>, uid: string): number {
  return Math.max(0, chat.unread?.[uid] ?? 0)
}

export function totalUnread(chats: Pick<Chat, 'unread'>[], uid: string): number {
  return chats.reduce((sum, c) => sum + unreadFor(c, uid), 0)
}

export function otherMember(chat: Pick<Chat, 'members'>, uid: string): string | undefined {
  return chat.members.find((m) => m !== uid) ?? chat.members[0]
}

export function chatTitle(chat: Chat, uid: string, users: Record<string, UserProfile | undefined>): string {
  if (chat.type === 'group') return chat.name || 'Nhóm'
  const other = users[otherMember(chat, uid) ?? '']
  if (!other) return 'Đang tải…'
  return other.deleted ? 'Người dùng đã xoá' : other.displayName
}

export function sortChats<T extends Pick<Chat, 'updatedAt'>>(chats: T[]): T[] {
  return [...chats].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

export function isGroupAdmin(chat: Pick<Chat, 'type' | 'admins'>, uid: string): boolean {
  return chat.type === 'group' && chat.admins.includes(uid)
}

/** Members after a group admin adds people (deduplicated, capped). */
export function addMembers(members: string[], added: string[], cap = 256): string[] {
  const set = new Set(members)
  for (const a of added) if (set.size < cap) set.add(a)
  return [...set]
}

export function removeMember(chat: Pick<Chat, 'members' | 'admins'>, uid: string): { members: string[]; admins: string[] } {
  const members = chat.members.filter((m) => m !== uid)
  let admins = chat.admins.filter((a) => a !== uid)
  if (admins.length === 0 && members.length > 0) admins = [members[0]]
  return { members, admins }
}

export function unreadUpdates(members: string[], senderId: string): string[] {
  return members.filter((m) => m !== senderId)
}

export function searchKey(q: string): string {
  return q.trim().toLowerCase()
}
