import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCall } from '../context/CallContext'
import { useAuth } from '../context/AuthContext'
import { endMessage, formatDuration, phaseLabel } from '../lib/callLogic'
import { createMeeting, openDirectChat, sendMessage } from '../lib/db'
import Avatar from './Avatar'
import Icon from './Icon'
import Footer from './Footer'

function Video({ stream, muted, className }: { stream: MediaStream | null; muted?: boolean; className: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />
}

function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream
  }, [stream])
  return <audio ref={ref} autoPlay />
}

function Timer({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return <span data-testid="call-timer">{formatDuration((now - since) / 1000)}</span>
}

function RoundButton({ label, icon, onClick, tone = 'gray', active = true }: { label: string; icon: Parameters<typeof Icon>[0]['name']; onClick: () => void; tone?: 'gray' | 'red' | 'green'; active?: boolean }) {
  const colors = {
    gray: active ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-gray-900',
    red: 'bg-red-500 hover:bg-red-600',
    green: 'bg-brand-500 hover:bg-brand-600',
  }[tone]
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1 text-xs text-white" aria-label={label}>
      <span className={`flex h-14 w-14 items-center justify-center rounded-full ${colors}`}>
        <Icon name={icon} className="h-6 w-6" />
      </span>
      {label}
    </button>
  )
}

export default function CallScreen() {
  const { state, localStream, remoteStream, accept, decline, hangup, toggleMic, toggleCam, dismiss } = useCall()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const { phase, peer, kind } = state
  const isVideo = kind === 'video'
  const showRemoteVideo = isVideo && phase === 'connected' && remoteStream && remoteStream.getVideoTracks().length > 0

  const startMeetingInstead = async () => {
    if (!user || !profile || !peer) return
    setBusy(true)
    try {
      const meetingId = await createMeeting({ uid: user.uid, displayName: profile.displayName }, `Cuộc gọi với ${peer.name}`)
      const chatId = await openDirectChat(user.uid, peer.uid)
      await sendMessage(
        { id: chatId, members: [user.uid, peer.uid] } as Parameters<typeof sendMessage>[0],
        { uid: user.uid, displayName: profile.displayName },
        { type: 'meeting', text: 'Mời bạn vào cuộc họp nhóm', meetingId },
      )
      dismiss()
      navigate(`/m/${meetingId}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gradient-to-b from-side to-black text-white" data-testid="call-screen" role="dialog" aria-label="Cuộc gọi">
      <RemoteAudio stream={!isVideo ? remoteStream : null} />
      {showRemoteVideo && <Video stream={remoteStream} className="absolute inset-0 h-full w-full object-cover" />}
      <div className="relative flex flex-1 flex-col items-center px-6 pt-14 text-center">
        {!showRemoteVideo && <Avatar emoji={peer?.avatar} size="xl" />}
        <h2 className="mt-4 text-2xl font-semibold drop-shadow">{peer?.name}</h2>
        <p className="mt-1 text-sm text-white/80" data-testid="call-status">
          {phase === 'connected' && state.connectedAt ? <Timer since={state.connectedAt} /> : phase === 'ended' ? endMessage(state.endReason) : phaseLabel(state)}
        </p>
        <p className="mt-1 text-xs text-white/60">{isVideo ? 'Cuộc gọi video' : 'Cuộc gọi thoại'}</p>
        {state.notice && <p className="mt-3 rounded-lg bg-amber-500/20 px-3 py-2 text-xs text-amber-100">{state.notice}</p>}
        {phase === 'failed' && (
          <div className="mt-6 max-w-sm rounded-2xl bg-white/10 p-4 text-sm" role="alert" data-testid="call-failed">
            <p className="font-semibold text-amber-300">Không thể kết nối trực tiếp</p>
            <p className="mt-1 text-white/80">
              Mạng của bạn hoặc người kia đang chặn kết nối ngang hàng (NAT nghiêm ngặt) và phiên bản này chưa có máy chủ chuyển tiếp TURN. Hãy chuyển sang
              họp nhóm — vẫn miễn phí và hoạt động trên mọi mạng.
            </p>
            <div className="mt-3 flex gap-2">
              <button className="btn-primary flex-1" onClick={() => void startMeetingInstead()} disabled={busy}>
                Mở họp nhóm
              </button>
              <button className="btn flex-1 bg-white/15 text-white" onClick={dismiss}>
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>
      {isVideo && localStream && phase !== 'ended' && (
        <Video stream={localStream} muted className={`absolute right-4 top-4 h-36 w-24 rounded-xl border border-white/30 bg-black object-cover ${state.camOn ? '' : 'opacity-0'}`} />
      )}
      <div className="relative flex justify-center gap-6 pb-6">
        {phase === 'incoming' ? (
          <>
            <RoundButton label="Từ chối" icon="hangup" tone="red" onClick={decline} />
            <RoundButton label="Trả lời" icon={isVideo ? 'video' : 'phone'} tone="green" onClick={() => void accept()} />
          </>
        ) : phase === 'outgoing' || phase === 'connecting' || phase === 'connected' ? (
          <>
            <RoundButton label={state.micOn ? 'Tắt mic' : 'Bật mic'} icon={state.micOn ? 'mic' : 'micOff'} onClick={toggleMic} active={state.micOn} />
            {isVideo && <RoundButton label={state.camOn ? 'Tắt camera' : 'Bật camera'} icon={state.camOn ? 'cam' : 'camOff'} onClick={toggleCam} active={state.camOn} />}
            <RoundButton label="Kết thúc" icon="hangup" tone="red" onClick={hangup} />
          </>
        ) : phase === 'ended' ? (
          <button className="btn bg-white/15 text-white" onClick={dismiss}>
            Đóng
          </button>
        ) : null}
      </div>
      <Footer dark />
    </div>
  )
}
