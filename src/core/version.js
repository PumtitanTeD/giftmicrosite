/* version.js — เทียบเวอร์ชันของแอปกับ version.json บน server (pure) (D1 — ทำงานเมื่อ FEATURES.cloud = true)
 *
 * version.json = { app: "0.5.0", minSchema: 2 }
 *   app       = เวอร์ชันของเว็บที่ deploy อยู่ — ใหม่กว่าตัวที่เปิดอยู่ = แถบ "มีเว็บเวอร์ชันใหม่ แตะเพื่อโหลดใหม่"
 *   minSchema = schema ต่ำสุดที่ client ต้องรู้จักจึงจะ**บันทึก**ได้ (bump เมื่อข้อมูลบน server เริ่มมี schema ใหม่ — DATA-MODEL "นโยบาย migration")
 *               SCHEMA_VERSION ของ client ต่ำกว่า = ยังอ่านได้ แต่ห้ามบันทึก (cloud adapter ปฏิเสธด้วย app/outdated)
 * อ่าน version.json ไม่ได้ / รูปร่างผิด = ถือว่าไม่มีอะไรใหม่ (ไม่ขวางการใช้งาน)
 */

/** "1.10.2" → [1, 10, 2] / ไม่ใช่ semver แบบตัวเลขล้วน = null */
export function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(typeof value === 'string' ? value.trim() : '');
  return match ? match.slice(1).map(Number) : null;
}

/** @returns {number} < 0 ถ้า a เก่ากว่า b / 0 เท่ากัน / > 0 ใหม่กว่า (อ่านไม่ได้ = 0) */
export function compareVersions(a, b) {
  const x = parseVersion(a); const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/**
 * @param {{ app: string, schema: number }} current APP_VERSION + SCHEMA_VERSION ของ client
 * @param {unknown} remote เนื้อหา version.json
 * @returns {{ outdated: boolean, canWrite: boolean, remoteApp: string | null }}
 *   outdated = ควรโหลดใหม่ (มีเวอร์ชันใหม่กว่า หรือบันทึกไม่ได้แล้ว)
 */
export function evaluateVersion(current, remote) {
  const ok = remote !== null && typeof remote === 'object' && parseVersion(remote.app) && Number.isInteger(remote.minSchema);
  if (!ok) return { outdated: false, canWrite: true, remoteApp: null };
  const canWrite = current.schema >= remote.minSchema;
  return { outdated: compareVersions(current.app, remote.app) < 0 || !canWrite, canWrite, remoteApp: remote.app };
}
