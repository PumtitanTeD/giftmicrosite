# Sharing — ระบบแชร์ลิงก์ (เฟส Deploy D1–D6)

แผนรวมอยู่ที่ [DECISIONS.md](DECISIONS.md) ข้อ 14 / การตัดสินใจของ D1 อยู่ที่ข้อ 40–43 / D2 ข้อ 44 / D3 ข้อ 45 / D4 ข้อ 46
สถานะ: **D4 เสร็จ** = ส่งลิงก์ลับ + หน้าผู้รับ `#/g/<token>` + ตอบขอบคุณ ใช้ได้จริงบน dev (localhost / 127.0.0.1) / **D5 ส่วน A** = config prod + build + header + rate limit (prod ยังไม่ถูกแตะ — ส่วน B)

| ส่วน | ไฟล์ | สถานะ |
|---|---|---|
| ตาราง + RLS + เพดาน + RPC + bucket | `supabase/migrations/0001_init.sql` | รันบน dev แล้ว (D2) |
| ขนาดไฟล์จริง + สิทธิ์อัปโหลด + เก็บกวาด + index | `supabase/migrations/0002_d2_assets.sql` | รันบน dev แล้ว (D2) |
| ลิงก์ใช้ได้ครั้งละ 1 ต่อของขวัญ + สิทธิ์ระดับคอลัมน์ของ shares | `supabase/migrations/0003_d4_shares.sql` | รันบน dev แล้ว (D4) |
| Edge Function | `supabase/functions/open-gift`, `send-reply`, `cleanup-assets` (ตรรกะใน `_shared/`) | deploy บน dev แล้ว (verify_jwt = false) — open-gift v4 (D4: `serverNow` + ขนาดรูป) |
| client ผู้ส่ง | `vendor/supabase/`, `src/services/cloud/*.js`, `src/services/storage/cloud.js`, `src/ui/components/share-sheet.js` | ใช้จริง (D3 บัญชี / D4 ส่งลิงก์) |
| client ผู้รับ | `src/services/cloud/receiver.js` (fetch ล้วน) + `src/ui/views/receive.js` | ใช้จริง (D4) — ไม่โหลด supabase-js |
| token | `src/core/share-token.js` ↔ `supabase/functions/_shared/token.js` | test ว่า hash ตรงกัน |
| test กับของจริง | `tests/integration/*.int.js` — `npm run test:integration` / `tests/e2e/quick/share.spec.js` | integration 61 test (ผ่าน 60 / ข้าม 1 ที่ใช้ id ไม่ใช่ uuid — D5 เพิ่ม rate limit 4 test) ~4 นาที (รอนาทีใหม่ของ rate limit) / e2e D4 6 test (ผู้สร้าง + ผู้รับ 2 browser context) |

## Flow

```text
ผู้ส่ง (login Google — D3)                     Supabase                                   ผู้รับ (ไม่ต้อง login)
───────────────────────────                   ────────                                   ─────────────────────
บันทึกของขวัญ ── cloud adapter ──────────▶ gifts / gift_assets / storage (RLS: เจ้าของ)
กด "ส่งลิงก์" (D4 — D5 ย่อชื่อปุ่มจาก "ส่งลิงก์ให้ผู้รับ")
  token = 32 byte สุ่มในเครื่อง
  hash  = SHA-256(byte ของ token)
  insert shares { gift_id, token_hash } ──▶ shares (เก็บแค่ hash, หมดอายุ 30 วัน, ลิงก์เดิมถูกปิดในคำสั่งเดียวกัน — 0003)
  token จำไว้ในเครื่องผู้ส่ง (แยกต่อบัญชี)
  ลิงก์ = https://<เว็บ>/#/g/<token>  ── ส่งเอง (LINE ฯลฯ) ───────────────────────────────▶ เปิดลิงก์ (แอปโหมดผู้รับ: ไม่มี IndexedDB / supabase-js)
                                                                                          หน้าโหลด: open-gift { token, peek: true }
                                         open-gift: hash → share ที่ยังใช้ได้ ◀────────────
                                         ยังไม่ถึง openAt (นาฬิกา DB)? ─────────────────▶ หน้าล็อก + นับถอยหลังด้วยเวลา server (serverNow → offset)
                                                                                          (นับถึง 0 → peek ใหม่ ให้ server ตัดสิน / ยังล็อก = นับต่อ)
                                                                                          แตะกล่อง: open-gift { token }
                                         ถึงเวลาแล้ว → doc + signed URL รูป (1 ชม.) ──▶ โหลดรูปเป็น Blob (พลาด = ขอ URL ใหม่ 1 ครั้ง) → แกะ
                                         + first_opened_at / open_count
                                                                                          อ่านถึงหน้าสุดท้าย → "ส่งคำขอบคุณกลับ"
                                         send-reply: 5 ครั้ง/ลิงก์ ห่าง ≥ 60 วิ ◀──────── { token, reaction, text? }
หน้ารายการ: ป้าย + 💌 n (D4) ◀── shares / replies (RLS: เจ้าของอ่านอย่างเดียว)
ปิดลิงก์ก่อนหมดอายุ ── update revoked_at ─▶ ลิงก์นั้นได้ 404 แบบเดียวกับลิงก์ที่ไม่มี
```

