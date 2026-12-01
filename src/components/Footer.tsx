import { APP_VERSION } from '../version'

export default function Footer({ dark = false }: { dark?: boolean }) {
  return (
    <footer className={`shrink-0 px-3 py-1.5 text-center text-[10px] leading-tight ${dark ? 'text-white/60' : 'text-gray-500'}`}>
      © 2026 VH Phước. Mọi nội dung thuộc về VH Phước. · v{APP_VERSION}
      <br />
      Liên hệ: <a href="mailto:lienhe@vhphuoc.io.vn" className="underline">lienhe@vhphuoc.io.vn</a>
    </footer>
  )
}
