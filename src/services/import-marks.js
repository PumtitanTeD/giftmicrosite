/* import-marks.js — ป้าย "นำขึ้นบัญชีแล้ว" ของของขวัญในเครื่อง แยกต่อบัญชี (D3 → D4)
 * แยกจาก services/cloud/import.js เพราะโหมดในเครื่องต้องอ่านป้ายได้โดยไม่โหลดโมดูลของ cloud
 * เก็บผ่าน preferences (localStorage — STORAGE.importMarksKey): เป็นแค่ป้าย ไม่ใช่ข้อมูลของขวัญ / อ่านไม่ได้ = ไม่มีป้าย
 *
 * รูปแบบ (D4): { v: 2, accounts: { [accountId]: { [localGiftId]: { id: <id บน cloud>, done: boolean } } } }
 *   - id = id ของสำเนาบน cloud — ปกติเท่ากับ id ในเครื่อง / ต่างเมื่อ id ชนกับของบัญชีอื่น (สำเนาใช้ id ใหม่)
 *   - done = false: จอง id ไว้แล้วแต่ยังนำขึ้นไม่ครบ (ลองใหม่ได้ id เดิม) / true: ตรวจบน cloud ครบแล้ว
 * รูปแบบเดิม (D3): { [giftId]: accountId } → อ่านเป็น accounts[accountId][giftId] = { id: giftId, done: true } (เขียนกลับเป็นแบบใหม่ครั้งแรกที่เขียน)
 */
import { STORAGE } from '../config.js';
import { readPreference, writePreference } from './storage/preferences.js';

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isMark = (value) => isObject(value) && typeof value.id === 'string' && value.id !== '' && typeof value.done === 'boolean';

/** ค่าที่อ่านมา (แบบใดก็ได้) → { [accountId]: { [giftId]: mark } } ที่ถูกรูปแบบเท่านั้น */
export function parseMarks(raw) {
  /** @type {Record<string, Record<string, { id: string, done: boolean }>>} */
  const accounts = {};
  if (!isObject(raw)) return accounts;
  if (raw.v === 2 && isObject(raw.accounts)) {
    for (const [accountId, marks] of Object.entries(raw.accounts)) {
      if (!isObject(marks)) continue;
      const clean = Object.fromEntries(Object.entries(marks).filter(([, mark]) => isMark(mark)).map(([giftId, mark]) => [giftId, { id: mark.id, done: mark.done }]));
      if (Object.keys(clean).length) accounts[accountId] = clean;
    }
    return accounts;
  }
  for (const [giftId, accountId] of Object.entries(raw)) { // D3
    if (typeof accountId !== 'string' || !accountId) continue;
    (accounts[accountId] ||= {})[giftId] = { id: giftId, done: true };
  }
  return accounts;
}

/** @param {import('./storage/preferences.js').PreferenceStore | null} [store] ไม่ส่ง = localStorage */
export function createImportMarks(store) {
  const read = () => {
    try {
      return parseMarks(JSON.parse(readPreference(STORAGE.importMarksKey, '{}', store)));
    } catch {
      return {};
    }
  };
  const write = (accounts) => writePreference(STORAGE.importMarksKey, JSON.stringify({ v: 2, accounts }), store);
  const set = (accountId, giftId, mark) => {
    const accounts = read();
    (accounts[accountId] ||= {})[giftId] = mark;
    write(accounts);
  };

  return {
    /** ป้ายของบัญชีนี้ @returns {Record<string, { id: string, done: boolean }>} giftId ในเครื่อง → { id บน cloud, done } */
    of(accountId) {
      return read()[accountId] || {};
    },
    /** ของในเครื่องที่นำขึ้นบัญชีใดบัญชีหนึ่งครบแล้ว (ป้าย "นำขึ้นแล้ว" ตอนยังไม่เข้าสู่ระบบ) */
    importedIds() {
      const ids = new Set();
      for (const marks of Object.values(read())) for (const [giftId, mark] of Object.entries(marks)) if (mark.done) ids.add(giftId);
      return ids;
    },
    /** จอง id บน cloud ไว้ก่อนเริ่มนำขึ้น (ยังไม่ครบ) — ไม่ลบป้ายที่ครบแล้ว */
    reserve(accountId, giftId, cloudId) {
      const current = this.of(accountId)[giftId];
      if (current && current.done && current.id === cloudId) return;
      set(accountId, giftId, { id: cloudId, done: false });
    },
    /** นำขึ้นครบแล้ว (ตรวจบน cloud แล้ว) */
    mark(accountId, giftId, cloudId = giftId) {
      set(accountId, giftId, { id: cloudId, done: true });
    },
    /** ลบป้ายของของในเครื่องเหล่านี้ทุกบัญชี (ลบสำเนาในเครื่องแล้ว) */
    unmark(giftIds) {
      const accounts = read();
      for (const marks of Object.values(accounts)) for (const id of giftIds) delete marks[id];
      for (const [accountId, marks] of Object.entries(accounts)) if (!Object.keys(marks).length) delete accounts[accountId];
      write(accounts);
    }
  };
}
