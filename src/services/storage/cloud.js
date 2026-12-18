/* storage/cloud.js — adapter ของ Supabase (D1: skeleton — ยังไม่ถูกเรียกใช้ / D3 ต่อจริง)
 *
 * implement StorageService เดิม (storage/index.js) ให้ผ่าน storage contract ชุดเดียวกับ memory + IndexedDB
 * (tests/cloud-storage.test.js รันกับ Supabase client จำลอง — ตารางตาม supabase/migrations/0001_init.sql)
 * และเพิ่ม shares: สร้าง/ปิดลิงก์ลับ + อ่านคำตอบขอบคุณ
 *
 * ต่างจาก adapter ในเครื่อง:
 * - ไม่มี transaction ข้ามตารางกับ storage — ลำดับการเขียนถูกเลือกให้ผู้รับไม่เห็นสถานะครึ่งๆ:
 *   ของขวัญใหม่: แถว gift → อัปโหลดรูป → แถว asset (DB ตรวจว่าตรงกับไฟล์จริง asset/mismatch แล้วจึงเพดาน quota/bytes — D2)
 *   แก้ของขวัญเดิม: อัปโหลดรูปใหม่ → แถว asset ใหม่ → แถว gift (doc ใหม่) → ลบรูป/แถว asset ที่ไม่มีใครอ้างแล้ว
 *   ลบของขวัญ: ลบไฟล์ก่อน → ลบแถว gift (แถว asset / ลิงก์ / คำตอบหายตาม cascade) — พลาดตรงไหนแถวยังอยู่ ลบซ้ำได้
 *   ขั้นไหนพลาด: ลบสิ่งที่เพิ่งเพิ่มในรอบนี้ (best effort) แล้วโยน AppError
 *   ไฟล์ที่ยังค้าง (ลบไม่สำเร็จ / แอปปิดกลางทาง / บัญชีถูกลบ) → Edge Function cleanup-assets ลบรายวัน (เก่ากว่า 24 ชม. — CLEANUP)
 * - เขียนทับ record ที่ schemaVersion ใหม่กว่าไม่ได้ (gift/newer — DB ตรวจซ้ำด้วย trigger)
 * - version.json บอกว่า client นี้เก่าเกิน (writeGate) → บันทึกไม่ได้ (app/outdated)
 * - error ของ Supabase → AppError (cloud/offline · cloud/auth · cloud/failed · cloud/conflict · quota/* · gift/newer · schedule/passed)
 */
import { CLOUD, SCHEMA_VERSION } from '../../config.js';
import { AppError, ErrorCode, isAppError } from '../../core/errors.js';
import {
  BlockType, assertValidGift, compareNewestFirst, describeUnreadable, normalizeGift, photoAssetIds, summarizeGift
} from '../../core/gift.js';
import { hashShareToken, newShareToken } from '../../core/share-token.js';

/** message ของ trigger ใน DB (errcode P0001) = code ของ AppError ตรงตัว */
const SERVER_CODES = [ErrorCode.QuotaGifts, ErrorCode.QuotaBytes, ErrorCode.GiftNewer, ErrorCode.SchedulePassed, ErrorCode.GiftInvalid];

/**
 * error ของ supabase-js (PostgrestError / StorageError / TypeError ของ fetch) → AppError
 * @param {unknown} error
 * @returns {AppError}
 */
export function toAppError(error) {
  if (isAppError(error)) return /** @type {AppError} */ (error);
  const e = /** @type {any} */ (error) || {};
  const message = String(e.message || '');
  const known = SERVER_CODES.find((code) => message.includes(code));
  if (known) return new AppError(known, { cause: error });
  const status = Number(e.status || e.statusCode || 0);
  if (e.code === '23505') return new AppError(ErrorCode.CloudConflict, { cause: error }); // D4: id ซ้ำกับแถวของบัญชีอื่น (RLS มองไม่เห็นแต่ unique ยังชน)
  if (e.name === 'TypeError' || /fetch|network/i.test(message) || e.name === 'StorageUnknownError') return new AppError(ErrorCode.CloudOffline, { cause: error });
  if (status === 401 || status === 403 || e.code === '42501' || e.code === 'PGRST301' || /jwt|row-level security/i.test(message)) return new AppError(ErrorCode.CloudAuth, { cause: error });
  if (status === 413) return new AppError(ErrorCode.QuotaBytes, { cause: error });
  return new AppError(ErrorCode.CloudFailed, { cause: error });
}

