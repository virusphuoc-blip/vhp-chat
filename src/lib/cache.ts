import type { Chat, Message, UserProfile } from './types'

/** Small localStorage cache so old messages can be read offline. */
const PREFIX = 'vhp-cache:v1:'
const MAX_CACHED_MESSAGES = 60

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function cacheChats(uid: string, chats: Chat[]): void {
  write(`${uid}:chats`, chats)
}

export function cachedChats(uid: string): Chat[] {
  return read<Chat[]>(`${uid}:chats`) ?? []
}

export function cacheUsers(uid: string, users: Record<string, UserProfile>): void {
  write(`${uid}:users`, users)
}

export function cachedUsers(uid: string): Record<string, UserProfile> {
  return read<Record<string, UserProfile>>(`${uid}:users`) ?? {}
}

export function cacheMessages(uid: string, chatId: string, messages: Message[]): void {
  const recent = messages.filter((m) => !m.pending).slice(-MAX_CACHED_MESSAGES)
  if (!write(`${uid}:msgs:${chatId}`, recent)) {
    // Quota exceeded: keep text, drop image payloads.
    write(
      `${uid}:msgs:${chatId}`,
      recent.map((m) => (m.image ? { ...m, image: undefined, text: m.text || '📷 Hình ảnh (không lưu ngoại tuyến)' } : m)),
    )
  }
}

export function cachedMessages(uid: string, chatId: string): Message[] {
  return read<Message[]>(`${uid}:msgs:${chatId}`) ?? []
}

export function clearCache(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}
