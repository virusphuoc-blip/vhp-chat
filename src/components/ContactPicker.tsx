import { useData } from '../context/DataContext'
import Avatar from './Avatar'
import Icon from './Icon'

export default function ContactPicker({ uids, selected, onChange }: { uids: string[]; selected: string[]; onChange: (s: string[]) => void }) {
  const { users } = useData()
  const list = uids.map((u) => users[u]).filter((u) => u && !u.deleted)
  if (list.length === 0) return <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-500">Chưa có liên hệ nào để thêm. Hãy kết bạn trong Danh bạ trước.</p>
  return (
    <ul className="max-h-64 divide-y overflow-y-auto rounded-xl border">
      {list.map((u) => {
        const on = selected.includes(u!.uid)
        return (
          <li key={u!.uid}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50">
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => onChange(on ? selected.filter((s) => s !== u!.uid) : [...selected, u!.uid])}
                aria-label={u!.displayName}
              />
              <Avatar emoji={u!.avatar} size="sm" />
              <span className="flex-1 truncate text-sm">{u!.displayName}</span>
              <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${on ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-300'}`}>
                {on && <Icon name="check" className="h-3.5 w-3.5" />}
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}
