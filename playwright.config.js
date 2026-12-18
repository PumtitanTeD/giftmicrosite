/* playwright.config.js — e2e (D1: ย้ายสคริปต์ CDP นอก repo เข้ามาเป็น @playwright/test)
 *
 *   npm run test:e2e        ชุดเร็ว (tests/e2e/quick/) ≤ 3 นาที — รันทุก sector
 *   npm run test:e2e:full   ชุดเต็ม (quick + tests/e2e/full/) แบบ S23 — รันก่อน deploy และตอนปิดรอบ
 *
 * - ใช้ Chrome ที่ติดตั้งในเครื่อง (channel: 'chrome') — ไม่ต้องโหลด browser ของ Playwright
 * - เปิด dev server ของ repo เอง (scripts/dev-server.mjs) ที่ E2E_PORT (ค่าเริ่มต้น 5291) — พอร์ตไม่ว่าง = error ชัดเจน ไม่ไปเจอ server อื่น
 * - ทุก test ได้ browser context ใหม่ = IndexedDB / localStorage ว่าง
 * - ค่าเริ่มต้นคือจอมือถือ 375×812 — test ที่ต้องการขนาดอื่นตั้งเอง
 */
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 5291);

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 4,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  retries: 0,
  forbidOnly: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    channel: 'chrome',
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    actionTimeout: 15_000,     // locator ผิด = ไม่ผ่านเร็ว ไม่รอจนหมดเวลาของ test
    navigationTimeout: 20_000,
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'quick', testMatch: /[\\/]quick[\\/].*\.spec\.js$/ },
    { name: 'full', testMatch: /[\\/](quick|full)[\\/].*\.spec\.js$/ }
  ],
  webServer: {
    command: `node scripts/dev-server.mjs --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 20_000
  }
});
