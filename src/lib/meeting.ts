export const JITSI_DOMAIN: string = (import.meta.env.VITE_JITSI_DOMAIN as string | undefined) || 'meet.jit.si'

export function meetingLink(id: string, origin = typeof window !== 'undefined' ? window.location.origin : ''): string {
  return `${origin}/m/${id}`
}

/** Accepts a raw code or any URL containing /m/<code>. */
export function meetingIdFromInput(input: string): string | null {
  const s = input.trim()
  const m = s.match(/\/m\/([a-z0-9]{6,40})/i) ?? s.match(/^([a-z0-9]{6,40})$/i)
  return m ? m[1].toLowerCase() : null
}

/** Jitsi room name: long and unguessable, prefixed to avoid collisions with other meet.jit.si rooms. */
export function jitsiRoomName(id: string): string {
  return `VHPChat-${id}`
}

export function sanitizeGuestName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, 40)
}
