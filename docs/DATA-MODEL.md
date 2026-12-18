# Data model

schema ปัจจุบันคือ **v2** (`SCHEMA_VERSION` ใน `src/config.js`) type เต็มเป็น JSDoc อยู่ใน `src/core/gift.js`

## Gift

```js
{
  schemaVersion: 2,
  id: "5a5695ac-f441-43ee-82c1-70674eb4cb34",   // UUID v4
  createdAt: "2026-11-13T10:48:25.878Z",        // ISO 8601 แบบ Date#toISOString
  updatedAt: "2026-11-13T10:48:25.878Z",
  recipient: { name: "มายด์" },
  sender: { name: "ปั๊ม" },
  theme: "warm",                                // id จาก config.THEMES (ดูหัวข้อ "ธีม")
  packaging: { type: "envelope", envelopeId: "env-kraft" }, // ไม่บังคับ (S10) — ไม่มี = กล่อง ดูหัวข้อ "บรรจุภัณฑ์"
  schedule: { openAt: "2026-12-25T00:00:00+07:00", tz: "Asia/Bangkok" }, // ไม่บังคับ (S22) — ไม่มี = เปิดได้ทันที ดูหัวข้อ "ตั้งเวลาเปิด"
  blocks: [ /* Block[] — ลำดับ = ลำดับการแสดงผล */ ]
}
```

`recipient` และ `sender` เป็น object เพื่อให้เพิ่ม field ได้ภายหลัง (เช่น ข้อมูลสำหรับยืนยันตัวผู้รับ) โดยไม่เปลี่ยนรูปร่างเดิม

## ธีม

`theme` เก็บเป็น id ของธีมใน `config.THEMES` ตอนนี้มี `warm`, `elegant`, `playful` และธีมเทศกาล `xmas`, `newyear`, `valentine` (S18 — เพิ่มธีมไม่ต้อง migrate) ค่าเริ่มต้นคือ `warm`

การอ่านใช้ `normalizeTheme()` (ใน `src/core/themes.js`) ตามลำดับนี้

1. ถ้าเป็นชื่อเก่าใน `config.THEME_ALIASES` → แปลงเป็น id ปัจจุบัน (ตอนนี้มี `default` → `warm`)
2. ถ้าเป็น id ที่รู้จัก → ใช้ตามนั้น
3. นอกนั้น → `DEFAULT_THEME`

**การเปลี่ยนชื่อหรือยุบธีม ไม่ต้อง migrate และไม่ต้อง bump `SCHEMA_VERSION`** ให้เพิ่มชื่อเดิมใน `THEME_ALIASES` แทน เหตุผลคือรูปร่างของข้อมูลไม่เปลี่ยน มีแต่ความหมายของค่าหนึ่งค่า และ `normalizeGift` ทำให้ทุกหน้าจอเห็นค่าใหม่อยู่แล้ว

ผลที่ตามมา

- ของขวัญที่สร้างก่อน S5 ยังเก็บ `theme: "default"` อยู่ใน storage และแสดงเป็น warm
- `validateGift` รับ `theme` เป็น string ที่ไม่ว่างใดๆ ข้อมูลที่เก็บชื่อเก่าจึงเขียนกลับได้โดยไม่ถูกปฏิเสธ
- ของขวัญที่สร้างใหม่เก็บ id ปัจจุบันเสมอ เพราะ `createGift` เรียก `normalizeTheme`
- ห้ามลบ alias ออกจาก `THEME_ALIASES` ตราบที่ยังอาจมีข้อมูลเก็บชื่อนั้นอยู่ ไม่เช่นนั้นของขวัญเหล่านั้นจะตกไปใช้ธีมเริ่มต้นแทนธีมที่ตั้งใจ

## Block

```js
{ id, type: "message", text, pages? }  // pages เพิ่มใน S10 — ดูหัวข้อ "การ์ดหลายหน้า"
{ id, type: "photo", assetId, thumbAssetId?, alt?, caption? }   // thumbAssetId เพิ่มใน S9 — ดูหัวข้อ "รูปย่อ" / caption เพิ่มใน S17 — ดูหัวข้อ "อัลบั้มรูป"
{ id, type: "product", productId }     // เพิ่มใน S6 — ดูหัวข้อ "สินค้า"
{ id, type: "stem", productId, sleeve }                                   // เพิ่มใน S10 — ดอกเดียว
{ id, type: "bouquet-custom", stems: [{ productId, count }], fillers: [{ productId, count }], wrap, ribbon } // เพิ่มใน S10 — จัดช่อเอง
{ id, type: "cake", productId, candleColor: "pink" | "blue" | "gold", candleCount }        // เพิ่มใน S19 — เค้กเป่าเทียน
{ id, type: "balloons", colors: ["red" | "pink" | "gold" | "blue" | "heart", ...] }       // เพิ่มใน S20 — ลูกโป่ง (ของเสริม)
{ id, type: "stickers", items: [{ id: "heart-red" }, ...] }                              // เพิ่มใน S21 — สติกเกอร์บนการ์ด (ของเสริม)
{ id, type: "signature", strokes: [[x0, y0, x1, y1, ...], ...] }                         // เพิ่มใน S21 — ลายเซ็นมือ (ของเสริม)
```

- ฟอร์มปัจจุบันสร้าง `[product?, photo?, message]` คือช่อดอกไม้ (ถ้ามี) → รูป (ถ้ามี) → ข้อความ
- `createGift` วางของขวัญหลักทุกแบบ (product / stem / bouquet-custom / cake) ไว้หน้ารูปและข้อความ ของขวัญหนึ่งชิ้นมีของขวัญหลักได้ 1 อย่าง (`LIMITS.heroBlocks` — S19 เดิม `flowerBlocks`)
- ลำดับ slot ตอนแก้ไข (S20 / S21 ของเสริมแยก slot ตามชนิด): ของขวัญหลัก → `balloons` → `stickers` → `signature` → รูป → ข้อความ
- `alt` ไม่บังคับ ถ้าไม่มี หน้าผู้รับใช้ "รูปจาก {ผู้ส่ง}" (อัลบั้ม 2 รูปขึ้นไป: คำบรรยาย หรือ "รูปที่ {n} จาก {ผู้ส่ง}")
- **block ชนิดที่โค้ดไม่รู้จัก**: `validateGift` ยอมรับถ้ามี `id` และ `type`, `normalizeGift` เก็บไว้ตามเดิม, renderer ข้ามไปเงียบๆ ข้อมูลจากเวอร์ชันใหม่กว่าจึงไม่หายเมื่อเวอร์ชันเก่าอ่านและเขียนกลับ
- **field ที่โค้ดไม่รู้จัก** (ตั้งแต่ S10): `normalizeGift` เริ่มจากสำเนาของข้อมูลเดิมทุกระดับ (gift, recipient/sender, packaging, block ทุกชนิด, รายการดอกใน bouquet-custom) แล้วซ่อมเฉพาะ field ที่รู้จัก field ที่เวอร์ชันใหม่กว่าเพิ่มจึงอยู่ครบเมื่ออ่านแล้วเขียนกลับ (`tests/data-model-r2.test.js`)

## สินค้า (block `product`)

`productId` ชี้ไปที่ entry ในแคตตาล็อก `src/content/catalog.js` ซึ่งเป็น pure data: `{ id, category, kind?, image, width, height, thumb…, accent, occasions, retired?, hidden? }` (`kind` เฉพาะ category `gift` — S20) (`occasions` = id โอกาสชุดเดียวกับเทมเพลต ใช้กรองในตัวเลือก — เพิ่มใน S12 ไม่เกี่ยวกับข้อมูลของขวัญ) ชื่อ ความหมาย และ alt ของสินค้าอยู่ใน i18n (`product.<id>.name` / `.meaning` / `.alt`) ไม่ได้เก็บในของขวัญ

