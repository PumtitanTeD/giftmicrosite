# Architecture

เอกสารนี้อธิบายว่าโค้ดแบ่งชั้นอย่างไร ข้อมูลไหลอย่างไร และจะต่อขยายตรงไหน
กฎที่ต้องทำตามสรุปไว้ใน [CLAUDE.md](../CLAUDE.md) เหตุผลของการตัดสินใจอยู่ใน [DECISIONS.md](DECISIONS.md)

## โครงไฟล์

```
index.html              โครง HTML + CSP, โหลด src/main.js เป็น ES module
package.json            scripts: dev, dev:lan, test, test:browser, test:integration (D2), test:e2e, test:e2e:full — ตัวแอปไม่มี dependency / devDependency: @playwright/test (D1)
version.json            { app, minSchema } — แอปตรวจเมื่อ FEATURES.cloud = true (D1)
playwright.config.js    e2e: Chrome ในเครื่อง + dev server ของ repo / project quick และ full (D1)
.env.example            ชื่อค่าลับสำหรับ test ฝั่ง node (SUPABASE_DEV_SECRET_KEY — D2) — ค่าจริงอยู่ใน .env.local ที่ git ไม่เก็บ
scripts/dev-server.mjs  static server สำหรับพัฒนา (node:http)
scripts/og-image.mjs    สร้างภาพพรีวิวลิงก์ social/og-image.jpg (1200×630) จาก asset เดิม — Chrome ผ่าน @playwright/test (D4)
scripts/build-public.mjs  คัดลอกไฟล์ที่อนุญาต (ไม่ bundle) เข้า public/ + meta CSP ของ prod — Netlify รันตอน build (D5)
scripts/prod-bootstrap.mjs  รวม migration ทั้งหมด → supabase/prod-bootstrap.sql ให้ปั๊มรันใน SQL Editor ของ prod (D5)
netlify.toml            build + publish = public/ + security header + CSP header + cache (D5 — tests/deploy.test.js)
favicon.svg             ไอคอนแท็บ (D5)
social/og-image.jpg     og:image / twitter:image ภาพกลาง ไม่มีข้อมูลผู้ใช้ (D4)
vendor/supabase/        supabase-js 2.119.0 bundle ไฟล์เดียว + README (เวอร์ชัน ที่มา sha256 วิธีสร้างซ้ำ) + licenses (D1 — โหลดเมื่อ cloud = true เท่านั้น)
supabase/               ฝั่ง server (D1 เขียน / D2 ติดตั้งบน dev — SHARING.md)
  config.toml           Supabase CLI: schema ที่เปิด + verify_jwt = false ของ function
  migrations/0001_init.sql  ตาราง + RLS + เพดาน + trigger + RPC + bucket
  migrations/0002_d2_assets.sql  แถว asset ต้องตรงกับไฟล์จริง + สิทธิ์อัปโหลดนับขนาดจริง + เก็บกวาดไฟล์ค้าง (pg_cron) + index (D2)
  migrations/0003_d4_shares.sql  ลิงก์ใช้ได้ครั้งละ 1 ต่อของขวัญ (trigger + unique index) + สิทธิ์ระดับคอลัมน์ของ shares (D4)
  migrations/0004_d5_rate_limit.sql  rate limit ต่อ hash ของ IP (salt รายวัน) ของ open-gift / send-reply (D5)
  functions/_shared/    ตรรกะของ Edge Function เป็น ESM ล้วน (test ด้วย node): config, token, http (CORS), schedule, rate-limit (D5), open-gift, send-reply, cleanup-assets, db, log
  functions/open-gift/index.ts, send-reply/index.ts, cleanup-assets/index.ts   ต่อ Deno.serve + Supabase client เท่านั้น
src/
  main.js               bootstrap
  config.js             ค่าระบบ: SCHEMA_VERSION, LIMITS, THEMES, THEME_ALIASES, IMAGE, MOTION, SIGNATURE (S21), SCHEDULE (S22), AUDIO (S23), STORAGE, FEATURES, APP_VERSION / CLOUD, SHARE, QUOTA (D1) / CLEANUP (D2) / FEATURES.cloud = true + STORAGE.accountHintKey, importMarksKey + CLOUD.sessionWaitMs (D3)
  content/              pure data ที่ไม่ใช่ค่าระบบ
    catalog.js          แคตตาล็อก: CATALOG (ช่อดอกไม้สำเร็จ) + PARTS (ชิ้นส่วนช่อและซอง แยกตามชนิด)
    asset-geometry.js   พิกัดของ asset: GEOMETRY (ตามสเปกชุด asset) + STEM_HEADS (กรอบหัวดอกที่วัดจากไฟล์)
    flowers.js          รายการหน้าภาษาดอกไม้ 18 ดอก (ผูกกับ product / stem / filler + โอกาสของดอกที่ไม่มีช่อสำเร็จ)
    templates.js        เทมเพลตข้อความ: id ของโอกาสและข้อความ (ข้อความอยู่ใน i18n)
    audio.js            SOUND_CUES (จังหวะ → เสียง) + MUSIC_TRACKS (เพลงที่มีไฟล์จริง — ตอนนี้ว่าง) — S23
  core/                 pure logic (ไม่มี DOM, ไม่มี storage) → test ด้วย node ได้
    gift.js             createGift, validateGift, normalizeGift, summarizeGift + JSDoc types
    themes.js           normalizeTheme, getTheme (อ่าน theme registry ใน config)
    products.js         getProduct, selectableProducts, productsForOccasion, productEffects, productSettleEffects (อ่านแคตตาล็อก)
    parts.js            hasPart, getPart, partsOf (อ่านชิ้นส่วน PARTS — ชิ้นที่ hidden มองเหมือนไม่มี / UI อ่าน PARTS ผ่านไฟล์นี้เท่านั้น — S17)
    compose.js          จัดช่ออัตโนมัติ: composeBouquet / composeStem → ชั้นภาพ + ตำแหน่ง / balloonFan / placeStickers (S21) (pure, test ด้วย node)
    signature.js        ลายเซ็นมือ (S21): normalize พิกัด, ลดจุด RDP, เพดานจุด/เส้น, เส้นโค้ง Catmull-Rom → Bézier (S22), จังหวะเขียน
    schedule.js         ตั้งเวลาเปิด (S22): ISO พร้อม offset, scheduleIssue, countdown, พรุ่งนี้/วันเทศกาลถัดไป
    audio.js            musicTrackFor — เลือกเพลงตามของขวัญ (S23)
    environment.js      เลือก environment ของ cloud จาก hostname (D1)
    share-token.js      token ลิงก์ลับ: สุ่ม 32 byte → base64url / SHA-256 ของ byte ดิบ (D1 — ฝั่ง function เขียนแยกใน supabase/functions/_shared/token.js)
    account.js          บัญชี (D3): ทางเข้า e2e เฉพาะ dev + localhost / ชื่อจาก Google (ไม่มีอีเมล) / ?code= ?error= ตอนกลับจาก Google / เทียบเนื้อหา / แผนนำขึ้น (แยกต่อบัญชี — D4) / remapGiftIds (สำเนา id ใหม่ — D4)
    share.js            ลิงก์ลับ (D4): shareLink #/g/<token>, activeShare, shareBadges (ป้ายหน้ารายการ), scheduleEditable, clockOffset (เวลา server), peekGift
    csp.js              CSP ตาม environment (D3) — dev server, meta ของ public/ และ header ของ prod (headerPolicy — D5) ใช้ร่วมกัน
    version.js          เทียบเวอร์ชันกับ version.json → outdated / canWrite (D1)
    flowers.js          ภาษาดอกไม้: flowersFor (กรองตามโอกาส), sendTarget (ปลายทาง "ส่งดอกนี้"), flowerImage, flowerKeys
    migrate.js          v1 → v2 และโครง vN → vN+1
    errors.js           AppError { code, cause, details }
    ids.js              newId() แบบ UUID v4
  services/
    storage/
      index.js          interface (JSDoc) + createStorage() เลือก adapter
      indexeddb.js      adapter หลัก
      memory.js         adapter สำหรับ test และเป็นตัวอ้างอิงของ contract
      cloud.js          adapter ของ Supabase + shares (สร้าง/ปิด/รายการลิงก์ คำตอบ overview — D4) / 23505 = cloud/conflict (D4)
      legacy-localstorage.js   อ่าน v1 เพื่อ migrate เท่านั้น
    migrate-legacy.js   ย้าย v1 → storage ปัจจุบันตอนเริ่มแอป
    image.js            compressImage (รูป + รูปย่อ), measureImage → Blob
    audio.js            เสียงหน้าผู้รับ (S23): Web Audio สังเคราะห์ 9 เสียง + เพลง (ถ้ามีไฟล์) — AudioContext สร้างตอนแตะเท่านั้น
    storage/preferences.js  ค่าตั้งของผู้ดู (S23 เปิด/ปิดเสียง) — localStorage ครอบ try/catch (D1 — DECISIONS ข้อ 38)
    cloud/client.js     สร้าง Supabase client จาก vendor/ ด้วย dynamic import (D1 — main.js เรียกเมื่อต้องใช้บัญชีเท่านั้น)
    cloud/account.js    เข้าสู่ระบบ Google (PKCE) / ออก / profile (D3)
    cloud/import.js     นำของขวัญในเครื่องขึ้นบัญชี: ทีละชิ้น ตรวจแล้วจึงติดป้าย ไม่ลบเอง (D3) / id ชนกับบัญชีอื่น = สำเนา id ใหม่ (derivedId) + importGift ชิ้นเดียว (D4)
    cloud/receiver.js   หน้าผู้รับเรียก open-gift / send-reply / รูปจาก signed URL ด้วย fetch ล้วน — ไม่โหลด supabase-js (D4)
    import-marks.js     ป้าย "นำขึ้นแล้ว" แยกต่อบัญชี { v: 2, accounts } ผ่าน preferences — โหมดในเครื่องอ่านได้โดยไม่โหลด cloud (D3 / D4)
    share-links.js      token ของลิงก์ที่เครื่องนี้สร้าง (แยกต่อบัญชี) + เจตนา "ส่งลิงก์" ข้าม redirect ของ Google — preferences (D4)
    version-check.js    อ่าน version.json (no-store) + writeGate (D1)
  ui/
    router.js           parseHash() (pure, รับ query เฉพาะ #/create / #/g/<token> = receive — D4) + createRouter() (ถาม view.canLeave() ก่อนเปลี่ยน route)
    dom.js              el(), createScope(), createToast()
    components/update-banner.js  แถบ "มีเว็บเวอร์ชันใหม่ แตะเพื่อโหลดใหม่" (D1)
    components/account.js  แถบบัญชี + แผ่นเข้าสู่ระบบ + แถบนำของขึ้นบัญชี + ลิงก์ลบสำเนาในเครื่อง (D3 — เรียกผ่าน account ที่ main.js สร้าง)
    components/share-sheet.js  แผ่นส่งลิงก์ (สร้าง/คัดลอก/แชร์/ปิด/สร้างใหม่) + แผ่นรายการคำตอบ / ยังไม่เข้าสู่ระบบ = แผ่นเข้าสู่ระบบ (D4 — ผ่าน sharing ที่ main.js สร้าง)
    cue.js              cue(node, name) — event "gift:cue" ของจังหวะในหน้าผู้รับ (S23: view.js แปลงเป็นเสียงที่เดียว)
    format.js           formatDate, formatBytes, errorText
    views/              home.js, create.js (หน้าสร้าง #/create + หน้าแก้ไข #/edit/<id>), view.js (หน้าตัวอย่าง + ขั้นแกะที่หน้าผู้รับใช้ร่วม), flowers.js (#/flowers), not-found.js,
                        receive.js (หน้าผู้รับจากลิงก์ลับ #/g/<token> — D4: peek → ล็อก/กล่อง → แตะ = เปิดเต็ม → ขั้นแกะของ view.js)
    components/         gift-form.js (ฟอร์มของขวัญ ใช้ร่วมกันโดยหน้าสร้างและหน้าแก้ไข + isDirty),
                        festival-kits.js (ชุดเทศกาลแตะเดียว บนสุดของหน้าสร้าง — S18),
                        hero-picker.js (ส่วน "เลือกของขวัญ": ไม่ใส่ / แท็บดอกไม้ 3 โหมด / เค้ก / ช็อกโกแลต / ตุ๊กตา — S19 เดิม flower-picker.js),
                        gift-item-picker.js (แท็บช็อกโกแลต/ตุ๊กตา — S20), balloon-picker.js (ส่วน "ลูกโป่ง" checkbox 5 สี — S20),
                        gift-item-hero.js (ช็อกโกแลต/ตุ๊กตาหน้าผู้รับ แตะแล้วเด้ง/กอด — S20),
                        sticker-picker.js (ส่วน "สติกเกอร์": แถบหมวด + grid 4 คอลัมน์ checkbox ≤ 4 ชิ้น + แถบที่เลือกไว้ — S21),
                        signature-pad.js (แผ่นเซ็นลายมือ canvas 5:2 ใต้ช่อง "จากใคร" — S21),
                        card-stickers.js (สติกเกอร์บนการ์ดหน้าผู้รับ วางตาม layout จริง + เด้งเข้า — S21),
                        signature-mark.js (ลายเซ็นมือหน้าผู้รับ SVG + เขียนตอนถึงหน้าสุดท้าย — S21),
                        schedule-picker.js (ส่วน "ตั้งเวลาเปิด": สวิตช์ + chip + วันที่/เวลา native — S22),
                        countdown.js (นาฬิกานับถอยหลัง คำนวณจาก Date.now ทุก tick ไม่แตะ DOM — S22),
                        locked-gift.js (หน้าผู้รับก่อนถึงเวลา: กล่อง/ซองล็อก + นับถอยหลัง — S22),
                        sound-controls.js (chip "เปิดเสียง" + ปุ่มเสียงมุมขวาบน — S23),
                        balloons.js (ลูกโป่งหลังของขวัญหลัก หรือเป็นตัวหลักเอง ปล่อย/เรียกกลับ — S20 / รูปย่อหน้ารายการ S21),
                        scroll-strip.js (แถบ radio เลื่อนแนวนอน ขอบจาง — แถบกรอง + แท็บของขวัญหลัก — S20),
                        cake-picker.js, cake-composer.js (เค้ก + เทียน ใช้ทั้งตัวอย่าง หน้าผู้รับ รูปย่อ), cake-hero.js (เค้กเป่าเทียนหน้าผู้รับ),
                        controls.js (วงกลมสี + ปุ่ม – n + ใช้ร่วมกัน — S19),
                        photo-picker.js (ส่วนรูปในฟอร์ม: 0–5 รูป เลือกหลายรูป คำบรรยาย เลื่อนลำดับ — S17),
                        photo-album.js (อัลบั้มโพลารอยด์ในหัวการ์ดของหน้าผู้รับ + dialog ดูรูปใหญ่ — S17),
                        gift-content.js, gift-box.js, bouquet.js, preview-bar.js, panels.js,
                        choice-cards.js (กลุ่มตัวเลือกแบบการ์ด), theme-picker.js, product-picker.js,
                        template-picker.js (ปุ่ม + panel เทมเพลตข้อความใต้ช่องข้อความ),
                        message-pages.js (ข้อความ 1–5 หน้าในหน้าสร้าง),
                        card-pager.js (ผู้รับอ่านการ์ดทีละหน้า: ปุ่ม ปัด คีย์บอร์ด),
                        reply-sheet.js (ตอบขอบคุณ: ปุ่ม + <dialog> — ส่งจริงใน D4),
                        envelope.js (ซองจดหมายประกอบจากชั้นภาพ + ถอดรหัสก่อนแสดง),
                        packaging-picker.js (ส่วน "การห่อ": กล่อง / ซอง 10 แบบ),
                        bouquet-composer.js (วาดผลการจัดช่อเป็น DOM — ใช้ทั้งภาพตัวอย่าง หน้าผู้รับ และรูปย่อ),
                        occasion-filter.js (แถบกรองตามโอกาส — ตัวเลือกช่อดอกไม้ + ภาษาดอกไม้),
                        flower-guide.js (เนื้อหาภาษาดอกไม้ — หน้า #/flowers และ <dialog> ในส่วนดอกไม้ของหน้าสร้าง)
    effects/            index.js (registry), confetti.js, petals.js, sparkle.js (ประกายหลังช่อหยุด),
                        snow.js (ambient ของ xmas — ตลอดเวลา), fireworks.js, hearts.js (ธีมเทศกาล — S18)
  i18n/th.js            ข้อความ UI ทั้งหมด + t(key, params)
styles/
  tokens.css            ตัวแปรของตัวแอป
  base.css              reset, ตัวอักษร, โครงหน้า, utility
  components.css        ปุ่ม, รายการ, ฟอร์ม, toast, หน้าผู้รับ, แถบตัวอย่าง
  unwrap.css            ขั้นแกะของขวัญ + effect
  reader.css            อ่านการ์ดหลายหน้า + sheet ตอบขอบคุณ (สี/เวลาใช้ token เหมือน unwrap.css)
  envelope.css          ซองจดหมาย (ตัวเลือก + เปิดซอง) + การ์ดแบบจดหมาย (สี/เวลา/พิกัดใช้ token และ --env-* เท่านั้น)
  themes.css            token ของหน้าผู้รับ ต่อธีม (--gift-*)
assets/                 ภาพ (WebP มี alpha) — CREDITS.md (ที่มา/license ทุกไฟล์) + manifest.json (sha256 ของชุด v1)
  products/             ช่อดอกไม้สำเร็จ + ภาพย่อ <id>-thumb.webp
  stems/                ก้านดอกเดี่ยว stem-* และดอกแซม filler-* (600×1500)
  wrapping/             กระดาษห่อ wrap-*-back/front, โบว์ ribbon-* (1120×1400), ปลอกก้านเดี่ยว sleeve-* (600×1500)
  envelopes/            ซอง 4 ชั้น (1400×1000) + letter / plate (1000×1400)
  seals/                ตราประทับ (300×300) คู่กับซองแต่ละแบบ
tests/                  node --test (*.test.js)
  shared/               storage contract ที่ไม่ผูกกับ runner (DECISIONS ข้อ 18) + Supabase client จำลอง (fake-supabase.js — D1)
  browser/              contract กับ IndexedDB จริง + ตรวจพิกเซลของภาพ — npm run test:browser
  integration/          Supabase dev จริง (*.int.js — ไม่อยู่ใน npm test): RLS, เพดาน, ขนาดไฟล์, Edge Function, เก็บกวาด, storage contract — npm run test:integration (D2)
  e2e/                  Playwright (D1 — DECISIONS ข้อ 42): fixtures.js + quick/ (npm run test:e2e) + full/ (npm run test:e2e:full)
                        cloud.js + quick/account.spec.js, import.spec.js (D3 — Supabase dev จริง ผู้ใช้ทดสอบสร้าง/ลบทุก test / ไม่มี .env.local = ข้าม)
                        quick/share.spec.js (D4 — ผู้สร้าง + ผู้รับ 2 browser context บน dev / ตัวส่งต่อ Edge Function proxyFunctions / token ทุกตัวจดไว้ตรวจ log)
docs/                   เอกสารนี้, DATA-MODEL.md, DECISIONS.md, CONTENT.md, QA-CHECKLIST.md, SHARING.md (สิ่งที่ server ต้องทำในเฟส D — S22)
```

