/* preferences.js — ค่าตั้งของผู้ดูในเครื่องนี้ (S23) เช่น เปิด/ปิดเสียง
 * ไม่ใช่ข้อมูลของขวัญ (ไม่อยู่ใน IndexedDB / ไม่ย้ายไป server)
 *
 * เก็บใน localStorage (D1 — ตามบรีฟ S23 / ปั๊มอนุมัติให้ไฟล์นี้แตะ localStorage ได้ เป็นไฟล์ที่สองต่อจาก legacy reader)
 * ทุกการอ่าน/เขียนครอบ try/catch: localStorage ถูกปิด (private mode / นโยบายเครื่อง) หรือเต็ม → อ่านได้ค่าเริ่มต้น เขียนแล้วไม่ error
 * test ส่ง store ของตัวเองได้ (createMemoryStore)
 */

/** @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} PreferenceStore */

/** @returns {PreferenceStore} */
export function createMemoryStore() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)); }
  };
}

/** localStorage ของ browser — แค่แตะ property ก็โยน error ได้ (SecurityError) จึงหาแบบ lazy ทุกครั้ง / ไม่มี (node) = null */
function browserStore() {
  try {
    return typeof globalThis.localStorage === 'object' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

/** ค่าเริ่มต้น: undefined = localStorage ของ browser (ไม่มี = ไม่จำ) */
const resolve = (store) => (store === undefined ? browserStore() : store);

/**
 * @param {string} key
 * @param {string} fallback
 * @param {PreferenceStore | null} [store] ไม่ส่ง = localStorage
 */
export function readPreference(key, fallback, store) {
  try {
    const target = resolve(store);
    const value = target ? target.getItem(key) : null;
    return typeof value === 'string' ? value : fallback;
  } catch {
    return fallback;
  }
}

/**
 * @param {string} key
 * @param {string} value
 * @param {PreferenceStore | null} [store] ไม่ส่ง = localStorage
 * @returns {boolean} เขียนสำเร็จ
 */
export function writePreference(key, value, store) {
  try {
    const target = resolve(store);
    if (!target) return false;
    target.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