- ใช้ชื่อชนิดกลางว่า `product` ไม่ใช่ `flower` เพื่อให้สินค้าประเภทอื่นในอนาคตใช้ block เดียวกัน โดยแยกประเภทที่ `category` ของแคตตาล็อก
- ของขวัญเก็บแค่ `productId` ภาพและข้อความจึงเปลี่ยนได้ที่แคตตาล็อกและ i18n โดยไม่ต้องแตะข้อมูลที่บันทึกแล้ว (เช่น เปลี่ยนเป็นภาพจริงใน S9)
- สินค้าไม่สร้าง Asset เพราะภาพเป็นไฟล์ของแอป ไม่ใช่ข้อมูลของผู้ใช้
- สินค้าเป็นดิจิทัลและฟรี แคตตาล็อกจึงไม่มี field ราคา (`tests/catalog.test.js` ตรวจ)

**เขียนเข้มงวด อ่านผ่อนปรน** เหมือนส่วนอื่น

| จังหวะ | `productId` ที่ไม่มีในแคตตาล็อก |
|---|---|
| `validateGift` (ก่อนบันทึก) | ไม่ผ่าน: `invalid` ที่ `product.productId` |
| `normalizeGift` (ตอนอ่าน) | เก็บ block ไว้ตามเดิม (ทิ้งเฉพาะ block ที่ไม่มี `productId`) |
| หน้าผู้รับและหน้ารายการ | ข้าม block นั้นเงียบๆ ส่วนที่เหลือแสดงครบ |

**ห้ามลบ entry ออกจากแคตตาล็อก** เพราะของขวัญที่บันทึกแล้วอ้าง id นั้นอยู่ ถ้าจะเลิกใช้สินค้าให้ใส่ `retired: true` ตัวเลือกในหน้าสร้างจะไม่แสดง แต่ของขวัญเดิมยังแสดงและบันทึกซ้ำได้ และห้ามเปลี่ยน `id` ของสินค้าที่เผยแพร่แล้ว

**ทำไมไม่ bump `SCHEMA_VERSION` และไม่มี migration:** block `product` เป็นการเพิ่มแบบ additive ตามนโยบายด้านล่าง

- ของขวัญเดิมไม่มี block นี้ และยังถูกต้องตาม schema ทุกประการ (`productBlocks` ต่ำสุดคือ 0) จึงไม่มีอะไรต้องแปลง
- โค้ดเวอร์ชันก่อน S6 ที่เจอ block `product` จะถือเป็น block ชนิดไม่รู้จัก คือเก็บไว้และไม่แสดง ซึ่งเป็นพฤติกรรมที่ออกแบบไว้ตั้งแต่ S4
- `tests/product-block.test.js` ยืนยันว่าของขวัญที่ไม่ใส่ดอกไม้มีรูปร่างเหมือนของขวัญก่อน S6 ทุก field

## Data model รอบ 2 (S10)

ออกแบบ + validation + test ไว้ก่อน UI (S11–S14) ทั้งหมดเป็น additive ไม่ bump `SCHEMA_VERSION` เหตุผลเดียวกับ block `product`: ของขวัญเดิมไม่มี field/block เหล่านี้และยังถูกต้องทุกประการ ส่วนโค้ดก่อน S10 ถือ block ใหม่เป็นชนิดไม่รู้จัก (เก็บไว้ ไม่แสดง)

id ที่อ้างถึงทั้งหมดตรวจกับ `PARTS` ใน `src/content/catalog.js` ผ่าน `hasPart(kind, id)` (`src/core/parts.js`)

### บรรจุภัณฑ์ (`gift.packaging`)

```js
{ type: "box" }                         // ค่าเริ่มต้น — createGift ไม่เขียน field นี้ (ของขวัญจึงเหมือนก่อน S10)
{ type: "envelope", envelopeId }        // envelopeId = id ใน PARTS.envelope เช่น "env-kraft", "acr-frost"
```

