import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useCall } from '../context/CallContext'
import { toHistoryEntry } from '../lib/callLogic'
import { formatDay, formatTime } from '../lib/chatLogic'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import Footer from '../components/Footer'

export default function CallsPage() {
  const { user } = useAuth()
  const { calls, users, markCallsSeen, missedCalls } = useData()
  const { startCall } = useCall()
  const uid = user!.uid

  useEffect(() => {
    if (missedCalls > 0) markCallsSeen()
  }, [missedCalls, markCallsSeen])

  const entries = calls.filter((c) => c.status !== 'ringing' && c.status !== 'accepted').map((c) => toHistoryEntry(c, uid))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="px-4 pb-2 pt-4">
        <h1 className="text-xl font-bold">Lịch sử cuộc gọi</h1>
      </header>
      <ul className="flex-1 divide-y overflow-y-auto px-4" data-testid="call-history">
        {entries.length === 0 && <li className="py-10 text-center text-sm text-gray-500">Chưa có cuộc gọi nào.</li>}
        {entries.map((e) => {
          const peer = users[e.peerUid]
          return (
            <li key={e.id} className="flex items-center gap-3 py-2.5" data-testid={e.missed ? 'call-missed' : 'call-entry'}>
              <Avatar emoji={peer?.avatar ?? e.peerAvatar} size="sm" />
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-semibold ${e.missed ? 'text-red-600' : ''}`}>{peer?.displayName ?? e.peerName}</p>
                <p className={`flex items-center gap-1 text-xs ${e.missed ? 'text-red-500' : 'text-gray-500'}`}>
                  <Icon name={e.outgoing ? 'arrowOut' : 'arrowIn'} className="h-3.5 w-3.5" />
                  <Icon name={e.kind === 'video' ? 'video' : 'phone'} className="h-3.5 w-3.5" />
                  <span className="truncate">{e.label}</span>
                </p>
              </div>
              <span className="shrink-0 text-right text-[11px] text-gray-400">
                {formatDay(e.at)}
                <br />
                {formatTime(e.at)}
              </span>
              <button
                className="rounded-full p-2 text-brand-700 hover:bg-gray-100"
                aria-label={`Gọi lại ${e.peerName}`}
                onClick={() => void startCall({ uid: e.peerUid, name: peer?.displayName ?? e.peerName, avatar: peer?.avatar ?? e.peerAvatar }, e.kind)}
              >
                <Icon name={e.kind === 'video' ? 'video' : 'phone'} />
              </button>
            </li>
          )
        })}
      </ul>
      <Footer />
    </div>
  )
}
