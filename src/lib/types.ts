export interface UserProfile {
  uid: string
  displayName: string
  displayNameLower: string
  email: string
  emailLower: string
  avatar: string
  online?: boolean
  lastActive?: number
  createdAt?: number
  locked?: boolean
  deleted?: boolean
}

export type ChatType = 'direct' | 'group'

export interface LastMessage {
  text: string
  senderId: string
  senderName: string
  at: number
}

export interface Chat {
  id: string
  type: ChatType
  name?: string
  avatar?: string
  members: string[]
  admins: string[]
  createdBy: string
  createdAt: number
  updatedAt: number
  lastMessage?: LastMessage | null
  unread?: Record<string, number>
}

export type MessageType = 'text' | 'image' | 'meeting' | 'system'

export interface Message {
  id: string
  senderId: string
  senderName: string
  type: MessageType
  text: string
  image?: string
  meetingId?: string
  createdAt: number
  pending?: boolean
}

export type CallKind = 'audio' | 'video'
export type CallStatus = 'ringing' | 'accepted' | 'connected' | 'ended' | 'declined' | 'missed' | 'cancelled' | 'failed' | 'busy'

export interface CallRecord {
  id: string
  callerId: string
  calleeId: string
  callerName: string
  calleeName: string
  callerAvatar?: string
  calleeAvatar?: string
  participants: string[]
  kind: CallKind
  status: CallStatus
  createdAt: number
  answeredAt?: number | null
  connectedAt?: number | null
  endedAt?: number | null
}

export interface Meeting {
  id: string
  name: string
  createdBy: string
  createdByName: string
  createdAt: number
}
