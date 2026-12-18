// config.js — ค่าที่ Edge Function ใช้ (D1 / D2)
// Edge Function deploy เฉพาะไฟล์ใน supabase/functions/ จึง import src/config.js ไม่ได้ — ค่าทุกตัวที่นี่ต้องตรงกับฝั่งแอป
// tests/supabase-functions.test.js ตรวจว่าตรงกับ src/config.js (CLOUD / SHARE / LIMITS / CLEANUP) และ src/content/reactions.js
//
// origin ที่ยอมตอบ CORS (D2 — http.js resolveOrigins):
//   1. secret ALLOWED_ORIGINS ของโปรเจกต์ (คั่นด้วยจุลภาค) ถ้าตั้งไว้ — ชนะเสมอ / ตั้งแล้วแต่ไม่มีค่าที่ถูกรูปแบบ = ไม่ตอบใคร
//   2. ไม่ได้ตั้ง → หา environment จาก SUPABASE_URL ของ function (ระบบตั้งให้เอง) เทียบกับ projectUrls แล้วใช้ origins ของ environment นั้น
//   3. ไม่ตรงกับ environment ใด = ไม่ตอบใคร

export const SERVER_CONFIG = Object.freeze({
  // URL ของโปรเจกต์ Supabase แยกตาม environment (= CLOUD.environments.<env>.url)
  projectUrls: Object.freeze({
    dev: 'https://devprojectref0000000.supabase.co',
    prod: 'https://prodprojectref000000.supabase.co'
  }),
  // origin ของหน้าเว็บที่ยอมตอบ CORS แยกตาม environment (= CLOUD.environments.<env>.origins)
  origins: Object.freeze({
    dev: Object.freeze(['http://localhost:5173', 'http://127.0.0.1:5173']),
    prod: Object.freeze(['https://giftmicrosite.example.com'])
  }),
  bucket: 'gift-assets',
  tokenBytes: 32,
  signedUrlSeconds: 3600,
  replyMax: 5,
  replyIntervalSeconds: 60,
  replyTextMax: 200,
  // D5: ครั้งต่อนาทีต่อ IP (= SHARE.rateLimit ใน src/config.js) — DB นับ (0004)
  rateLimit: Object.freeze({ openGift: 60, sendReply: 10 }),
  reactions: Object.freeze(['thanks', 'touched', 'love', 'miss']),
  // body ของ request ที่ใหญ่กว่านี้ไม่อ่าน (token 43 ตัว + ข้อความ 200 ตัวอักษร ไม่เกิน 2KB)
  maxBodyBytes: 4096,
  // cleanup-assets (D2): ลบไฟล์ทีละ batch ไม่เกิน maxRounds รอบต่อครั้ง (= CLEANUP ใน src/config.js)
  cleanup: Object.freeze({ batch: 100, maxRounds: 20 })
});
