// End-to-end self-test against the Firebase emulator (see README). Usage: node e2e/selftest.mjs
import { chromium } from 'playwright-core'
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = process.env.SHOTS || 'e2e-shots'
const CHROME = process.env.CHROME || execSync('ls /opt/.devin/chrome/chrome/linux-*/chrome-linux64/chrome 2>/dev/null | sort -V | tail -1 || which chromium').toString().trim()
mkdirSync(SHOTS, { recursive: true })
const results = []
const step = async (name, fn) => {
  try {
    await fn()
    results.push(['PASS', name])
    console.log('PASS', name)
  } catch (e) {
    results.push(['FAIL', name, e.message.split('\n')[0]])
    console.log('FAIL', name, '\n  ', e.message.split('\n').slice(0, 3).join('\n   '))
  }
}
const FOOTER = '© 2026 VH Phước. Mọi nội dung thuộc về VH Phước.'
const run = Date.now().toString(36)

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
})
const mk = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message))
  return page
}
const shot = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png` })
const expectFooter = async (p) => {
  await p.getByText(FOOTER).filter({ visible: true }).first().waitFor({ timeout: 5000 })
  await p.getByText('v1.0.0').filter({ visible: true }).first().waitFor({ timeout: 5000 })
}

const register = async (p, name, email) => {
  await p.goto(BASE + '/login')
  await p.getByRole('button', { name: 'Đăng ký' }).click()
  await p.getByLabel('Tên hiển thị').fill(name)
  await p.getByLabel('Email').fill(email)
  await p.getByLabel('Mật khẩu').fill('matkhau123')
  await p.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await p.getByRole('navigation', { name: 'Điều hướng chính' }).waitFor({ timeout: 15000 })
}

const A = await mk()
const B = await mk()
const nameA = `An ${run}`
const nameB = `Bình ${run}`

await step('Login page renders at 390px with title, footer and SEO tags', async () => {
  await A.goto(BASE + '/login')
  const title = await A.title()
  if (title !== 'VHP Chat — Nhắn tin & Họp nhóm miễn phí') throw new Error('title: ' + title)
  for (const sel of ['meta[name="description"]', 'link[rel="canonical"]', 'meta[property="og:title"]', 'meta[name="twitter:card"]'])
    if (!(await A.locator(sel).count())) throw new Error('missing ' + sel)
  await expectFooter(A)
  await shot(A, '01-login')
})

await step('Register + login (email/password) for two users', async () => {
  await register(A, nameA, `an.${run}@test.vn`)
  await register(B, nameB, `binh.${run}@test.vn`)
  await expectFooter(A)
  await shot(A, '02-chats-empty')
})

await step('Add a contact (search by name) and see presence', async () => {
  await A.getByRole('link', { name: 'Danh bạ', exact: true }).click()
  await A.getByLabel('Tìm người dùng').fill(`bình ${run}`)
  await A.getByRole('button', { name: 'Tìm' }).click()
  await A.getByTestId('search-results').getByText(nameB).waitFor()
  await A.getByRole('button', { name: 'Kết bạn' }).click()
  await A.getByTestId('contact-list').getByText(nameB).waitFor()
  await A.getByTestId('contact-list').getByText('Đang hoạt động').waitFor({ timeout: 10000 })
  await expectFooter(A)
  await shot(A, '03-contacts')
})

await step('Search by email also works', async () => {
  await A.getByLabel('Tìm người dùng').fill(`binh.${run}@test`)
  await A.getByRole('button', { name: 'Tìm' }).click()
  await A.getByTestId('search-results').getByText(nameB).waitFor()
})

await step('Send a 1-1 message; recipient sees it with unread badge', async () => {
  await A.getByTestId('contact-list').getByText(nameB).click()
  await A.getByTestId('chat-title').filter({ hasText: nameB }).waitFor()
  await A.getByLabel('Nội dung tin nhắn').fill('Xin chào Bình 👋')
  await A.getByRole('button', { name: 'Gửi', exact: true }).click()
  await A.getByTestId('message').getByText('Xin chào Bình 👋').waitFor()
  await A.getByLabel('Nội dung tin nhắn').fill('😀')
  await A.keyboard.press('Enter')
  await A.locator('[data-testid="message"]', { hasText: '😀' }).waitFor()
  await B.getByTestId('chat-item').filter({ hasText: nameA }).waitFor({ timeout: 10000 })
  await B.getByRole('link', { name: 'Trò chuyện', exact: true }).locator('span', { hasText: /^[12]$/ }).waitFor({ timeout: 10000 })
  await shot(B, '04-unread-badge')
  await B.getByTestId('chat-item').filter({ hasText: nameA }).click()
  await B.getByTestId('message').getByText('Xin chào Bình 👋').waitFor()
  await expectFooter(B)
  await shot(A, '05-dm')
})

await step('Send an image message (compressed base64, thumbnail shown)', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNk+M/AwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
  await A.getByTestId('image-input').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png })
  await A.getByTestId('message-image').first().waitFor({ timeout: 10000 })
  await B.getByTestId('message-image').first().waitFor({ timeout: 10000 })
})

await step('Create a group + send a group message', async () => {
  await A.getByRole('link', { name: 'Quay lại', exact: true }).click()
  await A.getByRole('button', { name: 'Tạo nhóm mới' }).click()
  await A.getByPlaceholder('Ví dụ: Nhóm dự án A').fill('Nhóm dự án ' + run)
  await A.getByRole('dialog').getByText(nameB).click()
  await A.getByRole('dialog').getByRole('button', { name: /Tạo nhóm/ }).click()
  await A.getByTestId('chat-title').filter({ hasText: 'Nhóm dự án ' + run }).waitFor()
  await A.getByLabel('Nội dung tin nhắn').fill('Chào cả nhóm!')
  await A.keyboard.press('Enter')
  await A.getByTestId('message').getByText('Chào cả nhóm!').waitFor()
  await B.getByRole('link', { name: 'Quay lại', exact: true }).click()
  await B.getByTestId('chat-item').filter({ hasText: 'Nhóm dự án ' + run }).click()
  await B.getByTestId('message').getByText('Chào cả nhóm!').waitFor()
  await shot(A, '06-group')
})

await step('Group admin sees member management', async () => {
  await A.getByTestId('chat-title').click()
  await A.getByTestId('group-members').getByText(nameB).waitFor()
  await A.getByRole('button', { name: 'Đặt QTV' }).waitFor()
  await shot(A, '07-group-info')
  await A.keyboard.press('Escape')
  await A.getByRole('button', { name: 'Đóng' }).click({ timeout: 2000 }).catch(() => {})
})

await step('1-1 voice call: ringing screen + controls; callee declines; missed call appears', async () => {
  await A.goto(BASE + '/contacts')
  await A.getByRole('button', { name: `Gọi thoại ${nameB}` }).click()
  await A.getByTestId('call-screen').waitFor()
  await A.getByRole('button', { name: 'Tắt mic' }).waitFor()
  await A.getByRole('button', { name: 'Kết thúc' }).waitFor()
  await A.getByTestId('call-status').filter({ hasText: /Đang gọi|Đang đổ chuông/ }).waitFor()
  await shot(A, '08-call-outgoing')
  await A.getByRole('button', { name: 'Tắt mic' }).click()
  await A.getByRole('button', { name: 'Bật mic' }).waitFor()
  await B.getByTestId('call-screen').waitFor({ timeout: 15000 })
  await B.getByRole('button', { name: 'Trả lời' }).waitFor()
  await shot(B, '09-call-incoming')
  await B.getByRole('button', { name: 'Từ chối' }).click()
  await A.getByTestId('call-status').filter({ hasText: /từ chối/i }).waitFor({ timeout: 10000 })
  await shot(A, '10-call-declined')
  const back = B.getByRole('link', { name: 'Quay lại', exact: true })
  if (await back.isVisible()) await back.click()
  await B.getByRole('link', { name: 'Cuộc gọi', exact: true }).locator('span', { hasText: '1' }).waitFor({ timeout: 10000 })
  await shot(B, '11-missed-badge')
  await B.getByRole('link', { name: 'Cuộc gọi', exact: true }).click()
  await B.getByTestId('call-missed').filter({ hasText: nameA }).waitFor()
  await expectFooter(B)
  await shot(B, '12-call-history')
})

await step('1-1 video call: accept → connecting/connected, cam + mic controls, hang up', async () => {
  const close = A.getByRole('button', { name: 'Đóng' })
  if (await close.count()) await close.first().click()
  await A.getByRole('button', { name: `Gọi video ${nameB}` }).click()
  await A.getByTestId('call-screen').waitFor()
  await A.getByRole('button', { name: 'Tắt camera' }).waitFor()
  await B.getByRole('button', { name: 'Trả lời' }).click({ timeout: 15000 })
  await B.getByTestId('call-status').filter({ hasText: /Đang kết nối|\d\d:\d\d/ }).waitFor()
  await A.getByTestId('call-timer').waitFor({ timeout: 20000 })
  await shot(A, '13-video-connected')
  await A.getByRole('button', { name: 'Tắt camera' }).click()
  await A.getByRole('button', { name: 'Bật camera' }).waitFor()
  await A.getByRole('button', { name: 'Kết thúc' }).click()
  await B.getByTestId('call-status').filter({ hasText: /kết thúc/i }).waitFor({ timeout: 10000 })
})

let meetingUrl = ''
await step('Create a group meeting: Jitsi embed loads inside the app', async () => {
  for (const p of [A, B]) {
    const c = p.getByRole('button', { name: 'Đóng' })
    if (await c.count()) await c.first().click()
  }
  await A.getByRole('link', { name: 'Cuộc họp', exact: true }).click()
  await A.getByLabel('Tên cuộc họp').fill('Họp thử ' + run)
  await A.getByRole('button', { name: 'Bắt đầu' }).click()
  await A.waitForURL(/\/m\//)
  meetingUrl = A.url()
  await A.locator('[data-testid="jitsi-container"] iframe').waitFor({ timeout: 30000 })
  const src = await A.locator('[data-testid="jitsi-container"] iframe').getAttribute('src')
  if (!src?.includes('VHPChat-')) throw new Error('iframe src ' + src)
  await A.waitForTimeout(6000)
  await expectFooter(A)
  await shot(A, '14-meeting-jitsi')
})

await step('Guest joins the meeting via link with a name prompt (no login)', async () => {
  const G = await mk()
  await G.goto(meetingUrl)
  await G.getByLabel('Tên của bạn').fill('Khách Lan')
  await shot(G, '15-guest-prompt')
  await G.getByRole('button', { name: 'Tham gia với tư cách khách' }).click()
  await G.locator('[data-testid="jitsi-container"] iframe').waitFor({ timeout: 30000 })
  await G.goto(BASE + '/')
  await G.waitForURL(/\/login/)
})

await step('Non-admin cannot open /admin', async () => {
  await B.goto(BASE + '/admin')
  await B.waitForTimeout(1500)
  if (await B.getByTestId('admin-stats').count()) throw new Error('admin visible to regular user')
  if (await B.getByRole('link', { name: 'Quản trị', exact: true }).count()) throw new Error('admin nav visible')
})

await step('Admin (Google sign-in as virusphuoc@gmail.com) sees stats, users, groups', async () => {
  const D = await mk()
  await D.goto(BASE + '/login')
  const [popup] = await Promise.all([D.waitForEvent('popup'), D.getByRole('button', { name: 'Tiếp tục với Google' }).click()])
  await popup.waitForLoadState()
  await popup.getByText('Add new account').click()
  await popup.locator('#email-input').fill('virusphuoc@gmail.com')
  await popup.locator('#display-name-input').fill('VH Phước').catch(() => {})
  await popup.locator('#sign-in').click()
  await D.getByRole('link', { name: 'Quản trị', exact: true }).click({ timeout: 15000 })
  await D.getByTestId('admin-stats').waitFor()
  await D.waitForFunction(() => !document.querySelector('[data-testid="admin-stats"]')?.textContent?.includes('…'), null, { timeout: 15000 })
  await shot(D, '16-admin-stats')
  await D.getByRole('button', { name: 'Người dùng' }).click()
  await D.getByTestId('admin-users').getByText(nameB).waitFor()
  await D.getByRole('button', { name: `Khoá ${nameB}` }).click()
  await D.getByRole('button', { name: `Mở khoá ${nameB}` }).waitFor({ timeout: 10000 })
  await shot(D, '17-admin-users')
  await B.waitForURL(/\/login/, { timeout: 15000 })
  await B.getByText(/bị khoá/).waitFor()
  await shot(B, '18-locked')
  await D.getByRole('button', { name: `Mở khoá ${nameB}` }).click()
  await D.getByRole('button', { name: 'Nhóm chat' }).click()
  await D.getByTestId('admin-groups').getByText('Nhóm dự án ' + run).waitFor()
  await shot(D, '19-admin-groups')
})

await browser.close()
const failed = results.filter((r) => r[0] === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
