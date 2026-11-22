import type { User } from 'firebase/auth'
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore'
import { getFirebase } from './firebase'
import { addMembers, directChatId, messagePreview, removeMember, searchKey, sortedPair, unreadUpdates } from './chatLogic'
import type { CallRecord, Chat, Meeting, Message, MessageType, UserProfile } from './types'
import { randomId } from './ids'

const db = () => getFirebase().db

const withId = <T>(id: string, data: DocumentData) => ({ id, ...data }) as T

// ---------------- Users / presence ----------------

export const DEFAULT_AVATAR = '🙂'

export async function ensureProfile(user: User, preferredName?: string): Promise<UserProfile> {
  const ref = doc(db(), 'users', user.uid)
  const snap = await getDoc(ref)
  if (snap.exists()) return snap.data() as UserProfile
  const email = user.email ?? ''
  const displayName = (preferredName || user.displayName || email.split('@')[0] || 'Người dùng').slice(0, 60)
  const profile: UserProfile = {
    uid: user.uid,
    displayName,
    displayNameLower: displayName.toLowerCase(),
    email,
    emailLower: email.toLowerCase(),
    avatar: DEFAULT_AVATAR,
    online: true,
    lastActive: Date.now(),
    createdAt: Date.now(),
    locked: false,
    deleted: false,
  }
  await setDoc(ref, profile)
  return profile
}

export function listenProfile(uid: string, cb: (p: UserProfile | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db(), 'users', uid),
    (s) => cb(s.exists() ? (s.data() as UserProfile) : null),
    () => cb(null),
  )
}

export async function setPresence(uid: string, online: boolean): Promise<void> {
  await updateDoc(doc(db(), 'users', uid), { online, lastActive: Date.now() })
}

export async function updateMyProfile(uid: string, data: { displayName: string; avatar: string }): Promise<void> {
  const displayName = data.displayName.trim().slice(0, 60)
  if (!displayName) throw new Error('Tên hiển thị không được để trống')
  await updateDoc(doc(db(), 'users', uid), { displayName, displayNameLower: displayName.toLowerCase(), avatar: data.avatar })
}

export async function searchUsers(q: string, myUid: string): Promise<UserProfile[]> {
  const key = searchKey(q)
  if (key.length < 2) return []
  const users = collection(db(), 'users')
  const [byName, byEmail] = await Promise.all([
    getDocs(query(users, where('displayNameLower', '>=', key), where('displayNameLower', '<=', key + '\uf8ff'), limit(20))),
    getDocs(query(users, where('emailLower', '>=', key), where('emailLower', '<=', key + '\uf8ff'), limit(20))),
  ])
  const map = new Map<string, UserProfile>()
  for (const d of [...byName.docs, ...byEmail.docs]) {
    const u = d.data() as UserProfile
    if (u.uid !== myUid && !u.deleted) map.set(u.uid, u)
  }
  return [...map.values()]
}

/** Live profiles for a set of uids (chunked `in` queries of 30). */
export function listenUsers(uids: string[], cb: (users: Record<string, UserProfile>) => void): Unsubscribe {
  const unique = [...new Set(uids)].filter(Boolean)
  if (unique.length === 0) {
    cb({})
    return () => {}
  }
  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += 30) chunks.push(unique.slice(i, i + 30))
  const parts: Record<string, UserProfile>[] = chunks.map(() => ({}))
  const unsubs = chunks.map((chunk, i) =>
    onSnapshot(query(collection(db(), 'users'), where(documentId(), 'in', chunk)), (snap) => {
      const part: Record<string, UserProfile> = {}
      snap.forEach((d) => (part[d.id] = d.data() as UserProfile))
      parts[i] = part
      cb(Object.assign({}, ...parts))
    }),
  )
  return () => unsubs.forEach((u) => u())
}

// ---------------- Contacts ----------------

export function listenContacts(uid: string, cb: (uids: string[]) => void): Unsubscribe {
  return onSnapshot(collection(db(), 'users', uid, 'contacts'), (snap) => cb(snap.docs.map((d) => d.id)))
}

export async function addContact(me: string, other: string): Promise<void> {
  const batch = writeBatch(db())
  const now = Date.now()
  batch.set(doc(db(), 'users', me, 'contacts', other), { uid: other, addedAt: now })
  batch.set(doc(db(), 'users', other, 'contacts', me), { uid: me, addedAt: now })
  await batch.commit()
}

