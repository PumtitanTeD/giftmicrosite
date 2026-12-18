/* products.js — อ่านแคตตาล็อกสินค้า (pure logic) */
import { PRODUCT_EFFECTS, PRODUCT_SETTLE_EFFECTS } from '../config.js';
import { CATALOG } from '../content/catalog.js';

/** @typedef {import('../content/catalog.js').Product} Product */

// hidden = มีภาพแล้วแต่ยังไม่เปิดใช้ → แอปมองเหมือนไม่มีสินค้านี้ (ทั้งตอนเลือก ตอน validate และตอนแสดง)
const BY_ID = new Map(CATALOG.filter((product) => !product.hidden).map((product) => [product.id, product]));
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/**
 * @param {unknown} productId
 * @returns {Product | null} null ถ้าไม่มีในแคตตาล็อก (เช่น ข้อมูลจากเวอร์ชันอื่น) หรือยังไม่เปิดใช้ (hidden)
 */
export function getProduct(productId) {
  return typeof productId === 'string' && BY_ID.has(productId) ? BY_ID.get(productId) : null;
}

/** สินค้าที่เลือกได้ในของขวัญใหม่ ตามลำดับในแคตตาล็อก (ไม่รวมที่เลิกใช้และที่ยังไม่เปิดใช้) */
export function selectableProducts(category) {
  return CATALOG.filter((product) => !product.retired && !product.hidden && (category === undefined || product.category === category));
}

/**
 * สินค้าที่เลือกได้และเหมาะกับโอกาสนี้ (occasions ในแคตตาล็อก) — occasionId ว่าง = ทั้งหมด
 * @param {string | null} occasionId
 * @param {string} [category]
 * @returns {Product[]}
 */
export function productsForOccasion(occasionId, category) {
  const all = selectableProducts(category);
  return occasionId ? all.filter((product) => (product.occasions || []).includes(occasionId)) : all;
}

/**
 * ชื่อ effect ที่เล่นตอนสินค้าปรากฏ ตามประเภทของสินค้า (config.PRODUCT_EFFECTS)
 * @param {Product | null} product
 * @returns {readonly string[]}
 */
export function productEffects(product) {
  return product && hasOwn(PRODUCT_EFFECTS, product.category) ? PRODUCT_EFFECTS[product.category] : [];
}

/**
 * ชื่อ effect ที่เล่นครั้งเดียวหลังสินค้าลอยถึงที่และหยุดแล้ว (config.PRODUCT_SETTLE_EFFECTS เช่น sparkle)
 * @param {Product | null} product
 * @returns {readonly string[]}
 */
export function productSettleEffects(product) {
  return product && hasOwn(PRODUCT_SETTLE_EFFECTS, product.category) ? PRODUCT_SETTLE_EFFECTS[product.category] : [];
}
