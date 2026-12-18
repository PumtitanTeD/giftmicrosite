/* flowers.js — หน้าภาษาดอกไม้ (pure logic): โอกาส การกรอง ภาพ และปลายทางของปุ่ม "ส่งดอกนี้" — S15 */
import { FLOWERS } from '../content/flowers.js';
import { getPart } from './parts.js';
import { getProduct } from './products.js';

/** @typedef {import('../content/flowers.js').FlowerEntry} FlowerEntry */

/**
 * โอกาสที่เหมาะ: ของช่อสำเร็จชนิดเดียวกัน / ดอกที่มีแต่ดอกเดี่ยวใช้ของตัวเอง / ดอกเสริมไม่มี
 * @param {FlowerEntry} entry
 * @returns {readonly string[]}
 */
export function flowerOccasions(entry) {
  const product = entry.product ? getProduct(entry.product) : null;
  return product ? product.occasions : entry.occasions || [];
}

/**
 * รายการตามโอกาส (ไม่ใส่ = ทั้งหมด) — ดอกเสริมไม่มีโอกาส จึงแสดงเฉพาะ "ทั้งหมด"
 * @param {string | null} occasionId
 * @returns {FlowerEntry[]}
 */
export function flowersFor(occasionId) {
  return FLOWERS.filter((entry) => !occasionId || flowerOccasions(entry).includes(occasionId));
}

/**
 * ปลายทางของ "ส่งดอกนี้": มีช่อสำเร็จ → โหมดช่อสำเร็จ / มีแต่ดอกเดี่ยว → โหมดดอกเดียว / ดอกเสริม → ไม่มีปุ่ม (null)
 * @param {FlowerEntry} entry
 * @returns {{ product: string } | { stem: string } | null}
 */
export function sendTarget(entry) {
  if (entry.product && getProduct(entry.product)) return { product: entry.product };
  if (entry.stem && getPart('stem', entry.stem)) return { stem: entry.stem };
  return null;
}

/**
 * ภาพในการ์ด: ภาพย่อช่อสำเร็จ (280×350) / รูปย่อหัวดอก (240×240) ของดอกเดี่ยวหรือดอกเสริม
 * @param {FlowerEntry} entry
 * @returns {{ src: string, width: number, height: number } | null}
 */
export function flowerImage(entry) {
  const product = entry.product ? getProduct(entry.product) : null;
  if (product) return { src: product.thumb, width: product.thumbWidth, height: product.thumbHeight };
  const part = (entry.stem && getPart('stem', entry.stem)) || (entry.filler && getPart('filler', entry.filler));
  return part ? { src: part.thumb, width: part.thumbSize, height: part.thumbSize } : null;
}

/**
 * key ของข้อความ: ชื่อ / ความหมายสั้น (ข้อความเดิมของช่อหรือดอกเดี่ยว) / คำอธิบาย
 * @param {FlowerEntry} entry
 */
export function flowerKeys(entry) {
  if (entry.product) return { name: `product.${entry.product}.name`, meaning: `product.${entry.product}.meaning`, desc: `flower.${entry.id}.desc` };
  if (entry.stem) return { name: `stem.${entry.stem}.name`, meaning: `stem.${entry.stem}.meaning`, desc: `flower.${entry.id}.desc` };
  return { name: `filler.${entry.filler}.name`, meaning: `flower.${entry.id}.meaning`, desc: `flower.${entry.id}.desc` };
}
