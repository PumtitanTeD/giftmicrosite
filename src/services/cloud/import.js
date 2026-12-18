/* import.js — นำของขวัญในเครื่อง (IndexedDB) ขึ้นบัญชี (cloud) (D3)
 *
 * กติกา (บรีฟ D3):
 * - ทีละชิ้น พร้อมรูปทุกรูป / id เดิม → นำขึ้นซ้ำไม่เกิดของซ้ำ (importCopy ไม่อัปโหลด asset ที่มีแล้ว)
 * - D4: id ชนกับของบัญชีอื่น (เคยนำขึ้นอีกบัญชีบนเครื่องนี้) → สำเนาที่ใช้ id ใหม่ทั้งของขวัญและ asset (derivedId) + จำ mapping ต่อบัญชีในป้าย
 * - สำเร็จ = อ่านกลับจาก cloud แล้วเนื้อหาตรงกับในเครื่อง (ทุก block) และรูปครบขนาดตรง → จึงติดป้าย "นำขึ้นแล้ว"
 * - บน cloud มีชิ้นนี้อยู่แล้วแต่เนื้อหาต่าง (ถูกแก้ในบัญชีหลังนำขึ้น) → ไม่เขียนทับ นับว่านำขึ้นแล้ว
 * - ชิ้นที่พลาดด้วยเหตุทั่วไป → จดไว้แล้วทำชิ้นต่อไป / เพดานเต็มหรือ session หมด (STOP_IMPORT_CODES) → หยุดทั้งรอบ
 * - ไม่ลบของในเครื่องเอง — ลบเมื่อผู้ใช้กด "ลบสำเนาในเครื่องที่นำขึ้นแล้ว" (removeImportedCopies) เท่านั้น
 * ป้ายอยู่ใน services/import-marks.js (localStorage ผ่าน preferences) — หายไปก็แค่ถูกเสนอให้นำขึ้นอีก ซึ่งปลอดภัยเพราะนำขึ้นซ้ำได้
 */
import { STOP_IMPORT_CODES, importPlan, remapGiftIds, sameGiftContent } from '../../core/account.js';
import { AppError, ErrorCode, isAppError } from '../../core/errors.js';
import { photoAssetIds } from '../../core/gift.js';

/**
 * id ใหม่ของสำเนา (D4) = UUID v4 จาก SHA-256 ของ "<บัญชี>:<id เดิม>" — ได้ค่าเดิมทุกครั้ง: นำขึ้นซ้ำ/ลองใหม่ไม่เกิดของซ้ำ
 * และไม่ชนกับสำเนาของบัญชีอื่น (บัญชีต่างกัน = ค่าต่างกัน)
 * @param {string} accountId @param {string} id
 */
export async function derivedId(accountId, id) {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(accountId + ':' + id)));
  const bytes = digest.slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * @param {Object} deps
 * @param {import('../storage/index.js').StorageService} deps.local
 * @param {any} deps.cloud cloud adapter (มี gifts.importCopy)
 * @param {ReturnType<typeof import('../import-marks.js').createImportMarks>} deps.marks
 * @param {string} deps.accountId
 */
