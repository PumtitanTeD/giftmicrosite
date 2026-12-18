// token.js — ตรวจรูปแบบและ hash token ของลิงก์ลับฝั่ง server (D1)
// เขียนแยกจาก src/core/share-token.js โดยตั้งใจ (ใช้ atob ของ runtime) — tests/share-token.test.js ตรวจว่า hash ตรงกันทุกกรณี
//
// กติกา: token = base64url ไม่มี padding ของ 32 byte (43 ตัวอักษร) / hash = SHA-256 ของ byte ดิบ → hex ตัวเล็ก
// token จริงห้ามลง log — ใช้ tokenTag() (8 ตัวแรกของ hash) ถ้าต้องอ้างถึงใน log

import { SERVER_CONFIG } from './config.js';

const LENGTH = Math.ceil((SERVER_CONFIG.tokenBytes * 8) / 6);
const PATTERN = new RegExp('^[A-Za-z0-9_-]{' + LENGTH + '}$');

/** @param {unknown} token @returns {Uint8Array | null} */
export function parseToken(token) {
  if (typeof token !== 'string' || !PATTERN.test(token)) return null;
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (token.length % 4)) % 4);
  let binary;
  try {
    binary = atob(base64);
  } catch {
    return null;
  }
  if (binary.length !== SERVER_CONFIG.tokenBytes) return null;
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  // รูปมาตรฐานเท่านั้น: encode กลับต้องได้ token เดิม (กัน token หลายแบบที่ map ไป byte ชุดเดียวกัน)
  const again = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return again === token ? bytes : null;
}

/** @param {string} token @returns {Promise<string | null>} hex 64 ตัว / token ผิดรูปแบบ = null */
export async function hashToken(token) {
  const bytes = parseToken(token);
  if (!bytes) return null;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** ป้ายสั้นสำหรับ log (ไม่ใช่ token และย้อนกลับเป็น token ไม่ได้) */
export const tokenTag = (hashHex) => (typeof hashHex === 'string' ? hashHex.slice(0, 8) : '-');
