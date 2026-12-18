/* config.js — ค่าระบบทั้งหมดอยู่ที่นี่ที่เดียว
 * ไฟล์นี้ไม่ import อะไร ไม่แตะ DOM และ storage จึงใช้ได้ทั้งใน browser และ node (test)
 */

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** เวอร์ชัน schema ของ Gift ที่โค้ดนี้อ่านและเขียน — เปลี่ยนเมื่อไร ต้องเพิ่ม migration (ดู docs/DATA-MODEL.md) */
export const SCHEMA_VERSION = 2;

/** ข้อจำกัดของเนื้อหา — validateGift และฟอร์มใช้ค่าชุดเดียวกันนี้ */
export const LIMITS = deepFreeze({
  recipientName: 30,
  senderName: 30,
  messageText: 500,
  messageBlocks: { min: 1, max: 1 },
  messagePages: { min: 1, max: 5 },   // การ์ดหลายหน้า (S11): แต่ละหน้ายาวไม่เกิน messageText
  photoBlocks: { min: 0, max: 5 },   // อัลบั้มรูป (S17): ลำดับรูป = ลำดับ block
  photoCaption: 80,                   // คำบรรยายรูป (ไม่บังคับ)
  productBlocks: { min: 0, max: 1 },  // สินค้าจากแคตตาล็อก (ช่อดอกไม้)
  heroBlocks: { min: 0, max: 1 },     // ของขวัญหลัก 1 ชิ้น (S19): product / stem / bouquet-custom / cake รวมกัน
  cakeCandles: { min: 1, max: 9 },    // จำนวนเทียนบนเค้ก (S19)
  addOnBlocksPerType: { min: 0, max: 1 }, // ของเสริม (S21): ชนิดละ 1 block — balloons / stickers / signature (ไม่นับใน heroBlocks)
  balloonColors: { min: 1, max: 5 },  // สีลูกโป่งไม่ซ้ำ
  stickers: { min: 1, max: 4 },       // สติกเกอร์บนการ์ด (S21) ไม่ซ้ำกัน
  signatureStrokes: { min: 1, max: 60 }, // ลายเซ็นมือ (S21): จำนวนเส้น
  signaturePoints: 3000,              // ลายเซ็นมือ: จำนวนจุดรวมทุกเส้น (หลังลดจุดแล้ว)
  customBouquetStems: { min: 1, max: 12 },  // จัดช่อเอง: จำนวนดอกรวม (ไม่นับ filler)
  customBouquetFillers: { min: 0, max: 6 }, // จัดช่อเอง: จำนวน filler รวม
  replyText: 200                      // ข้อความตอบขอบคุณ (ไม่บังคับ)
});

/** ลายเซ็นมือ (S21): พื้นที่พิกัดที่เก็บ (normalize จากขนาดแผ่นเซ็น 5:2) / ค่าคลาดเคลื่อนของการลดจุด (Ramer–Douglas–Peucker)
 *  stroke = ความหนาเส้นในหน่วยพิกัดเดียวกัน (ภาพจึงหนาตามขนาดที่แสดง — แผ่นเซ็นและหน้าผู้รับใช้ค่าเดียวกัน) */
export const SIGNATURE = deepFreeze({
  width: 1000,
  height: 400,
  tolerance: 0.6, // S22: เดิม 1.5 — ลายเซ็นต้องเหมือนที่เซ็น (เส้นวาดเป็นเส้นโค้ง Catmull-Rom ผ่านทุกจุดที่เก็บ)
  stroke: 11,
  // หน้าผู้รับ: ครอปรอบเส้นแล้วย่อ/ขยายให้พอดีกรอบ ≤ viewWidth × viewHeight px (ขยายไม่เกิน maxScale px ต่อหน่วย)
  // viewStroke = ความหนาเส้นที่เห็นจริง (px) เมื่อกว้างเต็ม viewWidth — เล็กกว่านั้นบางลงตามสัดส่วน (ไม่ต่ำกว่า minStroke)
  viewWidth: 180,
  viewHeight: 72,
  maxScale: 0.45,
  viewStroke: 2.2,
  minStroke: 1.4
});

/** ตั้งเวลาเปิด (S22): ตอนบันทึก openAt ต้องอยู่ในอนาคตอย่างน้อย minLeadMinutes และล่วงหน้าไม่เกิน maxAheadDays
 *  liveEveryMs = หน้าผู้รับประกาศเวลาที่เหลือให้ screen reader ทุกเท่านี้ (ตัวเลขบนจอเปลี่ยนทุก tickMs) */
