/* content/asset-geometry.js — พิกัดของ asset (pure data) แหล่งเดียวที่โค้ดประกอบภาพ (S12–S15) ใช้
 * - หน่วยเป็น px ในระบบพิกัดของ canvas ต้นฉบับของ asset ชนิดนั้น (มุมซ้ายบน = 0,0)
 *   ตอนแสดงผลให้คูณด้วยสเกล (ขนาดที่แสดง / canvas) ห้ามเขียนตัวเลขพิกัดซ้ำในโค้ด UI หรือ CSS
 * - จุด = [x, y] / กรอบ = { x0, y0, x1, y1 }
 * - ค่าในส่วนบนมาจากสเปกของชุด asset (giftmicrosite-assets-v1) ส่วน STEM_HEADS วัดจากไฟล์จริง
 * - tests/assets.test.js ตรวจว่าพิกัดเหล่านี้ตรงกับ bbox ใน assets/manifest.json
 * - ชุด v2 (S17): CAKE_TOPS / CANDLE_WICKS / BALLOON_STRINGS คัดจาก assets/manifest-v2.json (top_y, top_x_range / wick_top / string_end)
 */

/**
 * @typedef {readonly [number, number]} Point
 * @typedef {{ readonly x0: number, readonly y0: number, readonly x1: number, readonly y1: number }} Box
 */

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

export const GEOMETRY = freeze({
  /** ช่อดอกไม้: ภาพช่อสำเร็จ (assets/products/) และชิ้นห่อช่อ wrap-back / wrap-front / ribbon ใช้ canvas เดียวกัน */
  bouquet: {
    canvas: [1120, 1400],
    neck: [560, 1000],                 // คอช่อ: จุดที่ก้านทุกก้านรวมกัน
    flowerZone: { y0: 120, y1: 820 },  // แถบที่วางหัวดอก
    ribbonCenter: [560, 1010]          // ปมโบว์ของ ribbon-*
  },

  /** ดอกเดี่ยว: stem-* / filler-* และปลอก sleeve-* ใช้ canvas เดียวกัน */
  stem: {
    canvas: [600, 1500],
    headCenter: [300, 330],            // ตำแหน่งที่หัวดอกต้องอยู่เมื่อประกอบ (ไฟล์ก้านจริงวางหัวต่ำกว่านี้ ดู STEM_HEADS)
    headWidth: 300,                    // ประมาณ
    sleeveBow: [300, 1050],
    sleeveZone: { y0: 700, y1: 1450 }  // ช่วงที่ปลอกคลุม
  },

  /** ซอง: back / front / flap-closed / flap-open ใช้ canvas เดียวกัน */
  envelope: {
    canvas: [1400, 1000],
    body: { x0: 150, y0: 380, x1: 1250, y1: 940, radius: 16 },
    notch: [[150, 380], [1250, 380], [700, 700]], // ร่องรูปตัว V ด้านหน้าซอง (ซ้าย, ขวา, ก้น)
    flapClosedApex: [700, 760],
    flapOpenApex: [700, 40],
    seal: { center: [700, 740], size: 200 },     // ตราประทับ (canvas 300×300) วางเป็นกล่อง 200×200 กลางจุดนี้
    // จดหมาย/แผ่นข้างในตอนอยู่ในซอง (S13 — ค่าออกแบบ ไม่ได้มาจากชุด asset): กว้าง x0–x1 ขอบบนเริ่มที่ y0 (ใต้ปากซอง หลังชั้นหน้า)
    // เลื่อนขึ้นจนขอบบนอยู่ที่ outY0 / ส่วนที่ต่ำกว่า body.y1 ถูกตัด (ไม่โผล่ใต้ซอง)
    letter: { x0: 260, x1: 1140, y0: 400, outY0: 40 }
  },

  /** แผ่นข้างใน: letter (ซองกระดาษ) / plate (ซองอะคริลิก) */
  sheet: {
    canvas: [1000, 1400],
    paper: { x0: 60, y0: 60, x1: 940, y1: 1340 },
    textSafe: { x0: 180, y0: 180, x1: 820, y1: 1220 }, // พื้นที่วางข้อความ
    textSafeNarrow: { x0: 110, y0: 110, x1: 890, y1: 1290 } // จอแคบกว่า 400px (S14): ขอบ 11% ให้ข้อความไม่แคบเกินไป
  },

  /** ตราประทับ */
  seal: {
    canvas: [300, 300]
  },

  // ---------- ชุด v2 (S17) — ใช้ใน S18–S21 ยกเว้นเทป (อัลบั้มรูป S17) ----------
  /** เค้ก (ผิวหน้าสำหรับปักเทียนอยู่ใน CAKE_TOP_ELLIPSE — S20) */
  cake: { canvas: [1120, 1400] },
  /** เทียน (ปลายไส้อยู่ใน CANDLE_WICKS) / เปลวไฟ / ควันหลังเป่า */
  candle: { canvas: [120, 420] },
  flame: { canvas: [120, 200] },
  smoke: { canvas: [200, 300] },
  /** ของขวัญชิ้น: ช็อกโกแลต / ตุ๊กตาหมี */
  gift: { canvas: [1120, 1400] },
  /** ลูกโป่ง (ปลายเชือกอยู่ใน BALLOON_STRINGS) */
  balloon: { canvas: [400, 1000] },
  sticker: { canvas: [300, 300] },
  /** เทปติดรูป (อัลบั้ม S17) — เนื้อเทปโปร่งแสงราว 85% */
  tape: { canvas: [400, 120] }
});