## ชั้นและทิศทางการ import

```
ui  ──→  services  ──→  core  ──→  config, content
 │                        ↑
 └────────────────────────┘        i18n ← ui เท่านั้น
```

| ชั้น | ทำอะไร | ห้าม |
|---|---|---|
| `config.js` | ค่าคงที่ของระบบ | import อะไรก็ตาม |
| `content/` | ข้อมูลเนื้อหา เช่น แคตตาล็อกสินค้า | import อะไรก็ตาม, DOM, ข้อความที่ผู้ใช้เห็น (อยู่ใน i18n) |
| `core/` | รูปร่างข้อมูล, การตรวจ, การแปลงเวอร์ชัน | DOM, storage, import นอก `core/`, `config.js` และ `content/` |
| `services/` | คุยกับโลกภายนอก: IndexedDB, localStorage (v1 + ค่าตั้งของผู้ดู), canvas, Supabase (D1) | import จาก `ui/` |
| `ui/` | หน้าจอและการโต้ตอบ | เรียก `indexedDB` / `localStorage` ตรง, import adapter / `services/cloud/` / `vendor/` ตรง |
| `i18n/` | ข้อความที่ผู้ใช้เห็น | — |

`main.js` เป็นที่เดียวที่ประกอบทุกชั้นเข้าด้วยกัน: สร้าง storage แล้วส่งเข้า view ผ่าน argument (dependency injection) view จึงไม่รู้ว่าข้างหลังเป็น IndexedDB หรืออย่างอื่น

