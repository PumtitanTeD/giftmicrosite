// cleanup-assets.js — ตรรกะของ Edge Function "cleanup-assets" (D2 — ไม่ผูกกับ Deno จึง test ด้วย node ได้)
//
// ลบไฟล์ใน bucket ที่ไม่มีแถว gift_assets อ้างถึง และเก่ากว่าที่ตั๋วกำหนด (ปกติ 24 ชม. = CLEANUP.orphanHours)
// ไฟล์ค้างเกิดจาก: บัญชีถูกลบ (แถวหายตาม cascade แต่ไฟล์ไม่หาย) / แอปปิดกลางทางระหว่างอัปโหลดกับเขียนแถว / ลบไฟล์ไม่สำเร็จ
//
// เรียกโดย pg_cron วันละครั้ง (app.request_cleanup() ใน 0002 → pg_net POST { ticket })
// สิทธิ์: ตั๋วใช้ครั้งเดียว (uuid สุ่มที่ DB ออกให้ อายุ 10 นาที — public.claim_cleanup_ticket) — ไม่มี secret คงที่ที่ต้องแชร์
//   ไม่มีตั๋ว / ตั๋วผิด / ใช้แล้ว / หมดอายุ → 404 / ไม่มี CORS (เรียกจาก server เท่านั้น)
//   test เรียกด้วยตั๋วที่ออกผ่าน RPC issue_cleanup_ticket (service_role) ซึ่งกำหนดอายุไฟล์ขั้นต่ำและจำกัด folder ของผู้ใช้ได้
//
// deps.db:
//   claimCleanupTicket(ticket) → { minAgeSeconds, ownerId } | null
//   listOrphans(minAgeSeconds, ownerId | null, limit) → string[] (path ใน bucket)
//   removeFiles(paths) → void
// log: จำนวนเท่านั้น (ไม่มี path — path มี id ของผู้ใช้)

import { SERVER_CONFIG } from './config.js';
import { json, readJson } from './http.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * @param {Request} request
 * @param {{ db: object, log: (event: string, fields?: object) => void }} deps
 * @returns {Promise<Response>}
 */
export async function handleCleanupAssets(request, { db, log }) {
  if (request.method !== 'POST') return json(405, { error: 'method' }, null);
  try {
    const body = await readJson(request);
    const ticket = body && typeof body.ticket === 'string' && UUID.test(body.ticket) ? body.ticket : null;
    if (!ticket) {
      log('cleanup.bad_request');
      return json(404, { error: 'not_found' }, null);
    }
    const claim = await db.claimCleanupTicket(ticket);
    if (!claim) {
      log('cleanup.not_found');
      return json(404, { error: 'not_found' }, null);
    }
    const { batch, maxRounds } = SERVER_CONFIG.cleanup;
    let removed = 0;
    let more = false;
    for (let round = 0; round < maxRounds; round++) {
      const paths = await db.listOrphans(claim.minAgeSeconds, claim.ownerId ?? null, batch);
      if (!paths.length) break;
      await db.removeFiles(paths);
      removed += paths.length;
      more = paths.length === batch && round === maxRounds - 1;
      if (paths.length < batch) break;
    }
    log('cleanup.ok', { removed, more: more ? 1 : 0 });
    return json(200, { removed, more }, null);
  } catch (err) {
    log('cleanup.error', { message: err && err.message ? String(err.message).slice(0, 200) : 'unknown' });
    return json(500, { error: 'server' }, null);
  }
}
