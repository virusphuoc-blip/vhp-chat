import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { getFirebase } from '../lib/firebase'
import { CallSession, setCallStatus } from '../lib/webrtc'
import { callReducer, initialCallState, isActivePhase, isStaleRinging, statusForEnd, type CallEvent, type CallState, type Peer } from '../lib/callLogic'
import type { CallKind, CallRecord, CallStatus } from '../lib/types'
import { startRingtone, stopRingtone } from '../lib/ringtone'

interface CallValue {
  state: CallState
  localStream: MediaStream | null
  remoteStream: MediaStream | null
  startCall: (peer: Peer, kind: CallKind) => Promise<void>
  accept: () => Promise<void>
  decline: () => void
  hangup: () => void
  toggleMic: () => void
  toggleCam: () => void
  dismiss: () => void
}

const CallContext = createContext<CallValue | null>(null)

export function CallProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth()
  const uid = user!.uid
  const [state, dispatchRaw] = useReducer(callReducer, initialCallState)
  const stateRef = useRef(state)
  const sessionRef = useRef<CallSession | null>(null)
  const offerRef = useRef<RTCSessionDescriptionInit | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)

  const dispatch = useCallback((e: CallEvent) => {
    stateRef.current = callReducer(stateRef.current, e)
    dispatchRaw(e)
  }, [])

  const closeSession = useCallback((status?: CallStatus) => {
    const s = sessionRef.current
    sessionRef.current = null
    void s?.close(status)
  }, [])

  const onRemoteStatus = useCallback(
    (status: CallStatus) => {
      const st = stateRef.current
      if (!isActivePhase(st.phase)) return
      if (st.direction === 'outgoing') {
        if (status === 'declined') {
          dispatch({ type: 'REMOTE_DECLINED' })
          closeSession()
        } else if (status === 'busy') {
          dispatch({ type: 'REMOTE_BUSY' })
          closeSession()
        } else if (status === 'ended' || status === 'failed') {
          dispatch({ type: 'REMOTE_ENDED' })
          closeSession()
        }
      } else if (status === 'ended' || status === 'cancelled' || status === 'failed' || status === 'missed') {
        dispatch({ type: 'REMOTE_ENDED' })
        closeSession()
      }
    },
    [dispatch, closeSession],
  )

  const makeSession = useCallback(
    (callId: string, role: 'caller' | 'callee', kind: CallKind) =>
      new CallSession(callId, role, kind, {
        onLocalStream: setLocalStream,
        onRemoteStream: (s) => setRemoteStream(new MediaStream(s.getTracks())),
        onRemoteAccepted: () => dispatch({ type: 'REMOTE_ACCEPTED' }),
        onConnected: () => {
          dispatch({ type: 'CONNECTED', at: Date.now() })
          if (role === 'caller') void sessionRef.current?.markConnected()
        },
        onFailed: () => {
          const st = stateRef.current
          if (st.phase !== 'connecting' && st.phase !== 'connected') return
          dispatch({ type: 'CONNECTION_FAILED' })
          closeSession('failed')
        },
        onRemoteStatus,
        onRingTimeout: () => {
          dispatch({ type: 'RING_TIMEOUT' })
          closeSession('missed')
        },
        onMediaWarning: (message) => dispatch({ type: 'MEDIA_WARNING', message }),
      }),
    [dispatch, closeSession, onRemoteStatus],
  )

  // Incoming calls.
  useEffect(() => {
    const { db } = getFirebase()
    const q = query(collection(db, 'calls'), where('calleeId', '==', uid), where('status', '==', 'ringing'))
    return onSnapshot(
      q,
      (snap) => {
        const ringing = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CallRecord & { offer?: RTCSessionDescriptionInit })
        const st = stateRef.current
        // Caller cancelled while we were ringing.
        if (st.phase === 'incoming' && !ringing.some((c) => c.id === st.callId)) {
          dispatch({ type: 'REMOTE_ENDED' })
          stopRingtone()
        }
        for (const call of ringing) {
          if (isStaleRinging(call)) {
            void setCallStatus(call.id, 'missed')
            continue
          }
          if (call.id === stateRef.current.callId) continue
          if (isActivePhase(stateRef.current.phase)) {
            void setCallStatus(call.id, 'busy')
            continue
          }
          offerRef.current = call.offer ?? null
          dispatch({
            type: 'INCOMING',
            callId: call.id,
            kind: call.kind,
            peer: { uid: call.callerId, name: call.callerName, avatar: call.callerAvatar || '🙂' },
          })
        }
      },
      (e) => console.warn('incoming listener', e),
    )
  }, [uid, dispatch])

  // Ringtone for incoming calls; auto-miss after the ring timeout.
  useEffect(() => {
    if (state.phase !== 'incoming') {
      stopRingtone()
      return
    }
    startRingtone()
    const callId = state.callId
    const t = window.setTimeout(() => {
      if (stateRef.current.phase === 'incoming' && stateRef.current.callId === callId) {
        dispatch({ type: 'RING_TIMEOUT' })
        if (callId) void setCallStatus(callId, 'missed')
      }
    }, 45_000)
    return () => {
      clearTimeout(t)
      stopRingtone()
    }
  }, [state.phase, state.callId, dispatch])

  const startCall = useCallback(
    async (peer: Peer, kind: CallKind) => {
      if (isActivePhase(stateRef.current.phase)) return
      const callId = CallSession.newCallId()
      dispatch({ type: 'START_OUTGOING', callId, kind, peer })
      setRemoteStream(null)
      const session = makeSession(callId, 'caller', kind)
      sessionRef.current = session
      try {
        await session.start({
          callerId: uid,
          calleeId: peer.uid,
          callerName: profile?.displayName ?? 'Người gọi',
          calleeName: peer.name,
          callerAvatar: profile?.avatar ?? '🙂',
          calleeAvatar: peer.avatar,
          participants: [uid, peer.uid],
          kind,
        })
      } catch (e) {
        console.warn('start call failed', e)
        dispatch({ type: 'MEDIA_WARNING', message: 'Không thể bắt đầu cuộc gọi. Kiểm tra kết nối mạng.' })
        dispatch({ type: 'HANGUP' })
        closeSession()
      }
    },
    [uid, profile, dispatch, makeSession, closeSession],
  )

  const accept = useCallback(async () => {
    const st = stateRef.current
    if (st.phase !== 'incoming' || !st.callId) return
    stopRingtone()
    dispatch({ type: 'ACCEPT' })
    setRemoteStream(null)
    const session = makeSession(st.callId, 'callee', st.kind)
    sessionRef.current = session
    try {
      if (!offerRef.current) throw new Error('missing offer')
      await session.accept(offerRef.current)
    } catch (e) {
      console.warn('accept failed', e)
      dispatch({ type: 'CONNECTION_FAILED' })
      closeSession('failed')
    }
  }, [dispatch, makeSession, closeSession])

  const decline = useCallback(() => {
    const st = stateRef.current
    if (st.phase !== 'incoming' || !st.callId) return
    stopRingtone()
    dispatch({ type: 'DECLINE' })
    void setCallStatus(st.callId, 'declined')
  }, [dispatch])

  const hangup = useCallback(() => {
    const st = stateRef.current
    if (st.phase === 'incoming') return decline()
    const wasConnected = st.phase === 'connected'
    const next = callReducer(st, { type: 'HANGUP' })
    dispatch({ type: 'HANGUP' })
    if (st.phase === 'failed') return closeSession()
    if (next.endReason) closeSession(statusForEnd(next.endReason, wasConnected))
  }, [dispatch, closeSession, decline])

  const toggleMic = useCallback(() => {
    dispatch({ type: 'TOGGLE_MIC' })
    sessionRef.current?.setMic(stateRef.current.micOn)
  }, [dispatch])

  const toggleCam = useCallback(() => {
    dispatch({ type: 'TOGGLE_CAM' })
    sessionRef.current?.setCam(stateRef.current.camOn)
  }, [dispatch])

  const dismiss = useCallback(() => {
    closeSession()
    setRemoteStream(null)
    dispatch({ type: 'RESET' })
  }, [dispatch, closeSession])

  // Auto-dismiss the "call ended" screen.
  useEffect(() => {
    if (state.phase !== 'ended') return
    const t = window.setTimeout(dismiss, 2500)
    return () => clearTimeout(t)
  }, [state.phase, dismiss])

  // End the call if the tab is closed.
  useEffect(() => {
    const onUnload = () => {
      const st = stateRef.current
      if (!st.callId || !isActivePhase(st.phase)) return
      void setCallStatus(st.callId, st.phase === 'connected' ? 'ended' : st.direction === 'incoming' ? 'declined' : 'cancelled')
    }
    window.addEventListener('pagehide', onUnload)
    return () => window.removeEventListener('pagehide', onUnload)
  }, [])

  const value = useMemo(
    () => ({ state, localStream, remoteStream, startCall, accept, decline, hangup, toggleMic, toggleCam, dismiss }),
    [state, localStream, remoteStream, startCall, accept, decline, hangup, toggleMic, toggleCam, dismiss],
  )
  return <CallContext.Provider value={value}>{children}</CallContext.Provider>
}

export function useCall(): CallValue {
  const v = useContext(CallContext)
  if (!v) throw new Error('useCall outside CallProvider')
  return v
}