## ลำดับตอนเริ่มแอป (`main.js`)

0. hash เป็น `#/g/<token>` → **โหมดผู้รับ** (D4): ตั้ง `--motion-*` → โหลด `services/cloud/receiver.js` + `views/receive.js` (dynamic import) → router ที่มีแค่หน้าผู้รับ — ไม่ทำขั้น 2–5 เลย (ไม่เปิด IndexedDB ไม่ย้ายข้อมูล v1 ไม่อ่านบัญชี ไม่โหลด supabase-js / ค่าเปิดเสียงจำในหน่วยความจำ) / ไปหน้าอื่น = โหลดหน้าใหม่เป็นแอปเต็ม (และกลับกัน)
1. ตั้ง CSS custom properties `--motion-*` บน `:root` จาก `config.MOTION`
2. สร้าง storage (`createStorage()`) และ toast
3. `runLegacyMigration()` ย้ายข้อมูล v1 ถ้ามี ถ้าพลาดจะไม่ขวางแอป
4. สร้าง router แล้ว `start()` ซึ่ง mount view ตาม hash ปัจจุบัน
5. `FEATURES.cloud = true` เท่านั้น (D1 ปิดอยู่): ตรวจ `version.json` → แถบเวอร์ชันใหม่ + writeGate — D3 จะสร้าง cloud client + cloud adapter ที่ขั้นนี้