export const SCHEDULE = deepFreeze({
  minLeadMinutes: 5,
  maxAheadDays: 365,
  tickMs: 1000,
  liveEveryMs: 60 * 1000
});

/** เสียง (S23): ระดับเสียงสูงสุดของเสียงประกอบ / เพลง (gain 0–1) — ผ่าน master gain + DynamicsCompressor กันเสียงแตก
 *  maxSoundMs = เสียงประกอบแต่ละเสียงยาวไม่เกินนี้ / musicFadeInMs, musicFadeOutMs = เพลงค่อยๆ ดังขึ้นหลังแกะเสร็จ / เบาลงตอนออกจากหน้า */
export const AUDIO = deepFreeze({
  sfxVolume: 0.5,
  musicVolume: 0.3,
  maxSoundMs: 1200,
  musicFadeInMs: 1000,
  musicFadeOutMs: 500
});

/** สวิตช์ฟีเจอร์ที่ออกแบบไว้แล้วแต่ยังเปิดใช้จริงไม่ได้
 *  reply: ตอบขอบคุณ — ต้องมีระบบส่งลิงก์ (เฟส D4) ก่อน ตอนนี้ sheet เปิดดูได้ แต่ส่งไม่ได้และไม่บันทึกอะไร
 *  cloud: บัญชี + เก็บของขวัญบน cloud (D3) — true = มีปุ่ม "เข้าสู่ระบบ" เมื่อ hostname ตรงกับ environment ที่มี url/key (CLOUD)
 *         ใช้ cloud เฉพาะเมื่อมี session — ยังไม่เข้าสู่ระบบ = ทำงานในเครื่องเหมือนเดิม ไม่โหลด vendor/supabase ไม่ต่อ network
 *         false = ไม่มีปุ่มเข้าสู่ระบบเลย (แอปในเครื่องล้วนแบบ S23)
 */
export const FEATURES = deepFreeze({
  reply: false,
  cloud: true
});

/** เวอร์ชันของแอป — ต้องตรงกับ package.json และ version.json (test ตรวจ) / bump เมื่อ deploy (D5) */
export const APP_VERSION = '0.6.0';

/** Supabase แยกตาม environment (DECISIONS ข้อ 14, 40)
 *  - url + publishableKey เป็นค่าสาธารณะ (ฝังในหน้าเว็บอยู่แล้ว สิทธิ์ถูกคุมด้วย RLS) ใส่ใน repo ได้ — secret key ห้ามเข้า repo (.env.local)
 *  - เลือก environment จาก hostname: hosts ตรงตัว / lan = IP วงแลน (192.168.x.x, 10.x.x.x, 172.16–31.x.x) / ไม่ตรงอะไร = ไม่มี cloud
 *  - origins = origin ของหน้าเว็บที่ Edge Function ยอมตอบ CORS (supabase/functions/_shared/config.js ต้องตรงกัน — test ตรวจ)
 *    บน server secret ALLOWED_ORIGINS ของโปรเจกต์ชนะค่านี้ (ถ้าตั้ง) — function หา environment ของตัวเองจาก url
 *  - dev = โปรเจกต์ giftmicrosite-dev (D2) / prod = giftmicrosite-prod บน https://giftmicrosite.example.com (D5)
 *  - เติม url/key แล้วแอปก็ยังไม่ต่อ cloud จนกว่า FEATURES.cloud = true (D3)
 */
export const CLOUD = deepFreeze({
  environments: {
    dev: {
      hosts: ['localhost', '127.0.0.1'],
      lan: true,
      url: 'https://devprojectref0000000.supabase.co',
      publishableKey: 'sb_publishable_REPLACE_WITH_YOUR_DEV_KEY',
      origins: ['http://localhost:5173', 'http://127.0.0.1:5173']
    },
    prod: { // D5: Netlify + Supabase prod (giftmicrosite-prod) — ทางเข้า e2e (devSignIn) ใช้ไม่ได้บน prod (core/account.js)
      hosts: ['giftmicrosite.example.com'],
      lan: false,
      url: 'https://prodprojectref000000.supabase.co',
      publishableKey: 'sb_publishable_REPLACE_WITH_YOUR_PROD_KEY',
      origins: ['https://giftmicrosite.example.com']
    }
  },
  bucket: 'gift-assets',
  functions: { openGift: 'open-gift', sendReply: 'send-reply', cleanupAssets: 'cleanup-assets' },
  sessionWaitMs: 8000, // D3: ตอนเปิดหน้ารอ supabase-js อ่าน/ต่ออายุ session ไม่เกินนี้ — ช้ากว่านั้นแสดงหน้าไปก่อน แล้วสลับเป็นบัญชีเมื่อพร้อม
  versionPath: 'version.json'
});

