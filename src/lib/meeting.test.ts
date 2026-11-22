import { describe, expect, it } from 'vitest'
import { jitsiRoomName, meetingIdFromInput, meetingLink, sanitizeGuestName } from './meeting'

describe('meeting helpers', () => {
  it('parses codes and links', () => {
    expect(meetingIdFromInput('abc234defg')).toBe('abc234defg')
    expect(meetingIdFromInput('https://vhp-chat.vercel.app/m/ABC234defg?x=1')).toBe('abc234defg')
    expect(meetingIdFromInput('no')).toBeNull()
  })
  it('builds links and room names', () => {
    expect(meetingLink('abc', 'https://x.app')).toBe('https://x.app/m/abc')
    expect(jitsiRoomName('abc')).toBe('VHPChat-abc')
    expect(sanitizeGuestName('  Lan   Anh  ')).toBe('Lan Anh')
  })
})
