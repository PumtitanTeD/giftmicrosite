/* format.js — จัดรูปแบบค่าสำหรับแสดงผล */
import { IMAGE, QUOTA, SHARE } from '../config.js';
import { isAppError } from '../core/errors.js';
import { has, locale, t } from '../i18n/th.js';

const MB = 1024 * 1024;

/** @param {string | null | undefined} iso @returns {string} '' ถ้าวันที่ใช้ไม่ได้ */
export function formatDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

/** เวลา "HH:mm" (24 ชั่วโมง) ตามเวลาเครื่องของผู้ดู (S22) @param {number | Date} value */
export function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** วันที่แบบสั้นไม่มีปี เช่น "25 ธ.ค." (chip เทศกาลของตั้งเวลาเปิด — S22) @param {number | Date} value */
export function formatDayMonth(value) {
  try {
    return new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

/** @param {number} bytes */
export function formatBytes(bytes) {
  if (bytes >= MB) return t('unit.mb', { value: (bytes / MB).toFixed(1) });
  return t('unit.kb', { value: Math.round(bytes / 1024) });
}

/** ชื่อธีมที่ผู้ใช้เห็น @param {string} themeId id ที่ normalize แล้ว */
export function themeName(themeId) {
  return t('theme.' + themeId + '.name');
}

/** คำอธิบายธีม 1 บรรทัด */
export function themeDescription(themeId) {
  return t('theme.' + themeId + '.desc');
}

/** ชื่อซองจดหมาย (i18n envelope.<id>.name) */
export function envelopeName(envelopeId) {
  return t('envelope.' + envelopeId + '.name');
}

/** ชื่อซองแบ่งเป็นช่วงที่ห้ามตัดกลาง (i18n envelope.<id>.wrap คั่นด้วย "|") — ไม่มี = ทั้งชื่อเป็นช่วงเดียว */
export function envelopeNameParts(envelopeId) {
  const key = 'envelope.' + envelopeId + '.wrap';
  return has(key) ? t(key).split('|') : [envelopeName(envelopeId)];
}

/** ชื่อสินค้า @param {string} productId id ที่มีในแคตตาล็อก */
export function productName(productId) {
  return t('product.' + productId + '.name');
}

/** ชื่อบนการ์ดตัวเลือก (S21): ชื่อสั้น (i18n product.<id>.short) ถ้ามี — ชื่อเต็มยาวเกิน 2 บรรทัดบนการ์ดที่ 375px
 *  ป้ายในการ์ดข้อความ หน้ารายการ และ alt ยังใช้ชื่อเต็ม (productName) */
export function productShortName(productId) {
  const key = 'product.' + productId + '.short';
  return has(key) ? t(key) : productName(productId);
}

/** ชื่อสติกเกอร์ (S21) @param {string} name ชื่อใน block (ไม่มี "sticker-") */
export const stickerName = (name) => t('sticker.' + name + '.name');
/** ชื่อสติกเกอร์แบ่งเป็นช่วงที่ห้ามตัดกลาง (i18n sticker.<ชื่อ>.wrap คั่นด้วย "|") — ไม่มี = ทั้งชื่อเป็นช่วงเดียวที่ตัดตามปกติ */
export function stickerNameParts(name) {
  const key = 'sticker.' + name + '.wrap';
  return has(key) ? t(key).split('|') : null;
}

/** ความหมายของสินค้า 1 บรรทัด */
export function productMeaning(productId) {
  return t('product.' + productId + '.meaning');
}

/** คำอธิบายภาพสินค้าสำหรับ screen reader */
export function productAlt(productId) {
  return t('product.' + productId + '.alt');
}

/** ชื่อ/ความหมายของดอกเดี่ยว ดอกเสริม และชื่อสีของกระดาษห่อ ริบบิ้น ปลอก (i18n <kind>.<id>.name) */
export const stemName = (id) => t('stem.' + id + '.name');
export const stemMeaning = (id) => t('stem.' + id + '.meaning');
export const partName = (kind, id) => t(kind + '.' + id + '.name');
/** เค้ก (S19): ชื่อ / ป้าย "<ชื่อเค้ก> · เทียน n เล่ม" (ป้ายในการ์ด ภาพตัวอย่าง และ aria ของภาพเค้ก) */
export const cakeName = (id) => t('cake.' + id + '.name');
export const cakeLabel = (block) => t('gift.cakeLabel', { name: cakeName(block.productId), n: block.candleCount });

/**
 * ป้ายของดอกไม้ในการ์ด / หน้ารายการ
 * - ดอกเดียว: "<ชื่อ> · <ความหมาย>"
 * - จัดเอง: "ช่อจัดเอง · กุหลาบแดง 5 · ทิวลิปเหลือง 3" — 3 ชนิดแรกตามจำนวนมากไปน้อย (เท่ากัน = ตามลำดับเดิม) + "และอื่นๆ"
 * @param {{ type: string, productId?: string, stems?: { productId: string, count: number }[] }} block
 * @param {(id: string) => boolean} known ชนิดดอกที่มีในแคตตาล็อก
 */
export function flowerLabel(block, known) {
  if (block.type === 'stem') return t('gift.productLabel', { name: stemName(block.productId), meaning: stemMeaning(block.productId) });
  const items = (block.stems || []).filter((item) => known(item.productId))
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => b.count - a.count || a.index - b.index);
  const parts = [t('gift.customLabel'), ...items.slice(0, 3).map((item) => t('gift.customItem', { name: stemName(item.productId), count: item.count }))];
  if (items.length > 3) parts.push(t('gift.customMore'));
  return parts.join(t('gift.labelSeparator'));
}

/**
 * ข้อความไทยสำหรับ error ใดๆ — ผู้ใช้ต้องไม่เห็นข้อความ error ดิบจากระบบ
 * @param {unknown} err
 * @param {string} [fallbackKey] ข้อความเมื่อไม่รู้จัก error นี้ (ค่าเริ่มต้น error.unknown)
 * @returns {string}
 */
export function errorText(err, fallbackKey = 'error.unknown') {
  const key = isAppError(err) ? 'error.' + err.code : '';
  if (!key || !has(key)) return t(fallbackKey);
  return t(key, { maxMb: Math.round(IMAGE.maxInputBytes / MB), maxGifts: QUOTA.giftsPerUser, maxReplies: SHARE.replyMax });
}