/** { data, error } ของ supabase-js → data หรือโยน AppError */
async function run(request) {
  let result;
  try {
    result = await request;
  } catch (err) {
    throw toAppError(err);
  }
  if (result && result.error) throw toAppError(result.error);
  return result ? result.data : null;
}

/** ชนิดของ asset ตามที่ block อ้าง: assetId = photo / thumbAssetId = thumb */
function assetKinds(gift) {
  const kinds = new Map();
  for (const block of Array.isArray(gift.blocks) ? gift.blocks : []) {
    if (!block || block.type !== BlockType.Photo) continue;
    if (typeof block.assetId === 'string') kinds.set(block.assetId, 'photo');
    if (typeof block.thumbAssetId === 'string') kinds.set(block.thumbAssetId, 'thumb');
  }
  return kinds;
}

const storagePath = (ownerId, giftId, assetId) => `${ownerId}/${giftId}/${assetId}`;

/** id บน server เป็น uuid ทุกตัว (คอลัมน์ uuid) — id อื่น = ไม่มีอยู่ ไม่ต้องถาม server (ส่งไป Postgres ได้ 22P02 → cloud/failed) — พบใน D2 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isServerId = (id) => typeof id === 'string' && UUID.test(id);

/**
 * อัปโหลดรูปของ asset — ชนิดไฟล์ = asset.mime เสมอ (DB เทียบ mime ในแถวกับไฟล์จริง — asset/mismatch)
 * policy ปฏิเสธ (row-level security): ถึงขั้นนี้ session ใช้ได้แล้ว (ขั้นก่อนหน้าผ่าน) และ path เป็นของตัวเอง
 * → เหตุที่เหลือคือพื้นที่เต็ม (app.can_upload_asset — 0002) จึงเป็น quota/bytes ไม่ใช่ cloud/auth
 */
async function uploadAsset(files, path, asset) {
  const body = asset.blob.type === asset.mime ? asset.blob : new Blob([asset.blob], { type: asset.mime });
  try {
    await run(files.upload(path, body, { contentType: asset.mime, upsert: false }));
  } catch (err) {
    if (isAppError(err, ErrorCode.CloudAuth) && /row-level security/i.test(String(err.cause && err.cause.message))) {
      throw new AppError(ErrorCode.QuotaBytes, { cause: err.cause });
    }
    throw err;
  }
}

/**
 * @param {Object} deps
 * @param {any} deps.client Supabase client (vendor/supabase) หรือตัวจำลองใน test
 * @param {{ canWrite(): boolean }} [deps.writeGate] จาก services/version-check.js
 * @param {string} [deps.bucket]
 * @returns {import('./index.js').StorageService & { shares: ReturnType<typeof createShares> }}
 */