## Router และวงจรชีวิตของ view

- hash router: `#/`, `#/create`, `#/flowers`, `#/view/<id>`, `#/edit/<id>`, `#/g/<token>` (D4 — แอปโหมดผู้รับ) เส้นทางที่ไม่รู้จักไปหน้ารายการ ส่วน `%`-encoding ที่ผิดไป route `notFound`
- `parseHash()` เป็น pure function จึง test ใน node ได้ และ `Href.view(id)` เป็นที่เดียวที่สร้างลิงก์ไปหน้าผู้รับ
- ทุก view เป็น object `{ mount(container, params), unmount() }` และมี `canLeave()` ได้ (S16 หน้าสร้าง/แก้ไข)
- ก่อนเปลี่ยน route router ถาม `canLeave()` ของ view ปัจจุบัน: คืน false = เดินกลับไปรายการ history เดิมด้วย `history.go()` (router ใส่ลำดับ `routerIndex` ใน `history.state` ของทุกรายการ — S17: ไม่เกิดรายการซ้ำ กดย้อนครั้งเดียวออกได้เมื่อยืนยัน) view เดิมจึงไม่ถูก mount ใหม่และสิ่งที่กรอกไว้ไม่หาย / reload หรือปิดแท็บใช้ `beforeunload` ใน `gift-form.js` (DECISIONS ข้อ 28)
- เมื่อ hash เปลี่ยน router เรียก `unmount()` ของ view เดิม ล้าง container แล้ว mount view ใหม่
- router ตั้ง `document.title` จากชื่อ route ผ่าน option `title(name)` (key `title.*` ใน i18n map อยู่ใน `main.js`) ไม่รับ params ชื่อหน้าจึงไม่มีข้อมูลของผู้ใช้ (DECISIONS ข้อ 16)
- view โหลดข้อมูลแบบ async จึงต้องเช็ก `scope.disposed` หลังทุก `await` เพื่อไม่เขียนลงหน้าที่ถูกแทนที่ไปแล้ว

