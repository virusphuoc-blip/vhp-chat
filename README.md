# VHP Chat — Nhắn tin & Họp nhóm miễn phí

Ứng dụng web nhắn tin, gọi thoại/video 1-1 và họp nhóm cho bạn bè và nhóm làm việc. Giao diện tiếng Việt, ưu tiên di động (390px), cài được như ứng dụng (PWA) và đọc được tin nhắn cũ khi ngoại tuyến.

Phiên bản: **1.0.0** · © 2026 VH Phước. Mọi nội dung thuộc về VH Phước.

## Tính năng

- Tài khoản: Email/Mật khẩu và Google. Trang **Quản trị** chỉ mở khi đăng nhập Google bằng `virusphuoc@gmail.com`.
- Danh bạ: tìm theo tên hoặc email, kết bạn, trạng thái trực tuyến (chấm xanh).
- Chat 1-1 và chat nhóm: chữ, emoji, ảnh (ảnh được nén thành base64 ≤ ~280 KB và lưu trong Firestore — không dùng Firebase Storage để giữ gói Spark miễn phí).
- Nhóm: đặt tên, thêm/xoá thành viên, đặt quản trị nhóm, rời/giải tán nhóm.
- Gọi 1-1 thoại/video: WebRTC ngang hàng, Firestore làm signaling, STUN công khai của Google. Có màn hình cuộc gọi đến (Trả lời/Từ chối), tắt/bật mic, camera, kết thúc. Nếu không kết nối được (NAT nghiêm ngặt, v1 chưa có TURN) ứng dụng báo rõ và đề nghị chuyển sang họp nhóm.
- Họp nhóm: Jitsi Meet External API nhúng trong ứng dụng (lưới video, mic, camera, chia sẻ màn hình, chat, giơ tay, rời phòng). Khách có link có thể vào bằng cách nhập tên.
- Lịch sử cuộc gọi, huy hiệu tin chưa đọc và cuộc gọi nhỡ, hồ sơ với ảnh đại diện emoji.
- Không quảng cáo, không theo dõi, chỉ lưu dữ liệu cần cho tính năng.

## Cấu hình Firebase (gói Spark miễn phí)

1. Tạo dự án tại https://console.firebase.google.com và thêm **Web app**.
2. Authentication → Sign-in method: bật **Email/Password** và **Google**. Thêm tên miền triển khai (ví dụ `vhp-chat.vercel.app`) vào *Authorized domains*.
3. Firestore Database → tạo cơ sở dữ liệu (production mode).
4. Dán nội dung `firestore.rules` vào Firestore → Rules và bấm **Publish** (hoặc `firebase deploy --only firestore:rules`).
5. Đặt biến môi trường (Vercel → Settings → Environment Variables, hoặc `.env.local` khi chạy máy):

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
# Tuỳ chọn: máy chủ Jitsi khác (mặc định meet.jit.si)
VITE_JITSI_DOMAIN=
```

Không commit các giá trị này. Khi thiếu cấu hình, ứng dụng hiển thị trang hướng dẫn thay vì lỗi.

## Phát triển

```bash
npm install
npm run dev        # http://localhost:5173
npm run lint
npm test           # unit test: logic tin nhắn, cuộc gọi, phòng họp
npm run build
```

### Tự kiểm thử end-to-end với Firebase Emulator

```bash
printf 'VITE_FIREBASE_EMULATOR=1\nVITE_FIREBASE_PROJECT_ID=demo-vhp-chat\n' > .env.emulator.local
npx firebase-tools emulators:start --project demo-vhp-chat --only auth,firestore   # cần Java 21
npx vite --mode emulator
node e2e/selftest.mjs   # Chrome headless 390px, camera/mic giả lập; ảnh chụp trong e2e-shots/
```

## Giới hạn đã biết (v1)

- Gọi 1-1 chỉ dùng STUN, không có TURN: một số mạng di động/doanh nghiệp sẽ không kết nối được — ứng dụng gợi ý chuyển sang họp nhóm.
- `meet.jit.si` yêu cầu người đầu tiên đăng nhập (Google/GitHub…) để làm người điều hành và giới hạn thời lượng khi nhúng vào trang khác. Có thể đặt `VITE_JITSI_DOMAIN` sang máy chủ Jitsi tự host hoặc miễn phí khác.
- Ảnh lưu dạng base64 trong Firestore nên có giới hạn kích thước; Firebase Storage chỉ nên dùng khi dự án lên gói Blaze.
- "Xoá người dùng" trong trang Quản trị xoá hồ sơ và khoá vĩnh viễn tài khoản; xoá hẳn tài khoản đăng nhập phải làm trong Firebase Console → Authentication (cần Admin SDK, ngoài phạm vi gói miễn phí không có backend).