export function createCloudStorage({ client, writeGate = { canWrite: () => true }, bucket = CLOUD.bucket }) {
  const files = () => client.storage.from(bucket);
  const removeFiles = async (paths) => { if (paths.length) await run(files().remove(paths)); };
  const quietly = async (fn) => { try { await fn(); } catch { /* best effort: เก็บกวาดภายหลัง */ } };

  async function allRows() {
    return (await run(client.from('gifts').select('id, schema_version, doc').order('created_at', { ascending: false }))) || [];
  }

  /**
   * เขียนของขวัญ + asset ใหม่ (ลำดับและการเก็บกวาดตามหัวไฟล์)
   * asset ที่มีแถวบน server แล้ว (id เดียวกัน) ไม่อัปโหลดซ้ำ — asset id ไม่เคยเปลี่ยนเนื้อหา จึงลองใหม่ / นำขึ้นซ้ำได้โดยไม่เกิดของซ้ำ (D3)
   * @param {boolean} asCopy ยังไม่มีบน server → ตรวจโดยใช้ตัวมันเองเป็นของเดิม (importCopy)
   */
  async function write(gift, newAssets, asCopy) {
    if (!writeGate.canWrite()) throw new AppError(ErrorCode.AppOutdated);
    const id = gift && typeof gift === 'object' && typeof gift.id === 'string' ? gift.id : null;
    const previous = id ? await run(client.from('gifts').select('owner_id, schema_version, doc').eq('id', id).maybeSingle()) : null;
    if (previous && previous.schema_version > SCHEMA_VERSION) throw new AppError(ErrorCode.GiftNewer);
    assertValidGift(gift, newAssets, previous ? previous.doc : asCopy ? gift : null);

    const existing = previous ? (await run(client.from('gift_assets').select('id, storage_path').eq('gift_id', id))) || [] : [];
    const needed = new Set(photoAssetIds(gift));
    const provided = new Set(newAssets.map((a) => a.id));
    const missing = [...needed].filter((assetId) => !provided.has(assetId) && !existing.some((row) => row.id === assetId));
    if (missing.length) throw new AppError(ErrorCode.GiftInvalid, { details: { missingAssets: missing } });

    const row = { id, schema_version: gift.schemaVersion, doc: gift };
    const ownerId = previous
      ? previous.owner_id
      : (await run(client.from('gifts').insert(row).select('owner_id').single())).owner_id;

    // asset ใหม่: ไฟล์ก่อน → แถว (DB เทียบ bytes/mime กับไฟล์จริง แล้วตรวจเพดาน) — พลาดกลางทาง = ลบของรอบนี้ (ของขวัญใหม่ = ลบทั้งแถว gift)
    const kinds = assetKinds(gift);
    const fresh = newAssets.filter((asset) => !existing.some((r) => r.id === asset.id));
    const added = [];
    try {
      for (const asset of fresh) {
        const path = storagePath(ownerId, id, asset.id);
        await uploadAsset(files(), path, asset);
        added.push(path);
        await run(client.from('gift_assets').insert({
          id: asset.id, gift_id: id, kind: kinds.get(asset.id) || 'photo', storage_path: path,
          bytes: asset.bytes, mime: asset.mime, width: asset.width, height: asset.height
        }));
      }
      if (previous) await run(client.from('gifts').update({ schema_version: gift.schemaVersion, doc: gift }).eq('id', id));
    } catch (err) {
      await quietly(() => removeFiles(added));
      await quietly(() => run(client.from('gift_assets').delete().in('storage_path', added)));
      if (!previous) await quietly(() => run(client.from('gifts').delete().eq('id', id)));
      throw toAppError(err);
    }

    // asset ที่ไม่มี block อ้างแล้ว (เปลี่ยน/เอารูปออก) — doc ใหม่ไม่อ้างแล้ว พลาดตรงนี้ไม่ทำให้บันทึกไม่สำเร็จ
    const orphans = existing.filter((r) => !needed.has(r.id));
    if (orphans.length) {
      await quietly(() => removeFiles(orphans.map((r) => r.storage_path)));
      await quietly(() => run(client.from('gift_assets').delete().in('id', orphans.map((r) => r.id))));
    }
    return structuredClone(gift);
  }

  const gifts = {
    async list() {
      return (await allRows())
        .map((row) => normalizeGift(structuredClone(row.doc)))
        .filter(Boolean)
        .map(summarizeGift)
        .sort(compareNewestFirst);
    },

    async listUnreadable() {
      return (await allRows()).map((row) => describeUnreadable(row.doc, row.id)).filter(Boolean);
    },

    async get(id) {
      if (!isServerId(id)) return null;
      const row = await run(client.from('gifts').select('doc').eq('id', id).maybeSingle());
      return row ? normalizeGift(structuredClone(row.doc)) : null;
    },

    save(gift, newAssets = []) {
      return write(gift, newAssets, false);
    },

    /**
     * นำของขวัญในเครื่องขึ้นบัญชี (D3) — เหมือน save แต่ตรวจโดยถือว่าตัวมันเองคือของเดิม:
     * ของที่ผ่านการตรวจตอนบันทึกในเครื่องแล้ว (เช่น เวลาเปิดที่ผ่านไปแล้ว / ของที่ระบบรุ่นนี้ไม่รู้จัก) ขึ้นได้โดยไม่เปลี่ยนอะไร
     */
    importCopy(gift, assets = []) {
      return write(gift, assets, true);
    },

    async remove(id) {
      if (!isServerId(id)) return;
      const rows = (await run(client.from('gift_assets').select('storage_path').eq('gift_id', id))) || [];
      await removeFiles(rows.map((r) => r.storage_path));
      await run(client.from('gifts').delete().eq('id', id)); // แถว asset / ลิงก์ / คำตอบหายตาม (on delete cascade)
    }
  };

  const assets = {
    async get(id) {
      if (!isServerId(id)) return null;
      const row = await run(client.from('gift_assets').select('id, gift_id, storage_path, bytes, mime, width, height, created_at').eq('id', id).maybeSingle());
      if (!row) return null;
      const blob = await run(files().download(row.storage_path));
      return { id: row.id, giftId: row.gift_id, kind: 'image', mime: row.mime, width: row.width, height: row.height, bytes: row.bytes, createdAt: row.created_at, blob };
    }
  };

  return { gifts, assets, shares: createShares({ client }) };
}