/**
 * ผิวบนของเค้ก: แนวที่ปักเทียน — y และช่วง x (px ใน canvas เค้ก 1120×1400) จาก manifest-v2 (top_y, top_x_range)
 * @type {Readonly<Record<string, { y: number, x0: number, x1: number }>>}
 */
export const CAKE_TOPS = freeze({
  'cake-chocolate': { y: 576, x0: 330, x1: 791 },
  'cake-matcha': { y: 496, x0: 347, x1: 771 },
  'cake-rainbow': { y: 497, x0: 306, x1: 796 },
  'cake-strawberry': { y: 522, x0: 349, x1: 772 },
  'cake-thai-tea': { y: 516, x0: 337, x1: 792 }
});

/**
 * ปลายไส้เทียน (จุดวางเปลวไฟ) ใน canvas เทียน 120×420 จาก manifest-v2 (wick_top) — เทียนแต่ละสีสูงไม่เท่ากัน
 * @type {Readonly<Record<string, Point>>}
 */
export const CANDLE_WICKS = freeze({
  'candle-blue': [63, 30],
  'candle-gold': [57, 176],
  'candle-pink': [61, 136]
});

/**
 * ก้นเทียน (y ใน canvas เทียน 120×420) = ขอบล่างของ bbox ใน manifest-v2 — เทียนแต่ละสีสูงไม่เท่ากัน
 * ความสูงที่เห็น = ก้นเทียน − ปลายไส้ (CANDLE_WICKS)
 * @type {Readonly<Record<string, number>>}
 */
export const CANDLE_BASES = freeze({
  'candle-blue': 392,
  'candle-gold': 415,
  'candle-pink': 412
});

/** จุดของเปลวไฟที่วางบนปลายไส้ (canvas 120×200: กึ่งกลางล่างของ bbox [18,50,101,180] ยกขึ้น 8px ให้โคนเปลวคลุมไส้) */
export const FLAME_BASE = freeze([60, 172]);
/** จุดเริ่มของควัน (canvas 200×300: กึ่งกลางล่างของ bbox [26,52,161,291]) */
export const SMOKE_BASE = freeze([94, 291]);

/**
 * ผิวหน้าเค้กด้านในวงครีม (S20) — วงรี { cx, cy, rx, ry } หน่วย px ใน canvas เค้ก 1120×1400
 * วัดจากพิกเซล: flood fill สีพื้นผิวหน้าจากกลางเค้ก แล้วใช้กรอบของพื้นที่ (ช็อกโกแลตจำกัด y ≤ 790 เพราะสีเดียวกับซอสที่ไหลลงข้าง)
 * ยืนยันด้วยภาพ overlay ทั้ง 5 เค้ก (รายงาน S20) — CAKE_TOPS (top_y จาก manifest) คือขอบบนของวงครีมด้านหลัง ไม่ใช่ผิวหน้า
 * @type {Readonly<Record<string, { cx: number, cy: number, rx: number, ry: number }>>}
 */
export const CAKE_TOP_ELLIPSE = freeze({
  'cake-strawberry': { cx: 563, cy: 711, rx: 217, ry: 130 },
  'cake-chocolate': { cx: 559, cy: 694, rx: 227, ry: 96 },
  'cake-thai-tea': { cx: 560, cy: 669, rx: 240, ry: 137 },
  'cake-matcha': { cx: 551, cy: 680, rx: 235, ry: 143 },
  'cake-rainbow': { cx: 558, cy: 679, rx: 246, ry: 136 }
});

