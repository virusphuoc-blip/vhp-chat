import Footer from './Footer'

export default function Splash({ text = 'Đang tải…' }: { text?: string }) {
  return (
    <div className="flex h-full flex-col bg-side text-white">
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <img src="/favicon.svg" alt="" className="h-14 w-14 animate-pulse" />
        <p className="text-sm text-white/70">{text}</p>
      </div>
      <Footer dark />
    </div>
  )
}
