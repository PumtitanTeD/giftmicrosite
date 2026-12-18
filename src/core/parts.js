/* parts.js — อ่านชิ้นส่วนในแคตตาล็อก (PARTS ใน src/content/catalog.js) — pure logic
 * hidden (S17) = มีภาพแล้วแต่ยังไม่เปิดใช้: ทุกฟังก์ชันในไฟล์นี้มองเหมือนไม่มีชิ้นนั้น (เหมือนสินค้า hidden ใน products.js)
 * UI ต้องอ่านรายการผ่าน partsOf() — ห้ามวน PARTS.<kind> ตรง ไม่อย่างนั้นของที่ยังไม่เปิดใช้จะโผล่
 */
import { PARTS } from '../content/catalog.js';

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const VISIBLE = Object.fromEntries(Object.entries(PARTS).map(([kind, parts]) => [kind, Object.freeze(parts.filter((part) => !part.hidden))]));
const IDS = Object.fromEntries(Object.entries(VISIBLE).map(([kind, parts]) => [kind, new Set(parts.map((part) => part.id))]));

/**
 * @param {string} kind ชนิดใน PARTS: stem, filler, wrap, ribbon, sleeve, envelope, seal, cake, candle, fx, chocolate, teddy, balloon, sticker, tape
 * @param {unknown} id
 * @returns {boolean} true ถ้ามีชิ้นส่วน id นี้ในชนิดนั้น และเปิดใช้แล้ว
 */
export function hasPart(kind, id) {
  return typeof id === 'string' && hasOwn(IDS, kind) && IDS[kind].has(id);
}

/**
 * @param {string} kind
 * @param {unknown} id
 * @returns {object | null}
 */
export function getPart(kind, id) {
  return hasPart(kind, id) ? VISIBLE[kind].find((part) => part.id === id) : null;
}

/**
 * ชิ้นส่วนที่เปิดใช้แล้วของชนิดนี้ ตามลำดับในแคตตาล็อก (ชนิดที่ไม่รู้จัก = [])
 * @param {string} kind
 * @returns {readonly object[]}
 */
export function partsOf(kind) {
  return hasOwn(VISIBLE, kind) ? VISIBLE[kind] : [];
}
