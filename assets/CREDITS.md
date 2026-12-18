# ที่มาของภาพ (assets/)

> **ยืนยันจากเจ้าของ (2026-12-18):** ปั๊มอนุญาตให้ใช้ภาพทุกไฟล์ในโฟลเดอร์นี้ภายใต้ใบอนุญาต MIT เดียวกับซอร์สโค้ด สำหรับรีลีสโอเพนซอร์สเวอร์ชันนี้ (ก่อนระบบ Event) เท่านั้น ช่อง "รอปั๊มยืนยัน" ในตารางคงไว้ตามที่ test ตรวจ


ทุกไฟล์ภาพใต้ `assets/` ต้องมีบรรทัดในตารางด้านล่าง (`tests/catalog.test.js` และ `tests/assets.test.js` ตรวจ)
ก่อนเผยแพร่เว็บต่อสาธารณะ ช่องที่ยังเป็น "รอปั๊มยืนยัน" ต้องได้รับการยืนยันครบ

## ข้อมูลไฟล์

- ภาพช่อดอกไม้ชุดแรก 3 ไฟล์ (S7): WebP 1120×1400 มี alpha ใช้ตามที่ได้รับ ไม่ได้แก้ไข
- ชุด `giftmicrosite-assets-v1` (S10) 100 ไฟล์: นำเข้าจาก batch 1–5 ตามที่ได้รับ ไม่ได้แก้ไขหรือบีบอัดซ้ำ
  - sha256 ขนาด canvas และ bbox ของทุกไฟล์อยู่ใน `assets/manifest.json` (คัดจาก manifest ของ batch 5)
  - ไม่นำเข้า: `*-pattern.webp`, `decor-*.webp`, `previews/` (อยู่ใน asset-inbox/ ซึ่งไม่อยู่ใน git)
- รูปย่อหัวดอก `stems/*-thumb.webp` (S15): ครอปกรอบจัตุรัส 1.15 เท่าของหัวดอก (STEM_HEADS) แล้วย่อเป็น 240×240 ด้วย canvas ของ Chrome (WebP 0.85, คง alpha)
- ชุด `giftmicrosite-assets-v2` (S17) 69 ไฟล์: นำเข้าจาก v2-batch1–4 + v2-batch4-fix ตามที่ได้รับ ไม่ได้แก้ไขหรือบีบอัดซ้ำ
  - sha256 ขนาด canvas bbox และพิกัด (top_y / wick_top / string_end) อยู่ใน `assets/manifest-v2.json` — ไฟล์ใน batch4-fix 7 ไฟล์แทนไฟล์ชื่อเดียวกันใน batch4 (sha256 ตาม manifest ของ fix)
  - ไม่นำเข้า: `*-pattern.webp`, `previews/`, ไฟล์ QA
  - ภาพย่อช่อเทศกาล 3 ไฟล์ทำแบบเดียวกับภาพย่อด้านล่าง
- ภาพย่อ `*-thumb.webp` (S9, S10, S20 ช็อกโกแลต/ตุ๊กตา): ย่อจากไฟล์ต้นฉบับเป็น 280×350 ด้วย canvas ของ Chrome (WebP quality 0.85 คง alpha)
  ใช้ในตัวเลือก หน้ารายการ และหน้าแนะนำ ส่วนหน้าผู้รับใช้ไฟล์ต้นฉบับ

## รายการไฟล์

