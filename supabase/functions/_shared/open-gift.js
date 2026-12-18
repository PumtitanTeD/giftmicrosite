// open-gift.js — ตรรกะของ Edge Function "open-gift" (D1 — ไม่ผูกกับ Deno จึง test ด้วย node ได้)
//
// POST { token, peek? }
//   → sha256 → หา share ที่ยังไม่ปิดและยังไม่หมดอายุ (เวลา server)
//   peek: true (หน้าผู้รับเรียกตอนโหลด — ก่อนผู้รับแตะกล่อง) → 200 { locked, openAt, serverNow, recipient, sender, theme, packaging } เสมอ
//                                     ไม่มีเนื้อหา/รูป และไม่นับว่าเปิด — กันแอปแชทที่รัน JS ตอนทำ preview ลิงก์ (SHARING.md "ภัยคุกคาม")
//   ไม่พบ / หมดอายุ / ปิดแล้ว / token ผิดรูปแบบ → 404 { error: 'not_found' } แบบเดียวกันทุกกรณี
//   ยังไม่ถึง openAt (เวลา server)  → 200 { locked: true, openAt, serverNow, recipient, sender, theme, packaging }
//                                     ไม่มีข้อความ ของขวัญ รูป หรือ URL ใดๆ — และไม่นับว่าเปิดแล้ว
//   ถึงเวลาแล้ว                       → 200 { locked: false, serverNow, gift, assets: { [assetId]: { kind, url, width, height } }, expiresIn }
//                                     signed URL อายุ SERVER_CONFIG.signedUrlSeconds + บันทึก first_opened_at / open_count
// ผู้รับเห็นของขวัญเวอร์ชันล่าสุดเสมอ (ผู้ส่งแก้หลังแชร์ได้ — DECISIONS ข้อ 40)
// serverNow (D4) = now() ของ DB ตอนตอบ — หน้าผู้รับคำนวณ offset ของนาฬิกาเครื่องแล้วนับถอยหลังตามเวลา server (ไม่เชื่อนาฬิกาเครื่อง)
//
// deps.db (supabase/functions/_shared/db.js ต่อของจริง / test ใช้ของจำลอง):
//   findShare(hashHex) → { shareId, giftId, firstOpenedAt, doc, serverNow } | null   (เฉพาะที่ยังไม่ปิด + ยังไม่หมดอายุ)
//   listAssets(giftId) → [{ id, kind, storagePath, width, height }]
//   signUrls(paths, seconds) → { [path]: url }
//   recordOpen(shareId) → void
//   rateLimitHit(bucket, ip, limit) → { allowed, retryAfter? }   (D5 — 0004: เกิน SERVER_CONFIG.rateLimit.openGift ครั้ง/นาที/IP → 429 rate_limited)
// deps.log(event, fields) — ห้ามส่ง token (มีแค่ tag 8 ตัวแรกของ hash)

import { SERVER_CONFIG } from './config.js';
import { guard, json, notFound, readJson } from './http.js';
import { rateLimited } from './rate-limit.js';
import { lockState } from './schedule.js';
import { hashToken, tokenTag } from './token.js';

const nameOf = (person) => (person && typeof person === 'object' && typeof person.name === 'string' ? person.name : '');

/** ข้อมูลที่หน้าล็อกต้องใช้วาดกล่อง/ซอง + นับถอยหลัง เท่านั้น */
function lockedView(doc, openAt, locked, serverNow) {
  return {
    locked,
    openAt,
    serverNow,
    recipient: nameOf(doc.recipient),
    sender: nameOf(doc.sender),
    theme: typeof doc.theme === 'string' ? doc.theme : null,
    packaging: doc.packaging && typeof doc.packaging === 'object' && !Array.isArray(doc.packaging) ? doc.packaging : null
  };
}

/**
 * @param {Request} request
 * @param {{ origins: readonly string[], db: object, log: (event: string, fields?: object) => void }} deps
 * @returns {Promise<Response>}
 */
export async function handleOpenGift(request, { origins, db, log }) {
  const gate = guard(request, origins);
  if (gate.response) return gate.response;
  const { origin } = gate;
  try {
    const limited = await rateLimited(request, { db, log }, 'open-gift', SERVER_CONFIG.rateLimit.openGift, origin);
    if (limited) return limited;
    const body = await readJson(request);
    const hash = body ? await hashToken(body.token) : null;
    if (!hash) {
      log('open.bad_request');
      return notFound(origin);
    }
    const share = await db.findShare(hash);
    if (!share) {
      log('open.not_found', { tag: tokenTag(hash) });
      return notFound(origin);
    }
    const nowMs = Date.parse(share.serverNow);
    const serverNow = new Date(nowMs).toISOString();
    const state = lockState(share.doc, nowMs, share.firstOpenedAt);
    if (state.locked || body.peek === true) {
      log(state.locked ? 'open.locked' : 'open.peek', { tag: tokenTag(hash) });
      return json(200, lockedView(share.doc, state.openAt, state.locked, serverNow), origin);
    }
    const assets = await db.listAssets(share.giftId);
    const urls = assets.length ? await db.signUrls(assets.map((a) => a.storagePath), SERVER_CONFIG.signedUrlSeconds) : {};
    const out = {};
    for (const asset of assets) {
      if (urls[asset.storagePath]) out[asset.id] = { kind: asset.kind, url: urls[asset.storagePath], width: asset.width ?? null, height: asset.height ?? null };
    }
    await db.recordOpen(share.shareId);
    log('open.ok', { tag: tokenTag(hash), assets: assets.length });
    return json(200, { locked: false, serverNow, gift: share.doc, assets: out, expiresIn: SERVER_CONFIG.signedUrlSeconds }, origin);
  } catch (err) {
    log('open.error', { message: err && err.message ? String(err.message).slice(0, 200) : 'unknown' });
    return json(500, { error: 'server' }, origin);
  }
}
