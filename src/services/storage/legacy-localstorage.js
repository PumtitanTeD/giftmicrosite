/* storage/legacy-localstorage.js — อ่านข้อมูล v1 จาก localStorage เพื่อ migrate เท่านั้น
 * ไฟล์นี้เป็นที่เดียวในแอปที่แตะ localStorage
 * - ไม่เขียนและไม่ลบ key ข้อมูลเดิม (การลบข้อมูลผู้ใช้ต้องถามปั๊มก่อน)
 * - เขียนได้อย่างเดียวคือ flag ว่า migrate แล้ว
 */
import { STORAGE } from '../../config.js';
import { parseLegacyList } from '../../core/migrate.js';

function defaultLocalStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null; // browser ปิดกั้นการเข้าถึง
  }
}

/**
 * @param {{ storage?: Storage | null, giftsKey?: string, flagKey?: string }} [options]
 */
export function createLegacyStore(options = {}) {
  const storage = options.storage !== undefined ? options.storage : defaultLocalStorage();
  const giftsKey = options.giftsKey || STORAGE.legacyGiftsKey;
  const flagKey = options.flagKey || STORAGE.legacyMigratedFlagKey;

  return {
    /** @returns {{ status: 'none' | 'ok' | 'corrupt' | 'unavailable', items: unknown[] }} */
    read() {
      if (!storage) return { status: 'unavailable', items: [] };
      let raw;
      try {
        raw = storage.getItem(giftsKey);
      } catch {
        return { status: 'unavailable', items: [] };
      }
      return parseLegacyList(raw);
    },

    isMigrated() {
      if (!storage) return false;
      try {
        return storage.getItem(flagKey) !== null;
      } catch {
        return false;
      }
    },

    /** @returns {boolean} false ถ้าเขียน flag ไม่ได้ (ครั้งหน้าจะลอง migrate ใหม่ ซึ่งปลอดภัยเพราะ idempotent) */
    markMigrated(info = {}) {
      if (!storage) return false;
      try {
        storage.setItem(flagKey, JSON.stringify({ at: new Date().toISOString(), ...info }));
        return true;
      } catch {
        return false;
      }
    }
  };
}
