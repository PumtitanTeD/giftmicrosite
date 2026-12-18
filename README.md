# GiftMicrosite (Ntkkland #4)

> **รีลีสโอเพนซอร์ส (v0.6.0 ก่อนระบบ Event):** repo นี้คือซอร์สของ GiftMicrosite ถึง commit "D5 ส่วน A" (18 พ.ย. 2026) **ก่อน**อัปเดต Event คริสต์มาส/ปีใหม่ (Event engine, Festival Preset, ชุดภาพ winter) ซึ่งไม่รวมอยู่ในรีลีสนี้
> - ปล่อยเฉพาะซอร์สโค้ดและ asset ของเวอร์ชันนี้ ไม่มีข้อมูลฐานข้อมูล ไม่มีไฟล์ตั้งค่าโฮสติ้ง และไม่มีคีย์ใด ๆ
> - ค่า Supabase ใน `src/config.js` และ `supabase/functions/_shared/config.js` เป็นตัวอย่าง (`devprojectref0000000`, `prodprojectref000000`, `sb_publishable_REPLACE_WITH_YOUR_*_KEY`, `giftmicrosite.example.com`) ถ้าจะเปิดระบบ cloud ให้ใส่โปรเจกต์ Supabase ของคุณเอง ถ้าไม่ใส่ แอปจะทำงานในเครื่อง (IndexedDB) ตามปกติ
> - ภาพใน `assets/` สร้างด้วย AI (รายละเอียดใน [assets/CREDITS.md](assets/CREDITS.md)) เจ้าของอนุญาตให้ใช้ภาพเหล่านี้ภายใต้ใบอนุญาตเดียวกับซอร์สโค้ด **เฉพาะรีลีสนี้**
>
> **Open-source release (v0.6.0, before the Event system):** this repository contains GiftMicrosite up to the "D5 part A" commit (18 Nov 2026), **before** the Christmas/New Year Event update, which is not included. Source and this version's assets only: no database data, no hosting config, no keys. Supabase values are placeholders; without your own project the app runs locally on IndexedDB. The images in `assets/` were generated with AI; the owner licenses them under the same MIT terms as the code, for this release only.


เว็บของขวัญส่วนตัว: สร้างหน้าของขวัญ (ชื่อผู้รับ ผู้ส่ง ช่อดอกไม้ ข้อความ รูป และธีม) แล้วดูหน้าที่ผู้รับจะเห็น รวมถึงขั้นแกะของขวัญ

ช่อดอกไม้เป็นดิจิทัลและฟรี ไม่มีการชำระเงินและไม่มีการส่งของจริง

ทำงานในเครื่องอย่างเดียว ข้อมูลเก็บใน IndexedDB ของเบราว์เซอร์ — ระบบแชร์ลิงก์ (Supabase) เตรียมไว้แล้วใน D1 แต่ยังปิดอยู่ (`FEATURES.cloud = false`) ดู [docs/SHARING.md](docs/SHARING.md)

## เริ่มใช้

