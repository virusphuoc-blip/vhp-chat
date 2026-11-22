import { describe, expect, it } from 'vitest'
import {
  MAX_TEXT_LENGTH, addMembers, chatTitle, directChatId, formatDay, formatLastSeen, groupMessages, isEmojiOnly, isOnline,
  messagePreview, normalizeText, removeMember, sortChats, totalUnread, unreadUpdates, validateImageDataUrl, validateMessageText,
} from './chatLogic'
import type { Chat, Message } from './types'

const msg = (id: string, senderId: string, createdAt: number, extra: Partial<Message> = {}): Message => ({ id, senderId, senderName: senderId, type: 'text', text: 'hi', createdAt, ...extra })

describe('validateMessageText', () => {
  it('trims and rejects empty', () => {
    expect(validateMessageText('   ')).toEqual({ ok: false, error: 'Tin nhắn trống' })
    expect(validateMessageText('  xin chào  ')).toEqual({ ok: true, value: 'xin chào' })
  })
  it('rejects too long', () => {
    expect(validateMessageText('a'.repeat(MAX_TEXT_LENGTH + 1)).ok).toBe(false)
    expect(validateMessageText('a'.repeat(MAX_TEXT_LENGTH)).ok).toBe(true)
  })
  it('collapses many blank lines', () => {
    expect(normalizeText('a\r\n\n\n\n\nb')).toBe('a\n\nb')
  })
})

describe('images', () => {
  it('accepts small jpeg data URL and rejects others', () => {
    expect(validateImageDataUrl('data:image/jpeg;base64,AAAA').ok).toBe(true)
    expect(validateImageDataUrl('data:text/plain;base64,AAAA').ok).toBe(false)
    expect(validateImageDataUrl('data:image/jpeg;base64,' + 'A'.repeat(400_000)).ok).toBe(false)
  })
})

describe('ids and members', () => {
  it('direct chat id is order independent', () => {
    expect(directChatId('b', 'a')).toBe('a_b')
    expect(directChatId('a', 'b')).toBe(directChatId('b', 'a'))
  })
  it('addMembers dedupes and caps', () => {
    expect(addMembers(['a'], ['b', 'a', 'c'])).toEqual(['a', 'b', 'c'])
    expect(addMembers(['a'], ['b', 'c'], 2)).toEqual(['a', 'b'])
  })
  it('removeMember promotes a new admin when the last admin leaves', () => {
    expect(removeMember({ members: ['a', 'b', 'c'], admins: ['a'] }, 'a')).toEqual({ members: ['b', 'c'], admins: ['b'] })
    expect(removeMember({ members: ['a', 'b'], admins: ['a'] }, 'b')).toEqual({ members: ['a'], admins: ['a'] })
  })
  it('unread goes to everyone except the sender', () => {
    expect(unreadUpdates(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})

describe('emoji and previews', () => {
  it('detects emoji-only messages', () => {
    expect(isEmojiOnly('😀')).toBe(true)
    expect(isEmojiOnly('👍 ❤️')).toBe(true)
    expect(isEmojiOnly('ok 👍')).toBe(false)
    expect(isEmojiOnly('123')).toBe(false)
  })
  it('previews by type', () => {
    expect(messagePreview({ type: 'image', text: '' })).toBe('📷 Hình ảnh')
    expect(messagePreview({ type: 'meeting', text: 'x' })).toBe('📹 Lời mời họp nhóm')
    expect(messagePreview({ type: 'text', text: 'a'.repeat(100) })).toHaveLength(81)
  })
})

describe('groupMessages', () => {
  const t0 = new Date(2026, 10, 22, 10, 0).getTime()
  it('sorts, groups by sender and gap, adds day dividers', () => {
    const items = groupMessages([msg('2', 'a', t0 + 60_000), msg('1', 'a', t0), msg('3', 'b', t0 + 120_000), msg('4', 'b', t0 + 20 * 60_000)], 'a', t0)
    expect(items.map((i) => i.message.id)).toEqual(['1', '2', '3', '4'])
    expect(items.map((i) => i.showHeader)).toEqual([true, false, true, true])
    expect(items.map((i) => i.mine)).toEqual([true, true, false, false])
    expect(items[0].dayDivider).toBe('Hôm nay')
    expect(items[1].dayDivider).toBeNull()
  })
  it('formats days in Vietnamese', () => {
    expect(formatDay(t0 - 86_400_000, t0)).toBe('Hôm qua')
    expect(formatDay(new Date(2026, 0, 5).getTime(), t0)).toBe('05/01/2026')
  })
})

describe('presence, unread, titles', () => {
  const now = 1_000_000_000
  it('online only with a recent heartbeat', () => {
    expect(isOnline({ online: true, lastActive: now - 10_000 }, now)).toBe(true)
    expect(isOnline({ online: true, lastActive: now - 10 * 60_000 }, now)).toBe(false)
    expect(isOnline({ online: false, lastActive: now }, now)).toBe(false)
    expect(formatLastSeen({ online: false, lastActive: now - 5 * 60_000 }, now)).toBe('Hoạt động 5 phút trước')
  })
  it('totals unread and sorts chats', () => {
    expect(totalUnread([{ unread: { a: 2, b: 1 } }, { unread: { a: 3 } }, {}], 'a')).toBe(5)
    expect(sortChats([{ updatedAt: 1 }, { updatedAt: 3 }, { updatedAt: 2 }]).map((c) => c.updatedAt)).toEqual([3, 2, 1])
  })
  it('chat title uses group name or the other member', () => {
    const base: Chat = { id: 'a_b', type: 'direct', members: ['a', 'b'], admins: [], createdBy: 'a', createdAt: 0, updatedAt: 0 }
    const users = { b: { uid: 'b', displayName: 'Bình', displayNameLower: 'bình', email: '', emailLower: '', avatar: '🐼' } }
    expect(chatTitle(base, 'a', users)).toBe('Bình')
    expect(chatTitle({ ...base, type: 'group', name: 'Nhóm A' }, 'a', users)).toBe('Nhóm A')
  })
})