- ไม่มี field = กล่อง ใช้ `packagingOf(gift)` อ่านค่าสำหรับแสดงผลเสมอ: ซองที่มีอยู่ → envelope, อย่างอื่นทั้งหมด → box
- เขียนผ่าน helper ใน `core/gift.js` เท่านั้น (S13): `BOX_PACKAGING` (createGift ไม่เขียน field) / `envelopePackaging(envelopeId)` — หน้าสร้างไม่ประกอบ object เอง (`tests/envelope.test.js` ตรวจ)
- `GiftSummary.envelopeId` (S13): ซองที่ใช้ผ่าน `packagingOf` (null = กล่อง) — หน้ารายการต่อท้าย meta ด้วย "· ซอง<ชื่อ>"
- ข้อมูลซองในแคตตาล็อก (`PARTS.envelope`): ชั้นภาพ, `material` (paper / acrylic), `ink` (สีหมึกของจดหมายกระดาษ ค่าเริ่มต้น `DEFAULT_INK` #3a2a20) — ไม่ได้เก็บในของขวัญ
- `type` ที่ไม่รู้จัก (จากเวอร์ชันใหม่กว่า) ผ่าน validate และถูกเก็บไว้ เหมือน block ที่ไม่รู้จัก แต่แสดงเป็นกล่อง

### ดอกเดียว (block `stem`)

- `productId` = id ใน `PARTS.stem` (filler เป็นดอกเดียวไม่ได้) / `sleeve` = id ใน `PARTS.sleeve` บังคับทั้งคู่

การแสดงผลของดอกเดียวและช่อจัดเอง (S14): `core/compose.js` คำนวณชั้นภาพจาก block (ตาราง `BOUQUET_SLOTS` / `FILLER_SLOTS` / `COMPOSE` ใน asset-geometry.js) — ไม่มีอะไรเก็บเพิ่มในของขวัญ จำนวนดอกเดิมจึงได้ช่อหน้าตาเดิมเสมอ และปรับตารางได้โดยไม่ต้อง migrate / `GiftSummary.flower` = สำเนาของ block ดอกไม้แรก (รูปย่อ + meta ในหน้ารายการ)

### จัดช่อเอง (block `bouquet-custom`)

- `stems`: อ้าง `PARTS.stem` / `fillers`: อ้าง `PARTS.filler` (ต้องเป็น array ว่างได้) / `count` จำนวนเต็ม ≥ 1 / productId ซ้ำในรายการเดียวกันไม่ได้
- ดอกรวม 1–12 (`LIMITS.customBouquetStems`, ไม่นับ filler) / filler รวมไม่เกิน 6 (`LIMITS.customBouquetFillers`)
- `wrap` = id ใน `PARTS.wrap` / `ribbon` = id ใน `PARTS.ribbon` บังคับทั้งคู่

### การ์ดหลายหน้า (`message.pages`)

- ไม่มี `pages` = หน้าเดียวคือ `text` (ข้อความเดิมทุกชิ้น) อ่านด้วย `messagePages(block)`
- มี `pages`: 1–5 หน้า (`LIMITS.messagePages`) แต่ละหน้า 1–500 ตัวอักษร (`LIMITS.messageText`)
- `text` ต้องเท่ากับ `pages.join(PAGE_SEPARATOR)` (`"\n\n"`) โค้ดที่ไม่รู้จัก `pages` และหน้ารายการจึงยังเห็นข้อความครบทุกหน้า ความยาว 500 จึงตรวจทีละหน้า ไม่ตรวจที่ `text`
- `createGift({ messagePages })`: มากกว่า 1 หน้า → เขียน `pages` + `text` รวม / หน้าเดียว → แบบเดิม ไม่มี `pages`

### เขียนเข้มงวด อ่านผ่อนปรน

| | `validateGift` (ก่อนบันทึก) | `normalizeGift` (ตอนอ่าน) |
|---|---|---|
| `packaging` | ไม่ใช่ object / ไม่มี `type` → `invalid:packaging` · ซองที่ไม่มี → `invalid:packaging.envelopeId` | รูปร่างเสีย → ตัด field (= กล่อง) · ที่เหลือเก็บไว้ |
| `stem` | ก้าน/ปลอกที่ไม่มี → `invalid:stem.productId` / `invalid:stem.sleeve` | ไม่มี `productId` → ทิ้ง block · id ที่ไม่รู้จักเก็บไว้ |
| `bouquet-custom` | id ผิด/ซ้ำ, count ผิด, เกิน limit → `invalid` / `tooFew` / `tooMany` ที่ `bouquet.*` | `stems` ไม่ใช่ array → ทิ้ง block · ตัดรายการที่เสีย · id ที่ไม่รู้จักเก็บไว้ |
| `pages` | ไม่ใช่ array, จำนวนหน้า, หน้าว่าง/ยาวเกิน → `message.pages` · `text` ไม่ตรง → `invalid:message.text` | เสีย → ตัดทิ้ง ใช้ `text` เป็นหน้าเดียว |
| ดอกไม้เกิน 1 อย่าง | `tooMany:blocks.flower` | — |

## Asset

```js
{
  id, giftId,
  kind: "image",
  mime: "image/jpeg",
  width: 1080, height: 608,
  bytes: 132671,
  createdAt: "2026-11-13T10:48:25.878Z",
  blob: Blob
}
```

- รูปเก็บเป็น `Blob` ไม่ใช่ data URL
- asset เป็นของของขวัญชิ้นเดียว (`giftId`) และต้องมี photo block อ้างถึง
- รูปผ่านการย่อก่อนเก็บ: ด้านยาว ≤ 1080px, JPEG, เป้า ≤ 300KB (ค่าใน `config.IMAGE`) "เป้า" หมายถึงลด quality เป็นขั้นจนถึงขั้นต่ำสุด รูปที่บีบอัดยากมากอาจเกินได้เล็กน้อย

## รูปย่อ (`thumbAssetId`, เพิ่มใน S9)

- ตอนเตรียมรูป แอปทำรูปย่อด้วย: ด้านยาว ≤ 240px (`IMAGE.thumbMaxSide`), JPEG quality 0.8 ได้ราว 10KB และเก็บเป็น Asset แยกที่มีรูปร่างเดียวกับรูปเต็ม
- photo block อ้างรูปย่อด้วย `thumbAssetId` ซึ่งไม่บังคับ ถ้ามีต้องเป็น string ที่ไม่ว่างและไม่ซ้ำกับ `assetId` (`validateGift`)
- `photoAssetIds(gift)` คืนทั้งรูปเต็มและรูปย่อ storage จึงบังคับให้ asset ทั้งสองมีอยู่ตอนบันทึก และลบรูปย่อเมื่อ block ไม่อ้างแล้ว การลบของขวัญลบรูปย่อด้วย (ผูกด้วย `giftId`)
- `GiftSummary.thumbAssetId`: หน้ารายการใช้รูปย่อ ถ้าไม่มีหรือหายจะใช้รูปเต็ม
- ทำรูปย่อไม่สำเร็จไม่ถือว่าพัง: บันทึกโดยไม่มีรูปย่อ

**ทำไมไม่ bump `SCHEMA_VERSION`:** เป็นการเพิ่ม field ที่ไม่บังคับ ตามนโยบายด้านล่าง

- ของขวัญเดิม (รวมที่ย้ายมาจาก v1) ไม่มี `thumbAssetId` และยังถูกต้องทุกประการ ไม่มีอะไรต้องแปลง
- โค้ดก่อน S9 ที่อ่านของขวัญที่มีรูปย่อ: `normalizeBlock` เดิมไม่เก็บ field ที่ไม่รู้จักของ photo block ถ้าโค้ดเก่า**เขียนกลับ** `thumbAssetId` จะหายและ asset รูปย่อจะถูกลบตามกฎ "asset ที่ไม่มี block อ้างถึง" ผลคือกลับไปใช้รูปเต็ม ไม่มีข้อมูลของผู้ใช้หาย (ตอนนี้ไม่มีโค้ดเส้นทางไหนเขียนของขวัญเดิมกลับ) ตั้งแต่ S10 `normalizeGift` เก็บ field ที่ไม่รู้จักทุกระดับ ปัญหานี้จึงไม่เกิดกับ field ที่เพิ่มหลังจากนี้
- `tests/gift.test.js` ยืนยันว่า photo block ที่ไม่มีรูปย่อมีรูปร่างเหมือนก่อน S9 ทุก field

## คำตอบขอบคุณ (ออกแบบใน S11 — ใช้จริงใน D4)

ผู้รับตอบกลับผู้ส่งได้หลังอ่านการ์ดถึงหน้าสุดท้าย — ส่งจริงเฉพาะหน้าผู้รับจากลิงก์ลับ (`#/g/<token>` → send-reply) / หน้าตัวอย่างของผู้สร้างยังส่งไม่ได้ (`config.FEATURES.reply = false`) และ**ไม่บันทึกอะไรลงเครื่อง**ทั้งสองหน้า

```js
{
  giftId: "5a5695ac-…",            // ของขวัญที่ตอบ
  reaction: "thanks",              // id จาก src/content/reactions.js: thanks | touched | love | miss (บังคับ)
  text: "ขอบคุณที่จำได้นะ",          // ไม่บังคับ ≤ 200 ตัวอักษร (LIMITS.replyText) ตัดช่องว่างหัวท้าย
  createdAt: "2026-11-15T09:12:00.000Z"
}
```

- **ไม่ได้เป็นส่วนหนึ่งของ Gift** — เก็บแยก (ตารางของตัวเองบน server) ผูกด้วย `giftId` ของขวัญจึงไม่ต้อง bump schema และผู้รับเขียนได้โดยไม่ต้องมีสิทธิ์แก้ของขวัญ
- ข้อความ emoji ของปฏิกิริยาอยู่ใน i18n (`reply.reaction.<id>`) ข้อมูลเก็บแค่ id — ห้ามเปลี่ยน id หลังเปิดใช้จริง
- ตัดสินแล้วใน D1 (ปั๊ม): ตอบได้สูงสุด 5 ครั้งต่อลิงก์ ห่างกันอย่างน้อย 60 วินาที (`SHARE.replyMax` / `replyIntervalSeconds`) แก้คำตอบไม่ได้ / ผู้ส่งเห็นในหน้ารายการ / ตอบได้เมื่อผู้รับเคยเปิดเห็นเนื้อหาแล้ว / เก็บจนกว่าของขวัญถูกลบ (cascade) — ตาราง `replies` ดูหัวข้อ "บน server"
- D4: หน้าผู้รับส่ง `reply: { enabled: true, onSend }` ให้ `createUnwrap` → `buildReply()` / `onSend` คืน Promise<{ remaining }> → "ส่งคำขอบคุณแล้ว" + "ส่งได้อีก {n} ครั้ง" / ไม่สำเร็จ = ข้อความไทยใน sheet (reply/limit · reply/too-soon · cloud/offline)
- ผู้ส่งอ่าน: `storage.shares.overview()` (ลิงก์ + คำตอบทุกชิ้น) → `core/share.js shareBadges` → ป้าย "ส่งลิงก์แล้ว" / "ผู้รับเปิดแล้ว" + "💌 {n}" ในหน้ารายการ

## ของขวัญหลัก + เค้ก (S19)

- **ของขวัญหลัก** = product / stem / bouquet-custom / cake มีได้ 0–1 ชิ้นรวมกัน (`LIMITS.heroBlocks` เดิม `flowerBlocks` — ของขวัญเดิมมีดอกไม้ 0–1 อยู่แล้วจึงผ่าน) เกิน → `tooMany:blocks.hero`
- อ่านด้วย `heroOf(gift)` (`core/gift.js`) ที่เดียว — `GiftSummary.hero` (เดิม `flower`) / editGift ช่อง `hero` / `keepHero` (เดิม `keepFlower`)
- block `cake` (additive ไม่ bump `SCHEMA_VERSION` เหตุผลเดียวกับ block `product`): `productId` = id ใน `PARTS.cake` / `candleColor` → `PARTS.candle` `candle-<สี>` / `candleCount` จำนวนเต็ม 1–9 (`LIMITS.cakeCandles`)
  - `validateGift`: `invalid:cake.productId` / `invalid:cake.candleColor` / `invalid|tooFew|tooMany:cake.candleCount`
  - `normalizeGift`: ไม่มี `productId` → ทิ้ง block / ค่าอื่นเก็บไว้ (ตอนวาดจำกัดจำนวนเทียน 1–9)
- ตำแหน่งเทียนไม่ได้เก็บในของขวัญ: `composeCake` / `candleSlots` (`core/compose.js`) คำนวณจาก `CAKE_TOP_ELLIPSE` (S20 วงรีผิวหน้าวัดจากพิกเซล) / `CANDLE_WICKS` / `CANDLE_BASES` / `CAKE_COMPOSE`
  - S20 วางเป็นวงบนวงรีย่อ 62%: 1 เล่ม = กลาง / 2–3 = แถวเดียวผ่านกลาง / 4–7 = บนวงรีเริ่มที่ 90° (ด้านหน้า) / 8–9 = วงรี n−1 + กลาง / วาดตาม y / เล่มหลังกลางย่อ 6% / 6 เล่มขึ้นไปสูง 220

## ช็อกโกแลต + ตุ๊กตา (S20)

- เป็นสินค้าใน `CATALOG` (`category: "gift"`, `kind: "chocolate" | "teddy"` ภาพใน `assets/gifts/`) ใช้ block `product` เดิม → นับเป็นของขวัญหลัก (`heroBlocks`) ไม่มี block ใหม่
- `kind` อยู่เฉพาะสินค้า category `gift` (ใช้เลือกแท็บในหน้าสร้าง และท่าทางตอนแตะในหน้าผู้รับ) / effect ตามประเภท: `PRODUCT_EFFECTS.gift = []`, `PRODUCT_SETTLE_EFFECTS.gift = ['sparkle']`

## ลูกโป่ง (S20)

- block `balloons` (additive ไม่ bump `SCHEMA_VERSION`): ของเสริม **ไม่นับ** ใน `heroBlocks` — มีได้กับของขวัญหลักทุกชนิด หรือไม่มีของขวัญหลักเลย
  - `colors` = สีไม่ซ้ำ 1–5 สี (`LIMITS.balloonColors`) จาก `BALLOON_COLORS` (`core/gift.js`) → `PARTS.balloon` `balloon-<สี>` / ของเสริมมีได้ชนิดละ 0–1 block (`LIMITS.addOnBlocksPerType` — S21 แทน `addOnBlocks` ที่นับรวม)
  - `validateGift`: `invalid|tooFew|tooMany:balloons.colors` (สีซ้ำ / ไม่รู้จัก / ไม่ใช่ array = invalid) / ชนิดเดียวกันเกิน 1 block → `tooMany:blocks.<ชนิด>` (`blocks.balloons` / `blocks.stickers` / `blocks.signature` — S20 เดิม `blocks.addon`)
  - `normalizeGift`: เก็บสีที่เป็น string ตามลำดับเดิม (สีที่ไม่รู้จัก renderer ข้ามเอง) / ไม่เหลือสีเลย → ทิ้ง block / field ที่ไม่รู้จักคงไว้
  - `GiftInput.balloons` (null / [] = ไม่มี) ↔ `giftToInput` / `GiftSummary.balloonCount` (หน้ารายการ "· ลูกโป่ง {n}")
- ตำแหน่งลูกโป่งไม่ได้เก็บในของขวัญ: `balloonFan` (`core/compose.js`) คำนวณเป็น px จากขนาดจริงของของขวัญหลัก + `BALLOON_HEADS` / `BALLOON_STRINGS` / `BALLOON_COMPOSE`

## สติกเกอร์ + ลายเซ็นมือ (S21)

ทั้งสองเป็น block แบบ additive ของเสริม (ไม่ bump `SCHEMA_VERSION` เหตุผลเดียวกับ block `product`: ของขวัญเดิมไม่มี block เหล่านี้และยังถูกต้องทุกประการ / โค้ดก่อน S21 ถือเป็นชนิดไม่รู้จัก — เก็บไว้ ไม่แสดง) — `tests/stickers-signature.test.js`

**`stickers`**
- `items` = 1–4 ชิ้นไม่ซ้ำ (`LIMITS.stickers`) ลำดับ = ลำดับที่เลือก = ลำดับ slot ที่วางบนการ์ด / `id` = ชื่อ → `PARTS.sticker` `sticker-<ชื่อ>` (`stickerPartId`) / ชิ้นเป็น object เพื่อเพิ่ม field ภายหลังได้
- `validateGift`: ไม่ใช่ array / id ซ้ำ / ไม่รู้จัก → `invalid:stickers.items` / 0 → `tooFew` / เกิน 4 → `tooMany`
- `normalizeGift`: เก็บชิ้นที่เป็น object มี `id` เป็น string ตามลำดับ (+ field ที่ไม่รู้จัก) / ไม่เหลือ → ทิ้ง block / id ที่ไม่รู้จัก renderer ข้าม
- แก้ไข: `GiftInput.stickers` (ชื่อตามลำดับ, null = ไม่มี) — คง `id` ของ block และ field ที่ไม่รู้จักของชิ้นเดิมตามชื่อ
  - ชื่อที่ระบบไม่รู้จัก (จากเวอร์ชันใหม่กว่า): S22 ใช้กลไกเดียวกับ S17 — `giftToInput` ตั้ง `keepStickers` (ตัวเลือกแสดงชิ้นที่รู้จัก + แถบ "มีรายการเดิมที่ระบบไม่รู้จัก จะเก็บไว้เหมือนเดิม") → `editGift` คง block เดิมทุกตัวอักษรจนกว่าผู้ใช้จะแก้ส่วนสติกเกอร์ / `validateGift(…, { previous })` ยกเว้น block ที่เหมือนเดิม (S21 เดิม: หายเมื่อบันทึก)
- ตำแหน่งบนการ์ดไม่ได้เก็บ: `placeStickers` (`core/compose.js`) คำนวณจาก layout จริง + `STICKER_COMPOSE`

**`signature`**
- `strokes` = เส้นตามลำดับที่เขียน แต่ละเส้นเป็น array แบน `[x0, y0, x1, y1, …]` (จุดเดียว = 2 ค่า) พิกัดจำนวนเต็มในพื้นที่ `SIGNATURE` 0–1000 × 0–400 (normalize จากแผ่น 5:2)
- เก็บหลังลดจุดด้วย Ramer–Douglas–Peucker (`SIGNATURE.tolerance` 0.6 — S22 เดิม 1.5) / วาดเป็นเส้นโค้ง Catmull-Rom → cubic Bézier ผ่านทุกจุดที่เก็บ (`bezierSegments`) ทั้งแผ่นเซ็นและหน้าผู้รับ / จุดรวม ≤ 3000 (`LIMITS.signaturePoints`) / 1–60 เส้น (`LIMITS.signatureStrokes`) — `core/signature.js`
- `validateGift`: `invalid|tooFew|tooMany:signature.strokes` (รูปร่างผิด / พิกัดนอกพื้นที่หรือไม่ใช่ตัวเลข = invalid)
- `normalizeGift`: เก็บเส้นที่เป็นตัวเลขจำนวนคู่ ≥ 1 จุด (พิกัดนอกพื้นที่ตัดตอนวาด) / ไม่เหลือ → ทิ้ง block / field ที่ไม่รู้จักคงไว้
- `GiftInput.signature` (null = ไม่ได้เซ็น) ↔ `giftToInput`

`GiftSummary.balloonColors` (S21): สีลูกโป่งตามลำดับ — รูปย่อหน้ารายการของของขวัญที่มีลูกโป่งอย่างเดียว

## ตั้งเวลาเปิด (`gift.schedule`, S22)

```js
schedule: { openAt: "2026-12-25T00:00:00+07:00", tz: "Asia/Bangkok" }
```

- **additive** ไม่ bump `SCHEMA_VERSION` (เหตุผลเดียวกับ block `product`): ไม่มี field = เปิดได้ทันที ของขวัญเดิมทุกชิ้นจึงเปิดได้เหมือนเดิม / โค้ดก่อน S22 เก็บ field นี้ไว้ (normalize คง field ที่ไม่รู้จัก) แต่ไม่ล็อก
- `openAt` = เวลาแบบ **absolute** เป็น ISO 8601 พร้อม offset ของเครื่องผู้สร้างตอนตั้ง (`toOffsetIso` ใน `core/schedule.js`) — ผู้ดูทุกที่เห็นเวลาเดียวกันตามนาฬิกาเครื่องตัวเอง
- `tz` = IANA timezone ของผู้สร้าง (ข้อมูลประกอบ — เช่น ให้ server ส่งแจ้งเตือนตามเวลาผู้สร้างในอนาคต) หน้าจอไม่ได้ใช้คำนวณ
- `validateGift(gift, { now })` (ตอนบันทึก — `now` ค่าเริ่มต้น `Date.now()`): ไม่ใช่ object → `invalid:schedule` / `openAt` ไม่ใช่ ISO พร้อม offset → `invalid:schedule.openAt` / `tz` ที่ runtime ไม่รู้จัก → `invalid:schedule.tz` / เร็วกว่าตอนนี้ + 5 นาที → `tooSoon:schedule.openAt` / ไกลกว่า 365 วัน → `tooLate:schedule.openAt` (`config.SCHEDULE`)
- แก้ไข: schedule เดิมที่**ไม่ได้แก้** (เหมือน record เดิมทุกตัวอักษร) ผ่านแม้เวลาผ่านไปแล้ว — ยกเว้นผ่าน `validateGift(gift, { previous })` แบบเดียวกับดอกไม้/ซองที่ระบบไม่รู้จัก (S17) / `editGift`: ไม่ตั้ง = ลบ field · ค่าเดิม = คงทั้งก้อน (รวม field ที่ไม่รู้จัก) · ค่าใหม่ = ทับ `openAt`/`tz` คง field อื่น
- `normalizeGift`: `openAt` อ่านไม่ได้ → ลบ field (เปิดได้ทันที) / field ที่ไม่รู้จักคงไว้
- `GiftSummary.openAt` (ISO หรือ null) → หน้ารายการ "รอเวลาเปิด" + "· เปิดได้ {วันที่}" จนถึงเวลา / `GiftInput.schedule` (null = ไม่ตั้ง)

**การล็อกตอนนี้ทำแค่ฝั่งหน้าจอ** — ข้อมูลทั้งหมดอยู่ในเครื่องผู้สร้างอยู่แล้ว หน้าผู้รับไม่โหลดรูปและไม่สร้างเนื้อหาจนกว่าจะถึงเวลา แต่คนที่เปิด DevTools ก็อ่านข้อมูลได้
เมื่อมีลิงก์ให้ผู้รับ (เฟส D4) **server ต้องเป็นคนล็อก**: Edge Function คืนเนื้อหาเฉพาะเมื่อเวลา server ≥ `openAt` — ก่อนหน้านั้นคืนแค่ชื่อผู้รับ ชื่อผู้ส่ง และ `openAt` (รายละเอียดใน [SHARING.md](SHARING.md))

## อัลบั้มรูป (S17)

- photo block ได้ 0–5 ตัว (`LIMITS.photoBlocks`) ลำดับรูป = ลำดับ block — รูปทั้งชุดอยู่ติดกันที่ตำแหน่งของรูปแรก
- `caption` ไม่บังคับ: string ที่ไม่ว่าง ≤ 80 ตัวอักษร (`LIMITS.photoCaption`) ตัดช่องว่างหัวท้าย / ว่าง = ไม่มี field
  - `validateGift`: ไม่ใช่ string หรือว่าง → `invalid:photo.caption` / ยาวเกิน → `tooLong:photo.caption`
  - `normalizeGift`: เสีย → ตัด field ทิ้ง (รูปยังอยู่)
- `GiftInput.photos`: `[{ image } | { blockId }, caption]` ตามลำดับ — `image` = รูปใหม่ (asset ใหม่) / `blockId` = photo block เดิม (editGift คงทุก field ของ block นั้น แล้วตั้ง caption ใหม่) / `photo` (รูปเดียว แบบเดิม) ยังใช้ได้
- `GiftSummary.photoCount`: จำนวนรูป — หน้ารายการแสดงป้าย "{n} รูป" บนรูปย่อเมื่อมากกว่า 1
- alt ที่หน้าผู้รับ: คำบรรยาย → `alt` เดิม (รูปเดียว) → "รูปจาก {ผู้ส่ง}" (รูปเดียว) / "รูปที่ {n} จาก {ผู้ส่ง}" (อัลบั้ม)

**ทำไมไม่ bump `SCHEMA_VERSION`:** เพิ่ม field ที่ไม่บังคับ และเพิ่มเพดานจำนวน block ชนิดเดิม ของขวัญเดิม (0–1 รูป ไม่มี caption) ยังถูกต้องทุกประการ
- โค้ดก่อน S17 ที่อ่านของขวัญ 2–5 รูป: `validateGift` เดิมจะปฏิเสธตอน**เขียนกลับ** (`tooMany:blocks.photo`) แต่ตอนอ่านแสดงได้ (renderer เดิมวาดทุก photo block เรียงกัน) — ตอนนี้ไม่มีโค้ดเวอร์ชันเก่าที่เขียนข้อมูลชุดนี้ จึงไม่มีผลจริง (ต้องคิดอีกครั้งเมื่อมีหลาย client ในเฟส Deploy)

## การแก้ไข (S16)

ไม่เปลี่ยน schema ไม่ bump `SCHEMA_VERSION` เพราะเขียนของขวัญรูปร่างเดิม

- `editGift` คง `id` และ `createdAt` / `updatedAt` = เวลาที่บันทึก (`createdAt` เดิมเสีย → ใช้ `updatedAt` เดิม หรือเวลาตอนนี้ เพื่อให้บันทึกได้)
- เริ่มจากสำเนาของของขวัญเดิม: field ที่ไม่รู้จักทุกระดับและ block ชนิดที่ไม่รู้จักอยู่ครบและอยู่ที่เดิม block ที่ฟอร์มแก้ได้ (ดอกไม้ / รูป / ข้อความ) คง `id` และ field ที่ไม่รู้จักของตัวเอง รายการดอกใน `bouquet-custom` คง field ที่ไม่รู้จักตาม `productId`
- เปลี่ยนชนิดดอกไม้ (เช่น ช่อสำเร็จ → จัดเอง) = block ใหม่ / block ที่เพิ่มใหม่วางตามลำดับ ดอกไม้ → รูป → ข้อความ
- `packaging`: ไม่เปลี่ยนจากที่ฟอร์มแสดงและค่าเดิมยังเขียนได้ → คงทั้งก้อน (รวมชนิดที่ไม่รู้จัก) / เปลี่ยนเป็นกล่อง → ไม่มี field / ซองที่ไม่มีในแคตตาล็อกแล้ว → กล่อง
- รูป (S17 หลายรูป): `photos` ตามลำดับ — `blockId` = block เดิมทั้งก้อน (asset เดิม ไม่เขียนรูปซ้ำ) / `image` = block ใหม่ + asset ใหม่ / block เดิมที่ไม่อยู่ในรายการ = เอาออก → `save` ลบ asset ของมัน (รวมรูปย่อ) ใน transaction เดียวกับที่เขียนของขวัญ
- **ของที่ไม่มีในแคตตาล็อกนี้** (S17 — ไม่ใช่ retired เช่น มาจากเวอร์ชันที่มีของมากกว่า หรือของที่ยังไม่เปิดใช้): `giftToInput` ตั้ง `keepFlower` / `keepPackaging` → ฟอร์มแสดงแถบ "มีรายการเดิมที่ระบบไม่รู้จัก จะเก็บไว้เหมือนเดิม" ในส่วนนั้นและยังไม่เลือกอะไร → `editGift` คง block ดอกไม้ / `packaging` เดิมทุกตัวอักษร จนกว่าผู้ใช้จะเลือกค่าใหม่ในส่วนนั้นเอง
  - ค่าเหล่านี้ไม่ผ่าน `validateGift` แบบเข้มงวด จึงตรวจด้วย `validateGift(gift, { previous })` / `assertValidGift(gift, assets, previous)`: ปัญหาของ block ดอกไม้หรือ `packaging` ที่**เหมือน record เดิมทุกตัวอักษร**ถูกยกเว้น ค่าใหม่หรือค่าที่ถูกแก้ยังตรวจเข้มงวด / storage ส่ง record ที่เก็บอยู่เป็น `previous` ทุกครั้ง (อ่านใน transaction เดียวกับที่เขียน)
- ช่อที่เลิกใช้แล้ว (`retired`) ยังเลือกค้างไว้ในหน้าแก้ไขและบันทึกซ้ำได้
- test: `tests/edit.test.js` (round-trip ทุกแบบ, field ที่ไม่รู้จัก) และ case S16 ใน `tests/shared/storage-contract.js` (memory + IndexedDB จริง)

**แก้หลังแชร์ (ตัดสินแล้วใน D1 — DECISIONS ข้อ 40):** แก้ทับชิ้นเดิม (ไม่มีประวัติเวอร์ชัน) ผู้รับเห็นเวอร์ชันล่าสุดเสมอ / ผู้ส่งเห็นแถบ "ส่งลิงก์แล้ว ผู้รับจะเห็นการแก้ไขนี้ทันที" เมื่อมีลิงก์ที่ใช้ได้ (D4) / เวลาเปิดแก้ได้จนกว่าจะถึงเวลา หลังปลดล็อกแล้วล็อกกลับไม่ได้ (DB: `schedule/passed`) — D4: ปลดล็อกแล้ว (ถึงเวลา หรือผู้รับเปิดลิงก์แล้ว) ส่วนตั้งเวลาของหน้าแก้ไขกดไม่ได้ + "ปลดล็อกแล้ว แก้เวลาไม่ได้" และบันทึกค่าเดิมทุกตัวอักษร (ใช้กับของในเครื่องด้วย) / คำตอบขอบคุณผูกกับลิงก์ ไม่ผูกกับเวอร์ชัน

**field และชนิดที่ไม่รู้จักไม่หาย (D1):** `tests/round-trip-unknown.test.js` เป็นทะเบียนเดียวของทุก BlockType / PackagingType / schedule (+ ชนิดที่ไม่รู้จัก) — แก้ส่วนอื่นหรือแก้ส่วนนั้นเองแล้วบันทึก field ที่ไม่รู้จักทุกระดับต้องอยู่ครบ / เพิ่มชนิดใหม่โดยไม่เพิ่มในทะเบียน = test ไม่ผ่าน

## รายการที่อ่านไม่ได้

record ที่ `normalizeGift` คืน `null` (ข้อมูลเสีย หรือ `schemaVersion` สูงกว่าที่รู้จัก) ไม่อยู่ใน `list()` แต่ `listUnreadable()` คืนเป็น `{ id, reason: 'newer' | 'damaged', recipientName | null }` (`describeUnreadable` ใน `core/gift.js`) หน้ารายการแสดงไว้ท้ายหน้าและให้ผู้ใช้ลบเองด้วย `remove(id)` record ที่ primary key ไม่ใช่ string ถูกข้าม เพราะลบผ่าน API ไม่ได้

## ข้อจำกัด (`config.LIMITS`)

| ค่า | ข้อจำกัด |
|---|---|
| `recipientName` | 1–30 ตัวอักษร |
| `senderName` | 1–30 ตัวอักษร |
| `messageText` | 1–500 ตัวอักษร |
| `messageBlocks` | 1 พอดี |
| `photoBlocks` | 0–5 (S17 อัลบั้ม) |
| `photoCaption` | คำบรรยายรูป 1–80 ตัวอักษร (ไม่บังคับ) |
| `productBlocks` | 0–1 และ `productId` ต้องมีในแคตตาล็อก |
| `heroBlocks` | 0–1 นับรวม product / stem / bouquet-custom / cake (S19 — เดิม `flowerBlocks`) |
| `cakeCandles` | เทียนบนเค้ก 1–9 เล่ม |
| `addOnBlocksPerType` | ของเสริมชนิดละ 0–1 block: balloons / stickers / signature (S21 — เดิม `addOnBlocks` รวม / ไม่นับใน `heroBlocks`) |
| `balloonColors` | สีลูกโป่ง 1–5 สี ไม่ซ้ำ |
| `stickers` | สติกเกอร์ 1–4 ชิ้น ไม่ซ้ำ |
| `signatureStrokes` | ลายเซ็น 1–60 เส้น |
| `signaturePoints` | ลายเซ็นรวมไม่เกิน 3000 จุด (หลังลดจุด) |
| `SCHEDULE` (S22 แยกจาก `LIMITS`) | เวลาเปิดต้องอยู่ในอนาคต ≥ 5 นาที และไม่เกิน 365 วัน (ตอนบันทึก) |
| `messagePages` | 1–5 หน้า (เมื่อมี `pages`) แต่ละหน้า 1–500 ตัวอักษร |
| `customBouquetStems` | ดอกรวม 1–12 (ไม่นับ filler) |
| `customBouquetFillers` | filler รวม 0–6 |

นับความยาวแบบเดียวกับ `maxlength` ของ input และข้อความที่มีแต่ช่องว่างถือว่าว่าง

## ฟังก์ชันหลักใน `core/gift.js`

| ฟังก์ชัน | ใช้เมื่อ | พฤติกรรม |
|---|---|---|
| `createGift(input)` | สร้างจากฟอร์ม | ตัดช่องว่างหัวท้าย, สร้าง id และเวลา, คืน `{ gift, assets }` ยังไม่ตรวจ |
| `giftToInput(gift)` | เปิดหน้าแก้ไข | ค่าเริ่มต้นของฟอร์ม (รูปเดิม = `photos: [{ blockId, caption }]`, ของที่ไม่รู้จัก = `keepFlower` / `keepPackaging`) |
| `editGift(existing, input)` | บันทึกการแก้ไข | ดูหัวข้อ "การแก้ไข" คืน `{ gift, assets }` (assets = รูปใหม่เท่านั้น) ยังไม่ตรวจ |
| `validateGift(gift, { previous }?)` | ก่อนบันทึก | คืนรายการปัญหา `{ code, field, blockId? }` (ว่าง = ผ่าน) เข้มงวด — `previous` ยกเว้นดอกไม้/packaging ที่ไม่เปลี่ยนจากเดิม (S17) |
| `assertValidGift(gift, assets, previous?)` | ใน storage ก่อนเขียน | โยน `AppError('gift/invalid')` — storage ส่ง record เดิมของ id นั้นเป็น `previous` |
| `normalizeGift(raw)` | ตอนอ่านจาก storage | ผ่อนปรน: ซ่อมสิ่งที่ซ่อมได้ คืน `null` ถ้ากู้ไม่ได้ |
| `summarizeGift(gift)` | หน้ารายการ | คืน `GiftSummary` (ไม่มี block เต็ม แต่มี `photoAssetId` และ `productId` ของ block แรก) |
| `packagingOf(gift)` | แสดงผล | ซองที่มีอยู่ → envelope, อย่างอื่น → box |
| `messagePages(block)` | แสดงผล | `pages` ถ้ามี ไม่เช่นนั้น `[text]` |

หลักคือ **เขียนเข้มงวด อ่านผ่อนปรน**

`normalizeGift` ทำดังนี้

- `theme`: ชื่อเก่าถูกแปลงตาม `THEME_ALIASES`, ที่ไม่รู้จัก → `DEFAULT_THEME` (ดูหัวข้อ "ธีม")
- block ที่รูปร่างเสีย → ทิ้ง / block ชนิดไม่รู้จัก → เก็บ / field ที่ไม่รู้จักทุกระดับ → เก็บ
- วันที่เสีย → `null` (หน้าจอไม่แสดงวันที่)
- คืน `null` เมื่อ: ไม่ใช่ object, ไม่มี `id`, `recipient.name` หรือ `sender.name` ไม่ใช่ string, หรือ `schemaVersion` ไม่ตรงกับปัจจุบัน

รายการที่ `normalizeGift` คืน `null` จะไม่ขึ้นในหน้ารายการ และเปิดดูจะได้ "ไม่พบของขวัญนี้" แต่**ไม่ถูกลบ**ออกจาก storage

## ที่เก็บ (IndexedDB)

DB `giftmicrosite` เวอร์ชัน 1

| store | keyPath | index | เก็บอะไร |
|---|---|---|---|
| `gifts` | `id` | `createdAt` | Gift |
| `assets` | `id` | `giftId` | Asset (มี `blob`) |

- `save` และ `remove` ใช้ transaction เดียวครอบทั้งสอง store จึงไม่มีสถานะครึ่งๆ กลางๆ
- `save` ตรวจว่า photo block ทุกตัวมี asset (ที่ส่งมาหรือที่เก็บอยู่แล้ว) และลบ asset ของของขวัญนั้นที่ไม่มี block อ้างถึงแล้ว
- `remove` ลบของขวัญและ asset ทั้งหมดของมัน
- หลังบันทึกสำเร็จครั้งแรก adapter เรียก `navigator.storage.persist()` ถ้า browser รองรับ ไม่บังคับและไม่ error
- เวอร์ชันของ DB (`STORAGE.dbVersion`) เป็นคนละเรื่องกับ `SCHEMA_VERSION`: bump เวอร์ชัน DB เมื่อเปลี่ยน store หรือ index เท่านั้น
- `save` ปฏิเสธการเขียนทับ record ที่ `schemaVersion` ใหม่กว่าตัวเอง (`gift/newer` — `assertNotNewer` ใน core, D1) ทุก adapter: แท็บเก่าที่เปิดค้างหลังอัปเดตเว็บจะไม่ทำข้อมูลของเวอร์ชันใหม่หาย

## บน server (Supabase — D1 ออกแบบ / D2 ติดตั้งบน dev)

`supabase/migrations/0001_init.sql` + `0002_d2_assets.sql` + `0003_d4_shares.sql` / ภาพรวมการแชร์และภัยคุกคามอยู่ที่ [SHARING.md](SHARING.md)

| ตาราง | คอลัมน์หลัก | หมายเหตุ |
|---|---|---|
| `gifts` | `id` (= Gift.id) · `owner_id` · `schema_version` · `doc` jsonb · `created_at` · `updated_at` | `doc` = Gift ทั้งก้อน (field/block ที่ไม่รู้จักอยู่ครบ) / constraint: `doc.id = id`, `doc.schemaVersion = schema_version` |
| `gift_assets` | `id` (= Asset.id) · `gift_id` · `owner_id` · `kind` photo|thumb · `storage_path` · `bytes` · `mime` · `width` · `height` | `storage_path` = `{owner_id}/{gift_id}/{id}` ใน bucket ส่วนตัว `gift-assets` / kind ตาม block: `assetId` = photo, `thumbAssetId` = thumb |
| `shares` | `id` · `gift_id` · `owner_id` · `token_hash` bytea(32) · `expires_at` (30 วัน) · `revoked_at` · `first_opened_at` · `open_count` | token จริงไม่เคยถึง DB / D4 (0003): ใช้ได้ (`revoked_at` ว่าง) ครั้งละ 1 แถวต่อของขวัญ — insert ใหม่ปิดแถวเดิมให้ / ผู้ส่งเขียนได้แค่ `gift_id` + `token_hash` ตอนสร้าง และ `revoked_at` / `expires_at` (เร็วขึ้นเท่านั้น) ตอนแก้ / ปิดแล้วเปิดกลับไม่ได้ |
| `replies` | `id` · `share_id` · `gift_id` · `reaction` (= `REACTIONS`) · `text` varchar(200) · `created_at` | เขียนผ่าน `insert_reply` (Edge Function) เท่านั้น |

- รูป (D2): อัปโหลดไฟล์ก่อน แล้วจึงเขียนแถว `gift_assets` — DB ตรวจว่ามีไฟล์จริงและ `bytes` / `mime` ตรงกับไฟล์ (`asset/mismatch`) แล้วจึงตรวจเพดาน `quota/bytes` / อัปโหลดได้เมื่อไฟล์ทั้งหมดของผู้ใช้ (ขนาดจริง) ยังไม่ถึงเพดาน
- ลบของขวัญ = ไฟล์ใน storage ก่อน แล้วจึงลบแถว gift (แถว asset / ลิงก์ / คำตอบหายตาม on delete cascade) — พลาดตรงไหนแถวยังอยู่ ลบซ้ำได้
- ไฟล์ที่ไม่มีแถวอ้าง (บัญชีถูกลบ / แอปปิดระหว่างอัปโหลดกับเขียนแถว / ลบไม่สำเร็จ) และเก่ากว่า 24 ชม. → Edge Function `cleanup-assets` ลบทุกวัน (pg_cron)
- id บน server เป็น uuid ทุกตัว — cloud adapter ถือว่า id อื่นไม่มีอยู่ (ไม่ถาม server)
- นำของในเครื่องขึ้นบัญชี (D3): id เดิมทุกตัว (ของขวัญ + asset) → นำขึ้นซ้ำไม่เกิดของซ้ำ / ไม่ลบในเครื่องเอง
  - D4: id เดิมเป็นของบัญชีอื่นแล้ว (เคยนำขึ้นอีกบัญชีบนเครื่องนี้ — insert ได้ 23505 = `cloud/conflict` แม้ RLS มองไม่เห็นแถวนั้น) → สำเนาที่ใช้ id ใหม่ทั้งของขวัญและ asset (`core/account.js remapGiftIds`) / id ใหม่ = UUID v4 จาก SHA-256 ของ `<บัญชี>:<id เดิม>` (`services/cloud/import.js derivedId`) → นำขึ้นซ้ำ/ลองใหม่ได้ id เดิมเสมอ / field อื่นทุกตัวเหมือนเดิม
- ในเครื่องนอก IndexedDB (preferences / localStorage — เป็นแค่คำใบ้ หายไปไม่ทำให้ข้อมูลหาย):
  - `giftmicrosite.account` (D3) = เครื่องนี้เข้าสู่ระบบค้างไว้
  - `giftmicrosite.imported` (D3 → D4) = ป้ายนำขึ้นแยกต่อบัญชี `{ v: 2, accounts: { [accountId]: { [giftId ในเครื่อง]: { id: <id บน cloud>, done } } } }` — `done: false` = จอง id ของสำเนาไว้แล้วแต่ยังไม่ครบ / รูปแบบ D3 `{ giftId: accountId }` อ่านได้ (= ครบแล้ว ของบัญชีนั้น) และถูกเขียนเป็นแบบใหม่ครั้งแรกที่เขียน
  - `giftmicrosite.shareLinks` (D4) = token ของลิงก์ที่เครื่องนี้สร้าง `{ v: 1, accounts: { [accountId]: { [giftId]: { shareId, token } } } }` — ใช้เมื่อ `shareId` ตรงกับลิงก์ที่ใช้ได้บน server เท่านั้น / หาย = คัดลอกลิงก์เดิมไม่ได้ สร้างลิงก์ใหม่ได้
  - `giftmicrosite.pendingShare` (D4) = `{ giftId, at }` กดส่งลิงก์ตอนยังไม่เข้าสู่ระบบ — อ่านครั้งเดียวหลังเข้าสู่ระบบ อายุ `SHARE.pendingMinutes`
  - session ของ Supabase เก็บโดย supabase-js เอง (key `sb-<ref>-auth-token`)
  - **หน้าผู้รับ (`#/g/<token>`) ไม่เขียนอะไรเลย** — ไม่เปิด IndexedDB / ไม่เขียน localStorage (ค่าเปิดเสียงจำในหน่วยความจำ) — e2e ตรวจ
- เปลี่ยนรูปร่างของ Gift (bump `SCHEMA_VERSION`) เมื่อมี cloud: เพิ่มขั้นอัปเกรดข้อมูลบน server ด้วย และ bump `minSchema` ใน `version.json` เมื่อข้อมูลบน server เริ่มมี schema ใหม่ (client เก่าจะบันทึกไม่ได้แทนที่จะทำข้อมูลหาย)
- migration ของ DB: เพิ่มไฟล์ใหม่ต่อท้าย (`0004_...sql`) ห้ามแก้ไฟล์ที่รันบน Supabase แล้ว — `tests/supabase-sql.test.js` ล็อก sha256 ของ 0001–0003 (รันบน dev แล้ว: 0001–0002 ใน D2 / 0003 ใน D4)
- open-gift (D4): ทุกคำตอบ 200 มี `serverNow` (now() ของ DB) / คำตอบเต็มมี `assets[id] = { kind, url, width, height }`

## นโยบาย migration

ทุกครั้งที่เปลี่ยนรูปร่างของ Gift หรือ Block:

1. bump `SCHEMA_VERSION` ใน `src/config.js`
2. เพิ่มฟังก์ชัน `vN → vN+1` ลงใน `MIGRATIONS` ของ `src/core/migrate.js` โดยไม่แก้ฟังก์ชันของเวอร์ชันเก่า
3. เพิ่ม test ใน `tests/migrate.test.js`: กรณีปกติ, ข้อมูลเสีย, และรันซ้ำ (มี test ตรวจว่า `MIGRATIONS` ครบทุกเวอร์ชันก่อน `SCHEMA_VERSION`)
4. อัปเดตเอกสารนี้

หลักที่ต้องรักษา

- **idempotent**: รันซ้ำกี่ครั้งก็ได้ผลเดิม ไม่สร้างข้อมูลซ้ำ
- **ไม่ทำแอปพัง**: รายการเสียถูกข้ามและนับ
- **ไม่ลบข้อมูลต้นทาง**: การลบข้อมูลผู้ใช้ต้องถามปั๊มก่อน
- **ไม่เขียนทับของที่มีอยู่แล้ว**: ถ้าปลายทางมี id นั้นแล้ว ให้ข้าม
- การเพิ่ม block ชนิดใหม่หรือ field ที่ไม่บังคับ ไม่ต้อง bump เวอร์ชัน เพราะโค้ดเก่าข้าม block ที่ไม่รู้จักอยู่แล้ว (ตัวอย่าง: block `product` ใน S6) แต่ต้องบันทึกเหตุผลไว้ในเอกสารนี้ และมี test ว่าของขวัญเดิมไม่เปลี่ยน
- การเพิ่ม เปลี่ยนชื่อ หรือยุบธีม ไม่ต้อง bump เวอร์ชัน (ดูหัวข้อ "ธีม")

`migrateToCurrent(record)` ไล่แปลงทีละเวอร์ชันจนถึงปัจจุบันแล้วตรวจด้วย `validateGift` รายการที่ `schemaVersion` **สูงกว่า**ที่โค้ดรู้จักจะไม่ถูกแตะ

ตอนนี้ข้อมูล v1 มีอยู่ใน localStorage เท่านั้น ข้อมูลใน IndexedDB เป็น v2 ทั้งหมด เมื่อมี v3 ต้องเพิ่มขั้นอัปเกรดรายการใน IndexedDB ด้วย (ยังไม่มีในโค้ด เพราะยังไม่มีอะไรให้อัปเกรด)

## v1 (ข้อมูลเดิม)

เก็บใน localStorage key `giftmicrosite.gifts` เป็น JSON ของ array

```js
{ v: 1, id, to, from, message, photo /* JPEG data URL หรือ null */, theme, createdAt /* ms */ }
```

| v1 | v2 |
|---|---|
| `id` | `id` (คงเดิม) |
| `to` / `from` | `recipient.name` / `sender.name` (ตัดช่องว่างหัวท้าย) |
| `message` | block `message` id = `<id>:block:message` |
| `photo` (data URL) | Asset id = `<id>:asset:photo` + block `photo` id = `<id>:block:photo` |
| `createdAt` (ms) | `createdAt` และ `updatedAt` (ISO) ถ้าไม่มีใช้เวลาตอนย้าย |
| `theme` | ผ่าน `normalizeTheme()`: `"default"` ของ v1 กลายเป็น `"warm"` |

id ของ block และ asset สร้างจาก id เดิมแบบตายตัว รันซ้ำจึงได้ record เดิมทุกครั้ง

ขั้นตอนตอนเริ่มแอป (`services/migrate-legacy.js`)

1. ทำเมื่อมี key `giftmicrosite.gifts` และยังไม่มี flag `giftmicrosite.migratedToV2`
2. แปลงทีละรายการ รายการเสีย (`null`, ขาด `id`/`to`/`from`/`message`, ไม่ผ่าน `validateGift`) ถูกข้ามและนับ
3. ของขวัญที่มีอยู่ใน storage แล้วถูกข้าม
4. วัดขนาดรูปจริง รูปที่เปิดไม่ได้ถูกตัดออก โดยของขวัญที่เหลือยังย้ายได้
5. ตรวจว่าทุกรายการที่แปลงได้อยู่ใน storage ครบ แล้วจึงตั้ง flag (ค่าเป็น JSON ที่มีเวลาและจำนวน)
6. ถ้าบันทึกไม่สำเร็จกลางทาง จะไม่ตั้ง flag และลองใหม่ครั้งหน้า
7. JSON ทั้งก้อนเสีย: ไม่มีอะไรให้ย้าย ตั้ง flag เพื่อไม่ต้องลองซ้ำทุกครั้ง

key `giftmicrosite.gifts` **ไม่ถูกลบ**ไม่ว่ากรณีใด จึงมีข้อมูลรูป (data URL) ค้างใน localStorage ต่อไป ปั๊มตัดสินแล้วว่าเก็บไว้ (DECISIONS ข้อ 17) การลบในอนาคตต้องถามปั๊มก่อน
