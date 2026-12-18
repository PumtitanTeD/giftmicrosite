/* migrate.js — แปลงข้อมูลจาก schema เก่าเป็นปัจจุบัน (pure logic)
 *
 * นโยบาย (docs/DATA-MODEL.md): ทุกครั้งที่เปลี่ยน schema
 *   1. bump SCHEMA_VERSION ใน config.js
 *   2. เพิ่มฟังก์ชัน vN → vN+1 ลงใน MIGRATIONS
 *   3. เพิ่ม test ใน tests/migrate.test.js
 */
import { SCHEMA_VERSION } from '../config.js';
import { AppError, ErrorCode } from './errors.js';
import { BlockType, normalizeTheme, validateGift } from './gift.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** เวอร์ชันของรายการที่เก็บไว้ — v1 ใช้ field "v", v2 ขึ้นไปใช้ "schemaVersion" */
export function versionOf(record) {
  if (!isObject(record)) return null;
  if (Number.isInteger(record.schemaVersion)) return record.schemaVersion;
  if (Number.isInteger(record.v)) return record.v;
  return 1; // ข้อมูลรุ่นแรกสุดบางรายการอาจไม่มีเลขเวอร์ชัน
}

/**
 * data URL → Blob (รองรับ base64 และแบบ percent-encoded) คืน null ถ้าแปลงไม่ได้
 * @param {unknown} dataUrl
 * @returns {Blob | null}
 */
export function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = /^data:([^;,]*)((?:;[^;,]*)*),(.*)$/s.exec(dataUrl);
  if (!match) return null;
  const mime = match[1] || 'application/octet-stream';
  const isBase64 = /;base64$/i.test(match[2]);
  try {
    const binary = isBase64 ? atob(match[3]) : decodeURIComponent(match[3]);
    if (binary.length === 0) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

/**
 * v1 { v, id, to, from, message, photo (data URL | null), theme, createdAt (ms) }
 *  → v2 Gift + Asset
 * id ของ block และ asset สร้างจาก id เดิมแบบตายตัว รันซ้ำจึงได้ผลเหมือนเดิมทุกครั้ง (idempotent)
 * ขนาดรูป (width/height) ยังเป็น 0 — ชั้น service วัดจริงก่อนบันทึก
 *
 * @param {unknown} v1
 * @param {{ now?: () => Date }} [env]
 * @returns {{ gift: import('./gift.js').Gift, assets: import('./gift.js').Asset[] }}
 * @throws {AppError} migrate/invalid ถ้ารายการเสียจนแปลงไม่ได้
 */
export function migrateV1ToV2(v1, env = {}) {
  const invalid = (reason) => new AppError(ErrorCode.MigrateInvalid, { details: { reason } });
  if (!isObject(v1)) throw invalid('not-an-object');
  if (typeof v1.id !== 'string' || v1.id.length === 0) throw invalid('id');
  for (const field of ['to', 'from', 'message']) {
    if (typeof v1[field] !== 'string') throw invalid(field);
  }

  const hasTimestamp = typeof v1.createdAt === 'number' && Number.isFinite(v1.createdAt) &&
    !Number.isNaN(new Date(v1.createdAt).getTime());
  const createdAt = (hasTimestamp ? new Date(v1.createdAt) : (env.now ? env.now() : new Date())).toISOString();

  const blocks = [];
  const assets = [];
  const blob = typeof v1.photo === 'string' && v1.photo.startsWith('data:image/') ? dataUrlToBlob(v1.photo) : null;
  if (blob) {
    const assetId = v1.id + ':asset:photo';
    assets.push({
      id: assetId,
      giftId: v1.id,
      kind: 'image',
      mime: blob.type,
      width: 0,
      height: 0,
      bytes: blob.size,
      createdAt,
      blob
    });
    blocks.push({ id: v1.id + ':block:photo', type: BlockType.Photo, assetId });
  }
  blocks.push({ id: v1.id + ':block:message', type: BlockType.Message, text: v1.message.trim() });

  const gift = {
    schemaVersion: 2,
    id: v1.id,
    createdAt,
    updatedAt: createdAt,
    recipient: { name: v1.to.trim() },
    sender: { name: v1.from.trim() },
    theme: normalizeTheme(v1.theme),
    blocks
  };
  return { gift, assets };
}

/** ขั้นแปลงทีละเวอร์ชัน: key = เวอร์ชันต้นทาง, ค่า = ฟังก์ชัน (record, env) → { gift, assets } */
export const MIGRATIONS = Object.freeze({
  1: migrateV1ToV2
});

/**
 * แปลงรายการจากเวอร์ชันใดก็ได้ขึ้นมาเป็น SCHEMA_VERSION ปัจจุบัน แล้วตรวจด้วย validateGift
 * @returns {{ gift: import('./gift.js').Gift, assets: import('./gift.js').Asset[] }}
 * @throws {AppError} migrate/invalid
 */
export function migrateToCurrent(record, env = {}) {
  let version = versionOf(record);
  if (version === null || version > SCHEMA_VERSION) {
    throw new AppError(ErrorCode.MigrateInvalid, { details: { reason: 'version', version } });
  }
  let current = { gift: record, assets: [] };
  while (version < SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) throw new AppError(ErrorCode.MigrateInvalid, { details: { reason: 'no-migration', version } });
    const next = step(current.gift, env);
    current = { gift: next.gift, assets: current.assets.concat(next.assets) };
    version = versionOf(current.gift);
  }
  const issues = validateGift(current.gift);
  if (issues.length > 0) {
    throw new AppError(ErrorCode.MigrateInvalid, { details: { reason: 'validation', issues } });
  }
  return current;
}

/**
 * อ่านค่าดิบของ localStorage key เก่า (JSON ของ array)
 * @param {string | null | undefined} rawJson
 * @returns {{ status: 'none' | 'ok' | 'corrupt', items: unknown[] }}
 */
export function parseLegacyList(rawJson) {
  if (rawJson === null || rawJson === undefined || rawJson === '') return { status: 'none', items: [] };
  try {
    const parsed = JSON.parse(rawJson);
    return Array.isArray(parsed) ? { status: 'ok', items: parsed } : { status: 'corrupt', items: [] };
  } catch {
    return { status: 'corrupt', items: [] };
  }
}

/**
 * แปลงทั้งรายการ: รายการเสียถูกข้ามและนับ ไม่โยน error
 * id ซ้ำในรายการเดียวกัน นับเฉพาะตัวแรก
 * @param {unknown[]} items
 * @returns {{ converted: { gift: import('./gift.js').Gift, assets: import('./gift.js').Asset[] }[], skipped: number }}
 */
export function migrateLegacyList(items, env = {}) {
  const converted = [];
  const seen = new Set();
  let skipped = 0;
  for (const item of items) {
    try {
      const result = migrateToCurrent(item, env);
      if (seen.has(result.gift.id)) { skipped++; continue; }
      seen.add(result.gift.id);
      converted.push(result);
    } catch {
      skipped++;
    }
  }
  return { converted, skipped };
}