กติกาที่ปั๊มยืนยันใน D1 (DECISIONS ข้อ 40):

- **แก้ไขหลังแชร์**: ผู้รับเห็นเวอร์ชันล่าสุดเสมอ / หน้าแก้ไขของของขวัญที่มีลิงก์ใช้ได้มีแถบ "ส่งลิงก์แล้ว ผู้รับจะเห็นการแก้ไขนี้ทันที" (D4)
- **เวลาเปิด**: แก้ได้จนกว่าจะถึงเวลาเปิด / ปลดล็อกแล้วล็อกกลับไม่ได้ / ตัดสินด้วยนาฬิกา server เท่านั้น
  - DB: trigger `schedule/passed` (ถึงเวลาแล้ว หรือมีลิงก์ที่ผู้รับเปิดแล้ว → ตั้งเวลาเป็นอนาคตไม่ได้) / function: ลิงก์ที่ `first_opened_at` มีค่าแล้วไม่ล็อกกลับ
- **ตอบขอบคุณ**: สูงสุด 5 ครั้งต่อลิงก์ ห่างกันอย่างน้อย 60 วินาที (DB ล็อกแถวก่อนนับ) / ผู้ส่งเห็นในหน้ารายการ
- **เพดานต่อผู้ใช้ (pilot)**: ของขวัญ 50 ชิ้น / รูปรวม 50MB (`config.QUOTA` — DB บังคับด้วย trigger)

## สิ่งที่ server ทำ (ไม่พึ่ง client)

1. **Edge Function เป็นคนตัดสินเวลาเปิด** ด้วย `now()` ของ DB — ห้ามเชื่อเวลาเครื่องผู้รับ
2. **ก่อนถึงเวลา / peek** คืนแค่ `{ locked, openAt, recipient, sender, theme, packaging }` — ไม่มีข้อความ ของขวัญหลัก ของเสริม และไม่ออก URL ของรูป
3. **ถึงเวลาแล้ว** คืนของขวัญเต็ม + signed URL ของรูป อายุ 1 ชม. (`SHARE.signedUrlSeconds`)
4. **anon ไม่มีสิทธิ์อะไรเลย** ใน DB และ storage — ผ่าน Edge Function (service role) เท่านั้น ไม่อย่างนั้นข้อ 2 ถูกข้ามได้
5. ไม่พบ / หมดอายุ / ปิดแล้ว / token ผิดรูปแบบ → **404 แบบเดียวกันทุกกรณี**
6. CORS ตอบเฉพาะ origin ที่ `resolveOrigins()` คืน: secret `ALLOWED_ORIGINS` ของโปรเจกต์ (ถ้าตั้ง — ชนะเสมอ) ไม่เช่นนั้น `SERVER_CONFIG.origins[env]` โดย env หาจาก `SUPABASE_URL` ของ function เทียบ `SERVER_CONFIG.projectUrls` (= `CLOUD.environments.<env>`) / หาไม่ได้หรือตั้งผิด = ไม่ตอบใคร
7. client เก่าเขียนทับ record ที่ schema ใหม่กว่าไม่ได้ (trigger `gift/newer`) / field และ block ที่ไม่รู้จักอยู่ครบ (`doc` เก็บ Gift ทั้งก้อน — `tests/round-trip-unknown.test.js`)
8. **แถว `gift_assets` ต้องตรงกับไฟล์จริง** (D2): มีไฟล์ใน `storage.objects` และ `bytes` / `mime` ตรงกัน ไม่เช่นนั้น `asset/mismatch` → เพดาน 50MB นับจากขนาดจริง / อัปโหลดได้เมื่อไฟล์ทั้งหมดของผู้ใช้ (ขนาดจริง) ยังไม่ถึงเพดาน
9. **ไฟล์ค้าง** (D2): pg_cron 02:30 น. ทุกวัน → `app.request_cleanup()` → `cleanup-assets` ลบไฟล์ที่ไม่มีแถวอ้างและเก่ากว่า 24 ชม. / สิทธิ์เรียก = ตั๋วใช้ครั้งเดียวที่ DB ออก (อายุ 10 นาที — ไม่มี secret คงที่) / URL ของโปรเจกต์อ่านจาก Vault `project_url`
10. **rate limit ต่อ IP** (D5 — `0004_d5_rate_limit.sql` + `_shared/rate-limit.js`): open-gift 60 · send-reply 10 ครั้ง/นาที (`SHARE.rateLimit` = `SERVER_CONFIG.rateLimit`) / เกิน = 429 `{ error: 'rate_limited', retryAfter }` พร้อม CORS → หน้าผู้รับแสดง "มีการใช้งานถี่เกินไป ลองใหม่ในอีกสักครู่"
    - DB เก็บแค่ `sha256(IP + salt รายวัน)` — salt สุ่มใหม่ทุกวัน (UTC) ลบของเก่ากว่า 1 วัน / hits เก็บ 10 นาที / ตาราง `app.*` ไม่เปิดผ่าน API / `rate_limit_hit` execute ได้เฉพาะ service_role / function ไม่ log IP
    - ตรวจหลัง CORS และก่อน token (origin อื่น = 403 ไม่นับ) / DB ตรวจไม่ได้ = ปล่อยผ่าน + log `rate.error` (เพดานกันค่าใช้จ่าย ไม่ใช่ด่านความปลอดภัย — token 256 bit คือด่านจริง)
    - IP: `cf-connecting-ip` → ตัวแรกของ `x-forwarded-for` → `x-real-ip` / ผู้รับหลายคนหลัง NAT เดียวกัน (Wi-Fi ที่ทำงาน) นับรวมกัน — 60/นาทีเผื่อพอสำหรับ pilot
    - ตรวจว่าไม่มี IP ดิบ (execute_sql): `select bucket, octet_length(ip_hash), hits from app.rate_hits limit 5` → มีแต่ hash 32 byte