export function createImporter({ local, cloud, marks, accountId }) {
  /** ขึ้น cloud ด้วย id ของ gift ที่ส่งมา + ตรวจว่าครบ — โยน AppError ถ้าไม่ครบ / cloud/conflict = id เป็นของบัญชีอื่น */
  async function upload(gift, assets) {
    const remote = await cloud.gifts.get(gift.id);
    if (remote && !sameGiftContent(remote, gift)) return; // ถูกแก้ในบัญชีแล้ว — ไม่เขียนทับ
    await cloud.gifts.importCopy(gift, assets);

    const check = await cloud.gifts.get(gift.id);
    if (!check || !sameGiftContent(check, gift)) throw new AppError(ErrorCode.CloudFailed, { details: { reason: 'verify-doc' } });
    for (const asset of assets) {
      const copy = await cloud.assets.get(asset.id);
      if (!copy || !copy.blob || copy.blob.size !== asset.blob.size) throw new AppError(ErrorCode.CloudFailed, { details: { reason: 'verify-asset' } });
    }
  }

  /** สำเนาที่ใช้ id ใหม่ (ของขวัญ + asset ทุกตัว) */
  async function copyWithNewIds(gift, assets) {
    const ids = new Map();
    for (const id of [gift.id, ...photoAssetIds(gift), ...assets.map((a) => a.id)]) if (!ids.has(id)) ids.set(id, await derivedId(accountId, id));
    return remapGiftIds(gift, assets, (id) => ids.get(id) || id);
  }

  /** นำขึ้น 1 ชิ้น → id บน cloud (id เดิม หรือ id ของสำเนาเมื่อ id เดิมเป็นของบัญชีอื่น) */
  async function importOne(id) {
    const gift = await local.gifts.get(id);
    if (!gift) throw new AppError(ErrorCode.GiftInvalid, { details: { reason: 'missing-local' } });
    const assets = [];
    for (const assetId of photoAssetIds(gift)) {
      const asset = await local.assets.get(assetId);
      if (!asset) throw new AppError(ErrorCode.GiftInvalid, { details: { missingAssets: [assetId] } });
      assets.push(asset);
    }

    const mark = marks.of(accountId)[id];
    if (!mark || mark.id === id) {
      try {
        await upload(gift, assets);
        return id;
      } catch (err) {
        if (!isAppError(err, ErrorCode.CloudConflict)) throw err;
      }
    }
    // id ชนกับของบัญชีอื่น (หรือเคยจองสำเนาไว้แล้ว) → สำเนา id ใหม่ — จอง id ไว้ก่อน ลองใหม่ได้ id เดิม
    const copy = await copyWithNewIds(gift, assets);
    marks.reserve(accountId, id, copy.gift.id);
    await upload(copy.gift, copy.assets);
    return copy.gift.id;
  }

  return {
    /** ของขวัญในเครื่อง (อ่านได้) → { pending, imported } ของบัญชีนี้ */
    async plan() {
      return importPlan(await local.gifts.list(), marks.of(accountId));
    },

    /**
     * นำของขวัญในเครื่องชิ้นเดียวขึ้นบัญชี (D4 — ส่งลิงก์ของของในเครื่องหลังเข้าสู่ระบบ) → id บน cloud
     * นำขึ้นครบแล้วและยังอยู่บน cloud = ใช้ของเดิม (ไม่เขียนทับ)
     */
    async importGift(id) {
      const mark = marks.of(accountId)[id];
      if (mark && mark.done && await cloud.gifts.get(mark.id)) return mark.id;
      const cloudId = await importOne(id);
      marks.mark(accountId, id, cloudId);
      return cloudId;
    },

    /**
     * @param {import('../../core/gift.js').GiftSummary[]} items ตามลำดับที่จะนำขึ้น
     * @param {(index: number, total: number) => void} [onProgress] เรียกก่อนเริ่มแต่ละชิ้น (index เริ่ม 1)
     * @returns {Promise<{ done: string[], failed: { gift: import('../../core/gift.js').GiftSummary, error: AppError }[], stopped: AppError | null }>}
     */
    async run(items, onProgress = () => {}) {
      const done = [];
      const failed = [];
      for (let i = 0; i < items.length; i++) {
        onProgress(i + 1, items.length);
        try {
          const cloudId = await importOne(items[i].id);
          marks.mark(accountId, items[i].id, cloudId);
          done.push(items[i].id);
        } catch (err) {
          const error = isAppError(err) ? err : new AppError(ErrorCode.CloudFailed, { cause: err });
          if (STOP_IMPORT_CODES.includes(error.code)) return { done, failed, stopped: error };
          failed.push({ gift: items[i], error });
        }
      }
      return { done, failed, stopped: null };
    },

    /** ลบสำเนาในเครื่องของชิ้นที่นำขึ้นบัญชีนี้แล้ว → จำนวนที่ลบ */
    async removeImportedCopies() {
      const { imported } = await this.plan();
      for (const gift of imported) await local.gifts.remove(gift.id);
      marks.unmark(imported.map((g) => g.id));
      return imported.length;
    }
  };
}
