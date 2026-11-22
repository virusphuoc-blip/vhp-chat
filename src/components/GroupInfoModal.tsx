import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { addGroupMembers, disbandGroup, makeGroupAdmin, removeGroupMember, renameGroup } from '../lib/db'
import { isGroupAdmin, isOnline } from '../lib/chatLogic'
import type { Chat } from '../lib/types'
import Modal from './Modal'
import Avatar from './Avatar'
import ContactPicker from './ContactPicker'

export default function GroupInfoModal({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const { user } = useAuth()
  const { users, contacts } = useData()
  const navigate = useNavigate()
  const uid = user!.uid
  const admin = isGroupAdmin(chat, uid)
  const [name, setName] = useState(chat.name ?? '')
  const [adding, setAdding] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const candidates = contacts.filter((c) => !chat.members.includes(c))

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Modal title="Thông tin nhóm" onClose={onClose}>
      {admin ? (
        <div className="flex gap-2">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Tên nhóm" />
          <button className="btn-ghost" onClick={() => void run(() => renameGroup(chat.id, name))} disabled={!name.trim() || name === chat.name}>
            Lưu
          </button>
        </div>
      ) : (
        <p className="text-lg font-semibold">{chat.name}</p>
      )}
      <p className="mb-2 mt-4 text-xs font-medium text-gray-600">Thành viên ({chat.members.length})</p>
      <ul className="divide-y rounded-xl border" data-testid="group-members">
        {chat.members.map((m) => {
          const u = users[m]
          const isAdm = chat.admins.includes(m)
          return (
            <li key={m} className="flex items-center gap-3 px-3 py-2">
              <Avatar emoji={u?.avatar} online={isOnline(u)} size="sm" />
              <span className="flex-1 truncate text-sm">
                {u?.displayName ?? '…'} {m === uid && <span className="text-gray-400">(bạn)</span>}
                {isAdm && <span className="ml-1 rounded bg-brand-100 px-1.5 text-[10px] font-semibold text-brand-700">Quản trị nhóm</span>}
              </span>
              {admin && m !== uid && (
                <span className="flex gap-1">
                  {!isAdm && (
                    <button className="rounded-lg px-2 py-1 text-xs text-brand-700 hover:bg-brand-50" onClick={() => void run(() => makeGroupAdmin(chat, m))}>
                      Đặt QTV
                    </button>
                  )}
                  <button className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50" onClick={() => void run(() => removeGroupMember(chat, m))}>
                    Xoá
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {admin && (
        <>
          <p className="mb-1 mt-4 text-xs font-medium text-gray-600">Thêm thành viên từ danh bạ</p>
          <ContactPicker uids={candidates} selected={adding} onChange={setAdding} />
          <button
            className="btn-primary mt-2 w-full"
            disabled={adding.length === 0}
            onClick={() =>
              void run(async () => {
                await addGroupMembers(chat, adding)
                setAdding([])
              })
            }
          >
            Thêm {adding.length || ''} thành viên
          </button>
        </>
      )}
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
      <div className="mt-6 flex flex-col gap-2">
        <button
          className="btn-ghost text-red-600"
          onClick={() =>
            confirm('Rời khỏi nhóm này?') &&
            void run(async () => {
              await removeGroupMember(chat, uid)
              navigate('/')
            })
          }
        >
          Rời nhóm
        </button>
        {admin && (
          <button
            className="btn-danger"
            onClick={() =>
              confirm('Giải tán nhóm và xoá toàn bộ tin nhắn? Không thể hoàn tác.') &&
              void run(async () => {
                await disbandGroup(chat.id)
                navigate('/')
              })
            }
          >
            Giải tán nhóm
          </button>
        )}
      </div>
    </Modal>
  )
}
