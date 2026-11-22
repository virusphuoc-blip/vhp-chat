import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import { getFirebase } from './firebase'
import { CONNECT_TIMEOUT_MS, RING_TIMEOUT_MS } from './callLogic'
import type { CallKind, CallRecord, CallStatus } from './types'

export const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
}

export interface SessionCallbacks {
  onLocalStream: (s: MediaStream | null) => void
  onRemoteStream: (s: MediaStream) => void
  onRemoteAccepted: () => void
  onConnected: () => void
  onFailed: () => void
  onRemoteStatus: (status: CallStatus) => void
  onRingTimeout: () => void
  onMediaWarning: (msg: string) => void
}

async function getMedia(kind: CallKind, warn: (m: string) => void): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    warn('Trình duyệt không hỗ trợ micro/camera. Bạn vẫn có thể nghe/xem người kia.')
    return null
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' ? { facingMode: 'user' } : false })
  } catch {
    if (kind === 'video') {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true })
        warn('Không mở được camera — chỉ dùng micro.')
        return s
      } catch {
        /* fall through */
      }
    }
    warn('Không truy cập được micro/camera (chưa cấp quyền hoặc không có thiết bị).')
    return null
  }
}

/** One 1-1 WebRTC call, signaled through Firestore `calls/{id}`. */
export class CallSession {
  readonly callId: string
  readonly role: 'caller' | 'callee'
  readonly kind: CallKind
  private pc: RTCPeerConnection | null = null
  private local: MediaStream | null = null
  private unsubs: Unsubscribe[] = []
  private timers: number[] = []
  private connected = false
  private closed = false
  private cb: SessionCallbacks

  constructor(callId: string, role: 'caller' | 'callee', kind: CallKind, cb: SessionCallbacks) {
    this.callId = callId
    this.role = role
    this.kind = kind
    this.cb = cb
  }

  static newCallId(): string {
    return doc(collection(getFirebase().db, 'calls')).id
  }

  private get ref() {
    return doc(getFirebase().db, 'calls', this.callId)
  }

  private setupPeer(): RTCPeerConnection {
    const pc = new RTCPeerConnection(ICE_SERVERS)
    this.pc = pc
    if (this.local) {
      this.local.getTracks().forEach((t) => pc.addTrack(t, this.local!))
      if (this.kind === 'video' && this.local.getVideoTracks().length === 0) pc.addTransceiver('video', { direction: 'recvonly' })
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' })
      if (this.kind === 'video') pc.addTransceiver('video', { direction: 'recvonly' })
    }
    const remote = new MediaStream()
    pc.ontrack = (e) => {
      e.streams[0]?.getTracks().forEach((t) => remote.addTrack(t))
      if (!e.streams[0]) remote.addTrack(e.track)
      this.cb.onRemoteStream(remote)
    }
    const mySide = this.role === 'caller' ? 'callerCandidates' : 'calleeCandidates'
    pc.onicecandidate = (e) => {
      if (e.candidate && !this.closed) void addDoc(collection(this.ref, mySide), e.candidate.toJSON()).catch(() => {})
    }
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState
      if (st === 'connected' && !this.connected) {
        this.connected = true
        this.cb.onConnected()
      } else if (st === 'failed') {
        this.cb.onFailed()
      }
    }
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') this.cb.onFailed()
    }
    return pc
  }

  private listenRemoteCandidates() {
    const otherSide = this.role === 'caller' ? 'calleeCandidates' : 'callerCandidates'
    this.unsubs.push(
      onSnapshot(collection(this.ref, otherSide), (snap) => {
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'added' && this.pc && !this.closed) {
            void this.pc.addIceCandidate(new RTCIceCandidate(ch.doc.data() as RTCIceCandidateInit)).catch(() => {})
          }
        })
      }),
    )
  }

  private startConnectTimer() {
    this.timers.push(
      window.setTimeout(() => {
        if (!this.connected && !this.closed) this.cb.onFailed()
      }, CONNECT_TIMEOUT_MS),
    )
  }

  /** Caller: get media, create the call doc with an SDP offer and wait for the answer. */
  async start(record: Omit<CallRecord, 'id' | 'status' | 'createdAt'>): Promise<void> {
    this.local = await getMedia(this.kind, this.cb.onMediaWarning)
    this.cb.onLocalStream(this.local)
    if (this.closed) return
    const pc = this.setupPeer()
    const offer = await pc.createOffer()
    // Create the call doc before ICE gathering starts so candidate writes pass the rules.
    await setDoc(this.ref, {
      ...record,
      status: 'ringing',
      createdAt: Date.now(),
      offer: { type: offer.type, sdp: offer.sdp },
    })
    if (this.closed) return
    this.listenRemoteCandidates()
    await pc.setLocalDescription(offer)
    let answered = false
    this.unsubs.push(
      onSnapshot(this.ref, (snap) => {
        const data = snap.data()
        if (!data || this.closed) return
        if (data.answer && !answered && pc.signalingState === 'have-local-offer') {
          answered = true
          void pc.setRemoteDescription(new RTCSessionDescription(data.answer)).catch(() => this.cb.onFailed())
          this.cb.onRemoteAccepted()
          this.startConnectTimer()
        }
        this.cb.onRemoteStatus(data.status as CallStatus)
      }),
    )
    this.timers.push(
      window.setTimeout(() => {
        if (!answered && !this.closed) this.cb.onRingTimeout()
      }, RING_TIMEOUT_MS),
    )
  }

  /** Callee: get media, answer the stored offer. */
  async accept(offer: RTCSessionDescriptionInit): Promise<void> {
    this.local = await getMedia(this.kind, this.cb.onMediaWarning)
    this.cb.onLocalStream(this.local)
    if (this.closed) return
    const pc = this.setupPeer()
    this.listenRemoteCandidates()
    await pc.setRemoteDescription(new RTCSessionDescription(offer))
    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)
    await updateDoc(this.ref, { answer: { type: answer.type, sdp: answer.sdp }, status: 'accepted', answeredAt: Date.now() })
    this.unsubs.push(
      onSnapshot(this.ref, (snap) => {
        const data = snap.data()
        if (data && !this.closed) this.cb.onRemoteStatus(data.status as CallStatus)
      }),
    )
    this.startConnectTimer()
  }

  watchRemote(onStatus: (s: CallStatus) => void) {
    this.unsubs.push(
      onSnapshot(this.ref, (snap) => {
        const data = snap.data()
        if (data && !this.closed) onStatus(data.status as CallStatus)
      }),
    )
  }

  setMic(on: boolean) {
    this.local?.getAudioTracks().forEach((t) => (t.enabled = on))
  }

  setCam(on: boolean) {
    this.local?.getVideoTracks().forEach((t) => (t.enabled = on))
  }

  async markConnected() {
    await updateDoc(this.ref, { status: 'connected', connectedAt: Date.now() }).catch(() => {})
  }

  /** Write the final status (if any) and release everything. */
  async close(finalStatus?: CallStatus) {
    if (this.closed) return
    this.closed = true
    this.timers.forEach((t) => clearTimeout(t))
    this.unsubs.forEach((u) => u())
    this.local?.getTracks().forEach((t) => t.stop())
    this.cb.onLocalStream(null)
    try {
      this.pc?.close()
    } catch {
      /* ignore */
    }
    this.pc = null
    if (finalStatus) await updateDoc(this.ref, { status: finalStatus, endedAt: Date.now() }).catch(() => {})
  }
}

export async function setCallStatus(callId: string, status: CallStatus): Promise<void> {
  await updateDoc(doc(getFirebase().db, 'calls', callId), { status, endedAt: Date.now() }).catch(() => {})
}
