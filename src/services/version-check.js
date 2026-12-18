/* version-check.js — อ่าน version.json จาก server แล้วตัดสินด้วย core/version.js (D1)
 * ทำงานเมื่อ FEATURES.cloud = true เท่านั้น (main.js) — ตอนนี้ปิด แอปจึงไม่โหลด version.json
 * - no-store: ต้องได้ไฟล์ล่าสุดเสมอ (ไม่ใช่ที่ browser หรือ CDN cache ไว้)
 * - อ่านไม่ได้ (offline / 404 / JSON เสีย) = ไม่มีอะไรใหม่ — ไม่ขวางการใช้งาน
 * - writeGate: ผลล่าสุดว่าบันทึกได้ไหม (cloud adapter ถามก่อนเขียน — schema ต่ำกว่า minSchema = app/outdated)
 */
import { APP_VERSION, CLOUD, SCHEMA_VERSION } from '../config.js';
import { evaluateVersion } from '../core/version.js';

const CURRENT = Object.freeze({ app: APP_VERSION, schema: SCHEMA_VERSION });

/**
 * @param {{ fetchImpl?: typeof fetch, url?: string }} [deps]
 * @returns {Promise<ReturnType<typeof evaluateVersion>>}
 */
export async function checkVersion({ fetchImpl = (...args) => globalThis.fetch(...args), url = CLOUD.versionPath } = {}) {
  try {
    const response = await fetchImpl(url, { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return evaluateVersion(CURRENT, null);
    return evaluateVersion(CURRENT, await response.json());
  } catch {
    return evaluateVersion(CURRENT, null);
  }
}

/** สถานะ "บันทึกได้ไหม" ที่ใช้ร่วมกันทั้งแอป — เริ่มต้นได้ จนกว่าการตรวจจะบอกว่าไม่ได้ */
export function createWriteGate() {
  let canWrite = true;
  return {
    canWrite: () => canWrite,
    /** @param {{ canWrite: boolean }} result */
    apply(result) { canWrite = !!result.canWrite; }
  };
}
