// send-reply.js — ตรรกะของ Edge Function "send-reply" (D1 — ไม่ผูกกับ Deno จึง test ด้วย node ได้)
//
// POST { token, reaction, text? }
//   input: reaction ต้องอยู่ใน SERVER_CONFIG.reactions (= src/content/reactions.js) / text ไม่บังคับ ตัดช่องว่างหัวท้าย ≤ 200 ตัวอักษร
//          ผิด → 400 { error: 'invalid' }
//   share ไม่พบ / หมดอายุ / ปิดแล้ว / token ผิดรูปแบบ → 404 { error: 'not_found' } (แบบเดียวกับ open-gift)
//   ผู้รับยังไม่เคยเปิดเห็นของขวัญ (first_opened_at ว่าง) → 403 { error: 'not_opened' }
//   ครบ 5 ครั้งต่อลิงก์ → 429 { error: 'reply_limit' } / ห่างจากครั้งก่อนไม่ถึง 60 วินาที → 429 { error: 'too_soon', retryAfter }
//   สำเร็จ → 201 { ok: true, remaining }
// กติกา 5 ครั้ง / 60 วินาที ตัดสินใน DB (public.insert_reply ล็อกแถว share ก่อนนับ — ส่งพร้อมกันหลายครั้งก็ไม่เกิน)
// replyDecision() ด้านล่างเป็นกติกาเดียวกันในรูป JS: ใช้ใน DB จำลองของ test และเป็นสเปกของ SQL
//
// deps.db:
//   findShare(hashHex) → { shareId, giftId, firstOpenedAt, serverNow } | null
//   insertReply(shareId, reaction, text) → { status: 'ok' | 'limit' | 'too_soon' | 'not_found', count, retryAfter? }
//   rateLimitHit(bucket, ip, limit) → { allowed, retryAfter? }   (D5 — 0004: เกิน SERVER_CONFIG.rateLimit.sendReply ครั้ง/นาที/IP → 429 rate_limited)

import { SERVER_CONFIG } from './config.js';
import { guard, json, notFound, readJson } from './http.js';
import { rateLimited } from './rate-limit.js';
import { hashToken, tokenTag } from './token.js';

/** จำนวนตัวอักษรแบบเดียวกับ char_length ของ Postgres (นับ code point ไม่ใช่ UTF-16) */
export const charLength = (text) => [...text].length;

/**
 * @param {unknown} reaction
 * @param {unknown} text
 * @returns {{ reaction: string, text: string | null } | null}
 */
export function cleanReply(reaction, text) {
  if (typeof reaction !== 'string' || !SERVER_CONFIG.reactions.includes(reaction)) return null;
  if (text === undefined || text === null) return { reaction, text: null };
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (charLength(trimmed) > SERVER_CONFIG.replyTextMax) return null;
  return { reaction, text: trimmed || null };
}

/**
 * กติกาการตอบ — สเปกของ public.insert_reply (SQL)
 * @param {string[]} previous created_at ของคำตอบเดิมของลิงก์นี้ (ISO)
 * @param {number} nowMs
 * @returns {{ status: 'ok' | 'limit' | 'too_soon', retryAfter?: number }}
 */
export function replyDecision(previous, nowMs) {
  if (previous.length >= SERVER_CONFIG.replyMax) return { status: 'limit' };
  const last = previous.length ? Math.max(...previous.map((at) => Date.parse(at))) : null;
  const wait = last === null ? 0 : last + SERVER_CONFIG.replyIntervalSeconds * 1000 - nowMs;
  return wait > 0 ? { status: 'too_soon', retryAfter: Math.ceil(wait / 1000) } : { status: 'ok' };
}

/**
 * @param {Request} request
 * @param {{ origins: readonly string[], db: object, log: (event: string, fields?: object) => void }} deps
 * @returns {Promise<Response>}
 */
export async function handleSendReply(request, { origins, db, log }) {
  const gate = guard(request, origins);
  if (gate.response) return gate.response;
  const { origin } = gate;
  try {
    const limited = await rateLimited(request, { db, log }, 'send-reply', SERVER_CONFIG.rateLimit.sendReply, origin);
    if (limited) return limited;
    const body = await readJson(request);
    const hash = body ? await hashToken(body.token) : null;
    if (!hash) {
      log('reply.bad_request');
      return notFound(origin);
    }
    const reply = cleanReply(body.reaction, body.text);
    if (!reply) {
      log('reply.invalid', { tag: tokenTag(hash) });
      return json(400, { error: 'invalid' }, origin);
    }
    const share = await db.findShare(hash);
    if (!share) {
      log('reply.not_found', { tag: tokenTag(hash) });
      return notFound(origin);
    }
    if (!share.firstOpenedAt) {
      log('reply.not_opened', { tag: tokenTag(hash) });
      return json(403, { error: 'not_opened' }, origin);
    }
    const result = await db.insertReply(share.shareId, reply.reaction, reply.text);
    if (result.status === 'not_found') return notFound(origin);
    if (result.status === 'limit') {
      log('reply.limit', { tag: tokenTag(hash) });
      return json(429, { error: 'reply_limit' }, origin);
    }
    if (result.status === 'too_soon') {
      log('reply.too_soon', { tag: tokenTag(hash) });
      return json(429, { error: 'too_soon', retryAfter: result.retryAfter }, origin);
    }
    log('reply.ok', { tag: tokenTag(hash), count: result.count });
    return json(201, { ok: true, remaining: Math.max(0, SERVER_CONFIG.replyMax - result.count) }, origin);
  } catch (err) {
    log('reply.error', { message: err && err.message ? String(err.message).slice(0, 200) : 'unknown' });
    return json(500, { error: 'server' }, origin);
  }
}
