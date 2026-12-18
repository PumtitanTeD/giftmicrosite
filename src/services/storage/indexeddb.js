/* storage/indexeddb.js — adapter หลัก: เก็บของขวัญและรูป (Blob) ใน IndexedDB
 *
 * DB "giftmicrosite" v1
 *   gifts   keyPath id, index createdAt
 *   assets  keyPath id, index giftId   (asset.blob เป็น Blob)
 * save / remove ใช้ transaction เดียวครอบทั้ง 2 store จึงไม่มีสถานะครึ่งๆ กลางๆ
 * error ทุกตัวถูกแปลงเป็น AppError — ไม่มี DOMException หลุดไปถึง UI
 */
import { STORAGE } from '../../config.js';
import { AppError, ErrorCode, isAppError } from '../../core/errors.js';
import {
  assertValidGift, compareNewestFirst, describeUnreadable, normalizeGift, photoAssetIds, summarizeGift
} from '../../core/gift.js';

const GIFTS = 'gifts';
const ASSETS = 'assets';

function toAppError(cause) {
  if (isAppError(cause)) return cause;
  const name = cause && cause.name;
  if (name === 'QuotaExceededError') return new AppError(ErrorCode.StorageQuota, { cause });
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'UnknownError') {
    return new AppError(ErrorCode.StorageUnavailable, { cause });
  }
  return new AppError(ErrorCode.StorageFailed, { cause });
}

/**
 * @param {{ factory?: IDBFactory, name?: string, version?: number }} [options]
 * @returns {import('./index.js').StorageService}
 */
