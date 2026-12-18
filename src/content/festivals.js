/* content/festivals.js — ชุดเทศกาลแตะเดียวในหน้าสร้าง (S18) — pure data
 * id = id ของโอกาสใน templates.js (ชื่อเทศกาลใช้ i18n "occasion.<id>.name" และเปิด panel เทมเพลตที่โอกาสนี้)
 * theme = id ใน config.THEMES / product = id ใน CATALOG (ช่อสำเร็จ) / envelope = id ใน PARTS.envelope
 * stickers = ชื่อสติกเกอร์ 2 ชิ้นที่ใส่ให้เมื่อยังไม่ได้เลือกสติกเกอร์ (S21 — PARTS.sticker 'sticker-<ชื่อ>')
 * openOn = วันของเทศกาล [เดือน 1–12, วัน] — ตัวเลือก "ตั้งเวลาเปิด" เพิ่ม chip วันถัดไปที่จะถึง เวลา 00:00 (S22)
 * ลำดับ = ลำดับการ์ดในหน้าสร้าง (tests/festival.test.js ตรวจว่าทุก id อ้างของที่มีอยู่และเปิดใช้แล้ว)
 */

/**
 * @typedef {Object} Festival
 * @property {string} id
 * @property {string} theme
 * @property {string} product
 * @property {string} envelope
 * @property {readonly string[]} stickers
 * @property {readonly [number, number]} openOn
 */

/** @type {readonly Festival[]} */
export const FESTIVALS = Object.freeze([
  { id: 'christmas', theme: 'xmas', product: 'xmas-rose', envelope: 'env-xmas', stickers: ['xmas-tree', 'snowman'], openOn: [12, 25] },
  { id: 'newyear', theme: 'newyear', product: 'newyear-gold', envelope: 'env-newyear', stickers: ['firework', 'star-gold'], openOn: [1, 1] },
  { id: 'valentine', theme: 'valentine', product: 'valentine-heart', envelope: 'env-valentine', stickers: ['two-hearts', 'heart-red'], openOn: [2, 14] }
].map((festival) => Object.freeze({ ...festival, stickers: Object.freeze(festival.stickers), openOn: Object.freeze(festival.openOn) })));
