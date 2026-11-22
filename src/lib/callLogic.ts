import type { CallKind, CallRecord, CallStatus } from './types'

export const RING_TIMEOUT_MS = 40_000
export const CONNECT_TIMEOUT_MS = 25_000

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'connected' | 'ended' | 'failed'
export type EndReason = 'hangup' | 'remote-hangup' | 'declined' | 'remote-declined' | 'missed' | 'cancelled' | 'busy' | 'failed'

export interface Peer {
  uid: string
  name: string
  avatar: string
}

export interface CallState {
  phase: CallPhase
  callId: string | null
  direction: 'outgoing' | 'incoming' | null
  kind: CallKind
  peer: Peer | null
  micOn: boolean
  camOn: boolean
  connectedAt: number | null
  endReason: EndReason | null
  notice: string | null
}

export const initialCallState: CallState = {
  phase: 'idle',
  callId: null,
  direction: null,
  kind: 'audio',
  peer: null,
  micOn: true,
  camOn: false,
  connectedAt: null,
  endReason: null,
  notice: null,
}

export type CallEvent =
  | { type: 'START_OUTGOING'; callId: string; kind: CallKind; peer: Peer }
  | { type: 'INCOMING'; callId: string; kind: CallKind; peer: Peer }
  | { type: 'ACCEPT' }
  | { type: 'REMOTE_ACCEPTED' }
  | { type: 'CONNECTED'; at: number }
  | { type: 'CONNECTION_FAILED' }
  | { type: 'DECLINE' }
  | { type: 'REMOTE_DECLINED' }
  | { type: 'REMOTE_BUSY' }
  | { type: 'RING_TIMEOUT' }
  | { type: 'HANGUP' }
  | { type: 'REMOTE_ENDED' }
  | { type: 'TOGGLE_MIC' }
  | { type: 'TOGGLE_CAM' }
  | { type: 'MEDIA_WARNING'; message: string }
  | { type: 'RESET' }

const ACTIVE: CallPhase[] = ['outgoing', 'incoming', 'connecting', 'connected']

export function isActivePhase(phase: CallPhase): boolean {
  return ACTIVE.includes(phase)
}

function end(state: CallState, endReason: EndReason): CallState {
  return { ...state, phase: 'ended', endReason }
}

export function callReducer(state: CallState, event: CallEvent): CallState {
  switch (event.type) {
    case 'START_OUTGOING':
      if (isActivePhase(state.phase)) return state
      return {
        ...initialCallState,
        phase: 'outgoing',
        direction: 'outgoing',
        callId: event.callId,
        kind: event.kind,
        peer: event.peer,
        camOn: event.kind === 'video',
      }
    case 'INCOMING':
      if (isActivePhase(state.phase)) return state
      return {
        ...initialCallState,
        phase: 'incoming',
        direction: 'incoming',
        callId: event.callId,
        kind: event.kind,
        peer: event.peer,
        camOn: event.kind === 'video',
      }
    case 'ACCEPT':
      return state.phase === 'incoming' ? { ...state, phase: 'connecting' } : state
    case 'REMOTE_ACCEPTED':
      return state.phase === 'outgoing' ? { ...state, phase: 'connecting' } : state
    case 'CONNECTED':
      return state.phase === 'connecting' || state.phase === 'outgoing'
        ? { ...state, phase: 'connected', connectedAt: state.connectedAt ?? event.at }
        : state
    case 'CONNECTION_FAILED':
      return state.phase === 'connecting' || state.phase === 'connected' ? { ...state, phase: 'failed', endReason: 'failed' } : state
    case 'DECLINE':
      return state.phase === 'incoming' ? end(state, 'declined') : state
    case 'REMOTE_DECLINED':
      return state.phase === 'outgoing' ? end(state, 'remote-declined') : state
    case 'REMOTE_BUSY':
      return state.phase === 'outgoing' ? end(state, 'busy') : state
    case 'RING_TIMEOUT':
      return state.phase === 'outgoing' || state.phase === 'incoming' ? end(state, 'missed') : state
    case 'HANGUP':
      if (state.phase === 'outgoing') return end(state, 'cancelled')
      if (state.phase === 'incoming') return end(state, 'declined')
      return state.phase === 'connecting' || state.phase === 'connected' || state.phase === 'failed' ? end(state, 'hangup') : state
    case 'REMOTE_ENDED':
      if (state.phase === 'incoming') return end(state, 'missed')
      return isActivePhase(state.phase) ? end(state, 'remote-hangup') : state
    case 'TOGGLE_MIC':
      return isActivePhase(state.phase) ? { ...state, micOn: !state.micOn } : state
    case 'TOGGLE_CAM':
      return isActivePhase(state.phase) && state.kind === 'video' ? { ...state, camOn: !state.camOn } : state
    case 'MEDIA_WARNING':
      return { ...state, notice: event.message }
    case 'RESET':
      return initialCallState
  }
}