| ไฟล์ | ชนิด | แหล่งที่มา | License | เพิ่มเมื่อ |
|---|---|---|---|---|
| `products/rose-red.webp` | ช่อดอกไม้ (`rose-red`) | ปั๊มแนบมาในบรีฟ S7 — ที่มาต้นทาง: รอปั๊มยืนยัน | รอปั๊มยืนยัน | S7 (2026-11-14) |
| `products/sunflower.webp` | ช่อดอกไม้ (`sunflower`) | ปั๊มแนบมาในบรีฟ S7 — ที่มาต้นทาง: รอปั๊มยืนยัน | รอปั๊มยืนยัน | S7 (2026-11-14) |
| `products/tulip-mix.webp` | ช่อดอกไม้ (`tulip-mix`) | ปั๊มแนบมาในบรีฟ S7 — ที่มาต้นทาง: รอปั๊มยืนยัน | รอปั๊มยืนยัน | S7 (2026-11-14) |
| `products/rose-red-thumb.webp` | ภาพย่อของ `rose-red` | ย่อจาก `products/rose-red.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S9 (2026-11-14) |
| `products/sunflower-thumb.webp` | ภาพย่อของ `sunflower` | ย่อจาก `products/sunflower.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S9 (2026-11-14) |
| `products/tulip-mix-thumb.webp` | ภาพย่อของ `tulip-mix` | ย่อจาก `products/tulip-mix.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S9 (2026-11-14) |
| `envelopes/acr-clear-back.webp` | ชั้นซอง (`acr-clear-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-clear-flap-closed.webp` | ชั้นซอง (`acr-clear-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-clear-flap-open.webp` | ชั้นซอง (`acr-clear-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-clear-front.webp` | ชั้นซอง (`acr-clear-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-clear-plate.webp` | ชั้นซอง (`acr-clear-plate`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-frost-back.webp` | ชั้นซอง (`acr-frost-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-frost-flap-closed.webp` | ชั้นซอง (`acr-frost-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-frost-flap-open.webp` | ชั้นซอง (`acr-frost-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-frost-front.webp` | ชั้นซอง (`acr-frost-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-frost-plate.webp` | ชั้นซอง (`acr-frost-plate`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-rose-gold-back.webp` | ชั้นซอง (`acr-rose-gold-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-rose-gold-flap-closed.webp` | ชั้นซอง (`acr-rose-gold-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-rose-gold-flap-open.webp` | ชั้นซอง (`acr-rose-gold-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-rose-gold-front.webp` | ชั้นซอง (`acr-rose-gold-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/acr-rose-gold-plate.webp` | ชั้นซอง (`acr-rose-gold-plate`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-cream-back.webp` | ชั้นซอง (`env-cream-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-cream-flap-closed.webp` | ชั้นซอง (`env-cream-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-cream-flap-open.webp` | ชั้นซอง (`env-cream-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-cream-front.webp` | ชั้นซอง (`env-cream-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-cream-letter.webp` | ชั้นซอง (`env-cream-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-floral-back.webp` | ชั้นซอง (`env-floral-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-floral-flap-closed.webp` | ชั้นซอง (`env-floral-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-floral-flap-open.webp` | ชั้นซอง (`env-floral-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-floral-front.webp` | ชั้นซอง (`env-floral-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-floral-letter.webp` | ชั้นซอง (`env-floral-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-kraft-back.webp` | ชั้นซอง (`env-kraft-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-kraft-flap-closed.webp` | ชั้นซอง (`env-kraft-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-kraft-flap-open.webp` | ชั้นซอง (`env-kraft-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-kraft-front.webp` | ชั้นซอง (`env-kraft-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-kraft-letter.webp` | ชั้นซอง (`env-kraft-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-navy-gold-back.webp` | ชั้นซอง (`env-navy-gold-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-navy-gold-flap-closed.webp` | ชั้นซอง (`env-navy-gold-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-navy-gold-flap-open.webp` | ชั้นซอง (`env-navy-gold-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-navy-gold-front.webp` | ชั้นซอง (`env-navy-gold-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-navy-gold-letter.webp` | ชั้นซอง (`env-navy-gold-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-pink-heart-back.webp` | ชั้นซอง (`env-pink-heart-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-pink-heart-flap-closed.webp` | ชั้นซอง (`env-pink-heart-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-pink-heart-flap-open.webp` | ชั้นซอง (`env-pink-heart-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-pink-heart-front.webp` | ชั้นซอง (`env-pink-heart-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-pink-heart-letter.webp` | ชั้นซอง (`env-pink-heart-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-vintage-back.webp` | ชั้นซอง (`env-vintage-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-vintage-flap-closed.webp` | ชั้นซอง (`env-vintage-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-vintage-flap-open.webp` | ชั้นซอง (`env-vintage-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-vintage-front.webp` | ชั้นซอง (`env-vintage-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-vintage-letter.webp` | ชั้นซอง (`env-vintage-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-watercolor-back.webp` | ชั้นซอง (`env-watercolor-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-watercolor-flap-closed.webp` | ชั้นซอง (`env-watercolor-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-watercolor-flap-open.webp` | ชั้นซอง (`env-watercolor-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-watercolor-front.webp` | ชั้นซอง (`env-watercolor-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `envelopes/env-watercolor-letter.webp` | ชั้นซอง (`env-watercolor-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/carnation.webp` | ช่อดอกไม้ (`carnation`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/carnation-thumb.webp` | ภาพย่อของ `carnation` | ย่อจาก `products/carnation.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/daisy.webp` | ช่อดอกไม้ (`daisy`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/daisy-thumb.webp` | ภาพย่อของ `daisy` | ย่อจาก `products/daisy.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/hydrangea-blue.webp` | ช่อดอกไม้ (`hydrangea-blue`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/hydrangea-blue-thumb.webp` | ภาพย่อของ `hydrangea-blue` | ย่อจาก `products/hydrangea-blue.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/jasmine.webp` | ช่อดอกไม้ (`jasmine`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/jasmine-thumb.webp` | ภาพย่อของ `jasmine` | ย่อจาก `products/jasmine.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/lavender.webp` | ช่อดอกไม้ (`lavender`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/lavender-thumb.webp` | ภาพย่อของ `lavender` | ย่อจาก `products/lavender.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/lily-white.webp` | ช่อดอกไม้ (`lily-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/lily-white-thumb.webp` | ภาพย่อของ `lily-white` | ย่อจาก `products/lily-white.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/orchid-purple.webp` | ช่อดอกไม้ (`orchid-purple`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/orchid-purple-thumb.webp` | ภาพย่อของ `orchid-purple` | ย่อจาก `products/orchid-purple.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/peony-pink.webp` | ช่อดอกไม้ (`peony-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/peony-pink-thumb.webp` | ภาพย่อของ `peony-pink` | ย่อจาก `products/peony-pink.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/rose-pink.webp` | ช่อดอกไม้ (`rose-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/rose-pink-thumb.webp` | ภาพย่อของ `rose-pink` | ย่อจาก `products/rose-pink.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `products/rose-white.webp` | ช่อดอกไม้ (`rose-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `products/rose-white-thumb.webp` | ภาพย่อของ `rose-white` | ย่อจาก `products/rose-white.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S10 (2026-11-14) |
| `seals/acr-clear-seal.webp` | ตราประทับ (`acr-clear-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/acr-frost-seal.webp` | ตราประทับ (`acr-frost-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/acr-rose-gold-seal.webp` | ตราประทับ (`acr-rose-gold-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-cream-seal.webp` | ตราประทับ (`env-cream-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-floral-seal.webp` | ตราประทับ (`env-floral-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-kraft-seal.webp` | ตราประทับ (`env-kraft-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-navy-gold-seal.webp` | ตราประทับ (`env-navy-gold-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-pink-heart-seal.webp` | ตราประทับ (`env-pink-heart-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-vintage-seal.webp` | ตราประทับ (`env-vintage-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `seals/env-watercolor-seal.webp` | ตราประทับ (`env-watercolor-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/filler-babys-breath.webp` | ดอกแซม/ใบ (`filler-babys-breath`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/filler-eucalyptus.webp` | ดอกแซม/ใบ (`filler-eucalyptus`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-carnation.webp` | ก้านดอก (`stem-carnation`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-daisy.webp` | ก้านดอก (`stem-daisy`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-lily-white.webp` | ก้านดอก (`stem-lily-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-orchid-purple.webp` | ก้านดอก (`stem-orchid-purple`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-peony-pink.webp` | ก้านดอก (`stem-peony-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-rose-pink.webp` | ก้านดอก (`stem-rose-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-rose-red.webp` | ก้านดอก (`stem-rose-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-rose-white.webp` | ก้านดอก (`stem-rose-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-sunflower.webp` | ก้านดอก (`stem-sunflower`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-tulip-pink.webp` | ก้านดอก (`stem-tulip-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-tulip-red.webp` | ก้านดอก (`stem-tulip-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-tulip-yellow.webp` | ก้านดอก (`stem-tulip-yellow`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/ribbon-gold.webp` | โบว์ช่อ (`ribbon-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/ribbon-pink.webp` | โบว์ช่อ (`ribbon-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/ribbon-red.webp` | โบว์ช่อ (`ribbon-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/ribbon-white.webp` | โบว์ช่อ (`ribbon-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/sleeve-black-gold.webp` | ปลอกก้านเดี่ยว (`sleeve-black-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/sleeve-cream-red.webp` | ปลอกก้านเดี่ยว (`sleeve-cream-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/sleeve-kraft-red.webp` | ปลอกก้านเดี่ยว (`sleeve-kraft-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/sleeve-pink-white.webp` | ปลอกก้านเดี่ยว (`sleeve-pink-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-black-back.webp` | กระดาษห่อ ชั้นหลัง (`wrap-black-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-black-front.webp` | กระดาษห่อ ชั้นหน้า (`wrap-black-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-cream-back.webp` | กระดาษห่อ ชั้นหลัง (`wrap-cream-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-cream-front.webp` | กระดาษห่อ ชั้นหน้า (`wrap-cream-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-kraft-back.webp` | กระดาษห่อ ชั้นหลัง (`wrap-kraft-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-kraft-front.webp` | กระดาษห่อ ชั้นหน้า (`wrap-kraft-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-pink-back.webp` | กระดาษห่อ ชั้นหลัง (`wrap-pink-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `wrapping/wrap-pink-front.webp` | กระดาษห่อ ชั้นหน้า (`wrap-pink-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม | รอปั๊มยืนยัน | S10 (2026-11-14) |
| `stems/stem-rose-red-thumb.webp` | รูปย่อหัวดอกของ `stem-rose-red` | ครอปจาก `stems/stem-rose-red.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-rose-pink-thumb.webp` | รูปย่อหัวดอกของ `stem-rose-pink` | ครอปจาก `stems/stem-rose-pink.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-rose-white-thumb.webp` | รูปย่อหัวดอกของ `stem-rose-white` | ครอปจาก `stems/stem-rose-white.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-sunflower-thumb.webp` | รูปย่อหัวดอกของ `stem-sunflower` | ครอปจาก `stems/stem-sunflower.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-tulip-red-thumb.webp` | รูปย่อหัวดอกของ `stem-tulip-red` | ครอปจาก `stems/stem-tulip-red.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-tulip-yellow-thumb.webp` | รูปย่อหัวดอกของ `stem-tulip-yellow` | ครอปจาก `stems/stem-tulip-yellow.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-tulip-pink-thumb.webp` | รูปย่อหัวดอกของ `stem-tulip-pink` | ครอปจาก `stems/stem-tulip-pink.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-lily-white-thumb.webp` | รูปย่อหัวดอกของ `stem-lily-white` | ครอปจาก `stems/stem-lily-white.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-peony-pink-thumb.webp` | รูปย่อหัวดอกของ `stem-peony-pink` | ครอปจาก `stems/stem-peony-pink.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-carnation-thumb.webp` | รูปย่อหัวดอกของ `stem-carnation` | ครอปจาก `stems/stem-carnation.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-daisy-thumb.webp` | รูปย่อหัวดอกของ `stem-daisy` | ครอปจาก `stems/stem-daisy.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/stem-orchid-purple-thumb.webp` | รูปย่อหัวดอกของ `stem-orchid-purple` | ครอปจาก `stems/stem-orchid-purple.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/filler-babys-breath-thumb.webp` | รูปย่อหัวดอกของ `filler-babys-breath` | ครอปจาก `stems/filler-babys-breath.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `stems/filler-eucalyptus-thumb.webp` | รูปย่อหัวดอกของ `filler-eucalyptus` | ครอปจาก `stems/filler-eucalyptus.webp` ตาม STEM_HEADS | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S15 (2026-11-15) |
| `cakes/cake-chocolate.webp` | เค้ก (`cake-chocolate`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/cake-matcha.webp` | เค้ก (`cake-matcha`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/cake-rainbow.webp` | เค้ก (`cake-rainbow`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/cake-strawberry.webp` | เค้ก (`cake-strawberry`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/cake-thai-tea.webp` | เค้ก (`cake-thai-tea`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/candle-blue.webp` | เทียน (`candle-blue`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/candle-gold.webp` | เทียน (`candle-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/candle-pink.webp` | เทียน (`candle-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/flame.webp` | เปลวไฟเทียน (`flame`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `cakes/smoke.webp` | ควันหลังเป่าเทียน (`smoke`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-newyear-back.webp` | ชั้นซองเทศกาล (`env-newyear-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-newyear-flap-closed.webp` | ชั้นซองเทศกาล (`env-newyear-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-newyear-flap-open.webp` | ชั้นซองเทศกาล (`env-newyear-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-newyear-front.webp` | ชั้นซองเทศกาล (`env-newyear-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-newyear-letter.webp` | ชั้นซองเทศกาล (`env-newyear-letter`) | สร้างใหม่โดยฝ่ายวางแผนจากลายเดิม 2026-11-15 | รอปั๊มยืนยัน | S19 (2026-11-15) |
| `envelopes/env-valentine-back.webp` | ชั้นซองเทศกาล (`env-valentine-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-valentine-flap-closed.webp` | ชั้นซองเทศกาล (`env-valentine-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-valentine-flap-open.webp` | ชั้นซองเทศกาล (`env-valentine-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-valentine-front.webp` | ชั้นซองเทศกาล (`env-valentine-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-valentine-letter.webp` | ชั้นซองเทศกาล (`env-valentine-letter`) | สร้างใหม่โดยฝ่ายวางแผนจากลายเดิม 2026-11-15 | รอปั๊มยืนยัน | S19 (2026-11-15) |
| `envelopes/env-xmas-back.webp` | ชั้นซองเทศกาล (`env-xmas-back`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-xmas-flap-closed.webp` | ชั้นซองเทศกาล (`env-xmas-flap-closed`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-xmas-flap-open.webp` | ชั้นซองเทศกาล (`env-xmas-flap-open`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-xmas-front.webp` | ชั้นซองเทศกาล (`env-xmas-front`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `envelopes/env-xmas-letter.webp` | ชั้นซองเทศกาล (`env-xmas-letter`) | สร้างใหม่โดยฝ่ายวางแผนจากลายเดิม 2026-11-15 | รอปั๊มยืนยัน | S19 (2026-11-15) |
| `gifts/balloon-blue.webp` | ลูกโป่ง (`balloon-blue`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/balloon-gold.webp` | ลูกโป่ง (`balloon-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/balloon-heart.webp` | ลูกโป่ง (`balloon-heart`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/balloon-pink.webp` | ลูกโป่ง (`balloon-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/balloon-red.webp` | ลูกโป่ง (`balloon-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/bear-brown.webp` | ตุ๊กตาหมี (`bear-brown`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/bear-brown-thumb.webp` | ภาพย่อของ `bear-brown` | ย่อจาก `gifts/bear-brown.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S20 (2026-11-15) |
| `gifts/bear-pink.webp` | ตุ๊กตาหมี (`bear-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/bear-pink-thumb.webp` | ภาพย่อของ `bear-pink` | ย่อจาก `gifts/bear-pink.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S20 (2026-11-15) |
| `gifts/bear-white.webp` | ตุ๊กตาหมี (`bear-white`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/bear-white-thumb.webp` | ภาพย่อของ `bear-white` | ย่อจาก `gifts/bear-white.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S20 (2026-11-15) |
| `gifts/choc-gold.webp` | ช็อกโกแลต (`choc-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/choc-gold-thumb.webp` | ภาพย่อของ `choc-gold` | ย่อจาก `gifts/choc-gold.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S20 (2026-11-15) |
| `gifts/choc-heart.webp` | ช็อกโกแลต (`choc-heart`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/choc-heart-thumb.webp` | ภาพย่อของ `choc-heart` | ย่อจาก `gifts/choc-heart.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S20 (2026-11-15) |
| `gifts/choc-kraft.webp` | ช็อกโกแลต (`choc-kraft`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `gifts/choc-kraft-thumb.webp` | ภาพย่อของ `choc-kraft` | ย่อจาก `gifts/choc-kraft.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S20 (2026-11-15) |
| `products/newyear-gold.webp` | ช่อดอกไม้เทศกาล (`newyear-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `products/valentine-heart.webp` | ช่อดอกไม้เทศกาล (`valentine-heart`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `products/xmas-rose.webp` | ช่อดอกไม้เทศกาล (`xmas-rose`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `seals/env-newyear-seal.webp` | ตราผนึกซองเทศกาล (`env-newyear-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `seals/env-valentine-seal.webp` | ตราผนึกซองเทศกาล (`env-valentine-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `seals/env-xmas-seal.webp` | ตราผนึกซองเทศกาล (`env-xmas-seal`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-bear.webp` | สติกเกอร์ (`sticker-bear`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-bunny.webp` | สติกเกอร์ (`sticker-bunny`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-cat.webp` | สติกเกอร์ (`sticker-cat`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-cloud-smile.webp` | สติกเกอร์ (`sticker-cloud-smile`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-confetti.webp` | สติกเกอร์ (`sticker-confetti`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-crown.webp` | สติกเกอร์ (`sticker-crown`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-duck.webp` | สติกเกอร์ (`sticker-duck`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-firework.webp` | สติกเกอร์ (`sticker-firework`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-gift-box.webp` | สติกเกอร์ (`sticker-gift-box`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-heart-balloon.webp` | สติกเกอร์ (`sticker-heart-balloon`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-heart-pink.webp` | สติกเกอร์ (`sticker-heart-pink`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-heart-red.webp` | สติกเกอร์ (`sticker-heart-red`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-lantern.webp` | สติกเกอร์ (`sticker-lantern`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-love-letter.webp` | สติกเกอร์ (`sticker-love-letter`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-party-popper.webp` | สติกเกอร์ (`sticker-party-popper`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-puppy.webp` | สติกเกอร์ (`sticker-puppy`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-rose.webp` | สติกเกอร์ (`sticker-rose`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-santa-hat.webp` | สติกเกอร์ (`sticker-santa-hat`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-snowman.webp` | สติกเกอร์ (`sticker-snowman`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-star-gold.webp` | สติกเกอร์ (`sticker-star-gold`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-trophy.webp` | สติกเกอร์ (`sticker-trophy`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-two-hearts.webp` | สติกเกอร์ (`sticker-two-hearts`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-water-splash.webp` | สติกเกอร์ (`sticker-water-splash`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/sticker-xmas-tree.webp` | สติกเกอร์ (`sticker-xmas-tree`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/tape-gold-kraft.webp` | เทปติดรูป (`tape-gold-kraft`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/tape-mint-stripes.webp` | เทปติดรูป (`tape-mint-stripes`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `stickers/tape-pink-dots.webp` | เทปติดรูป (`tape-pink-dots`) | สร้างด้วย ChatGPT image generation (OpenAI) 2026-11-15 | รอปั๊มยืนยัน | S17 (2026-11-15) |
| `products/valentine-heart-thumb.webp` | ภาพย่อของ `valentine-heart` | ย่อจาก `products/valentine-heart.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S17 (2026-11-15) |
| `products/xmas-rose-thumb.webp` | ภาพย่อของ `xmas-rose` | ย่อจาก `products/xmas-rose.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S17 (2026-11-15) |
| `products/newyear-gold-thumb.webp` | ภาพย่อของ `newyear-gold` | ย่อจาก `products/newyear-gold.webp` | ตามไฟล์ต้นฉบับ (รอปั๊มยืนยัน) | S17 (2026-11-15) |
