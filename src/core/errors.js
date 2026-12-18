/* errors.js — error ชนิดเดียวของแอป
 * โค้ดชั้น core/services โยน AppError ที่มี code เท่านั้น ไม่มีข้อความสำหรับผู้ใช้
 * ชั้น UI แปลง code เป็นข้อความผ่าน i18n (key = "error.<code>")
 */

export const ErrorCode = Object.freeze({
  StorageUnavailable: 'storage/unavailable', // เปิด IndexedDB ไม่ได้ / browser ไม่ให้เก็บ
  StorageQuota: 'storage/quota',             // พื้นที่เต็ม
  StorageFailed: 'storage/failed',           // อ่าน/เขียนล้มเหลวด้วยเหตุอื่น
  GiftInvalid: 'gift/invalid',               // ข้อมูลของขวัญไม่ผ่าน validateGift
  ImageType: 'image/type',                   // ไฟล์ไม่ใช่รูป
  ImageSize: 'image/size',                   // ไฟล์ใหญ่เกิน IMAGE.maxInputBytes
  ImageDecode: 'image/decode',               // เปิดรูปไม่ได้
  ImageEncode: 'image/encode',               // แปลงเป็น JPEG ไม่ได้
  MigrateInvalid: 'migrate/invalid',         // รายการเก่าแปลงไม่ได้ (ข้าม)
  // cloud (D1 — ใช้เมื่อ FEATURES.cloud = true): code เดียวกับ message ที่ trigger ใน supabase/migrations โยน
  CloudOffline: 'cloud/offline',             // ต่อ server ไม่ได้ (ไม่มีเน็ต / server ล่ม)
  CloudAuth: 'cloud/auth',                   // ยังไม่ login / session หมดอายุ / RLS ปฏิเสธ
  CloudFailed: 'cloud/failed',               // server ตอบ error อื่น
  // บัญชี (D3): กลับจาก Google แล้วเข้าสู่ระบบไม่สำเร็จ
  AuthFailed: 'auth/failed',                 // ยกเลิกเอง / Google หรือ Supabase ปฏิเสธด้วยเหตุอื่น
  AuthSignupClosed: 'auth/signup-closed',    // โปรเจกต์ปิดการสมัครใหม่ และบัญชี Google นี้ยังไม่เคยเข้าสู่ระบบ
  GiftNewer: 'gift/newer',                   // record บน server มาจากแอปที่ schema ใหม่กว่า — client นี้ห้ามเขียนทับ
  AppOutdated: 'app/outdated',               // version.json: schema ของ client ต่ำกว่า minSchema — ห้ามบันทึกจนกว่าจะโหลดใหม่
  QuotaGifts: 'quota/gifts',                 // เกิน QUOTA.giftsPerUser
  QuotaBytes: 'quota/bytes',                 // รูปรวมเกิน QUOTA.assetBytesPerUser
  SchedulePassed: 'schedule/passed',         // ถึงเวลาเปิดแล้ว (หรือผู้รับเปิดแล้ว) ตั้งเวลาให้ล็อกกลับไม่ได้
  // ลิงก์ลับ (D4)
  CloudConflict: 'cloud/conflict',           // id นี้มีอยู่แล้วบน server ในบัญชีอื่น (unique 23505) — นำขึ้นบัญชีจะทำสำเนาที่ใช้ id ใหม่
  LinkNotFound: 'link/not-found',            // ผู้รับ: ลิงก์ไม่มี / หมดอายุ / ถูกปิด (server ตอบแบบเดียวกันทุกกรณี — ห้ามบอกว่ากรณีไหน)
  ReplyLimit: 'reply/limit',                 // ตอบขอบคุณครบ SHARE.replyMax ครั้งต่อลิงก์แล้ว
  ReplyTooSoon: 'reply/too-soon',            // ตอบถี่เกิน (ห่างจากครั้งก่อนไม่ถึง SHARE.replyIntervalSeconds)
  RateLimited: 'cloud/rate-limited'          // D5: เรียก Edge Function เกิน SHARE.rateLimit ครั้งต่อนาทีจาก IP เดียวกัน
});

export class AppError extends Error {
  /**
   * @param {string} code ค่าจาก ErrorCode
   * @param {{ cause?: unknown, details?: unknown }} [options]
   */
  constructor(code, options = {}) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    if (options.cause !== undefined) this.cause = options.cause;
    if (options.details !== undefined) this.details = options.details;
  }
}

/** @returns {boolean} true ถ้าเป็น AppError (และตรง code ถ้าระบุ) */
export function isAppError(err, code) {
  return !!err && err.name === 'AppError' && typeof err.code === 'string' &&
    (code === undefined || err.code === code);
}