/** Firestore status to write when the local side ends the call. */
export function statusForEnd(reason: EndReason, wasConnected: boolean): CallStatus {
  switch (reason) {
    case 'cancelled':
      return 'cancelled'
    case 'declined':
      return 'declined'
    case 'missed':
      return 'missed'
    case 'failed':
      return 'failed'
    case 'busy':
      return 'busy'
    default:
      return wasConnected ? 'ended' : 'cancelled'
  }
}

export function endMessage(reason: EndReason | null): string {
  switch (reason) {
    case 'remote-declined':
      return 'Người nhận đã từ chối cuộc gọi'
    case 'declined':
      return 'Bạn đã từ chối cuộc gọi'
    case 'missed':
      return 'Không có người trả lời'
    case 'cancelled':
      return 'Đã huỷ cuộc gọi'
    case 'busy':
      return 'Người nhận đang bận'
    case 'failed':
      return 'Không thể kết nối cuộc gọi'
    case 'remote-hangup':
    case 'hangup':
      return 'Cuộc gọi đã kết thúc'
    default:
      return ''
  }
}

export function phaseLabel(state: Pick<CallState, 'phase' | 'direction' | 'kind'>): string {
  switch (state.phase) {
    case 'outgoing':
      return 'Đang đổ chuông…'
    case 'incoming':
      return state.kind === 'video' ? 'Cuộc gọi video đến' : 'Cuộc gọi thoại đến'
    case 'connecting':
      return 'Đang kết nối…'
    case 'connected':
      return 'Đã kết nối'
    case 'failed':
      return 'Kết nối thất bại'
    case 'ended':
      return 'Đã kết thúc'
    default:
      return ''
  }
}

export function callDurationSec(call: Pick<CallRecord, 'connectedAt' | 'endedAt'>): number {
  if (!call.connectedAt || !call.endedAt) return 0
  return Math.max(0, Math.round((call.endedAt - call.connectedAt) / 1000))
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const NOT_ANSWERED: CallStatus[] = ['missed', 'declined', 'cancelled', 'busy']

/** A call the user received but did not take (declined, missed, or caller hung up while ringing). */
export function isMissedFor(call: Pick<CallRecord, 'calleeId' | 'status' | 'connectedAt'>, uid: string): boolean {
  return call.calleeId === uid && !call.connectedAt && NOT_ANSWERED.includes(call.status)
}

export function countMissedSince(calls: CallRecord[], uid: string, since: number): number {
  return calls.filter((c) => isMissedFor(c, uid) && c.createdAt > since).length
}

export interface CallHistoryEntry {
  id: string
  peerUid: string
  peerName: string
  peerAvatar: string
  outgoing: boolean
  missed: boolean
  kind: CallKind
  at: number
  durationSec: number
  label: string
}

export function toHistoryEntry(call: CallRecord, uid: string): CallHistoryEntry {
  const outgoing = call.callerId === uid
  const missed = isMissedFor(call, uid)
  const durationSec = callDurationSec(call)
  let label: string
  if (missed) label = call.status === 'declined' ? 'Cuộc gọi nhỡ (đã từ chối)' : 'Cuộc gọi nhỡ'
  else if (durationSec > 0 || call.connectedAt) label = `${outgoing ? 'Cuộc gọi đi' : 'Cuộc gọi đến'} · ${formatDuration(durationSec)}`
  else if (call.status === 'failed') label = 'Kết nối thất bại'
  else if (outgoing && call.status === 'declined') label = 'Bị từ chối'
  else if (outgoing && call.status === 'busy') label = 'Người nhận bận'
  else if (outgoing && (call.status === 'missed' || call.status === 'cancelled')) label = 'Không trả lời'
  else if (call.status === 'ringing' || call.status === 'accepted') label = 'Đang gọi…'
  else label = outgoing ? 'Cuộc gọi đi' : 'Cuộc gọi đến'
  return {
    id: call.id,
    peerUid: outgoing ? call.calleeId : call.callerId,
    peerName: outgoing ? call.calleeName : call.callerName,
    peerAvatar: (outgoing ? call.calleeAvatar : call.callerAvatar) || '🙂',
    outgoing,
    missed,
    kind: call.kind,
    at: call.createdAt,
    durationSec,
    label,
  }
}

export function sortCalls(calls: CallRecord[]): CallRecord[] {
  return [...calls].sort((a, b) => b.createdAt - a.createdAt)
}

/** An incoming ringing call is stale (caller probably gone) after the ring timeout. */
export function isStaleRinging(call: Pick<CallRecord, 'createdAt' | 'status'>, now = Date.now()): boolean {
  return call.status === 'ringing' && now - call.createdAt > RING_TIMEOUT_MS + 5_000
}