/**
 * การปักเทียนบนผิวหน้าเค้ก (S20 แทนกติกาแถว 70% ของ S19) ใช้โดย core/compose.js candleSlots / composeCake
 * - วงที่ปัก = CAKE_TOP_ELLIPSE ย่อเหลือ ringScale ของ rx, ry
 * - 1 เล่ม: กลาง / 2–3 เล่ม: แถวเดียวผ่านกลาง ห่างเท่ากัน / 4–7 เล่ม: บนวงรี เริ่มที่ 90° (ด้านหน้า) ระยะเท่ากัน
 *   / 8–9 เล่ม: วงรี n−1 เล่ม + กลาง 1 เล่ม
 * - วาดจาก y น้อยไปมาก (ด้านหลังก่อน) / เล่มที่อยู่หลังกลางวงรีย่อเหลือ backScale
 * - ส่วนที่เห็นของเทียนสูง candleHeight (ตั้งแต่ manyFrom เล่มขึ้นไป candleHeightMany) — เทียนทุกสีย่อให้สูงเท่ากัน
 * - เปลวไฟและควันขนาดคงที่ (ตาม backScale ของเล่มนั้น)
 */
export const CAKE_COMPOSE = freeze({
  ringScale: 0.62,
  candleHeight: 260,
  candleHeightMany: 220,
  manyFrom: 6,
  backScale: 0.94,
  flameScale: 0.85,
  smokeScale: 0.8
});
/**
 * ปลายเชือกลูกโป่ง (จุดที่มัดรวมกัน) ใน canvas 400×1000 จาก manifest-v2 (string_end)
 * @type {Readonly<Record<string, Point>>}
 */
export const BALLOON_STRINGS = freeze({
  'balloon-blue': [200, 989],
  'balloon-gold': [200, 989],
  'balloon-heart': [200, 989],
  'balloon-pink': [200, 989],
  'balloon-red': [200, 989]
});
/**
 * ช่วงแนวตั้งของตัวลูกโป่ง (ไม่รวมโบว์และเชือก) ใน canvas 400×1000 — S20
 * y0 = ขอบบนจาก bbox ใน manifest-v2 / y1 = ปลายล่างของตัวลูกโป่งเหนือโบว์ (วัดจากภาพ) / x0–x1 = bbox แนวนอน
 * ลูกโป่งหัวใจเริ่มต่ำกว่าแบบกลม ~200px (เชือกสั้นกว่า) → ตอนวาด ต่อเชือกให้หัวอยู่ระดับเดียวกัน
 * @type {Readonly<Record<string, { x0: number, x1: number, y0: number, y1: number }>>}
 */
export const BALLOON_HEADS = freeze({
  'balloon-blue': { x0: 44, x1: 347, y0: 223, y1: 570 },
  'balloon-gold': { x0: 50, x1: 353, y0: 224, y1: 570 },
  'balloon-heart': { x0: 49, x1: 351, y0: 427, y1: 672 },
  'balloon-pink': { x0: 46, x1: 350, y0: 217, y1: 570 },
  'balloon-red': { x0: 49, x1: 351, y0: 224, y1: 570 }
});
/**
 * การกางลูกโป่งรอบของขวัญหลัก (S20 — core/compose.js balloonFan)
 * fan = มุมเชือกซ้ายสุด/ขวาสุด (องศา) / headWidth = ความกว้างตัวลูกโป่ง ต่อความสูงของขวัญหลัก (จำกัด minHead–maxHead px)
 * soloHead = ความกว้างตัวลูกโป่ง ต่อความกว้างพื้นที่ เมื่อไม่มีของขวัญหลัก / soloLength = ระยะจากปมถึงกลางตัวลูกโป่ง (เท่าของความกว้างตัว)
 * knot = ปมเชือกสูงจากขอบล่างของของขวัญหลัก (สัดส่วนความสูง — ซ่อนหลังฐานของของขวัญ ไม่โผล่ใต้ขอบล่าง)
 * margin = ระยะห่างขั้นต่ำจากขอบพื้นที่ (px) / sway = มุมแกว่งสูงสุด (องศา — เผื่อที่ด้านบนและด้านข้าง ตรงกับ keyframes gift-balloon-sway)
 */
export const BALLOON_COMPOSE = freeze({ fan: 25, headWidth: 0.3, minHead: 36, maxHead: 110, soloHead: 0.3, soloLength: 2.4, knot: 0.08, margin: 6, sway: 3 });

