# vendor/supabase — supabase-js แบบ vendored (D1)

ไลบรารีภายนอกตัวเดียวของแอป ปั๊มอนุมัติใน D1 วางไว้ใน repo และไม่โหลดจาก CDN (DECISIONS ข้อ 14, 41)

| | |
|---|---|
| แพ็กเกจ | `@supabase/supabase-js` |
| เวอร์ชัน | **2.119.0** (latest ณ 2026-11-16, ออกเมื่อ 2026-11-04) |
| ไฟล์ | `supabase.mjs` — ES module ไฟล์เดียว รวม dependency ทั้งหมดแล้ว (229,124 bytes, minified) |
| sha256 | `ead7baf615455c1907ddb73b48339bd11542a3e0d4474e643e52c70881623369` |
| license | MIT (supabase-js และแพ็กเกจย่อย) + 0BSD (tslib) — ข้อความเต็มใน `licenses/` |
| ที่มา | npm registry (tarball ตรวจด้วย integrity ของ npm) → bundle ด้วย esbuild |

`tests/vendor.test.js` ตรวจว่า sha256 ของ `supabase.mjs` ตรงกับตารางนี้ ไฟล์ถูกแก้หรือเปลี่ยนเวอร์ชันโดยไม่อัปเดตเอกสาร = test ไม่ผ่าน

## ทำไมต้อง bundle เอง

ตั้งแต่ 2.x รุ่นหลัง แพ็กเกจบน npm ไม่มี build แบบไฟล์เดียวแล้ว (`dist/index.mjs` import แพ็กเกจย่อย 5 ตัวแบบ bare specifier ซึ่ง browser โหลดตรงไม่ได้หากไม่มี build step) จึง bundle ครั้งเดียวตอน vendor แล้วเก็บผลไว้ แอปเองยังไม่มี build step

## สร้างซ้ำ (ได้ไฟล์เดิมทุก byte — ตรวจแล้ว 2 รอบ)

ทำนอก repo (โฟลเดอร์ว่างใหม่):

```sh
npm init -y && npm pkg set type=module
npm i --save-exact @supabase/supabase-js@2.119.0 esbuild@0.28.2
echo "export * from '@supabase/supabase-js';" > entry.js
npx esbuild entry.js --bundle --format=esm --platform=browser --target=es2020 --minify --legal-comments=eof --outfile=supabase.mjs
sha256sum supabase.mjs   # ต้องได้ค่าในตาราง
```

แพ็กเกจที่อยู่ในไฟล์ (npm integrity):

- `@supabase/supabase-js` 2.119.0 — `sha512-MKP49G6bJbPhvsZDegZ/IXS/ITApPgplDCF5+F65KZ5kIArS5Y90WFxwvWYALx2bsxdrSuHvkCiXHYr3dU8+sw==`
- `@supabase/auth-js` 2.119.0 — `sha512-WI7KqJRxqZjm77PlRO/VfKretL4SG8g8stWfBmpyx9To+fFapZlSbXA8QkduoMvr72rRpIF24ZLrjktBrp+ZFA==`
- `@supabase/postgrest-js` 2.119.0 — `sha512-qBmcjEFO7Ptyf5qvOXYJa1s4bfA4zsMIFf2i+h2zd6RRTDLwquX8z1mnS9djNOJjbiO1OGFh5Y2Lc2k2pA8TMw==`
- `@supabase/storage-js` 2.119.0 — `sha512-htx1dSCnSJVPlx2BNSgLSUDvLMxuGbYa6pUPl5xoCs4as4cIhBVwuxj78zbggCyPHxLnEXjsV/qvlDsVjpodKw==`
- `@supabase/realtime-js` 2.119.0 — `sha512-fPzxt+SAYweqsZUCSZma2dvN+HT6lVjwWj8BbkVwapW6wNf1odUi+ATYN7svX4Zm9vt0kz0l0VzINAUAA38FEg==`
- `@supabase/functions-js` 2.119.0 — `sha512-0aOdF/Y4lA+62K02nwZClfAthXmFEml0od42q3yy/9t3bBitomAOYEatTFSnxT/5UeeIDNn2DOnXTdAP0sqGNQ==`
- `@supabase/phoenix` 0.4.5 — `sha512-aAn9H9ovVyeApKy11OWOrrOGq8DV68yWeH4ud2lN9fzn4aO8Zb5GLL9m1pUg9nLqIcT+ZDfAcsZe0E/nqdv2lw==`
- `iceberg-js` 0.8.1 — `sha512-1dhVQZXhcHje7798IVM+xoo/1ZdVfzOMIc8/rgVSijRK38EDqOJoGula9N/8ZI5RD8QTxNQtK/Gozpr+qUqRRA==`
- `tslib` 2.8.1 — `sha512-oJFu94HQb+KVduSUQL7wnpmqnfmLsOA/nAh6b6EH0wCEoK0/mPeXU6c3wKDV83MkOuHPRHtSXKKU99IBazS/2w==`

ตรวจแล้ว: ไม่มี `eval` / `new Function` (ผ่าน CSP `script-src 'self'`) ไม่มี import แบบ bare หรือ dynamic import เหลืออยู่ และ `createClient` สร้าง client ได้ใน node

## ใช้ในแอป

- โหลดด้วย dynamic import เฉพาะเมื่อ `FEATURES.cloud = true` (`src/services/cloud/client.js`) — ตอนนี้ปิดอยู่ แอปจึงไม่โหลดไฟล์นี้เลย ขนาดโหลดไม่เพิ่ม
- อัปเดตเวอร์ชัน: ทำตาม "สร้างซ้ำ" ด้วยเวอร์ชันใหม่ → แทนไฟล์ + license → แก้ตาราง sha256 → `npm test` + `npm run test:e2e` / เวอร์ชันใน Edge Function (`npm:@supabase/supabase-js@...` ใน `supabase/functions/*/index.ts`) ควรเปลี่ยนตามกัน