export async function removeContact(me: string, other: string): Promise<void> {
  const batch = writeBatch(db())
  batch.delete(doc(db(), 'users', me, 'contacts', other))
  batch.delete(doc(db(), 'users', other, 'contacts', me))
  await batch.commit()
}

// ---------------- Chats ----------------

export function listenMyChats(uid: string, cb: (chats: Chat[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'chats'), where('members', 'array-contains', uid)),
    (snap) => cb(snap.docs.map((d) => withId<Chat>(d.id, d.data()))),
    (e) => onError?.(e),
  )
}

export function listenChat(chatId: string, cb: (chat: Chat | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db(), 'chats', chatId),
    (s) => cb(s.exists() ? withId<Chat>(s.id, s.data()) : null),
    () => cb(null),
  )
}

export async function openDirectChat(me: string, other: string): Promise<string> {
  const id = directChatId(me, other)
  const ref = doc(db(), 'chats', id)
  let exists = false
  try {
    exists = (await getDoc(ref)).exists()
  } catch {
    exists = false // not readable yet = does not exist for us
  }
  if (!exists) {
    const now = Date.now()
    await setDoc(ref, {
      type: 'direct',
      members: sortedPair(me, other),
      admins: [],
      createdBy: me,
      createdAt: now,
      updatedAt: now,
      lastMessage: null,
      unread: {},
    })
  }
  return id
}

export async function createGroup(me: string, name: string, memberUids: string[]): Promise<string> {
  const trimmed = name.trim().slice(0, 80)
  if (!trimmed) throw new Error('Vui lòng đặt tên nhóm')
  const id = randomId(20)
  const now = Date.now()
  await setDoc(doc(db(), 'chats', id), {
    type: 'group',
    name: trimmed,
    avatar: '👥',
    members: addMembers([me], memberUids),
    admins: [me],
    createdBy: me,
    createdAt: now,
    updatedAt: now,
    lastMessage: null,
    unread: {},
  })
  return id
}

export async function renameGroup(chatId: string, name: string): Promise<void> {
  const trimmed = name.trim().slice(0, 80)
  if (!trimmed) throw new Error('Tên nhóm không được để trống')
  await updateDoc(doc(db(), 'chats', chatId), { name: trimmed })
}

export async function addGroupMembers(chat: Chat, uids: string[]): Promise<void> {
  await updateDoc(doc(db(), 'chats', chat.id), { members: addMembers(chat.members, uids) })
}

export async function removeGroupMember(chat: Chat, uid: string): Promise<void> {
  const next = removeMember(chat, uid)
  await updateDoc(doc(db(), 'chats', chat.id), { members: next.members, admins: next.admins })
}

export async function makeGroupAdmin(chat: Chat, uid: string): Promise<void> {
  await updateDoc(doc(db(), 'chats', chat.id), { admins: [...new Set([...chat.admins, uid])] })
}

export function listenMessages(chatId: string, cb: (msgs: Message[]) => void, onError?: (e: Error) => void, max = 150): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'chats', chatId, 'messages'), orderBy('createdAt'), limitToLast(max)),
    { includeMetadataChanges: true },
    (snap) =>
      cb(snap.docs.map((d) => ({ ...withId<Message>(d.id, d.data()), pending: d.metadata.hasPendingWrites }))),
    (e) => onError?.(e),
  )
}

export interface OutgoingMessage {
  type: MessageType
  text: string
  image?: string
  meetingId?: string
}

export async function sendMessage(chat: Chat, sender: { uid: string; displayName: string }, msg: OutgoingMessage): Promise<void> {
  const now = Date.now()
  const ref = doc(collection(db(), 'chats', chat.id, 'messages'))
  const data: Record<string, unknown> = {
    senderId: sender.uid,
    senderName: sender.displayName,
    type: msg.type,
    text: msg.text,
    createdAt: now,
  }
  if (msg.image) data.image = msg.image
  if (msg.meetingId) data.meetingId = msg.meetingId
  const batch = writeBatch(db())
  batch.set(ref, data)
  const chatUpdate: Record<string, unknown> = {
    lastMessage: { text: messagePreview(msg), senderId: sender.uid, senderName: sender.displayName, at: now },
    updatedAt: now,
  }
  for (const uid of unreadUpdates(chat.members, sender.uid)) chatUpdate[`unread.${uid}`] = increment(1)
  batch.update(doc(db(), 'chats', chat.id), chatUpdate)
  await batch.commit()
}

