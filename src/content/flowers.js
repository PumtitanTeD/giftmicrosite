/* content/flowers.js — รายการในหน้าภาษาดอกไม้ (pure data) — S15
 * แต่ละรายการคือดอกไม้ 1 ชนิด ผูกกับสิ่งที่ส่งได้จริงในหน้าสร้าง:
 *   product = id ของช่อสำเร็จ (CATALOG) / stem = id ของดอกเดี่ยว (PARTS.stem) / filler = id ของดอกเสริม (PARTS.filler)
 * ข้อความ: ชื่อและความหมายสั้นใช้ข้อความเดิม (product.* / stem.* / filler.*) — คำอธิบายอยู่ใน i18n "flower.<id>.desc"
 *   ดอกเสริมไม่มีความหมายสั้นในแคตตาล็อก จึงอยู่ใน "flower.<id>.meaning"
 * โอกาส: ใช้ของช่อสำเร็จชนิดเดียวกัน — ดอกที่มีแต่ดอกเดี่ยวกำหนดที่นี่ (occasions) / ดอกเสริมไม่มี
 * ลำดับ = ลำดับในหน้า (บรีฟ S15)
 */

/**
 * @typedef {Object} FlowerEntry
 * @property {string} id
 * @property {string} [product]
 * @property {string} [stem]
 * @property {string} [filler]
 * @property {readonly string[]} [occasions] เฉพาะดอกที่ไม่มีช่อสำเร็จ
 */

/** @type {readonly FlowerEntry[]} */
export const FLOWERS = Object.freeze([
  { id: 'rose-red', product: 'rose-red', stem: 'rose-red' },
  { id: 'rose-pink', product: 'rose-pink', stem: 'rose-pink' },
  { id: 'rose-white', product: 'rose-white', stem: 'rose-white' },
  { id: 'sunflower', product: 'sunflower', stem: 'sunflower' },
  { id: 'tulip-red', stem: 'tulip-red', occasions: ['anniversary', 'miss'] },
  { id: 'tulip-yellow', stem: 'tulip-yellow', occasions: ['cheer', 'birthday'] },
  { id: 'tulip-pink', stem: 'tulip-pink', occasions: ['thanks', 'cheer'] },
  { id: 'tulip-mix', product: 'tulip-mix' },
  { id: 'lily-white', product: 'lily-white', stem: 'lily-white' },
  { id: 'peony-pink', product: 'peony-pink', stem: 'peony-pink' },
  { id: 'hydrangea-blue', product: 'hydrangea-blue' },
  { id: 'carnation', product: 'carnation', stem: 'carnation' },
  { id: 'orchid-purple', product: 'orchid-purple', stem: 'orchid-purple' },
  { id: 'daisy', product: 'daisy', stem: 'daisy' },
  { id: 'lavender', product: 'lavender' },
  { id: 'jasmine', product: 'jasmine' },
  // ช่อเทศกาล (S18)
  { id: 'xmas-rose', product: 'xmas-rose' },
  { id: 'newyear-gold', product: 'newyear-gold' },
  { id: 'valentine-heart', product: 'valentine-heart' },
  { id: 'babys-breath', filler: 'babys-breath' },
  { id: 'eucalyptus', filler: 'eucalyptus' }
].map((entry) => Object.freeze({ ...entry, ...(entry.occasions ? { occasions: Object.freeze(entry.occasions) } : {}) })));