## ภัยคุกคาม (threat model)

| ภัย | เกิดอะไรได้ | ป้องกัน | เหลืออยู่ |
|---|---|---|---|
| **ลิงก์หลุด** (ส่งต่อ / แคปหน้าจอ) | คนที่ได้ลิงก์เปิดของขวัญได้จนลิงก์หมดอายุ | หมดอายุ 30 วัน / ผู้ส่งปิดลิงก์ได้ทันที (`revoked_at`) / ผู้ส่งเห็น `open_count` และ `first_opened_at` | ไม่มีการยืนยันตัวผู้รับ (ตั้งใจ — ผู้รับไม่ต้อง login) |
| **เดา token** | เปิดของขวัญของคนอื่น | 256-bit สุ่มด้วย `crypto.getRandomValues` (ห้ามตกไป `Math.random`) / 404 แบบเดียวไม่บอกว่าใกล้ถูก / รูปแบบ token ตรวจเข้ม (43 ตัว รูปมาตรฐานเท่านั้น) | rate limit ต่อ hash ของ IP (D5 — ข้อ 10) กันค่าใช้จ่าย / เดาได้ไม่จริงอยู่แล้ว (2^256) |
| **DB หลุด** (dump / backup / คนในที่มีสิทธิ์) | ได้รายการลิงก์ | DB เก็บแค่ SHA-256 ของ token — ย้อนกลับเป็นลิงก์ไม่ได้ (token สุ่ม 256-bit ไม่ต้องใช้ salt) | **เนื้อหาของขวัญและรูปไม่ได้เข้ารหัสฝั่ง client** (เข้ารหัส at-rest ของผู้ให้บริการเท่านั้น) — ยอมรับสำหรับ pilot |
| **preview ในแอปแชท** (LINE / Messenger / iMessage ดึงลิงก์ไปทำการ์ด) | bot เห็นเนื้อหา / นับว่าผู้รับเปิดแล้วทั้งที่ยังไม่เปิด | token อยู่ใน `#fragment` → server ไม่เห็น และ bot ที่ไม่รัน JS ได้แค่หน้าเปล่า + og:tag กลาง ("มีของขวัญถึงคุณ 🎁" / "แตะเพื่อเปิดของขวัญ" / ภาพช่อดอกไม้ — D4) / ชื่อหน้าไม่มีชื่อผู้ใช้ / หน้าโหลดเรียกแค่ `peek` (ไม่มีเนื้อหา ไม่นับ) — เนื้อหามาเมื่อคนแตะกล่องเท่านั้น | bot ที่รัน JS เห็นชื่อผู้รับ/ผู้ส่งจาก peek (ดู "ความเสี่ยงที่เหลือของ peek") |
| **log** (Supabase / Netlify / CDN) | token อยู่ใน log → ใครอ่าน log ก็เปิดได้ | token อยู่ใน body ของ POST (ไม่อยู่ใน URL) / ลิงก์ใช้ `#fragment` (ไม่ถูกส่งไป server และไม่อยู่ใน Referer — `referrer: no-referrer`) / handler log แค่ tag 8 ตัวแรกของ hash + `redact()` ด่านสุดท้าย (test ตรวจทุกเส้นทาง) | signed URL ของรูปอาจอยู่ใน log ของ storage gateway (อายุ 1 ชม.) |
| **นาฬิกาเครื่องผู้รับเพี้ยน** | เปิดก่อนเวลา / ล็อกค้าง | server ตัดสินด้วย `now()` ของ DB / client นับถอยหลังด้วย `Date.now() + offset` (offset จาก `serverNow` เทียบจุดกึ่งกลางการส่ง–รับ) แล้ว peek ใหม่เมื่อถึง 0 — ยังล็อก = นับต่ออย่างน้อย 1 วินาที (ไม่ถามรัว) / e2e: นาฬิกาเครื่องเร็วไป 1 วัน ยังล็อกตามเวลา server | offset คลาดได้ไม่เกินครึ่งหนึ่งของเวลาไป-กลับของ request |
| **client เก่า** (แท็บค้าง / cache) | เขียนทับข้อมูลที่ schema ใหม่กว่า → field หาย | `version.json` → แถบ "มีเว็บเวอร์ชันใหม่ แตะเพื่อโหลดใหม่" / ต่ำกว่า `minSchema` = บันทึกไม่ได้ (`app/outdated`) / adapter ทุกตัวปฏิเสธการเขียนทับ record ที่ใหม่กว่า (`gift/newer`) + DB ตรวจซ้ำด้วย trigger / field ที่ไม่รู้จักไม่หาย | `version.json` ต้องไม่ถูก cache (D5: header `no-cache` + ETag — revalidate ทุกครั้ง) |
| ผู้ใช้อื่นอ่าน/แก้ของเรา | — | RLS ทุกตาราง (`owner_id = auth.uid()`) / storage path `{owner}/{gift}/{asset}` + policy folder แรก = uid / อัปโหลดได้เฉพาะไฟล์ที่มีแถว `gift_assets` แล้ว | — |
| ใช้พื้นที่เกิน | ค่าใช้จ่าย | trigger เพดาน 50 ชิ้น / 50MB ต่อผู้ใช้ (ล็อกต่อผู้ใช้ก่อนนับ) / ไฟล์ละ ≤ 2MB / mime เฉพาะรูป / D2: `bytes` ต้องตรงไฟล์จริง + อัปโหลดนับขนาดจริง + ไฟล์ค้างถูกลบใน 24–48 ชม. | อัปโหลดพร้อมกันหลายไฟล์ตอนใกล้เต็มล้นได้ไม่เกินจำนวนไฟล์ × 2MB (แถวยังโดน `quota/bytes` — ไฟล์ส่วนเกินเป็นไฟล์ค้าง) |
| XSS จากข้อความของผู้ใช้ | ขโมย session ผู้ส่ง | ข้อความผู้ใช้เข้า DOM ด้วย `textContent` เท่านั้น (test กฎ layer) / CSP ไม่มี inline script | — |
| CORS ถูกมองว่าเป็นการยืนยันตัว | — | CORS กันแค่ browser ของเว็บอื่น — ความลับจริงคือ token | สคริปต์นอก browser เรียก function ได้ถ้ามี token |

