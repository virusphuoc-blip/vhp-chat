import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { listenContacts, listenMyCalls, listenMyChats, listenUsers } from '../lib/db'
import { cacheChats, cacheUsers, cachedChats, cachedUsers } from '../lib/cache'
import { sortChats, totalUnread } from '../lib/chatLogic'
import { countMissedSince, sortCalls } from '../lib/callLogic'
import type { CallRecord, Chat, UserProfile } from '../lib/types'

interface DataValue {
  chats: Chat[]
  chatsLoaded: boolean
  contacts: string[]
  users: Record<string, UserProfile>
  calls: CallRecord[]
  unreadTotal: number
  missedCalls: number
  markCallsSeen: () => void
  online: boolean
}

const DataContext = createContext<DataValue | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user!.uid
  const [chats, setChats] = useState<Chat[]>(() => cachedChats(uid))
  const [chatsLoaded, setChatsLoaded] = useState(false)
  const [contacts, setContacts] = useState<string[]>([])
  const [users, setUsers] = useState<Record<string, UserProfile>>(() => cachedUsers(uid))
  const [calls, setCalls] = useState<CallRecord[]>([])
  const [online, setOnline] = useState(() => navigator.onLine)
  const seenKey = `vhp-calls-seen:${uid}`
  const [callsSeenAt, setCallsSeenAt] = useState(() => Number(localStorage.getItem(seenKey) || 0))

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  useEffect(() => {
    const u1 = listenMyChats(uid, (c) => {
      const sorted = sortChats(c)
      setChats(sorted)
      setChatsLoaded(true)
      cacheChats(uid, sorted)
    })
    const u2 = listenContacts(uid, setContacts)
    const u3 = listenMyCalls(uid, (c) => setCalls(sortCalls(c)))
    return () => {
      u1()
      u2()
      u3()
    }
  }, [uid])

  const memberKey = useMemo(() => {
    const set = new Set<string>(contacts)
    chats.forEach((c) => c.members.forEach((m) => set.add(m)))
    set.add(uid)
    return [...set].sort().join(',')
  }, [chats, contacts, uid])

  useEffect(() => {
    return listenUsers(memberKey.split(','), (u) => {
      setUsers(u)
      cacheUsers(uid, u)
    })
  }, [memberKey, uid])

  const markCallsSeen = useCallback(() => {
    const now = Date.now()
    localStorage.setItem(seenKey, String(now))
    setCallsSeenAt(now)
  }, [seenKey])

  const value = useMemo<DataValue>(
    () => ({
      chats,
      chatsLoaded,
      contacts,
      users,
      calls,
      unreadTotal: totalUnread(chats, uid),
      missedCalls: countMissedSince(calls, uid, callsSeenAt),
      markCallsSeen,
      online,
    }),
    [chats, chatsLoaded, contacts, users, calls, uid, callsSeenAt, markCallsSeen, online],
  )
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataValue {
  const v = useContext(DataContext)
  if (!v) throw new Error('useData outside DataProvider')
  return v
}
