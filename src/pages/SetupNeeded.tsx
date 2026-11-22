import { useEffect } from 'react'
import Footer from '../components/Footer'
import { missingConfigKeys } from '../lib/firebase'

const HEAL_KEY = 'vhp-setup-heal'

/** A stale service-worker cache can show this screen after config was added; drop it and reload once. */
async function healStaleCache(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || sessionStorage.getItem(HEAL_KEY)) return false
  const regs = await navigator.serviceWorker.getRegistrations()
  const keys = 'caches' in window ? await caches.keys() : []
  if (regs.length === 0 && keys.length === 0) return false
  sessionStorage.setItem(HEAL_KEY, '1')
  await Promise.all([...regs.map((r) => r.unregister()), ...keys.map((k) => caches.delete(k))])
  return true
}

export default function SetupNeeded() {
  useEffect(() => {
    if (import.meta.env.DEV) return
    void healStaleCache().then((healed) => healed && window.location.reload())
  }, [])

  return (
    <div className="flex min-h-full flex-col bg-side text-white">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-5 py-10">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-12 w-12" />
          <div>
            <h1 className="text-xl font-bold">VHP Chat</h1>
            <p className="text-sm text-white/70">Nhắn tin &amp; Họp nhóm</p>
          </div>
        </div>
        <div className="rounded-2xl bg-side-2 p-4" role="alert">
          <h2 className="mb-2 text-base font-semibold text-brand-400">Ứng dụng chưa được cấu hình Firebase</h2>
          <p className="text-sm text-white/80">
            Chủ ứng dụng cần thêm cấu hình Firebase vào biến môi trường rồi triển khai lại. Ứng dụng sẽ hoạt động bình thường sau khi cấu hình xong.
          </p>
          <p className="mt-3 text-xs text-white/60">Đang thiếu:</p>
          <ul className="mt-1 space-y-0.5 font-mono text-xs text-amber-300">
            {missingConfigKeys.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-xs text-white/70">
            <li>Tạo dự án Firebase (gói Spark miễn phí), thêm Web app.</li>
            <li>Bật Authentication: Email/Password và Google.</li>
            <li>Tạo Cloud Firestore và dán nội dung firestore.rules của repo.</li>
            <li>Đặt các biến VITE_FIREBASE_* trong Vercel → Settings → Environment Variables, rồi Redeploy.</li>
          </ol>
        </div>
      </div>
      <Footer dark />
    </div>
  )
}