### ความเสี่ยงที่เหลือของ peek (D4) — ยอมรับช่วง pilot

**เหลืออะไร:** bot ทำพรีวิวลิงก์ที่รัน JavaScript ได้ (crawler บางตัวของแอปแชท / บริการสแกนลิงก์ / browser ที่ prefetch) เปิดหน้า `#/g/<token>` แล้วเรียก `peek` เหมือนผู้รับ → เห็น **ชื่อผู้รับ + ชื่อผู้ส่ง + ธีม + แบบกล่อง/ซอง + เวลาเปิด** (ไม่เห็นข้อความ ของขวัญ รูป หรือ URL ของรูป และไม่นับว่าเปิด)

**ทำไมรับได้ตอน pilot:**

1. ข้อมูลที่หลุดได้มีแค่ชื่อเล่นที่ผู้ส่งพิมพ์เอง (≤ 30 ตัวอักษร) — ไม่มีอีเมล / เบอร์ / ข้อความ / รูป
2. ต้องมี token อยู่แล้ว (ผู้ส่งส่งเองในแชต) — คนนอกเดาไม่ได้ (2^256) / การ์ดพรีวิวของแอปแชทใช้ og:tag กลาง ไม่ใช่ข้อมูลจาก peek (bot ส่วนใหญ่ไม่รัน JS)
3. ไม่นับว่าเปิด → ป้าย "ผู้รับเปิดแล้ว" ของผู้ส่งไม่ผิด / เนื้อหาออกเมื่อมีคนแตะกล่องเท่านั้น
4. pilot 3 คนที่รู้จักกัน (D6) — ถ้าต้องปิดช่องนี้ภายหลัง: peek คืนแค่ `{ locked, openAt, serverNow, theme, packaging }` แล้วแสดงชื่อหลังแตะ (แลกกับหน้ากล่องที่ไม่มี "ถึง/จาก") — แก้ที่ `_shared/open-gift.js` จุดเดียว

