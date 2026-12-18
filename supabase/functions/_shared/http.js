// http.js — CORS + JSON response + อ่าน body อย่างจำกัดขนาด (D1 / D2)
//
// CORS: ตอบเฉพาะ origin ในรายการที่ resolveOrigins() คืน — origin อื่นหรือไม่มี Origin = 403 ไม่มี header CORS
// ทุก response: no-store (ห้าม cache เนื้อหาของขวัญ / signed URL), no-referrer, nosniff

import { SERVER_CONFIG } from './config.js';

/** origin เต็มรูป: scheme + host (+ port) ไม่มี path / wildcard */
const ORIGIN = /^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/;

/** "a, b" → ['a', 'b'] เฉพาะค่าที่ถูกรูปแบบ */
export function parseOriginList(value) {
  if (typeof value !== 'string') return [];
  return value.split(/[\s,]+/).map((item) => item.trim()).filter((item) => ORIGIN.test(item));
}

/** environment ของ function จาก SUPABASE_URL (ระบบตั้งให้) / ไม่ตรงกับ projectUrls = null */
export function environmentOf(supabaseUrl) {
  if (typeof supabaseUrl !== 'string' || !supabaseUrl) return null;
  const url = supabaseUrl.replace(/\/+$/, '');
  const hit = Object.entries(SERVER_CONFIG.projectUrls).find(([, projectUrl]) => projectUrl && projectUrl === url);
  return hit ? hit[0] : null;
}

/**
 * origin ที่ function ยอมตอบ — secret ALLOWED_ORIGINS ชนะ / ไม่ได้ตั้ง = ตาม environment ของ SUPABASE_URL (config.js)
 * @param {{ allowedOrigins?: string | null, supabaseUrl?: string | null }} env
 * @returns {readonly string[]}
 */
export function resolveOrigins({ allowedOrigins, supabaseUrl }) {
  if (typeof allowedOrigins === 'string' && allowedOrigins.trim()) return Object.freeze(parseOriginList(allowedOrigins));
  const env = environmentOf(supabaseUrl);
  return env ? SERVER_CONFIG.origins[env] : Object.freeze([]);
}

/** origin ของ request ถ้าอยู่ในรายการ ไม่เช่นนั้น null */
export function matchOrigin(request, origins) {
  const origin = request.headers.get('origin');
  return origin && Array.isArray(origins) && origins.includes(origin) ? origin : null;
}

function baseHeaders(origin) {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    vary: 'Origin'
  });
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-methods', 'POST, OPTIONS');
    headers.set('access-control-allow-headers', 'authorization, apikey, content-type, x-client-info');
    headers.set('access-control-max-age', '600');
  }
  return headers;
}

/** @param {number} status @param {unknown} body @param {string | null} origin */
export function json(status, body, origin) {
  return new Response(JSON.stringify(body), { status, headers: baseHeaders(origin) });
}

/** ตอบ preflight / ตรวจ method + origin — คืน Response ถ้าจบที่นี่ หรือ { origin } ให้ทำต่อ */
export function guard(request, origins) {
  const origin = matchOrigin(request, origins);
  if (!origin) return { response: json(403, { error: 'forbidden' }, null) };
  if (request.method === 'OPTIONS') return { response: new Response(null, { status: 204, headers: baseHeaders(origin) }) };
  if (request.method !== 'POST') return { response: json(405, { error: 'method' }, origin) };
  return { origin };
}

/**
 * อ่าน JSON body ไม่เกิน SERVER_CONFIG.maxBodyBytes — ใหญ่เกิน / ไม่ใช่ JSON object = null
 * @param {Request} request
 * @returns {Promise<Record<string, unknown> | null>}
 */
export async function readJson(request) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > SERVER_CONFIG.maxBodyBytes) return null;
  let text;
  try {
    const buffer = await request.arrayBuffer();
    if (buffer.byteLength > SERVER_CONFIG.maxBodyBytes) return null;
    text = new TextDecoder().decode(buffer);
  } catch {
    return null;
  }
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** 404 แบบเดียวกันทุกกรณี (ไม่พบ / หมดอายุ / ปิดแล้ว / token ผิดรูปแบบ) — ไม่บอกว่าเพราะอะไร */
export const notFound = (origin) => json(404, { error: 'not_found' }, origin);