ต้องมี [Node.js](https://nodejs.org/) เวอร์ชัน 18 ขึ้นไป — เปิดเว็บและรัน `npm test` ได้เลยโดยไม่ต้องติดตั้งอะไร (ตัวแอปไม่มี dependency) / รัน e2e ต้อง `npm install` ครั้งแรก (ติดตั้ง @playwright/test ซึ่งใช้ Chrome ที่มีในเครื่อง)

```
npm run dev
```

แล้วเปิด `http://127.0.0.1:5173/` ใน Chrome ถ้าพอร์ต 5173 ไม่ว่าง server จะใช้พอร์ตถัดไปและพิมพ์ URL ให้

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `npm run dev` | เปิดเว็บสำหรับเครื่องนี้เท่านั้น |
| `npm run dev:lan` | เปิดให้มือถือใน Wi-Fi เดียวกันเข้าได้ โดยพิมพ์ URL แบบ `http://192.168.x.x:5173/` ให้ |
| `npm test` | รัน test ทั้งหมด (node) |
| `npm run test:browser` | เปิด server แล้วพิมพ์ URL ของหน้า test ที่รันกับ IndexedDB จริงในเบราว์เซอร์ เปิดแล้วดูผล ผ่าน/ไม่ผ่าน บนหน้า |
| `npm run test:integration` | test กับ Supabase dev จริง (~2 นาที — ต้องมี `SUPABASE_DEV_SECRET_KEY` ใน `.env.local` และ Node ≥ 22) |
| `npm run test:e2e` | e2e ชุดเร็ว (~1 นาที) — รันทุก sector |
| `npm run test:e2e:full` | e2e ชุดเต็ม (~3.5 นาที) — รันก่อน deploy และตอนปิดรอบ |

ข้อควรรู้

- เปิด `index.html` ด้วยการ double-click ไม่ได้แล้ว ต้องเปิดผ่าน `npm run dev`
- `dev:lan` ครั้งแรก Windows อาจถามสิทธิ์ firewall ของ Node ให้กดอนุญาต
- ของขวัญที่สร้างไว้ในเวอร์ชันก่อน (เก็บใน localStorage) จะถูกย้ายมาให้อัตโนมัติเมื่อเปิดด้วยที่อยู่เดิม ถ้าเวอร์ชันก่อนเปิดแบบ double-click ข้อมูลนั้นผูกกับ `file://` จึงจะไม่ถูกย้ายมา ข้อมูลเดิมใน localStorage ไม่ถูกลบ (ดู [docs/DECISIONS.md](docs/DECISIONS.md) ข้อ 17)
- ทดสอบบนมือถือจริง: ทำตาม [docs/QA-CHECKLIST.md](docs/QA-CHECKLIST.md)

### ข้อมูลผูกกับที่อยู่ที่เปิด

เบราว์เซอร์แยกที่เก็บข้อมูล (IndexedDB) ตาม "origin" คือ โปรโตคอล + ชื่อเครื่อง + พอร์ต ทุกที่อยู่ข้างล่างนี้จึงมีของขวัญคนละชุดกัน แม้จะเป็นเครื่องเดียวกันและโค้ดเดียวกัน

- `http://127.0.0.1:5173` กับ `http://localhost:5173`
- `http://127.0.0.1:5173` กับ `http://192.168.1.10:5173` (`dev:lan`)
- พอร์ต 5173 กับ 5174 (เมื่อพอร์ตแรกไม่ว่าง server จะใช้พอร์ตถัดไป)

ถ้าของขวัญ "หายไป" ให้ดูก่อนว่าเปิดด้วยที่อยู่เดิมหรือไม่ ข้อมูลไม่ได้หาย แค่อยู่กับที่อยู่เดิม

ข้อนี้เป็นธรรมชาติของการเก็บข้อมูลในเบราว์เซอร์ ไม่ใช่บั๊ก และจะหมดไปในเฟส Deploy (D1–D6) เพราะของขวัญจะเก็บที่ server ที่เดียว (แผนใน [docs/DECISIONS.md](docs/DECISIONS.md) ข้อ 14) ระหว่างนี้ให้ใช้ที่อยู่เดียวกันเสมอ

## โครงไฟล์

```
index.html              หน้าเดียว ใช้ hash router: #/  #/create  #/flowers  #/view/<id>  #/edit/<id>
scripts/dev-server.mjs  server สำหรับพัฒนา
vendor/supabase/        supabase-js (library ภายนอกตัวเดียว — โหลดเมื่อเปิด cloud เท่านั้น)
supabase/               ฝั่ง server: migration SQL + Edge Function (D1 เขียนไว้ ยังไม่รัน)
src/
  main.js               จุดเริ่มแอป
  config.js             ค่าระบบ (ข้อจำกัด, ขนาดรูป, เวลา animation, ธีม)
  content/              แคตตาล็อก (ช่อดอกไม้ + ชิ้นส่วนช่อและซอง) และพิกัดของ asset
  core/                 รูปร่างข้อมูลและการตรวจ (ไม่แตะ DOM)
  services/             ที่เก็บข้อมูล (IndexedDB), ย่อรูป, ย้ายข้อมูลเก่า
  ui/                   router, หน้าจอ, ชิ้นส่วน UI
  i18n/th.js            ข้อความทั้งหมด
styles/                 CSS แยกตามหน้าที่
assets/                 ภาพทั้งหมด (products, stems, wrapping, envelopes, seals) + CREDITS.md + manifest.json
tests/                  test (node --test)
  shared/               storage contract ที่ใช้ทั้ง node และ browser
  browser/              หน้า test กับ IndexedDB จริง + ตรวจพิกเซลของภาพ (npm run test:browser)
  integration/          test กับ Supabase dev จริง (npm run test:integration)
  e2e/                  Playwright: quick/ (test:e2e) และ full/ (test:e2e:full)
docs/                   เอกสารสำหรับผู้พัฒนา
```

## เอกสาร

- [CLAUDE.md](CLAUDE.md): กฎของโปรเจกต์ วิธีทำงาน และ roadmap
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): การแบ่งชั้น การไหลของข้อมูล และจุดต่อขยาย
- [docs/DATA-MODEL.md](docs/DATA-MODEL.md): schema v2 และนโยบาย migration
- [docs/DECISIONS.md](docs/DECISIONS.md): การตัดสินใจเชิงโครงสร้างและเหตุผล
- [docs/CONTENT.md](docs/CONTENT.md): แนวเขียนข้อความในเว็บ
- [docs/QA-CHECKLIST.md](docs/QA-CHECKLIST.md): เช็กลิสต์ทดสอบบนมือถือจริง
- [docs/SHARING.md](docs/SHARING.md): ระบบแชร์ลิงก์ ภัยคุกคาม และสิ่งที่ต้องตั้งค่าในเฟส Deploy