## CSP (D3 ใช้จริง)

`index.html` บนดิสก์ = นโยบายพื้นฐาน (`tests/architecture.test.js` ล็อกไว้) — เปิดด้วย server อื่นแล้ว cloud ใช้ไม่ได้ แต่ไม่มีอะไรรั่ว:

```text
default-src 'self'; img-src 'self' blob: data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'
```

dev server (`scripts/dev-server.mjs`) แทน content ของ meta ด้วย `contentSecurityPolicy(url)` (`src/core/csp.js`) — url = `CLOUD.environments.<env>.url` ของ environment ที่ตรงกับ hostname ที่เปิด / ไม่ตรง = นโยบายพื้นฐาน:

```text
default-src 'self';
img-src 'self' blob: data: https://<ref>.supabase.co;
style-src 'self';
script-src 'self';
connect-src 'self' https://<ref>.supabase.co;
object-src 'none';
base-uri 'none';
form-action 'self'
```

- **prod (D5):** header ใน `netlify.toml` = `headerPolicy(<url ของ prod>)` (= นโยบายข้างบน + `frame-ancestors 'none'`) / `scripts/build-public.mjs` แทน meta ของ `public/index.html` ด้วย `contentSecurityPolicy(<url ของ prod>)` → meta = header ลบ `frame-ancestors` (ใช้ใน meta ไม่ได้) / ทั้งสองถูกบังคับพร้อมกัน จึงต้องเหมือนกัน — `tests/deploy.test.js` ตรวจ

- supabase-js อยู่ใน `vendor/` จึงผ่าน `script-src 'self'` (ตรวจแล้วว่าไม่มี `eval` / `new Function` — `tests/vendor.test.js`)
- รูปของเจ้าของ (D3): download → Blob → `blob:` URL — revoke ได้เมื่อออกจากหน้า เหมือนรูปในเครื่อง / `img-src` มีโดเมน Supabase ตามบรีฟ D3 ไว้สำหรับ signed URL ของผู้รับ (D4)
- ไม่ใช้ Realtime → ไม่ต้องมี `wss://`
- Google OAuth (D3) เป็นการ redirect ทั้งหน้า ไม่ผ่าน `connect-src`
- `frame-ancestors` ใช้ได้เฉพาะใน header — ถ้าอยู่ใน meta จะถูกเพิกเฉย

## สิ่งที่ปั๊มต้องตั้งค่า (D2–D5)

### D2 — Supabase dev ✅ (ทำผ่าน Supabase MCP)

ทำแล้วบน `giftmicrosite-dev` (ref `devprojectref0000000`):

1. migration `0001_init` + `0002_d2_assets` (`list_migrations` เห็น 2 รายการ — version เป็นเวลาที่รัน ไม่ใช่ 0001/0002 ถ้าจะใช้ `supabase db push` กับ dev ภายหลังต้อง `supabase migration repair` ก่อน)
2. Edge Function `open-gift`, `send-reply`, `cleanup-assets` (verify_jwt = false) — key ของ function มาจาก `SUPABASE_SECRET_KEYS` ที่ระบบตั้งให้ ไม่ต้องตั้ง secret
3. Vault secret `project_url` = URL ของ dev (ค่าสาธารณะ — cron ใช้เรียก `cleanup-assets`)
4. URL + publishable key ของ dev ใน `CLOUD.environments.dev` / `SERVER_CONFIG.projectUrls.dev`

