// rate-limit.js — จำกัดจำนวนครั้งต่อ IP ของ open-gift / send-reply (D5 — migration 0004)
//
// - IP ของผู้เรียก: cf-connecting-ip → ตัวแรกของ x-forwarded-for → x-real-ip → 'unknown' (ไม่มี = ทุกคนที่ไม่มี IP นับรวมกัน)
// - ส่ง IP ดิบให้ public.rate_limit_hit ใน DB เท่านั้น — DB hash ด้วย salt รายวันแล้วเก็บแค่ hash / ไม่ log IP (log มีแค่ชื่อเหตุการณ์)
// - เกินเพดาน → 429 { error: 'rate_limited', retryAfter } (client แสดง "มีการใช้งานถี่เกินไป ลองใหม่ในอีกสักครู่")
// - ตรวจไม่ได้ (DB พลาด) → ปล่อยผ่าน + log 'rate.error' — เพดานมีไว้กันค่าใช้จ่าย ไม่ใช่ด่านความปลอดภัย (token คือด่านจริง)

import { json } from './http.js';

/** @param {Request} request @returns {string} */
export function clientIp(request) {
  const direct = request.headers.get('cf-connecting-ip');
  if (direct && direct.trim()) return direct.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  const first = forwarded ? forwarded.split(',')[0].trim() : '';
  if (first) return first;
  const real = request.headers.get('x-real-ip');
  return real && real.trim() ? real.trim() : 'unknown';
}

/**
 * @param {Request} request
 * @param {{ db: { rateLimitHit(bucket: string, ip: string, limit: number): Promise<{ allowed: boolean, retryAfter?: number }> }, log: Function }} deps
 * @param {'open-gift' | 'send-reply'} bucket
 * @param {number} limit ครั้งต่อนาที
 * @param {string | null} origin สำหรับ header CORS ของคำตอบ 429
 * @returns {Promise<Response | null>} null = ผ่าน
 */
export async function rateLimited(request, { db, log }, bucket, limit, origin) {
  let result;
  try {
    result = await db.rateLimitHit(bucket, clientIp(request), limit);
  } catch (err) {
    log('rate.error', { bucket, message: err && err.message ? String(err.message).slice(0, 200) : 'unknown' });
    return null;
  }
  if (result && result.allowed === false) {
    log('rate.limited', { bucket });
    return json(429, { error: 'rate_limited', retryAfter: result.retryAfter || 60 }, origin);
  }
  return null;
}
