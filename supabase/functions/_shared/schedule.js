// schedule.js — ล็อกเวลาเปิดฝั่ง server (D1) ตัดสินด้วยนาฬิกา server เท่านั้น
// ต้องให้ผลเดียวกับ isLocked() ใน src/core/schedule.js (tests/supabase-functions.test.js เทียบ) บวกกติกาของ server:
//   - ลิงก์ที่เคยเปิดเห็นเนื้อหาแล้ว (first_opened_at) ไม่ล็อกกลับ แม้ผู้ส่งแก้เวลาเปิดเป็นอนาคต (DECISIONS ข้อ 40)
//   - openAt ที่อ่านไม่ได้ = เปิดได้ทันที (เหมือน normalizeGift ฝั่งแอปที่ตัด field ทิ้ง)

const OFFSET_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** @returns {number | null} ms ของ openAt ที่อ่านได้ */
export function openAtMs(doc) {
  const schedule = doc && typeof doc === 'object' ? doc.schedule : null;
  if (!schedule || typeof schedule !== 'object' || typeof schedule.openAt !== 'string' || !OFFSET_ISO.test(schedule.openAt)) return null;
  const ms = Date.parse(schedule.openAt);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * @param {object} doc Gift JSON
 * @param {number} nowMs เวลา server
 * @param {string | null} firstOpenedAt shares.first_opened_at
 * @returns {{ locked: boolean, openAt: string | null }}
 */
export function lockState(doc, nowMs, firstOpenedAt) {
  const at = openAtMs(doc);
  if (at === null) return { locked: false, openAt: null };
  return { locked: !firstOpenedAt && nowMs < at, openAt: doc.schedule.openAt };
}
