/* storage/index.js — interface ของที่เก็บข้อมูล + ตัวเลือก adapter
 * UI เข้าถึงข้อมูลผ่าน service นี้เท่านั้น (ห้ามเรียก indexedDB / localStorage ตรง)
 * adapter ใหม่ (เช่น backend) ต้อง implement interface เดียวกัน และผ่าน tests/storage-contract.test.js
 */
import { AppError, ErrorCode } from '../../core/errors.js';
import { createIndexedDbStorage } from './indexeddb.js';
import { createMemoryStorage } from './memory.js';

/**
 * @typedef {import('../../core/gift.js').Gift} Gift
 * @typedef {import('../../core/gift.js').Asset} Asset
 * @typedef {import('../../core/gift.js').GiftSummary} GiftSummary
 *
 * @typedef {Object} GiftRepository
 * @property {() => Promise<GiftSummary[]>} list
 *   สรุปของขวัญทั้งหมด เรียงใหม่สุดก่อน (รายการที่อ่านไม่ได้ถูกข้าม)
 * @property {() => Promise<import('../../core/gift.js').UnreadableGift[]>} listUnreadable
 *   รายการที่อ่านไม่ได้ (ข้อมูลเสีย / schema ใหม่กว่า) ซึ่ง list ข้ามไว้ — ให้ผู้ใช้เห็นและลบเองได้ (ไม่เรียงลำดับ)
 * @property {(id: string) => Promise<Gift | null>} get
 *   ของขวัญที่ normalize แล้ว หรือ null ถ้าไม่พบ/ข้อมูลเสีย
 * @property {(gift: Gift, assets?: Asset[]) => Promise<Gift>} save
 *   สร้างหรือเขียนทับ พร้อม asset ใหม่ ใน transaction เดียว
 *   - ตรวจด้วย assertValidGift ก่อนเสมอ (ไม่ผ่าน → AppError gift/invalid)
 *   - photo block ทุกตัวต้องมี asset (ที่ส่งมา หรือที่เก็บอยู่แล้ว)
 *   - asset เดิมของของขวัญนี้ที่ไม่มี block อ้างถึงแล้ว จะถูกลบ
 * @property {(id: string) => Promise<void>} remove
 *   ลบของขวัญและ asset ทั้งหมดของมัน ใน transaction เดียว (ไม่พบ = ไม่ error) — ใช้ลบรายการที่อ่านไม่ได้ด้วย
 *
 * @typedef {Object} AssetRepository
 * @property {(id: string) => Promise<Asset | null>} get
 *
 * @typedef {Object} StorageService
 * @property {GiftRepository} gifts
 * @property {AssetRepository} assets
 *
 * error ทุกตัวเป็น AppError: storage/unavailable | storage/quota | storage/failed | gift/invalid
 */

/**
 * @param {{ adapter?: 'indexeddb' | 'memory' }} [options] ที่เหลือส่งต่อให้ adapter
 *   cloud adapter (storage/cloud.js — D1) ไม่อยู่ที่นี่โดยตั้งใจ: main.js โหลดด้วย dynamic import เมื่อ FEATURES.cloud = true
 *   (import ตรงที่นี่ = ทุกหน้าโหลด cloud.js + share-token.js แม้ปิด cloud)
 * @returns {StorageService}
 */
export function createStorage(options = {}) {
  const { adapter = 'indexeddb', ...rest } = options;
  if (adapter === 'indexeddb') return createIndexedDbStorage(rest);
  if (adapter === 'memory') return createMemoryStorage(rest);
  throw new AppError(ErrorCode.StorageUnavailable, { details: { adapter } });
}