/**
 * สติกเกอร์บนการ์ดหน้าผู้รับ (S21) — core/compose.js placeStickers
 * slots = ลำดับที่วาง: [มุมแนวนอน, มุมแนวตั้ง, มุมเอียง (องศา)] — ขวาบน → ซ้ายล่าง → ซ้ายบน → ขวาล่าง (บรีฟ S21)
 * width = ความกว้างต่อความกว้างการ์ด (ไม่เกิน maxWidth px) / overhang = สัดส่วนของสติกเกอร์ที่เกยออกนอกขอบการ์ด
 * inset = ขอบโปร่งของไฟล์ 300×300 (เนื้อสติกเกอร์ทุกไฟล์อยู่ใน x, y 23–277 ตาม bbox ใน manifest-v2) — ใช้ตรวจการชน
 * gap = ระยะห่างขั้นต่ำจากสิ่งที่ห้ามบัง (px) / step = ระยะเลื่อนออกนอกขอบทีละขั้นเมื่อชน (px) / reach = เลื่อนได้ไกลสุด (เท่าของความกว้างสติกเกอร์)
 */
export const STICKER_COMPOSE = freeze({
  slots: [['right', 'top', 12], ['left', 'bottom', -9], ['left', 'top', -14], ['right', 'bottom', 8]],
  width: 0.22,
  maxWidth: 96,
  overhang: 0.3,
  inset: 23 / 300,
  gap: 4,
  step: 2,
  reach: 1.2
});

/**
 * กรอบหัวดอกของไฟล์ก้านแต่ละไฟล์ (วัดจากพิกเซลจริง: ส่วนทึบที่ไม่ใช่ใบและก้าน, percentile 1–99)
 * ไฟล์ก้านวางหัวดอกไว้ราว y 390–1150 ไม่ใช่ที่ GEOMETRY.stem.headCenter
 * → ตอนประกอบ เลื่อนก้านด้วย (headCenter − จุดกลางของกรอบนี้)
 * key = id ใน PARTS.stem / PARTS.filler — null = ไม่มีหัวดอก (ใบล้วน) ให้จัดตำแหน่งจากปลายบนของภาพแทน
 * @type {Readonly<Record<string, Box | null>>}
 */
export const STEM_HEADS = freeze({
  'rose-red': { x0: 158, y0: 684, x1: 433, y1: 892 },
  'rose-pink': { x0: 165, y0: 768, x1: 429, y1: 990 },
  'rose-white': { x0: 169, y0: 751, x1: 434, y1: 977 },
  sunflower: { x0: 165, y0: 753, x1: 433, y1: 1017 },
  'tulip-red': { x0: 163, y0: 487, x1: 433, y1: 745 },
  'tulip-yellow': { x0: 145, y0: 391, x1: 409, y1: 659 },
  'tulip-pink': { x0: 150, y0: 540, x1: 418, y1: 825 },
  'lily-white': { x0: 167, y0: 728, x1: 429, y1: 1061 },
  'peony-pink': { x0: 166, y0: 813, x1: 437, y1: 1047 },
  carnation: { x0: 166, y0: 716, x1: 438, y1: 923 },
  daisy: { x0: 169, y0: 740, x1: 430, y1: 1000 },
  'orchid-purple': { x0: 111, y0: 429, x1: 473, y1: 1104 },
  'babys-breath': { x0: 159, y0: 744, x1: 435, y1: 1151 },
  eucalyptus: null
});

/* ---------- จัดช่อเอง (S14, ปรับขนาดใน S15) — ค่าออกแบบ จูนด้วยมือ ไม่สุ่ม ----------
 * พิกัดอยู่ใน canvas ของช่อ (GEOMETRY.bouquet.canvas 1120×1400) — core/compose.js อ่านจากที่นี่ที่เดียว
 * BOUQUET_SLOTS[n] = จุดกึ่งกลางหัวดอก "ก่อนย่อ" เมื่อช่อมี n ดอก [x, y, แถว] แถว 'b' = หลัง (เล็กกว่า 8%) / 'f' = หน้า
 *   เรียงจากบนลงล่าง ซ้ายไปขวา — ลำดับนี้คือลำดับที่แจกชนิดดอกแบบสลับกัน จุดที่อยู่ติดกันจึงได้คนละชนิด
 *   ตอนวาด กระดาษห่อ ริบบิ้น จุดวางดอก และเส้นตัดก้าน ถูกย่อรอบคอช่อด้วย COMPOSE.wrapScales (ดอกน้อย = ช่อเล็กลง)
 *   ความกว้างกลุ่มหัวดอกออกแบบให้ได้ราว 70–80% ของความกว้างกระดาษห่อด้านหลัง (ยกเว้น 1 ดอก — ดูรายงาน S15)
 */
