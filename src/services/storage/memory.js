/* storage/memory.js — adapter ในหน่วยความจำ (ใช้ test และเป็นตัวอ้างอิงของ contract)
 * พฤติกรรมต้องตรงกับ indexeddb.js: คืนสำเนาเสมอ, ตรวจก่อนเขียน, ลบ asset ตามของขวัญ
 */
import { AppError, ErrorCode } from '../../core/errors.js';
import {
  assertValidGift, compareNewestFirst, describeUnreadable, normalizeGift, photoAssetIds, summarizeGift
} from '../../core/gift.js';

/**
 * @param {{ raw?: { gifts?: object[], assets?: object[] } }} [options]
 *   raw = record ดิบที่ใส่ไว้ก่อน โดยไม่ผ่าน validate (ใช้ test: จำลองข้อมูลเสียหรือจากเวอร์ชันใหม่กว่า)
 * @returns {import('./index.js').StorageService}
 */
export function createMemoryStorage(options = {}) {
  /** @type {Map<string, object>} */
  const gifts = new Map();
  /** @type {Map<string, object>} */
  const assets = new Map();

  const copyGift = (gift) => structuredClone(gift);
  const copyAsset = (asset) => ({ ...asset }); // Blob แก้ไม่ได้อยู่แล้ว ใช้ตัวเดิมร่วมกันได้

  const raw = options.raw || {};
  for (const record of raw.gifts || []) gifts.set(record.id, copyGift(record));
  for (const record of raw.assets || []) assets.set(record.id, copyAsset(record));

  return {
    gifts: {
      async list() {
        return Array.from(gifts.values())
          .map(normalizeGift)
          .filter(Boolean)
          .map(summarizeGift)
          .sort(compareNewestFirst);
      },

      async listUnreadable() {
        return Array.from(gifts.entries()).map(([key, record]) => describeUnreadable(record, key)).filter(Boolean);
      },

      async get(id) {
        if (typeof id !== 'string' || !gifts.has(id)) return null;
        return normalizeGift(copyGift(gifts.get(id)));
      },

      async save(gift, newAssets = []) {
        // record เดิมของ id นี้: ดอกไม้/packaging ที่ไม่เปลี่ยนจากเดิมไม่ถูกตรวจซ้ำ (S17 — ของที่ไม่มีในแคตตาล็อกนี้)
        const previous = gift && typeof gift === 'object' && typeof gift.id === 'string' ? gifts.get(gift.id) || null : null;
        assertValidGift(gift, newAssets, previous);
        const needed = new Set(photoAssetIds(gift));
        const provided = new Set(newAssets.map((a) => a.id));
        const existing = Array.from(assets.values()).filter((a) => a.giftId === gift.id).map((a) => a.id);
        const missing = Array.from(needed).filter((id) => !provided.has(id) && !existing.includes(id));
        if (missing.length > 0) {
          throw new AppError(ErrorCode.GiftInvalid, { details: { missingAssets: missing } });
        }
        gifts.set(gift.id, copyGift(gift));
        for (const asset of newAssets) assets.set(asset.id, copyAsset(asset));
        for (const id of existing) if (!needed.has(id)) assets.delete(id);
        return copyGift(gift);
      },

      async remove(id) {
        gifts.delete(id);
        for (const asset of Array.from(assets.values())) {
          if (asset.giftId === id) assets.delete(asset.id);
        }
      }
    },

    assets: {
      async get(id) {
        return typeof id === 'string' && assets.has(id) ? copyAsset(assets.get(id)) : null;
      }
    }
  };
}
