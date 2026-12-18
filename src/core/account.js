/* account.js — ตรรกะของบัญชีผู้ส่ง + การนำของขวัญในเครื่องขึ้นบัญชี (D3) — pure: ไม่แตะ DOM / storage / network
 *
 * - profileFromUser: ชื่อที่แสดงจากข้อมูลของ Google — ไม่มีอีเมลเด็ดขาด (หน้าจอและช่อง "จาก" ห้ามมีอีเมล)
 * - devSignInAllowed: ทางเข้าของ e2e (email + password) เปิดเฉพาะ environment dev บน localhost / 127.0.0.1
 * - parseAuthReturn: query ที่ Supabase ต่อท้ายตอนกลับจาก Google (?code= / ?error=)
 * - sameGiftContent: ของขวัญสองชิ้นเนื้อหาเดียวกันไหม (ไม่สนลำดับ key — jsonb บน server เรียง key ใหม่)
 * - importPlan: ของขวัญในเครื่องชิ้นไหนรอนำขึ้น / นำขึ้นบัญชีนี้แล้ว (แยกต่อบัญชี — D4)
 * - remapGiftIds: สำเนาที่ใช้ id ใหม่ เมื่อ id ชนกับของบัญชีอื่นบน server (D4)
 */
import { ErrorCode } from './errors.js';
import { BlockType } from './gift.js';

/** hostname ที่ทางเข้าของ e2e ยอมรับ — ห้ามเพิ่ม IP วงแลนหรือโดเมนจริง */
export const DEV_SIGN_IN_HOSTS = Object.freeze(['localhost', '127.0.0.1']);

/**
 * @param {string | null} environment ชื่อ environment จาก cloudTarget (null = ไม่มี cloud)
 * @param {string} hostname location.hostname
 * @returns {boolean}
 */
export function devSignInAllowed(environment, hostname) {
  return environment === 'dev' && DEV_SIGN_IN_HOSTS.includes(String(hostname || '').toLowerCase());
}

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/**
 * @typedef {{ id: string, name: string }} Profile
 * name = ชื่อแรกจาก Google (given_name หรือคำแรกของชื่อเต็ม) — ใช้ทั้งบนหัวหน้าและเป็นค่าเริ่มต้นของช่อง "จาก"
 *        ว่างได้ (ไม่มีชื่อ / ชื่อหน้าตาเหมือนอีเมล) → UI ใช้ข้อความกลางแทน
 *
 * @param {{ id?: unknown, user_metadata?: Record<string, unknown> } | null | undefined} user ผู้ใช้ของ Supabase Auth
 * @param {number} maxName ความยาวสูงสุดของชื่อ (LIMITS.senderName)
 * @returns {Profile | null}
 */
export function profileFromUser(user, maxName) {
  if (!user || typeof user.id !== 'string' || !user.id) return null;
  const meta = user.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : {};
  const full = clean(meta.full_name) || clean(meta.name);
  const given = clean(meta.given_name) || full.split(' ')[0] || '';
  const notEmail = (text) => (text.includes('@') ? '' : text); // ชื่อที่หน้าตาเหมือนอีเมล = ไม่ใช้
  const cut = (text) => [...text].slice(0, maxName).join('');
  return { id: user.id, name: cut(notEmail(given)) };
}

/**
 * query ตอนกลับจาก Google — Supabase (PKCE) ต่อ ?code= เมื่อสำเร็จ / ?error=&error_code=&error_description= เมื่อไม่สำเร็จ
 * @param {string} search location.search
 * @returns {{ code: string | null, error: string | null, isReturn: boolean }} error = code ของ AppError
 */
export function parseAuthReturn(search) {
  const params = new URLSearchParams(String(search || ''));
  const code = params.get('code');
  const raw = params.get('error');
  let error = null;
  if (raw) {
    const detail = (params.get('error_code') || '') + ' ' + (params.get('error_description') || '');
    error = /signup|not allowed/i.test(detail) ? ErrorCode.AuthSignupClosed : ErrorCode.AuthFailed;
  }
  return { code: code || null, error, isReturn: !!(code || raw) };
}

/** search ที่ไม่มี parameter ของ OAuth (code, error, error_code, error_description, state) — คืน '' ถ้าไม่เหลืออะไร */
export function stripAuthParams(search) {
  const params = new URLSearchParams(String(search || ''));
  for (const key of ['code', 'error', 'error_code', 'error_description', 'state']) params.delete(key);
  const rest = params.toString();
  return rest ? '?' + rest : '';
}

/** เท่ากันทุกค่า ไม่สนลำดับ key ของ object (ลำดับใน array ยังสำคัญ) */
export function sameGiftContent(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((item, i) => sameGiftContent(item, b[i]));
  const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
  const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
  return keysA.length === keysB.length && keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameGiftContent(a[k], b[k]));
}

/**
 * ของขวัญในเครื่อง → รอนำขึ้น / นำขึ้นบัญชีนี้แล้ว — แยกสถานะต่อบัญชี (D4: เดิมป้ายของบัญชีอื่นนับว่านำขึ้นแล้ว → บัญชีที่สองไม่เห็นในแถบ)
 * @template {{ id: string }} T
 * @param {T[]} localGifts
 * @param {Record<string, { id: string, done: boolean }>} accountMarks ป้ายของบัญชีนี้ (services/import-marks.js) giftId ในเครื่อง → id บน cloud
 * @returns {{ pending: T[], imported: T[] }}
 */
export function importPlan(localGifts, accountMarks) {
  const pending = [];
  const imported = [];
  for (const gift of localGifts) {
    const mark = accountMarks && accountMarks[gift.id];
    if (mark && mark.done) imported.push(gift);
    else pending.push(gift);
  }
  return { pending, imported };
}

/**
 * สำเนาของของขวัญที่ใช้ id ใหม่ทั้งของขวัญและ asset (D4 — นำขึ้นบัญชีแล้ว id ชนกับของบัญชีอื่น)
 * id ใหม่มาจาก mapId (services ใช้ค่าที่ได้จาก hash ของ บัญชี + id เดิม → นำขึ้นซ้ำได้ id เดิมทุกครั้ง ไม่เกิดของซ้ำ)
 * block อื่นและ field ที่ระบบไม่รู้จักอยู่ครบ (structuredClone) — เปลี่ยนเฉพาะ gift.id, photo.assetId / thumbAssetId, asset.id / giftId
 * @param {object} gift
 * @param {{ id: string, giftId?: string }[]} assets
 * @param {(id: string) => string} mapId
 */
export function remapGiftIds(gift, assets, mapId) {
  const copy = structuredClone(gift);
  copy.id = mapId(gift.id);
  for (const block of Array.isArray(copy.blocks) ? copy.blocks : []) {
    if (!block || block.type !== BlockType.Photo) continue;
    if (typeof block.assetId === 'string') block.assetId = mapId(block.assetId);
    if (typeof block.thumbAssetId === 'string') block.thumbAssetId = mapId(block.thumbAssetId);
  }
  const copies = assets.map((asset) => ({ ...asset, id: mapId(asset.id), giftId: copy.id }));
  return { gift: copy, assets: copies };
}

/** error ที่ทำให้การนำขึ้นต้องหยุดทั้งรอบ (ชิ้นต่อไปก็ไม่ผ่าน) */
export const STOP_IMPORT_CODES = Object.freeze([ErrorCode.QuotaGifts, ErrorCode.QuotaBytes, ErrorCode.CloudAuth, ErrorCode.AppOutdated]);