/** แถว shares → ShareInfo (ไม่มี token — มีแค่สถานะ) */
const shareInfo = (r) => ({ id: r.id, giftId: r.gift_id, createdAt: r.created_at, expiresAt: r.expires_at, revokedAt: r.revoked_at, firstOpenedAt: r.first_opened_at, openCount: r.open_count });
const SHARE_COLUMNS = 'id, gift_id, created_at, expires_at, revoked_at, first_opened_at, open_count';

/**
 * ลิงก์ลับของผู้ส่ง (D4): token สร้างในเครื่อง → DB เก็บแค่ hash / token กลับมาให้ผู้เรียกครั้งเดียว (แสดงเป็นลิงก์ #fragment)
 * ลิงก์ที่ใช้ได้มีครั้งละ 1 ลิงก์ต่อของขวัญ — สร้างใหม่แล้ว DB ปิดลิงก์เดิมให้ใน transaction เดียวกัน (0003)
 * @param {{ client: any, tokenSource?: () => string }} deps
 */
export function createShares({ client, tokenSource = newShareToken }) {
  return {
    /** @returns {Promise<{ token: string, shareId: string, expiresAt: string }>} */
    async create(giftId) {
      const token = tokenSource();
      const hash = await hashShareToken(token);
      if (!hash) throw new AppError(ErrorCode.CloudFailed);
      const row = await run(client.from('shares').insert({ gift_id: giftId, token_hash: '\\x' + hash }).select('id, expires_at').single());
      return { token, shareId: row.id, expiresAt: row.expires_at };
    },

    /** ปิดลิงก์ก่อนหมดอายุ — ผู้รับเปิดแล้วได้ 404 แบบเดียวกับลิงก์ที่ไม่มี / ปิดซ้ำ = ไม่เปลี่ยนเวลาเดิม (DB) */
    async revoke(shareId) {
      await run(client.from('shares').update({ revoked_at: new Date().toISOString() }).eq('id', shareId));
    },

    /** ลิงก์ทั้งหมดของของขวัญชิ้นนี้ ใหม่สุดก่อน */
    async list(giftId) {
      const rows = (await run(client.from('shares').select(SHARE_COLUMNS).eq('gift_id', giftId).order('created_at', { ascending: false }))) || [];
      return rows.map(shareInfo);
    },

    /** คำตอบขอบคุณของของขวัญหลายชิ้น (หน้ารายการ — D4) เรียงเก่าไปใหม่ */
    async replies(giftIds) {
      if (!giftIds.length) return [];
      const rows = (await run(client.from('replies').select('gift_id, reaction, text, created_at').in('gift_id', giftIds).order('created_at', { ascending: true }))) || [];
      return rows.map((r) => ({ giftId: r.gift_id, reaction: r.reaction, text: r.text, createdAt: r.created_at }));
    },

    /** ลิงก์ + คำตอบของทุกชิ้นในบัญชี (RLS = ของตัวเองเท่านั้น) — ป้ายบนหน้ารายการ (core/share.js shareBadges) */
    async overview() {
      const [shares, replies] = await Promise.all([
        run(client.from('shares').select(SHARE_COLUMNS).order('created_at', { ascending: false })),
        run(client.from('replies').select('gift_id, reaction, text, created_at').order('created_at', { ascending: true }))
      ]);
      return {
        shares: (shares || []).map(shareInfo),
        replies: (replies || []).map((r) => ({ giftId: r.gift_id, reaction: r.reaction, text: r.text, createdAt: r.created_at }))
      };
    }
  };
}
