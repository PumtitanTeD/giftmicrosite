/* share-token.js — token ของลิงก์ลับ (D1 — ใช้จริงใน D4)
 *
 * - token = 32 byte สุ่ม (crypto.getRandomValues) → base64url ไม่มี padding = 43 ตัวอักษร
 * - DB เก็บเฉพาะ SHA-256 ของ **byte ดิบ** 32 byte (ไม่ใช่ของ string) → shares.token_hash bytea
 *   ฝั่ง Edge Function (supabase/functions/_shared/token.js) เขียนแยกแต่ต้องได้ hash เดียวกัน (tests/share-token.test.js)
 * - token ไม่เคยถูกส่งไป server นอกจากใน body ของ open-gift / send-reply (ไม่อยู่ใน URL ที่ server เห็น: ลิงก์ใช้ #fragment)
 *
 * crypto.subtle มีเฉพาะ secure context (https / localhost) — เปิดผ่าน IP วงแลนแบบ http จะสร้าง/ตรวจ hash ไม่ได้ (cloud ใช้ไม่ได้ในโหมดนั้นอยู่แล้ว)
 */
import { SHARE } from '../config.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** ความยาวของ token เป็นตัวอักษร: ceil(bytes * 8 / 6) */
export const TOKEN_LENGTH = Math.ceil((SHARE.tokenBytes * 8) / 6);
const TOKEN_PATTERN = new RegExp(`^[A-Za-z0-9_-]{${TOKEN_LENGTH}}$`);

/** @param {Uint8Array} bytes @returns {string} base64url ไม่มี padding */
export function encodeBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    const chars = [ALPHABET[(n >> 18) & 63], ALPHABET[(n >> 12) & 63], ALPHABET[(n >> 6) & 63], ALPHABET[n & 63]];
    out += chars.slice(0, Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6))).join('');
  }
  return out;
}

/**
 * token → byte ดิบ / รูปแบบผิด (ยาวผิด ตัวอักษรนอกชุด หรือ bit ส่วนเกินท้ายไม่เป็นศูนย์ = ไม่ใช่รูปมาตรฐาน) = null
 * @param {unknown} token
 * @returns {Uint8Array | null}
 */
export function decodeShareToken(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null;
  const bytes = new Uint8Array(SHARE.tokenBytes);
  let bits = 0; let value = 0; let index = 0;
  for (const ch of token) {
    value = (value << 6) | ALPHABET.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (index < bytes.length) bytes[index++] = (value >> bits) & 0xff;
    }
    value &= (1 << bits) - 1;
  }
  if (index !== bytes.length || value !== 0) return null; // bit ท้ายต้องเป็นศูนย์ (encode ซ้ำต้องได้ token เดิม)
  return bytes;
}

/** @param {unknown} token @returns {boolean} */
export const isShareToken = (token) => decodeShareToken(token) !== null;

/**
 * token ใหม่ — ต้องมี crypto.getRandomValues (ไม่มี = โยน error: ห้ามตกไปใช้ Math.random)
 * @param {(bytes: Uint8Array) => Uint8Array} [fill] ฉีดได้เพื่อ test
 * @returns {string}
 */
export function newShareToken(fill = (bytes) => globalThis.crypto.getRandomValues(bytes)) {
  const bytes = fill(new Uint8Array(SHARE.tokenBytes));
  if (!(bytes instanceof Uint8Array) || bytes.length !== SHARE.tokenBytes) throw new TypeError('share token: random source');
  return encodeBase64Url(bytes);
}

const toHex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * SHA-256 ของ byte ดิบของ token เป็น hex ตัวเล็ก 64 ตัว (ส่งเข้า bytea ด้วยรูป '\x' + hex) / token ผิดรูปแบบ = null
 * @param {string} token
 * @param {SubtleCrypto} [subtle]
 * @returns {Promise<string | null>}
 */
export async function hashShareToken(token, subtle = globalThis.crypto && globalThis.crypto.subtle) {
  const bytes = decodeShareToken(token);
  if (!bytes) return null;
  return toHex(await subtle.digest('SHA-256', bytes));
}