`createScope()` (ใน `ui/dom.js`) คือเครื่องมือเก็บกวาดของ view:

| เมธอด | ใช้ทำอะไร |
|---|---|
| `scope.on(target, type, fn)` | ลง listener ที่ถอดเองเมื่อ dispose |
| `scope.timeout(fn, ms)` | setTimeout ที่ถูกยกเลิกเมื่อ dispose |
| `scope.onDispose(fn)` | งานเก็บกวาดอื่น เช่น revoke object URL, ถอด class ที่ body |
| `scope.dispose()` | เรียกใน `unmount()` |

## การไหลของข้อมูล

**สร้างของขวัญ** (`views/create.js` → `components/gift-form.js`)

1. เลือกรูป → `images.compress(file)` → `{ blob, width, height, bytes }` และ preview ด้วย object URL
2. กดบันทึก → `createGift(input)` ได้ `{ gift, assets }` → `validateGift(gift)` แล้วแปลงปัญหาเป็นข้อความไทย
3. `storage.gifts.save(gift, assets)` ซึ่งตรวจซ้ำอีกครั้งก่อนเขียน แล้วเขียนทั้งสอง store ใน transaction เดียว
4. toast แล้วไปหน้าผู้รับ `#/view/<id>` ทันที (ปุ่ม "← กลับ" บนแถบตัวอย่างพากลับหน้ารายการ)

**แก้ไขของขวัญ** (S16 `#/edit/<id>` — ฟอร์มเดียวกับหน้าสร้าง)

1. `storage.gifts.get(id)` + `storage.assets.get(รูปเดิม)` → `giftToInput(gift)` เป็นค่าเริ่มต้นของฟอร์ม (ไม่พบ/อ่านไม่ได้ → "ไม่พบของขวัญ")
2. กดบันทึก → `editGift(existing, input)`: คง id, createdAt, field และ block ที่ไม่รู้จัก / updatedAt = ตอนนี้ / รูปเดิมไม่แตะ = `keepPhoto` (ไม่เขียนรูปซ้ำ)
3. `storage.gifts.save(gift, assets)` เขียนทับ และลบ asset เดิมที่ไม่มี block อ้างแล้ว (เปลี่ยน/เอารูปออก รวมรูปย่อ) ใน transaction เดียวกัน
4. toast `edit.saved` แล้วไปหน้าผู้รับ

**หน้ารายการ** (`views/home.js`)

1. `storage.gifts.list()` ได้สรุป (`GiftSummary`) เรียงใหม่สุดก่อน ถ้ายังไม่มีของขวัญ แสดงหน้าแนะนำผู้ใช้ใหม่ (`onboard.*`) แทนรายการ
2. แสดงรายการทันที แล้วโหลดรูปย่อทีละชิ้นด้วย `storage.assets.get(thumbAssetId)` → object URL (ไม่มีรูปย่อ → รูปเต็ม)
3. ลบ: `confirm` → `storage.gifts.remove(id)` ซึ่งลบ asset ทั้งหมดของของขวัญนั้น (รวมรูปย่อ) → โหลดรายการใหม่
4. ท้ายหน้า: `storage.gifts.listUnreadable()` (ข้อมูลเสีย / schema ใหม่กว่า) แสดงพร้อมปุ่มลบทีละชิ้น ถ้าอ่านส่วนนี้ไม่ได้ ไม่ขวางรายการหลัก

**หน้าผู้รับ** (`views/view.js`)