ยังไม่ได้ทำ (ไม่บังคับ): secret `ALLOWED_ORIGINS` — คำขอตั้งผ่าน MCP ถูกปฏิเสธ (ต้องกรอกค่าใน dashboard) จึงใช้ origin จาก config แทน (ผลเท่ากัน) / ตั้งเองได้ที่ Edge Functions → Secrets: `ALLOWED_ORIGINS` = `http://127.0.0.1:5173,http://localhost:5173` — ตั้งแล้วค่านี้ชนะ config

### ตรวจ log ว่าไม่มี token (ทำหลัง `npm run test:integration`)

test เขียน token ของรอบนั้นไว้ที่ `<tmp>/giftmicrosite-d2-integration-tokens.json` (นอก repo) → ค้นทุก source ด้วย `query_logs` (MCP) หรือ Logs Explorer:

```sql
select source, count(*) as rows_scanned,
  countIf(multiSearchAny(concat(event_message, ' ', toString(log_attributes)), ['<token1>', '<token2>', '...'])) as token_hits
from logs group by source order by source
```

ผลที่ต้องได้: `token_hits = 0` ทุก source / log ของ function มีแค่ `{"event":"open.ok","tag":"<8 ตัวแรกของ hash>",...}`

### D3 — Login Google (ปั๊มตั้งบน dev แล้ว)

1. Google Cloud Console: OAuth client (Web) → redirect URI = `https://<ref>.supabase.co/auth/v1/callback`
2. Supabase → Authentication → Providers → Google (client id/secret) + Email (ใช้กับ e2e — ผู้ใช้ทดสอบสร้างด้วย admin API)
3. Authentication → URL Configuration: Site URL + Redirect URLs ต้องมี `http://127.0.0.1:5173/` และ `http://localhost:5173/` (แอปส่ง `redirect_to` = origin + `/` ของหน้าที่เปิด) — ตรวจจากภายนอกไม่ได้ ปั๊มยืนยันเอง
4. **"Allow new users to sign up" ของ Supabase เป็นสวิตช์รวมทุก provider** — ปิดอยู่ (`disable_signup: true`) = บัญชี Google ที่ยังไม่เคยเข้าสู่ระบบเข้าไม่ได้ (แอปแสดง "บัญชีนี้ยังเข้าสู่ระบบไม่ได้ ติดต่อผู้ดูแลเว็บก่อนนะ") → เปิดการสมัคร หรือเชิญผู้ใช้ทีละคน (Authentication → Users → Invite) ก่อนลองครั้งแรก
5. ทางเข้าของ e2e (`window.giftmicrositeDev.signIn`) มีเฉพาะ dev บน localhost / 127.0.0.1 — ไม่ต้องตั้งอะไร

### D4 — ลิงก์ลับ ✅ (ทำผ่าน Supabase MCP)

1. migration `0003_d4_shares` รันบน dev แล้ว (`list_migrations` เห็น 3 รายการ)
2. open-gift deploy ใหม่ (v4) — `serverNow` ในทุกคำตอบ 200 + `width/height` ของรูป / send-reply และ cleanup-assets ไม่เปลี่ยน
3. **พบว่า dev ตั้ง secret `ALLOWED_ORIGINS` ไว้แล้ว** (origin :5173 — ชนะ config) → e2e ที่รันบน :5291 เรียก function ผ่านตัวส่งต่อใน test (`tests/e2e/cloud.js` proxyFunctions — เปลี่ยนแค่ header Origin ทุกอย่างอื่นตัดสินโดย function จริง)
4. ปั๊มลองเอง: ส่งลิงก์จริงผ่าน LINE ดูการ์ดพรีวิว — **og:image เป็น path สัมพัทธ์ (`social/og-image.jpg`)** แอปแชทส่วนใหญ่ต้องการ URL เต็ม → บน dev (localhost) การ์ดไม่มีภาพเป็นเรื่องปกติ / D5 เปลี่ยนเป็น URL เต็มของ Netlify

### D5 ส่วน A — เตรียม + push