export const BOUQUET_SLOTS = freeze({
  1: [[560, 430, 'f']],
  2: [[445, 430, 'f'], [675, 440, 'f']],
  3: [[560, 330, 'b'], [415, 470, 'f'], [705, 470, 'f']],
  4: [[560, 300, 'b'], [393, 420, 'b'], [727, 420, 'b'], [560, 540, 'f']],
  5: [[470, 300, 'b'], [650, 300, 'b'], [380, 450, 'f'], [560, 470, 'f'], [740, 450, 'f']],
  6: [[380, 300, 'b'], [560, 280, 'b'], [740, 300, 'b'], [380, 450, 'f'], [560, 470, 'f'], [740, 450, 'f']],
  7: [[460, 240, 'b'], [660, 240, 'b'], [360, 360, 'b'], [560, 360, 'b'], [760, 360, 'b'], [460, 490, 'f'], [660, 490, 'f']],
  8: [[460, 240, 'b'], [660, 240, 'b'], [360, 360, 'b'], [560, 360, 'b'], [760, 360, 'b'], [400, 490, 'f'], [560, 500, 'f'], [720, 490, 'f']],
  9: [[420, 240, 'b'], [560, 232, 'b'], [700, 240, 'b'], [360, 360, 'b'], [493, 360, 'b'], [627, 360, 'b'], [760, 360, 'b'], [480, 490, 'f'], [640, 490, 'f']],
  10: [[420, 255, 'b'], [560, 250, 'b'], [700, 255, 'b'], [360, 360, 'b'], [493, 360, 'b'], [627, 360, 'b'], [760, 360, 'b'], [420, 490, 'f'], [560, 500, 'f'], [700, 490, 'f']],
  11: [[355, 258, 'b'], [490, 250, 'b'], [630, 250, 'b'], [765, 258, 'b'], [420, 355, 'b'], [560, 355, 'b'], [700, 355, 'b'], [355, 475, 'f'], [490, 485, 'f'], [630, 485, 'f'], [765, 475, 'f']],
  12: [[420, 255, 'b'], [560, 250, 'b'], [700, 255, 'b'], [350, 345, 'b'], [490, 345, 'b'], [630, 345, 'b'], [770, 345, 'b'], [420, 460, 'f'], [560, 470, 'f'], [700, 460, 'f'], [490, 570, 'f'], [630, 570, 'f']]
});

/** ดอกเสริม (สูงสุด 6) วางในช่องว่างหลังดอก — [x, y] จุดกึ่งกลางของช่อดอกเสริม (ก่อนย่อ) เรียงตามลำดับที่ใช้ */
export const FILLER_SLOTS = freeze([[330, 330], [790, 330], [560, 175], [300, 500], [820, 500], [560, 600]]);

/** ค่าอื่นของการจัดช่อ */
export const COMPOSE = freeze({
  // ขนาดหัวดอกตามจำนวนดอก (ไม่นับดอกเสริม) — จำนวน ≤ upTo → scale (เทียบกับไฟล์ก้าน) (S15)
  scales: [{ upTo: 1, scale: 1.0 }, { upTo: 3, scale: 0.95 }, { upTo: 6, scale: 0.90 }, { upTo: 12, scale: 0.82 }],
  // ขนาดกระดาษห่อ/ริบบิ้น/จุดวางดอก ย่อรอบคอช่อ (GEOMETRY.bouquet.neck) ตามจำนวนดอก (S15)
  wrapScales: [{ upTo: 2, scale: 0.72 }, { upTo: 4, scale: 0.80 }, { upTo: 6, scale: 0.88 }, { upTo: 9, scale: 0.95 }, { upTo: 12, scale: 1.0 }],
  backRowFactor: 0.92,  // แถวหลังเล็กกว่าแถวหน้า 8%
  fillerScale: 0.8,
  // ก้านใต้ y640 ถูกตัดเหลือเฉพาะในสามเหลี่ยม (300,640) (820,640) (560,1000) แล้ว wrap-front ทับ — ก้านจึงไม่โผล่ระหว่างกระดาษกับโบว์
  // (ย่อรอบคอช่อพร้อมกระดาษห่อ — มุมบนของ canvas คงที่)
  stemClip: [[0, 0], [1120, 0], [1120, 640], [820, 640], [560, 1000], [300, 640], [0, 640]],
  // ความกว้างกระดาษห่อด้านหลัง (bbox ของ wrap-*-back) ก่อนย่อ — ใช้วัดว่าหัวดอกกินพื้นที่กี่ % (test)
  wrapBackSpan: [139, 981],
  // จุดยึดของดอกเสริมที่ไม่มีหัวดอก (STEM_HEADS = null) ในหน่วยของไฟล์ก้าน 600×1500
  fillerAnchors: { eucalyptus: [300, 760] }
});
