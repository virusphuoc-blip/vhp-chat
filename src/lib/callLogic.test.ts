import { describe, expect, it } from 'vitest'
import { callReducer, countMissedSince, formatDuration, initialCallState, isMissedFor, isStaleRinging, statusForEnd, toHistoryEntry, type CallEvent, type CallState } from './callLogic'
import type { CallRecord } from './types'

const peer = { uid: 'b', name: 'Bình', avatar: '🐼' }
const run = (events: CallEvent[], start: CallState = initialCallState) => events.reduce(callReducer, start)

describe('callReducer — outgoing', () => {
  it('ringing → connecting → connected → hangup', () => {
    let s = run([{ type: 'START_OUTGOING', callId: 'c1', kind: 'video', peer }])
    expect(s).toMatchObject({ phase: 'outgoing', direction: 'outgoing', camOn: true, micOn: true })
    s = callReducer(s, { type: 'REMOTE_ACCEPTED' })
    expect(s.phase).toBe('connecting')
    s = callReducer(s, { type: 'CONNECTED', at: 123 })
    expect(s).toMatchObject({ phase: 'connected', connectedAt: 123 })
    s = callReducer(s, { type: 'HANGUP' })
    expect(s).toMatchObject({ phase: 'ended', endReason: 'hangup' })
  })
  it('hangup while ringing cancels; remote decline / busy / timeout end the call', () => {
    const ringing = run([{ type: 'START_OUTGOING', callId: 'c1', kind: 'audio', peer }])
    expect(callReducer(ringing, { type: 'HANGUP' }).endReason).toBe('cancelled')
    expect(callReducer(ringing, { type: 'REMOTE_DECLINED' }).endReason).toBe('remote-declined')
    expect(callReducer(ringing, { type: 'REMOTE_BUSY' }).endReason).toBe('busy')
    expect(callReducer(ringing, { type: 'RING_TIMEOUT' }).endReason).toBe('missed')
  })
  it('connection failure moves to failed (no silent fail)', () => {
    const s = run([{ type: 'START_OUTGOING', callId: 'c1', kind: 'audio', peer }, { type: 'REMOTE_ACCEPTED' }, { type: 'CONNECTION_FAILED' }])
    expect(s).toMatchObject({ phase: 'failed', endReason: 'failed' })
  })
  it('ignores a second call while busy', () => {
    const s = run([{ type: 'START_OUTGOING', callId: 'c1', kind: 'audio', peer }, { type: 'INCOMING', callId: 'c2', kind: 'video', peer }])
    expect(s.callId).toBe('c1')
  })
})

describe('callReducer — incoming and controls', () => {
  it('accept → connecting; decline → ended; caller cancels → missed', () => {
    const inc = run([{ type: 'INCOMING', callId: 'c9', kind: 'audio', peer }])
    expect(inc.phase).toBe('incoming')
    expect(callReducer(inc, { type: 'ACCEPT' }).phase).toBe('connecting')
    expect(callReducer(inc, { type: 'DECLINE' })).toMatchObject({ phase: 'ended', endReason: 'declined' })
    expect(callReducer(inc, { type: 'REMOTE_ENDED' }).endReason).toBe('missed')
  })
  it('toggles mic; camera only for video', () => {
    const audio = run([{ type: 'START_OUTGOING', callId: 'c1', kind: 'audio', peer }, { type: 'TOGGLE_MIC' }, { type: 'TOGGLE_CAM' }])
    expect(audio).toMatchObject({ micOn: false, camOn: false })
    const video = run([{ type: 'START_OUTGOING', callId: 'c1', kind: 'video', peer }, { type: 'TOGGLE_CAM' }])
    expect(video.camOn).toBe(false)
  })
  it('reset returns to idle', () => {
    expect(run([{ type: 'INCOMING', callId: 'c', kind: 'audio', peer }, { type: 'RESET' }])).toEqual(initialCallState)
  })
})

describe('status + history helpers', () => {
  it('maps end reasons to Firestore statuses', () => {
    expect(statusForEnd('cancelled', false)).toBe('cancelled')
    expect(statusForEnd('hangup', true)).toBe('ended')
    expect(statusForEnd('declined', false)).toBe('declined')
    expect(statusForEnd('failed', false)).toBe('failed')
  })
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('00:00')
    expect(formatDuration(65)).toBe('01:05')
    expect(formatDuration(3725)).toBe('1:02:05')
  })
  const call = (o: Partial<CallRecord>): CallRecord => ({
    id: 'x', callerId: 'a', calleeId: 'b', callerName: 'An', calleeName: 'Bình', participants: ['a', 'b'], kind: 'audio', status: 'ended', createdAt: 1000, ...o,
  })
  it('declined/missed/cancelled calls count as missed for the callee only', () => {
    expect(isMissedFor(call({ status: 'declined' }), 'b')).toBe(true)
    expect(isMissedFor(call({ status: 'cancelled' }), 'b')).toBe(true)
    expect(isMissedFor(call({ status: 'declined' }), 'a')).toBe(false)
    expect(isMissedFor(call({ status: 'ended', connectedAt: 1 }), 'b')).toBe(false)
    expect(countMissedSince([call({ status: 'missed', createdAt: 5 }), call({ status: 'missed', createdAt: 50 })], 'b', 10)).toBe(1)
  })
  it('builds history entries with labels and durations', () => {
    expect(toHistoryEntry(call({ status: 'declined' }), 'b')).toMatchObject({ missed: true, outgoing: false, label: 'Cuộc gọi nhỡ (đã từ chối)', peerName: 'An' })
    expect(toHistoryEntry(call({ status: 'declined' }), 'a')).toMatchObject({ missed: false, outgoing: true, label: 'Bị từ chối' })
    expect(toHistoryEntry(call({ status: 'ended', connectedAt: 1000, endedAt: 66_000 }), 'a').label).toBe('Cuộc gọi đi · 01:05')
    expect(toHistoryEntry(call({ status: 'failed' }), 'a').label).toBe('Kết nối thất bại')
  })
  it('detects stale ringing calls', () => {
    expect(isStaleRinging({ status: 'ringing', createdAt: 0 }, 60_000)).toBe(true)
    expect(isStaleRinging({ status: 'ringing', createdAt: 0 }, 10_000)).toBe(false)
  })
})