1. config ของ prod: `CLOUD.environments.prod` (host `giftmicrosite.example.com`, URL + publishable key ของ `prodprojectref000000` อ่านด้วย MCP แบบอ่านอย่างเดียว) = `SERVER_CONFIG.projectUrls.prod` / `origins.prod` (test ตรวจว่าตรงกัน) / ทางเข้า e2e ปิดบน prod (`tests/account.test.js`)
2. `scripts/build-public.mjs` คัดลอก (ไม่ bundle) เฉพาะ `index.html`, `favicon.svg`, `version.json`, `src/`, `styles/`, `assets/`, `vendor/`, `social/og-image.jpg` เข้า `public/` (git ไม่เก็บ) + แทน meta CSP / `tests/deploy.test.js` ตรวจว่าไม่มี docs / tests / supabase / scripts / `.env*` / asset-inbox
3. `netlify.toml`: build = `node scripts/build-public.mjs` / publish = `public` / CSP header + `Referrer-Policy: no-referrer` + `X-Robots-Tag: noindex, nofollow` + `X-Content-Type-Options: nosniff` + `Permissions-Policy: camera=(), microphone=(), geolocation=()` / cache: `index.html`, `version.json`, `src/*`, `styles/*` = `no-cache` (revalidate ด้วย ETag) · `assets/*`, `vendor/*` = `max-age=604800`
4. og:url / og:image / twitter:image = URL เต็มของ prod
5. rate limit (`0004`) บน dev ✅ — **apply_migration ผ่าน MCP ถูกปฏิเสธทุกครั้ง** → ปั๊มรัน `0004_d5_rate_limit.sql` เองใน SQL Editor + insert `supabase_migrations.schema_migrations` (version `20261118110000`) → `list_migrations` เห็น 4 รายการ / redeploy `open-gift` (v5) + `send-reply` (v3) ผ่าน MCP / `npm run test:integration` ผ่าน (`rate-limit.int.js` 4/4) / log ทุก source: token 0 · `rate.error` 0 / `app.rate_hits` มีแต่ hash 32 byte

### D5 ส่วน B — prod (หลังปั๊มเชื่อม Netlify + ตั้ง auth ของ prod)

1. **ปั๊มรัน `supabase/prod-bootstrap.sql` เองใน SQL Editor ของ prod** (ไม่ใช้ apply_migration — ปั๊มอนุมัติ) = 0001→0004 ต่อกันใน transaction เดียว (bucket + policy อยู่ใน 0001 / pg_cron + job เก็บกวาดอยู่ใน 0002) + บันทึก `schema_migrations` ด้วย version เดียวกับ dev
   - สร้างใหม่ด้วย `node scripts/prod-bootstrap.mjs` (test ตรวจว่าไม่ตกรุ่น) / ขั้นไหนต้องใช้ apply_migration อีก = รวมเข้า bootstrap แทน
2. ผ่าน MCP: ตรวจ `list_migrations` (4 รายการ) / Vault `project_url` / deploy 3 function (verify_jwt = false) / advisors (security + performance)
3. ปั๊มตั้งเอง: Google provider + Site URL / Redirect URLs = `https://giftmicrosite.example.com/` / Email ไม่เปิดบน prod

## งานส่งต่อแยกตามเฟส

รวมจาก DECISIONS ข้อ 39 และรายงาน S9–S23 + D1