/** ลิงก์ลับ (DECISIONS ข้อ 14, 40) — token สุ่มฝั่ง client, DB เก็บแค่ SHA-256 ของ token */
export const SHARE = deepFreeze({
  tokenBytes: 32,          // 256-bit → base64url 43 ตัวอักษร
  expiresDays: 30,         // shares.expires_at default (SQL ต้องตรงกัน — test ตรวจ)
  signedUrlSeconds: 3600,  // อายุ signed URL ของรูปที่ open-gift ออกให้ผู้รับ
  replyMax: 5,             // ตอบขอบคุณได้สูงสุดต่อลิงก์
  replyIntervalSeconds: 60, // ห่างกันอย่างน้อย
  pendingMinutes: 30,      // D4: เจตนา "ส่งลิงก์" ที่ค้างข้าม redirect ของ Google ใช้ได้ไม่เกินนี้ (นานกว่านั้น = ไม่เปิดแผ่นส่งลิงก์เอง)
  rateLimit: { openGift: 60, sendReply: 10 } // D5: ครั้งต่อนาทีต่อ IP (DB นับด้วย hash ของ IP — 0004) / เกิน = 429 → cloud/rate-limited
});

/** เพดานต่อผู้ใช้ช่วง pilot (D1) — บังคับที่ DB (trigger) และใช้ข้อความ error ฝั่ง client / SQL ต้องตรงกัน (test ตรวจ) */
export const QUOTA = deepFreeze({
  giftsPerUser: 50,
  assetBytesPerUser: 50 * 1024 * 1024
});

/** เก็บกวาดไฟล์ค้างใน storage (D2) — pg_cron วันละครั้ง → Edge Function cleanup-assets
 *  orphanHours = ลบเฉพาะไฟล์ที่ไม่มีแถว gift_assets อ้างและเก่ากว่านี้ (กันไฟล์ที่กำลังอัปโหลดก่อนเขียนแถว)
 *  ticketMinutes = อายุตั๋วที่ DB ออกให้ function / batch, maxRounds = ลบทีละกี่ไฟล์ กี่รอบต่อครั้ง
 *  SQL (0002) และ supabase/functions/_shared/config.js ต้องตรงกัน (test ตรวจ) */
export const CLEANUP = deepFreeze({
  orphanHours: 24,
  ticketMinutes: 10,
  batch: 100,
  maxRounds: 20
});

/** ธีมของหน้าผู้รับ — แหล่งเดียวของรายการธีม
 *  - id ต้องมีบล็อก [data-theme="id"] ใน styles/themes.css และชื่อใน i18n (theme.<id>.name / .desc)
 *  - effects: ชื่อ effect ที่เล่นตอนแกะ (ดู src/ui/effects/index.js)
 *  - ambient: effect ที่เล่นตลอดเวลาในหน้าผู้รับ ตั้งแต่เปิดหน้า (S18 เช่น snow) — ไม่มี = []
 *  ธีมที่ไม่รู้จักถูก normalize เป็น DEFAULT_THEME
 */
export const DEFAULT_THEME = 'warm';
export const THEMES = deepFreeze([
  { id: 'warm', effects: [], ambient: [] },
  { id: 'elegant', effects: [], ambient: [] },
  { id: 'playful', effects: ['confetti'], ambient: [] },
  // ธีมเทศกาล (S18)
  { id: 'xmas', effects: [], ambient: ['snow'] },
  { id: 'newyear', effects: ['fireworks'], ambient: [] },
  { id: 'valentine', effects: ['hearts'], ambient: [] }
]);

/** effect ที่เล่นตอนสินค้าปรากฏระหว่างแกะ ตามประเภทของสินค้า (category ใน src/content/catalog.js) */
export const PRODUCT_EFFECTS = deepFreeze({
  flower: ['petals'],
  cake: [], // S19: เค้กลอยขึ้นแบบช่อดอกไม้ แต่ไม่มีกลีบร่วง
  gift: []  // S20: ช็อกโกแลต / ตุ๊กตา
});

/** effect ที่เล่นครั้งเดียวหลังสินค้าลอยถึงที่และหยุดแล้ว (S12) */
export const PRODUCT_SETTLE_EFFECTS = deepFreeze({
  flower: ['sparkle'],
  cake: ['sparkle'],
  gift: ['sparkle']
});

