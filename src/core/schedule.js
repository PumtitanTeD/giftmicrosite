/* schedule.js — ตั้งเวลาเปิดของขวัญ (S22) — pure logic (ใช้ Date / Intl ได้ ไม่แตะ DOM)
 * gift.schedule = { openAt, tz }
 * - openAt = เวลาแบบ absolute เป็น ISO 8601 พร้อม offset เช่น "2026-12-25T00:00:00+07:00" (offset ของเครื่องผู้สร้างตอนตั้ง)
 * - tz = IANA timezone ของผู้สร้าง (ข้อมูลประกอบ — หน้าจอแสดงตามเวลาเครื่องของผู้ดูเสมอ)
 * - ไม่มี field = เปิดได้ทันที
 * การล็อกตอนนี้ทำแค่ฝั่งหน้าจอ — เฟส D4 server ต้องคืนเนื้อหาเฉพาะเมื่อถึง openAt (docs/SHARING.md)
 */
import { SCHEDULE } from '../config.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const ISO_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** ISO 8601 ที่มี offset (หรือ Z) และ parse ได้ */
export function isOffsetIso(value) {
  return typeof value === 'string' && ISO_OFFSET.test(value) && !Number.isNaN(Date.parse(value));
}

/** IANA timezone ที่ runtime รู้จัก */
export function isTimeZone(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const pad = (n) => String(n).padStart(2, '0');

/**
 * Date → ISO 8601 พร้อม offset ของเวลาท้องถิ่นของ runtime (เครื่องผู้สร้าง) เช่น "2026-12-25T00:00:00+07:00"
 * @param {Date} date
 */
export function toOffsetIso(date) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/**
 * ปัญหาของ schedule ตอนบันทึก (เขียนเข้มงวด) — null = ผ่าน
 * @param {unknown} schedule
 * @param {number} now ms
 * @returns {{ code: 'invalid' | 'tooSoon' | 'tooLate', field: string } | null}
 */
export function scheduleIssue(schedule, now) {
  if (!isObject(schedule)) return { code: 'invalid', field: 'schedule' };
  if (!isOffsetIso(schedule.openAt)) return { code: 'invalid', field: 'schedule.openAt' };
  if (!isTimeZone(schedule.tz)) return { code: 'invalid', field: 'schedule.tz' };
  const at = Date.parse(schedule.openAt);
  if (at < now + SCHEDULE.minLeadMinutes * MINUTE) return { code: 'tooSoon', field: 'schedule.openAt' };
  if (at > now + SCHEDULE.maxAheadDays * DAY) return { code: 'tooLate', field: 'schedule.openAt' };
  return null;
}

/** เวลาเปิด (ms) ของของขวัญ — null = ไม่ได้ตั้งเวลา (หรืออ่านไม่ได้ = เปิดได้ทันที) */
export function openAtOf(gift) {
  const schedule = gift && gift.schedule;
  return isObject(schedule) && isOffsetIso(schedule.openAt) ? Date.parse(schedule.openAt) : null;
}

/** ยังไม่ถึงเวลาเปิด */
export function isLocked(gift, now) {
  const at = openAtOf(gift);
  return at !== null && now < at;
}

/**
 * เวลาที่เหลือ — คำนวณจาก now ที่ส่งมาทุกครั้ง (ไม่สะสม) / ปัดวินาทีขึ้น: เหลือ 0.2 วิ = แสดง 00:00:01 จนถึงเวลาพอดี
 * @param {number} openAt ms
 * @param {number} now ms
 * @returns {{ done: boolean, days: number, hours: number, minutes: number, seconds: number, totalSeconds: number, totalMinutes: number }}
 *   totalMinutes = นาทีที่เหลือ (ปัดขึ้น) — ใช้ประกาศให้ screen reader ทุก 1 นาที
 */
export function countdown(openAt, now) {
  const remaining = openAt - now;
  if (!(remaining > 0)) return { done: true, days: 0, hours: 0, minutes: 0, seconds: 0, totalSeconds: 0, totalMinutes: 0 };
  const totalSeconds = Math.ceil(remaining / 1000);
  return {
    done: false,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor(totalSeconds / 3600) % 24,
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
    totalSeconds,
    totalMinutes: Math.ceil(remaining / MINUTE)
  };
}

/** พรุ่งนี้ เวลา hour:00 ตามเวลาท้องถิ่น */
export function tomorrowAt(now, hour) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, 0, 0, 0);
}

/**
 * วันของเทศกาลที่จะถึงครั้งถัดไป เวลา 00:00 ท้องถิ่น — ถ้าปีนี้ผ่านไปแล้ว (หรือเหลือไม่ถึงเวลาขั้นต่ำ) ใช้ปีหน้า
 * @param {Date} now @param {number} month 1–12 @param {number} day
 */
export function nextAnnual(now, month, day) {
  const at = new Date(now.getFullYear(), month - 1, day, 0, 0, 0, 0);
  if (at.getTime() < now.getTime() + SCHEDULE.minLeadMinutes * MINUTE) at.setFullYear(at.getFullYear() + 1);
  return at;
}