export function createIndexedDbStorage(options = {}) {
  const factory = options.factory !== undefined ? options.factory : globalThis.indexedDB;
  const name = options.name || STORAGE.dbName;
  const version = options.version || STORAGE.dbVersion;

  /** @type {Promise<IDBDatabase> | null} */
  let dbPromise = null;
  let persistenceRequested = false;

  function open() {
    if (dbPromise) return dbPromise;
    const attempt = new Promise((resolve, reject) => {
      if (!factory) {
        reject(new AppError(ErrorCode.StorageUnavailable));
        return;
      }
      let request;
      try {
        request = factory.open(name, version);
      } catch (cause) {
        reject(new AppError(ErrorCode.StorageUnavailable, { cause }));
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(GIFTS)) {
          db.createObjectStore(GIFTS, { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains(ASSETS)) {
          db.createObjectStore(ASSETS, { keyPath: 'id' }).createIndex('giftId', 'giftId');
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // แท็บอื่นต้องการอัปเกรด DB → ปล่อย connection แล้วเปิดใหม่เมื่อมีคนเรียกครั้งถัดไป
        db.onversionchange = () => { db.close(); dbPromise = null; };
        db.onclose = () => { dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => reject(new AppError(ErrorCode.StorageUnavailable, { cause: request.error }));
    });
    dbPromise = attempt;
    attempt.catch(() => { if (dbPromise === attempt) dbPromise = null; }); // เปิดไม่ได้ → ครั้งหน้าลองใหม่
    return attempt;
  }

  /**
   * รันงานใน transaction เดียว — resolve เมื่อ commit แล้วเท่านั้น
   * @param {string[]} stores
   * @param {IDBTransactionMode} mode
   * @param {(tx: IDBTransaction, done: (value: unknown) => void, fail: (err: unknown) => void) => void} work
   */
  async function transact(stores, mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(stores, mode);
      } catch (cause) {
        dbPromise = null; // connection ใช้ไม่ได้แล้ว (เช่นถูกปิด)
        reject(toAppError(cause));
        return;
      }
      let result;
      let failure = null;
      const fail = (err) => {
        if (!failure) failure = toAppError(err);
        try { tx.abort(); } catch { /* จบไปแล้ว */ }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || toAppError(tx.error));
      try {
        work(tx, (value) => { result = value; }, fail);
      } catch (cause) {
        fail(cause);
      }
    });
  }

  /** ขอให้ browser ไม่ลบข้อมูลเองเมื่อพื้นที่น้อย — ขอครั้งเดียวหลังบันทึกสำเร็จครั้งแรก ไม่บังคับ ไม่ error */
  function requestPersistenceOnce() {
    if (persistenceRequested) return;
    persistenceRequested = true;
    try {
      const manager = globalThis.navigator && globalThis.navigator.storage;
      if (manager && typeof manager.persist === 'function') {
        Promise.resolve(manager.persist()).catch(() => {});
      }
    } catch { /* ไม่รองรับ */ }
  }

  return {
    gifts: {
      async list() {
        const records = await transact([GIFTS], 'readonly', (tx, done) => {
          const request = tx.objectStore(GIFTS).getAll();
          request.onsuccess = () => done(request.result);
        });
        return records.map(normalizeGift).filter(Boolean).map(summarizeGift).sort(compareNewestFirst);
      },

      async listUnreadable() {
        const rows = await transact([GIFTS], 'readonly', (tx, done) => {
          const store = tx.objectStore(GIFTS);
          const keysRequest = store.getAllKeys();
          const valuesRequest = store.getAll();
          valuesRequest.onsuccess = () => done({ keys: keysRequest.result, values: valuesRequest.result });
        });
        return rows.values.map((raw, i) => describeUnreadable(raw, rows.keys[i])).filter(Boolean);
      },

      async get(id) {
        if (typeof id !== 'string' || id.length === 0) return null;
        const record = await transact([GIFTS], 'readonly', (tx, done) => {
          const request = tx.objectStore(GIFTS).get(id);
          request.onsuccess = () => done(request.result);
        });
        return normalizeGift(record);
      },

      async save(gift, newAssets = []) {
        // ตรวจรอบแรกโดยไม่มี record เดิม เฉพาะรูปร่างที่ใช้เปิด transaction ไม่ได้ (ไม่ใช่ object / ไม่มี id)
        // ตรวจเต็มใน transaction หลังอ่าน record เดิม: ดอกไม้/packaging ที่ไม่เปลี่ยนจากเดิมไม่ถูกตรวจซ้ำ (S17)
        if (!gift || typeof gift !== 'object' || typeof gift.id !== 'string' || !gift.id) assertValidGift(gift, newAssets);
        if (!Array.isArray(gift.blocks)) assertValidGift(gift, newAssets);
        const needed = new Set(photoAssetIds(gift));
        const provided = new Set(newAssets.map((a) => a.id));

        await transact([GIFTS, ASSETS], 'readwrite', (tx, done, fail) => {
          const giftStore = tx.objectStore(GIFTS);
          const assetStore = tx.objectStore(ASSETS);
          const previousRequest = giftStore.get(gift.id);
          const existingRequest = assetStore.index('giftId').getAllKeys(gift.id);
          existingRequest.onsuccess = () => {
            try {
              assertValidGift(gift, newAssets, previousRequest.result || null); // ไม่ผ่าน → ยกเลิกทั้ง transaction
              const existing = existingRequest.result;
              const missing = Array.from(needed).filter((id) => !provided.has(id) && !existing.includes(id));
              if (missing.length > 0) {
                fail(new AppError(ErrorCode.GiftInvalid, { details: { missingAssets: missing } }));
                return;
              }
              giftStore.put(gift);
              for (const asset of newAssets) assetStore.put(asset);
              for (const id of existing) if (!needed.has(id)) assetStore.delete(id);
              done(undefined);
            } catch (cause) {
              fail(cause); // เช่น ข้อมูล clone ไม่ได้ — ยกเลิกทั้ง transaction
            }
          };
        });

        requestPersistenceOnce();
        return structuredClone(gift);
      },

      async remove(id) {
        if (typeof id !== 'string' || id.length === 0) return;
        await transact([GIFTS, ASSETS], 'readwrite', (tx, done, fail) => {
          const assetStore = tx.objectStore(ASSETS);
          tx.objectStore(GIFTS).delete(id);
          const keysRequest = assetStore.index('giftId').getAllKeys(id);
          keysRequest.onsuccess = () => {
            try {
              for (const key of keysRequest.result) assetStore.delete(key);
            } catch (cause) {
              fail(cause);
            }
          };
        });
      }
    },

    assets: {
      async get(id) {
        if (typeof id !== 'string' || id.length === 0) return null;
        const record = await transact([ASSETS], 'readonly', (tx, done) => {
          const request = tx.objectStore(ASSETS).get(id);
          request.onsuccess = () => done(request.result);
        });
        return record && record.blob instanceof Blob ? record : null;
      }
    }
  };
}
