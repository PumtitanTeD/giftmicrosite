/* share-links.js — ลิงก์ลับที่เครื่องนี้สร้าง (D4) แยกต่อบัญชี + เจตนา "ส่งลิงก์" ที่ค้างข้าม redirect ของ Google
 *
 * - token จริงอยู่แค่ในเครื่องผู้ส่ง (DB เก็บแค่ hash) → จำไว้ที่นี่เพื่อให้เปิดแผ่นส่งลิงก์ซ้ำแล้วยังคัดลอกได้
 *   { v: 1, accounts: { [accountId]: { [giftId]: { shareId, token } } } } — ใช้ได้เมื่อ shareId ตรงกับลิงก์ที่ยังใช้ได้บน server เท่านั้น
 * - pending: { giftId, at } — กดส่งลิงก์ตอนยังไม่เข้าสู่ระบบ / อายุ SHARE.pendingMinutes / อ่านแล้วลบทิ้งทันที (ใช้ครั้งเดียว)
 * เก็บผ่าน preferences (localStorage ครอบ try/catch) — อ่านไม่ได้ = ไม่มี (แผ่นส่งลิงก์บอกให้สร้างลิงก์ใหม่ได้ ไม่มีอะไรเสีย)
 * หน้าผู้รับไม่ใช้ไฟล์นี้ (ผู้รับไม่มีอะไรถูกเก็บในเครื่อง)
 */
import { SHARE, STORAGE } from '../config.js';
import { readPreference, writePreference } from './storage/preferences.js';

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/** @param {import('./storage/preferences.js').PreferenceStore | null} [store] ไม่ส่ง = localStorage */
export function createShareLinks(store) {
  const read = () => {
    try {
      const raw = JSON.parse(readPreference(STORAGE.shareLinksKey, '{}', store));
      return isObject(raw) && raw.v === 1 && isObject(raw.accounts) ? raw.accounts : {};
    } catch {
      return {};
    }
  };
  const write = (accounts) => writePreference(STORAGE.shareLinksKey, JSON.stringify({ v: 1, accounts }), store);

  return {
    /** @returns {{ shareId: string, token: string } | null} */
    get(accountId, giftId) {
      const entry = isObject(read()[accountId]) ? read()[accountId][giftId] : null;
      // ไม่ import core/share-token.js (ผู้ที่ยังไม่เข้าสู่ระบบต้องไม่โหลดส่วนของ cloud) — ตรวจแค่รูปแบบ base64url
      return isObject(entry) && typeof entry.shareId === 'string' && typeof entry.token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(entry.token) ? { shareId: entry.shareId, token: entry.token } : null;
    },
    remember(accountId, giftId, shareId, token) {
      const accounts = read();
      if (!isObject(accounts[accountId])) accounts[accountId] = {};
      accounts[accountId][giftId] = { shareId, token };
      write(accounts);
    },
    forget(accountId, giftId) {
      const accounts = read();
      if (!isObject(accounts[accountId])) return;
      delete accounts[accountId][giftId];
      write(accounts);
    }
  };
}

/**
 * เจตนา "ส่งลิงก์" ข้าม redirect ของ Google
 * @param {import('./storage/preferences.js').PreferenceStore | null} [store]
 * @param {() => number} [now]
 */
export function createPendingShare(store, now = () => Date.now()) {
  return {
    set(giftId) {
      writePreference(STORAGE.pendingShareKey, JSON.stringify({ giftId, at: now() }), store);
    },
    clear() {
      writePreference(STORAGE.pendingShareKey, '', store);
    },
    /** อ่านแล้วลบ — หมดอายุ / อ่านไม่ได้ = null */
    take() {
      let value = null;
      try {
        value = JSON.parse(readPreference(STORAGE.pendingShareKey, '', store) || 'null');
      } catch {
        value = null;
      }
      this.clear();
      if (!isObject(value) || typeof value.giftId !== 'string' || typeof value.at !== 'number') return null;
      const age = now() - value.at;
      return age >= 0 && age <= SHARE.pendingMinutes * 60 * 1000 ? value.giftId : null;
    }
  };
}
