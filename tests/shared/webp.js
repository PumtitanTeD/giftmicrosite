/* อ่านขนาดและ flag ของไฟล์ WebP จาก header (ไม่ใช้ library) — ใช้ใน test ฝั่ง node */
import { readFileSync } from 'node:fs';

/**
 * @param {string} file
 * @returns {{ width: number, height: number, alpha: boolean, animated: boolean, bytes: number, buffer: Buffer }}
 */
export function readWebp(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') throw new Error(`${file}: ไม่ใช่ WebP`);
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), alpha: !!(b[20] & 0x10), animated: !!(b[20] & 0x02), bytes: b.length, buffer: b };
  }
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: !!((bits >> 28) & 1), animated: false, bytes: b.length, buffer: b };
  }
  if (chunk !== 'VP8 ') throw new Error(`${file}: chunk ${chunk} ไม่รู้จัก`);
  return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, alpha: false, animated: false, bytes: b.length, buffer: b };
}