/** effect ธีมเทศกาล (S18): จำนวนชิ้น + สีที่ไม่ใช่ token ของธีม (สีหลักของพลุ = --gift-accent) */
export const FESTIVE_FX = deepFreeze({
  snowflakes: 12,
  fireworks: { bursts: 3, particles: 20, colors: ['#ffffff', '#ffd3e0'] }, // ขาว / ชมพูอ่อน
  hearts: 16,
  tapHearts: 6 // S20: หัวใจลอยตอนแตะช็อกโกแลต/ตุ๊กตา (effect hearts แบบย่อ)
});

/** effect sparkle: จำนวนประกาย / สีอ่อนที่สลับกับ accent ของสินค้า / เหลื่อมเวลาเริ่มสูงสุด */
export const SPARKLE = deepFreeze({
  count: 6,
  light: '#ffffff',
  staggerMs: 150
});

/** ชื่อธีมเก่า → id ปัจจุบัน: ข้อมูลที่เก็บชื่อเก่าไว้ยังแสดงได้โดยไม่ต้อง migrate (ดู docs/DATA-MODEL.md) */
export const THEME_ALIASES = deepFreeze({ default: 'warm' });

/** การย่อรูปก่อนเก็บ */
export const IMAGE = deepFreeze({
  maxSide: 1080,
  outputMime: 'image/jpeg',
  qualitySteps: [0.82, 0.72, 0.6, 0.5],
  targetBytes: 300 * 1024,
  maxInputBytes: 25 * 1024 * 1024,
  thumbMaxSide: 240,     // รูปย่อสำหรับหน้ารายการ (เก็บเป็น asset แยก)
  thumbQuality: 0.8,
  background: '#ffffff' // กัน PNG โปร่งใสกลายเป็นดำตอนแปลงเป็น JPEG
});

/** เวลา (ms) ของการเคลื่อนไหว — แหล่งเดียวของทั้ง JS และ CSS
 *  main.js ส่งค่าเหล่านี้ไปเป็น CSS custom properties (--motion-*) ห้ามเขียนตัวเลขซ้ำใน CSS
 */
