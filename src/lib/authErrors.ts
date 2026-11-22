export function authErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-email': 'Email không hợp lệ',
    'auth/missing-password': 'Vui lòng nhập mật khẩu',
    'auth/weak-password': 'Mật khẩu phải có ít nhất 6 ký tự',
    'auth/email-already-in-use': 'Email này đã được đăng ký',
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng',
    'auth/wrong-password': 'Email hoặc mật khẩu không đúng',
    'auth/user-not-found': 'Không tìm thấy tài khoản',
    'auth/user-disabled': 'Tài khoản đã bị vô hiệu hoá',
    'auth/too-many-requests': 'Thử quá nhiều lần, vui lòng đợi một lát',
    'auth/network-request-failed': 'Lỗi mạng, kiểm tra kết nối Internet',
    'auth/popup-closed-by-user': 'Bạn đã đóng cửa sổ đăng nhập Google',
    'auth/cancelled-popup-request': 'Đã huỷ đăng nhập',
    'auth/popup-blocked': 'Trình duyệt chặn cửa sổ bật lên, hãy cho phép popup',
    'auth/operation-not-allowed': 'Phương thức đăng nhập này chưa được bật trong Firebase',
    'auth/unauthorized-domain': 'Tên miền chưa được cho phép trong Firebase Authentication',
  }
  return map[code] ?? (code ? `Lỗi đăng nhập (${code})` : 'Đã có lỗi xảy ra')
}
