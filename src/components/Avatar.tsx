export default function Avatar({
  emoji,
  online,
  size = 'md',
  title,
}: {
  emoji?: string
  online?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
  title?: string
}) {
  const dims = { sm: 'h-8 w-8 text-lg', md: 'h-11 w-11 text-2xl', lg: 'h-16 w-16 text-4xl', xl: 'h-28 w-28 text-6xl' }[size]
  const dot = { sm: 'h-2.5 w-2.5', md: 'h-3 w-3', lg: 'h-4 w-4', xl: 'h-5 w-5' }[size]
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-brand-50 ${dims}`} title={title}>
      <span aria-hidden="true">{emoji || '🙂'}</span>
      {online !== undefined && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border-2 border-white ${dot} ${online ? 'bg-brand-500' : 'bg-gray-300'}`}
          aria-label={online ? 'Đang trực tuyến' : 'Ngoại tuyến'}
          data-testid={online ? 'presence-online' : 'presence-offline'}
        />
      )}
    </span>
  )
}
