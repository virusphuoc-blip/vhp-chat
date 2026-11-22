export const CHAT_EMOJIS = [
  '😀', '😂', '🤣', '😊', '😍', '😘', '😎', '🤩', '🥳', '😇', '🙂', '😉', '😋', '😜', '🤔', '😐',
  '😴', '😢', '😭', '😡', '😱', '🥺', '😅', '🙏', '👍', '👎', '👏', '🙌', '💪', '🤝', '👋', '✌️',
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🔥', '✨', '🎉', '🎂', '🌹', '☕', '🍜', '⚽', '✅', '❌',
]

export const AVATAR_EMOJIS = [
  '🙂', '😎', '🤓', '🥳', '😺', '🐼', '🐯', '🦊', '🐶', '🐱', '🐻', '🐨', '🐸', '🐵', '🦁', '🐰',
  '🐧', '🦄', '🐲', '🌻', '🌸', '🍀', '⭐', '🌙', '⚡', '🔥', '🎧', '🎮', '⚽', '🚀', '👩‍💻', '👨‍💻',
]

export default function EmojiPicker({ emojis = CHAT_EMOJIS, onPick, label = 'Chọn biểu tượng cảm xúc' }: { emojis?: string[]; onPick: (e: string) => void; label?: string }) {
  return (
    <div className="grid grid-cols-8 gap-1" role="listbox" aria-label={label}>
      {emojis.map((e) => (
        <button key={e} type="button" className="rounded-lg p-1 text-2xl hover:bg-gray-100" onClick={() => onPick(e)} aria-label={e}>
          {e}
        </button>
      ))}
    </div>
  )
}