| เฟส | งาน | ที่มา |
|---|---|---|
| D1 ✅ | schema + RLS + เพดาน + RPC + bucket (`0001_init.sql`) | ข้อ 14, 39 |
| D1 ✅ | Edge Function open-gift / send-reply + token hash ตรงกันสองฝั่ง | ข้อ 14, S22 |
| D1 ✅ | vendor supabase-js + README + sha256 | ข้อ 14 |
| D1 ✅ | e2e ใน repo (Playwright) ชุดเร็ว/ชุดเต็ม | ข้อ 18, รายงาน S23 |
| D1 ✅ | field/ชนิดที่ไม่รู้จักไม่หายทุกชนิด (test) / client เก่าเขียนทับไม่ได้ | ข้อ 21, S17, S22 |
| D1 ✅ | ค่าเปิดเสียงจำใน localStorage | รายงาน S23 |
| D2 ✅ | รัน migration บน Supabase dev + test RLS จริง (`npm run test:integration`) | ข้อ 31 |
| D2 ✅ | storage contract รันกับ cloud adapter + Supabase dev จริง | ข้อ 18, 31 |
| D2 ✅ | ไฟล์กำพร้า: ลบของขวัญ = ไฟล์ก่อนแถว / `cleanup-assets` รายวัน / `bytes` ต้องตรงไฟล์จริง | D1 |
| D3 ✅ | ข้อความ error ของ `quota/bytes` ตอนอัปโหลด — ข้อความตามบรีฟ D3 (e2e จำลองคำตอบของ storage) | D2 |
| D5 | prod: migration 0001–0004 + 3 function + Vault `project_url` (ส่วน B) / URL + key ใน config ✅ (ส่วน A) | D2 |
| D3 ✅ | OAuth callback (PKCE): กลับมาที่ `/` + `?code=` → supabase-js แลก session → ล้าง query (hash ของ router ไม่ถูกใช้ใน redirect) | ข้อ 14 |
| D3 ✅ | นำของในเครื่องขึ้นบัญชี (ทีละชิ้น ตรวจแล้วจึงติดป้าย ไม่ลบเอง) / ข้อมูล v1 ใน localStorage ยังเก็บไว้ | ข้อ 14, 17 |
| D3 ✅ | `FEATURES.cloud = true` + CSP ตาม environment (dev server) | D1 |
| D4 ✅ | ผู้ใช้หลายบัญชีบนเครื่องเดียว: ป้ายนำขึ้นแยกต่อบัญชี + id ชนกับบัญชีอื่น = สำเนา id ใหม่ (ของขวัญ + asset) | D3 |
| D5 ✅ | CSP ของ prod เป็น header (`headerPolicy`) + meta ของ `public/index.html` = header ลบ frame-ancestors | D3 |
| D5 | supabase-js โหลดเมื่อจำเป็นเท่านั้น (เข้าสู่ระบบค้าง / กลับจาก Google / แตะเข้าสู่ระบบ) — วัดเวลาเปิดหน้าของผู้ที่เข้าสู่ระบบบนมือถือจริง | D3 |
| D4 ✅ | หน้าผู้รับจริง `views/receive.js` + route `#/g/<token>` (แอปโหมดผู้รับ) + peek ตอนโหลด / open ตอนแตะ | S22, D1 |
| D4 ✅ | นับถอยหลังด้วยเวลา server (`serverNow`) / ถึง 0 แล้วถาม server ใหม่ | S22 |
| D4 ✅ | ตอบขอบคุณส่งจริงเฉพาะหน้าผู้รับ (`FEATURES.reply` ของหน้าตัวอย่างยัง false) / หน้ารายการ: ป้าย + 💌 n + รายการคำตอบ | ข้อ 40 |
| D4 ✅ | หน้าแก้ไข: แถบเตือนเมื่อมีลิงก์ / ส่วนตั้งเวลาล็อกหลังปลดล็อก | ข้อ 40 |
| D4 ✅ | แผ่นส่งลิงก์ (คัดลอก / แชร์ / ปิด / สร้างใหม่) + ลิงก์ใช้ได้ครั้งละ 1 (0003) | ข้อ 14 |
| D5 ✅ | og:url / og:image / twitter:image เป็น URL เต็มของ prod | D4 |
| D5 | ALLOWED_ORIGINS ของ prod = โดเมน Netlify เท่านั้น / dev ตั้งไว้แล้ว (:5173) — ถ้าจะให้ e2e เรียกตรงให้เพิ่ม `http://127.0.0.1:5291` แล้วเอาตัวส่งต่อออก | D4 |
| D6 | ถ้าผู้ทดสอบกังวลเรื่องชื่อหลุดผ่าน bot ที่รัน JS → peek ไม่ส่งชื่อ (ดู "ความเสี่ยงที่เหลือของ peek") | D4 |
| D5 ✅ | security header (CSP เป็น header + `frame-ancestors`) / `noindex` / `no-referrer` / `version.json` no-cache (`netlify.toml`) | ข้อ 14, D1 |
| D5 | cache header ของ asset ✅ (`netlify.toml`) / gzip-brotli ตรวจด้วย curl บนเว็บจริง (ส่วน B) | รายงาน S23 |
| D5 | ตัดสินเรื่อง bundle (JS 685KB / 85 ไฟล์ ไม่บีบอัด) ด้วยตัวเลขจริงหลัง deploy | รายงาน S23 |
| D5 | rate limit ของ Edge Function ต่อ hash ของ IP (`0004`) — โค้ด + test ✅ / dev + integration / prod (ส่วน B) | D1 |
| D5 | license ของภาพที่ยัง "รอปั๊มยืนยัน" ใน `assets/CREDITS.md` | ข้อ 39 |
| D6 | QA-CHECKLIST 20 ข้อบนมือถือของผู้ทดสอบ | ข้อ 39 |
| D6 | iPhone โหมดเงียบ: เสียงดังไหม (รอผล QA ข้อ 6) → ถ้าต้องดังให้ใช้ HTMLAudioElement | ข้อ 38 |