export async function markChatRead(chatId: string, uid: string): Promise<void> {
  await updateDoc(doc(db(), 'chats', chatId), { [`unread.${uid}`]: 0 })
}

async function deleteMessages(chatId: string): Promise<void> {
  for (;;) {
    const snap = await getDocs(query(collection(db(), 'chats', chatId, 'messages'), limit(400)))
    if (snap.empty) return
    const batch = writeBatch(db())
    snap.docs.forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
}

/** Delete a group and its messages (group admin or app admin). */
export async function disbandGroup(chatId: string): Promise<void> {
  await deleteMessages(chatId)
  await deleteDoc(doc(db(), 'chats', chatId))
}

// ---------------- Calls ----------------

export function listenMyCalls(uid: string, cb: (calls: CallRecord[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'calls'), where('participants', 'array-contains', uid), limit(300)),
    (snap) => cb(snap.docs.map((d) => withId<CallRecord>(d.id, d.data()))),
    () => cb([]),
  )
}

// ---------------- Meetings ----------------

export async function createMeeting(me: { uid: string; displayName: string }, name: string): Promise<string> {
  const trimmed = name.trim().slice(0, 80) || 'Cuộc họp'
  const id = randomId(12)
  await setDoc(doc(db(), 'meetings', id), { name: trimmed, createdBy: me.uid, createdByName: me.displayName, createdAt: Date.now() })
  return id
}

export async function getMeeting(id: string): Promise<Meeting | null> {
  try {
    const s = await getDoc(doc(db(), 'meetings', id))
    return s.exists() ? withId<Meeting>(s.id, s.data()) : null
  } catch {
    return null
  }
}

export function listenMyMeetings(uid: string, cb: (m: Meeting[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'meetings'), where('createdBy', '==', uid), limit(50)),
    (snap) => cb(snap.docs.map((d) => withId<Meeting>(d.id, d.data())).sort((a, b) => b.createdAt - a.createdAt)),
    () => cb([]),
  )
}

export async function deleteMeeting(id: string): Promise<void> {
  await deleteDoc(doc(db(), 'meetings', id))
}

// ---------------- Admin ----------------

export interface AdminStats {
  users: number
  messages: number
  calls: number
  meetings: number
  online: number
  newToday: number
}

export async function getAdminStats(now = Date.now()): Promise<AdminStats> {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const users = collection(db(), 'users')
  const count = async (q: Parameters<typeof getCountFromServer>[0]) => (await getCountFromServer(q)).data().count
  const [u, m, c, mt, on, nt] = await Promise.all([
    count(users),
    count(collectionGroup(db(), 'messages')),
    count(collection(db(), 'calls')),
    count(collection(db(), 'meetings')),
    count(query(users, where('lastActive', '>=', now - 150_000))),
    count(query(users, where('createdAt', '>=', start.getTime()))),
  ])
  return { users: u, messages: m, calls: c, meetings: mt, online: on, newToday: nt }
}

export async function adminListUsers(): Promise<UserProfile[]> {
  const snap = await getDocs(query(collection(db(), 'users'), limit(1000)))
  return snap.docs.map((d) => d.data() as UserProfile).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
}

export async function adminSetLocked(uid: string, locked: boolean): Promise<void> {
  await updateDoc(doc(db(), 'users', uid), { locked })
}

/** Remove a user's profile data and contacts, keep a locked tombstone so the account cannot come back. */
export async function adminDeleteUser(uid: string): Promise<void> {
  const contacts = await getDocs(collection(db(), 'users', uid, 'contacts'))
  const batch = writeBatch(db())
  contacts.docs.forEach((d) => {
    batch.delete(d.ref)
    batch.delete(doc(db(), 'users', d.id, 'contacts', uid))
  })
  batch.set(doc(db(), 'users', uid), {
    uid,
    displayName: 'Người dùng đã xoá',
    displayNameLower: '',
    email: '',
    emailLower: '',
    avatar: '🚫',
    online: false,
    lastActive: 0,
    createdAt: 0,
    locked: true,
    deleted: true,
  })
  await batch.commit()
}

export async function adminListGroups(): Promise<Chat[]> {
  const snap = await getDocs(query(collection(db(), 'chats'), where('type', '==', 'group'), limit(500)))
  return snap.docs.map((d) => withId<Chat>(d.id, d.data())).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
}