1. `storage.gifts.get(id)` ได้ของขวัญที่ normalize แล้ว หรือ `null` (แสดง "ไม่พบของขวัญนี้")
2. โหลด asset ของ photo block เป็น object URL
3. `buildGiftContent(gift, { resolveAssetUrl })` สร้าง card โดยวาด block ตามลำดับ
4. `createUnwrap()` ถอด card ออกจาก DOM แล้วเริ่มที่กล่องปิด

## ขั้นแกะของขวัญ

สถานะอยู่ที่ `.gift-view[data-state]` และไม่ถูกจำ เข้าหน้านี้ทุกครั้งเริ่มที่ `closed`

```
closed ──(แตะ / Enter / Space)──→ opening ──→ open
   ↑                                            │
   └──────────── "แกะอีกครั้ง" ─────────────────┘
```

| ช่วงของ opening | เวลา | ใครขับ |
|---|---|---|
| 1 กล่องสั่น | `MOTION.shakeMs` | CSS |
| 2 ฝาลอย หมุน จาง | `MOTION.lidMs` | CSS (delay = ช่วง 1) |
| 3 กล่องจาง + card เข้า | `MOTION.revealMs` | `view.js` เริ่มเมื่อ `animationend` ของฝา |

- ก่อนช่วง 3 card ไม่อยู่ใน DOM จึงมองไม่เห็นและ screen reader อ่านไม่ได้
- ทุกจุดที่รอ `animationend` มี timeout สำรอง (`MOTION.fallbackSlackMs`)
- ตอนเริ่มช่วง 3 กล่องถูกตรึงตำแหน่งด้วย `position: absolute` เพื่อไม่ให้กระโดดเมื่อ card เข้ามา
- `prefers-reduced-motion`: ข้ามไป `open` ทันที ไม่มี animation
- จบแล้ว focus ไปที่ `h1` ชื่อผู้รับ และ "แกะอีกครั้ง" คืน focus ให้ปุ่มกล่อง
- แถบ "โหมดตัวอย่าง" เป็น element แยกนอก `.gift-view` และอยู่บนสุดตลอด

## ธีมและ effect

รายการธีมมีแหล่งเดียวคือ `config.THEMES` ซึ่งเป็น array ของ `{ id, effects }` ธีมหนึ่งธีมประกอบจาก 4 ส่วนที่ต้องตรงกัน และ `tests/themes.test.js` ตรวจให้

| ส่วน | อยู่ที่ |
|---|---|
| รายการและ effect | `THEMES` ใน `src/config.js` |
| token สีและรูปทรง | บล็อก `[data-theme="id"]` ใน `styles/themes.css` (ต้องกำหนดครบทุก token) |
| ชื่อและคำอธิบาย | `theme.<id>.name` / `theme.<id>.desc` ใน `src/i18n/th.js` |
| effect | ฟังก์ชันใน `src/ui/effects/` ที่ลงทะเบียนใน `EFFECTS` |

- element ใดก็ตามที่ใส่ `data-theme="id"` จะได้ token ของธีมนั้น ใช้อยู่ 3 ที่คือ `.gift-view` (หน้าผู้รับ), ตัวอย่างในตัวเลือกธีม, และรูปย่อของของขวัญที่ไม่มีรูปในหน้ารายการ
- `.gift-view` ได้ token ของธีมเริ่มต้นเสมอ เป็นชั้นกันพลาดเมื่อ `data-theme` ผิด
- CSS ของหน้าผู้รับและกล่องใช้ `var(--gift-*)` เท่านั้น ไม่มีสีตายตัว ธีมใหม่จึงไม่ต้องแตะ `components.css` หรือ `unwrap.css`
- test ตรวจ contrast (WCAG ≥ 4.5:1) ของ text, muted, accent บน surface และ text, muted บน bg

**Effect** คือฟังก์ชัน `(stage, { reducedMotion, origin }) => cleanup` โดย `stage` คือ `.gift-view` ซึ่ง clip ส่วนที่ล้นแล้ว `view.js` เรียก `runEffects()` ตอนเริ่มช่วง 3 ของการแกะ และเรียก `cleanup` เมื่อกด "แกะอีกครั้ง" หรือ unmount effect ต้องลบ DOM ของตัวเองเมื่อเล่นจบ, ไม่ทำให้เกิด scroll, ไม่รับ pointer event, และตัดสินเองว่าจะทำอะไรเมื่อ `reducedMotion` เป็นจริง (confetti เลือกไม่แสดง)

## สินค้า (ช่อดอกไม้)

สินค้าหนึ่งรายการประกอบจาก 3 ส่วนที่ต้องตรงกัน และ `tests/catalog.test.js` ตรวจให้ (ไฟล์ภาพ CREDITS และ manifest ตรวจใน `tests/assets.test.js`)

| ส่วน | อยู่ที่ |
|---|---|
| ข้อมูล | entry ใน `src/content/catalog.js` |
| ภาพ | ไฟล์ที่ `image` ชี้ ใต้ `assets/products/` (ภาพเต็ม ใช้ในหน้าผู้รับ) + ภาพย่อที่ `thumb` ชี้ (`<id>-thumb.webp` 280×350 ใช้ในตัวเลือก หน้ารายการ และหน้าแนะนำ) |
| ชื่อ ความหมาย alt | `product.<id>.name` / `.meaning` / `.alt` ใน `src/i18n/th.js` |

entry ที่มี `hidden: true` มีภาพแล้วแต่ยังไม่เปิดใช้ แอปมองเหมือนไม่มีสินค้านี้ (`getProduct` คืน null, เลือกไม่ได้) และยังไม่ต้องมีข้อความใน i18n เปิดใช้ = ลบ `hidden` + เพิ่มข้อความ

ของขวัญอ้างสินค้าด้วย block `{ type: 'product', productId }` (ดู [DATA-MODEL.md](DATA-MODEL.md)) และสินค้าปรากฏ 3 ที่