## สถานะ

- S1 โครงไฟล์ + หน้ารายการ + หน้าสร้าง ✅
- S2 หน้าผู้รับ ✅
- S3 แกะของขวัญ ✅
- S4 Foundation ✅
- S5 ระบบธีม + 3 ธีม (อบอุ่น, เรียบหรู, สนุกสดใส) ✅
- S6 สินค้า: ช่อดอกไม้ ✅
- S7 ฝั่งผู้รับ ✅
- S8 ข้อความในเว็บ ✅
- S9 ขัดเกลา + ทดสอบรวม ✅

รอบคอนเทนต์ (S6–S9) จบแล้ว (tag `content-round-1`)

รอบคอนเทนต์ 2: S10 เทมเพลตข้อความ + data model รอบ 2 + asset ✅ / S11 การ์ดหลายหน้า + หน้าตอบขอบคุณ ✅ / S12 ช่อดอกไม้ +10 ✅ / S13 ซองจดหมาย 10 แบบ ✅ / S14 ดอกเดี่ยว + จัดช่อเอง ✅ / S15 ภาษาดอกไม้ + ทดสอบรวม ✅

รอบคอนเทนต์ 2 (S10–S15) จบแล้ว (tag `content-round-2`)

รอบคอนเทนต์ 3: S16 แก้ไขของขวัญ ✅ / S17 asset รอบ 3 + อัลบั้ม ✅ / S18 เทศกาล ✅ / S19 เค้กเป่าเทียน ✅ / S20 ช็อกโกแลต ตุ๊กตา ลูกโป่ง ✅ / S21 สติกเกอร์ + ลายเซ็นมือ ✅ / S22 ตั้งเวลาเปิด ✅ / S23 เสียง + ทดสอบรวม ✅

รอบคอนเทนต์ 3 (S16–S23) จบแล้ว (tag `content-round-3`)

เฟส Deploy: D1 เตรียมระบบ ✅ / D2 Supabase dev + test สิทธิ์จริง ✅ / D3 เข้าสู่ระบบด้วย Google + เก็บในบัญชี + นำของในเครื่องขึ้นบัญชี ✅ (ใช้ได้บน localhost / 127.0.0.1 กับ Supabase dev — ยังไม่เข้าสู่ระบบ = ทำงานในเครื่องเหมือนเดิม) / D4 ลิงก์ลับ + หน้าผู้รับ `#/g/<token>` + ตอบขอบคุณ ✅ (dev) / D5–D6 ทำตามที่ปั๊มสั่ง (แผนใน [docs/DECISIONS.md](docs/DECISIONS.md) ข้อ 14 และ [docs/SHARING.md](docs/SHARING.md))

## ใบอนุญาต / License

MIT — ดูไฟล์ [LICENSE](LICENSE) ครอบคลุมทั้งซอร์สโค้ดและภาพใน `assets/` ของรีลีสนี้ / MIT, see [LICENSE](LICENSE). Covers the source code and the `assets/` images in this release.