export const MOTION = deepFreeze({
  shakeMs: 150,        // แกะช่วง 1: กล่องสั่น
  lidMs: 400,          // แกะช่วง 2: ฝาลอย
  boxOutMs: 200,       // แกะ: กล่องจางหาย (ไม่มีช่อดอกไม้) — ต้องหายสนิทก่อนการ์ดขึ้น
  bouquetRiseMs: 700,  // แกะ: ช่อดอกไม้ลอยขึ้นจากปากกล่อง (กล่องจางหายพร้อมกัน)
  revealMs: 500,       // แกะ: การ์ดขึ้น หลังกล่องหายสนิทแล้ว
  fallbackSlackMs: 150, // เผื่อเวลาให้ timeout สำรอง กรณี animationend ไม่มา
  bobMs: 2800,         // กล่องปิดลอยขึ้นลง 1 รอบ
  hoverMs: 150,        // กล่องขยายตอน hover
  bouquetSwayMs: 4000, // ช่อดอกไม้แกว่งเบาๆ 1 รอบ
  confettiMs: 1200,    // effect confetti ตั้งแต่พุ่งจนหาย
  petalsMs: 1600,      // effect petals: กลีบดอกหนึ่งกลีบตั้งแต่เริ่มร่วงจนหาย
  pageTurnMs: 320,     // การ์ดหลายหน้า: เปลี่ยนหน้า (เลื่อน + จาง)
  photoSwapMs: 360,    // อัลบั้มรูป (S17): ใบบนสุดเลื่อนออกแล้วไปอยู่หลังสุด
  // ธีมเทศกาล (S18)
  snowMs: 9000,        // เกล็ดหิมะตกจากบนลงล่าง 1 รอบ (วนตลอดเวลา)
  fireworksMs: 1800,   // พลุ 3 ลูกต่อกัน ตั้งแต่ลูกแรกจนลูกสุดท้ายจาง
  heartsMs: 2200,      // หัวใจลอยขึ้นจนหาย (ครั้งเดียว)
  // เค้กเป่าเทียน (S19)
  flameFlickerMs: 900, // เปลวไฟกะพริบเบาๆ 1 รอบ (scale + rotate เล็กน้อย)
  candleStepMs: 60,    // ไฟดับไล่ทีละเล่ม ห่างกันเท่านี้
  candleOutMs: 180,    // ไฟหนึ่งเล่มหรี่จนดับ
  smokeMs: 1300,       // ควันลอยขึ้นแล้วจาง
  wishPopMs: 420,      // ข้อความ "ขอให้คำอธิษฐานเป็นจริง" เด้งขึ้น (ใช้กับข้อความหลังแตะช็อกโกแลต/ตุ๊กตา/ลูกโป่งด้วย)
  // ช็อกโกแลต ตุ๊กตา ลูกโป่ง (S20)
  giftTapMs: 640,      // กล่องเด้ง / ท่ากอด (เด้งกลับ 2 ครั้ง) หนึ่งรอบ
  balloonLagMs: 150,   // ลูกโป่งลอยขึ้นตามหลังของขวัญหลัก
  balloonSwayMs: 3200, // แกว่งเบาๆ 1 รอบ (แต่ละลูกเหลื่อมจังหวะ)
  balloonReleaseMs: 1400,    // ลูกหนึ่งลอยออกไปด้านบนจนหาย
  balloonReleaseStepMs: 140, // ปล่อยทีละลูก ห่างกันเท่านี้
  // สติกเกอร์ + ลายเซ็นมือ (S21)
  stickerPopMs: 420,   // สติกเกอร์หนึ่งชิ้นเด้งเข้ามา (scale .6 → 1 แบบ overshoot) หลังการ์ดขึ้น
  stickerStepMs: 80,   // สติกเกอร์เด้งทีละชิ้น ห่างกันเท่านี้
  signatureMs: 900,    // เขียนลายเซ็นทุกเส้นตามลำดับ (รวม) ตอนถึงหน้าสุดท้ายครั้งแรก
  lockedShakeMs: 360,  // ตั้งเวลาเปิด (S22): แตะกล่อง/ซองก่อนถึงเวลา → สั่นเบาๆ
  sparkleMs: 700,      // effect sparkle: ประกายหนึ่งจุดตั้งแต่ขึ้นจนหาย (เริ่มหลังช่อหยุด ระหว่างการ์ดขึ้น)
  // เปิดซองจดหมาย (S13): ตราเด้ง → ฝาพับ (ครึ่งแรกฝาปิดพับขึ้น ครึ่งหลังฝาเปิดพับลง) → จดหมายเลื่อนขึ้น → จดหมายขยายเป็นการ์ด
  sealPopMs: 200,
  flapOpenMs: 450,
  letterSlideMs: 500,
  letterSettleMs: 400,
  // หน้าผู้รับ (S14): ถอดรหัสภาพนานเกินเท่านี้ → แสดง "กำลังเตรียมของขวัญ…" / จุดเต้น 1 รอบ
  loadingDelayMs: 300,
  loadingPulseMs: 1000,
  toastMs: 2600        // ระยะเวลาที่ toast ค้างอยู่
});

/** ชื่อที่ใช้ใน storage */
export const STORAGE = deepFreeze({
  dbName: 'giftmicrosite',
  dbVersion: 1,
  legacyGiftsKey: 'giftmicrosite.gifts',            // localStorage ของ v1 (อ่านอย่างเดียว ห้ามลบ)
  legacyMigratedFlagKey: 'giftmicrosite.migratedToV2',
  soundPrefKey: 'giftmicrosite.sound',               // S23: เปิด/ปิดเสียงของผู้ดู ('on' | 'off') — ไม่มี/อ่านไม่ได้ = ปิด
  accountHintKey: 'giftmicrosite.account',           // D3: '1' = เครื่องนี้เคยเข้าสู่ระบบค้างไว้ → ตอนเปิดหน้าโหลด supabase-js มาตรวจ session (ไม่มี = ไม่โหลด)
  importMarksKey: 'giftmicrosite.imported',          // D3/D4: ของขวัญในเครื่องที่นำขึ้นบัญชีแล้ว แยกต่อบัญชี (ป้ายเท่านั้น ไม่ใช่ข้อมูลของขวัญ — services/import-marks.js)
  shareLinksKey: 'giftmicrosite.shareLinks',         // D4: token ของลิงก์ที่เครื่องนี้สร้าง แยกต่อบัญชี { [accountId]: { [giftId]: { shareId, token } } } — เปิดแผ่นส่งลิงก์ซ้ำแล้วคัดลอกได้
  pendingShareKey: 'giftmicrosite.pendingShare'      // D4: กด "ส่งลิงก์ให้ผู้รับ" ตอนยังไม่เข้าสู่ระบบ → { giftId, at } ข้ามการ redirect ไป Google แล้วทำต่อ (อายุ SHARE.pendingMinutes)
});
