import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { createGroup } from '../lib/db'
import Modal from './Modal'
import ContactPicker from './ContactPicker'

export default function NewGroupModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const { contacts } = useData()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setError(null)
    setBusy(true)
    try {
      const id = await createGroup(user!.uid, name, selected)
      onClose()
      navigate(`/chat/${id}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Tạo nhóm mới" onClose={onClose}>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-gray-600">Tên nhóm</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ví dụ: Nhóm dự án A" autoFocus />
      </label>
      <p className="mb-1 mt-4 text-xs font-medium text-gray-600">Thêm thành viên ({selected.length})</p>
      <ContactPicker uids={contacts} selected={selected} onChange={setSelected} />
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
      <button className="btn-primary mt-4 w-full" onClick={() => void submit()} disabled={busy || !name.trim()}>
        Tạo nhóm
      </button>
    </Modal>
  )
}