- **หน้าสร้าง:** `product-picker.js` สร้างตัวเลือกจาก `selectableProducts('flower')` บวกตัวเลือก "ไม่ใส่ดอกไม้" ซึ่งเป็นค่าเริ่มต้น
- **หน้ารายการ:** รูปย่อเลือกตามลำดับ รูปที่ผู้ใช้ใส่ > ภาพช่อดอกไม้ > พื้นตามธีม และบรรทัด meta ต่อท้ายด้วยชื่อช่อ
- **หน้าผู้รับ:** ภาพช่อเต็มขนาดเป็นตัวหลักเหนือการ์ด (`bouquet.js`) ส่วนในการ์ดเป็นป้าย "ชื่อช่อ · ความหมาย" (`gift-content.js`)

`choice-cards.js` คือกลุ่มตัวเลือกแบบการ์ดที่ตัวเลือกธีมและตัวเลือกดอกไม้ใช้ร่วมกัน เป็น `<fieldset>` กับ radio จริงที่ซ่อนแบบ visually-hidden จึงได้พฤติกรรมคีย์บอร์ดและ screen reader ของ radio group โดยไม่ต้องเขียนเอง ตัวเลือกแบบเลือกหนึ่งอย่างในอนาคตควรใช้ component นี้

## Asset ชุด v1 (ชิ้นส่วนช่อดอกไม้และซอง)

นำเข้าใน S10 ยังไม่มี UI ใช้ (เริ่ม S12–S15) โครงที่วางไว้:

- `assets/manifest.json` คือรายการไฟล์ของชุด v1 พร้อม sha256, canvas และ bbox — ไฟล์ใน repo ต้องตรงกับ manifest เสมอ (เปลี่ยนภาพ = นำเข้าชุดใหม่พร้อม manifest ใหม่)
- `PARTS` ใน `catalog.js` ลงทะเบียนทุกไฟล์ตามชนิด: `stem`, `filler`, `wrap` (back + front), `ribbon`, `sleeve`, `envelope` (back, front, flapClosed, flapOpen, sheet + id ของ seal), `seal`
- พิกัดทุกตัวที่โค้ดประกอบภาพต้องใช้อยู่ใน `asset-geometry.js` เป็นหน่วย px ของ canvas ต้นฉบับ ตอนแสดงให้คูณสเกล ห้ามเขียนตัวเลขพิกัดซ้ำใน UI หรือ CSS
- ไฟล์ก้านวางหัวดอกไว้ต่ำกว่า `GEOMETRY.stem.headCenter` (y 330) ราว 200–600px จึงต้องเลื่อนแต่ละก้านด้วย `headCenter − จุดกลางของ STEM_HEADS[id]`
- ตรวจ 2 ชั้น: `tests/assets.test.js` (ชื่อ, canvas, alpha, ขนาดไฟล์ตามชนิด (bouquet 500 / stem 150 / wrap 300 / ribbon 150 / sleeve 150 / ชั้นซอง 200 / seal 60 KB), sha256, CREDITS, พิกัดเทียบ bbox) และ `tests/browser/asset-cases.js` (ขอบและมุมโปร่งใส, bbox จริง)

## Error

- core และ services โยน `AppError` ที่มี `code` (รายการอยู่ใน `core/errors.js`) ไม่มีข้อความสำหรับผู้ใช้
- adapter แปลง `DOMException` ของ IndexedDB เป็น `storage/unavailable`, `storage/quota` หรือ `storage/failed`
- UI เรียก `errorText(err)` ซึ่งหา key `error.<code>` ใน i18n ถ้าไม่มีใช้ `error.unknown`
- `tests/i18n.test.js` ตรวจว่า error code ที่อาจถึงผู้ใช้มีข้อความไทยครบ

## Accessibility และ responsive (S9)

- ทุกหน้าใช้คีย์บอร์ดอย่างเดียวได้: ฟอร์มเรียงตามลำดับ Tab, ตัวเลือกการ์ดเป็น radio จริง (ลูกศรเปลี่ยนค่า), ช่องเลือกรูปเป็น input file ที่ซ่อนแต่ยังรับ focus (focus แสดงที่กรอบเลือกรูป)
- เข้าหน้าผู้รับแล้ว focus อยู่ที่ปุ่มกล่อง / แกะจบแล้ว focus ไปที่ชื่อผู้รับ
- focus ring: แอปใช้ `--focus`, หน้าผู้รับใช้ `--gift-focus` ตามธีม (test ตรวจ contrast ≥ 3:1 กับพื้นและการ์ด), แถบตัวอย่างใช้สีขาว
- error ในฟอร์ม: ช่องที่ผิดได้ `aria-invalid="true"` + `aria-describedby="form-error"` และ focus ไปที่ช่องแรกที่ผิด ช่องที่กรอกแล้วหลุดสถานะผิดทันที
- เป้าแตะขั้นต่ำ 44×44px (`.btn-sm`, ลิงก์กลับ, แถบตัวอย่าง, ปุ่มแกะอีกครั้ง)
- reduced motion: animation ของหน้าผู้รับปิดทั้งหมด (`unwrap.css`) และ effect (confetti, petals) ไม่สร้าง element เลย
- ภาพทุกภาพมี `width`/`height` กัน layout shift ภาพตกแต่งใช้ `alt=""` ภาพสินค้าในรายการและตัวเลือกใช้ `loading="lazy"` + `decoding="async"`
- จอแนวนอนที่เตี้ย (`orientation: landscape` และสูง ≤ 500px): หน้าผู้รับวางช่อดอกไม้ซ้าย (sticky ค้างในจอ) การ์ดขวา และกล่องเล็กลง
- ขนาดโหลดหน้าแรก (หน้าแนะนำ, ไม่มี cache, วัดใน S9): JS ~157KB / 34 ไฟล์, CSS ~36KB / 5 ไฟล์, ภาพ ~22KB / 1 ไฟล์ — ไม่มี build step จึงไม่ได้ minify หรือรวมไฟล์

## Security และ privacy

- CSP (meta ใน `index.html`): `default-src 'self'; img-src 'self' blob: data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'` — ฉบับเมื่อเปิด cloud อยู่ใน [SHARING.md](SHARING.md) (ยังไม่เปิดใช้)
- ลิงก์ลับ ภัยคุกคาม และสิ่งที่ server บังคับ: [SHARING.md](SHARING.md)
- ผลที่ตามมาซึ่งต้องรู้เวลาเขียนโค้ด
  - ห้าม inline script, `style="..."` ใน HTML, และ `setAttribute('style', ...)` แต่แก้ผ่าน `element.style` ได้
  - `fetch()` ไปที่ blob URL หรือโดเมนอื่นถูกบล็อก (ไม่มี `connect-src` จึงใช้ `default-src 'self'`) ถ้าจะต่อ backend ต้องเพิ่ม `connect-src`
  - ฟอนต์และรูปจากโดเมนอื่นใช้ไม่ได้
- `referrer: no-referrer` และ `robots: noindex`
- ข้อมูลผู้ใช้เข้า DOM ทาง `textContent` เท่านั้น
- dev server กัน path traversal, ไม่เสิร์ฟไฟล์ที่ขึ้นต้นด้วยจุด และ bind `127.0.0.1` เป็นค่าตั้งต้น

## จุดต่อขยาย

| อยากเพิ่ม | แก้ตรงไหน |
|---|---|
| **backend** (Supabase — D1 ทำแล้ว) | `services/storage/cloud.js` ผ่าน `tests/shared/storage-contract.js` ด้วย client จำลองแล้ว (`tests/cloud-storage.test.js`) — D3 ต่อ client จริงที่ `main.js` + `connect-src` ตาม SHARING.md |
| **share link** | ทำแล้ว (D4): `storage.shares` + `components/share-sheet.js` (ผู้ส่ง) / route `#/g/<token>` + `views/receive.js` + `services/cloud/receiver.js` (ผู้รับ) — ขั้นแกะใช้ `createUnwrap` / `prepareGift` / `showLocked` ของ `views/view.js` ร่วมกับหน้าตัวอย่าง |
| **ยืนยันตัวผู้รับ** | เพิ่มขั้นก่อน `storage.gifts.get()` ใน `views/view.js` หรือทำเป็น view แยกแล้วเพิ่ม route |
| **สินค้าใหม่** | เพิ่ม entry ใน `src/content/catalog.js` + ไฟล์ภาพ + ข้อความใน i18n แล้วรัน `npm test` ตัวเลือกในหน้าสร้างอ่านจากแคตตาล็อกจึงขึ้นเอง ประเภทใหม่ที่ไม่ใช่ดอกไม้ใช้ `category` ใหม่และ block `product` เดิม |
| **เปลี่ยนภาพสินค้า** (เช่น ภาพจริง) | วางไฟล์ใน `assets/products/` แล้วแก้ `image`, `width`, `height` ของ entry นั้น + ภาพย่อ + บรรทัดใน `assets/CREDITS.md` (ไฟล์ชุด v1 ต้องอัปเดต `assets/manifest.json` ด้วย) |
| **block ชนิดใหม่** (หลายรูป, วิดีโอ) | เพิ่มชนิดใน `core/gift.js` (validate, normalize) → เพิ่มตัววาดใน `BLOCK_RENDERERS` ของ `components/gift-content.js` → ปรับ `LIMITS` ใน config โค้ดเวอร์ชันเก่าที่เจอ block ที่ไม่รู้จักจะเก็บไว้และข้ามการแสดง |
| **asset ชนิดใหม่** (วิดีโอ) | เพิ่มค่า `kind` ใน `validateAssets()` store `assets` รองรับ Blob ทุกชนิดอยู่แล้ว |
| **ธีม** | เพิ่ม `{ id, effects }` ใน `THEMES` → เพิ่มบล็อก `[data-theme="id"]` ใน `themes.css` ให้ครบทุก token → เพิ่มชื่อใน i18n แล้วรัน `npm test` ตัวเลือกธีมและหน้ารายการอ่านจาก registry จึงขึ้นเอง |
| **effect ใหม่** | เขียนไฟล์ใน `src/ui/effects/` → ลงทะเบียนใน `EFFECTS` → เพิ่มเวลาใน `config.MOTION` เป็น `<ชื่อ>Ms` และ CSS var ใน `main.js` → ใส่ชื่อใน `effects` ของธีม |
| **เปลี่ยนชื่อหรือยุบธีม** | เพิ่มชื่อเดิมใน `THEME_ALIASES` ไม่ต้อง migrate (ดู [DATA-MODEL.md](DATA-MODEL.md)) |
| **ภาษาอังกฤษ** | ทำ `i18n/en.js` รูปแบบเดียวกับ `th.js` แล้วให้ `main.js` เลือกชุดข้อความ โค้ด UI ไม่มีข้อความฝังอยู่ (มี test ตรวจ) |
| **แก้ไขของขวัญ** | `storage.gifts.save()` เขียนทับได้อยู่แล้ว และลบ asset ที่ไม่มี block อ้างถึงให้เอง |
| **เปลี่ยน schema** | ทำตามนโยบายใน [DATA-MODEL.md](DATA-MODEL.md) |
