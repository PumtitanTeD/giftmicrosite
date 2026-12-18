/* csp.js — Content-Security-Policy ของหน้าเว็บตาม environment (D3) — pure
 *
 * index.html เก็บนโยบายพื้นฐาน (self อย่างเดียว — เปิดไฟล์ด้วย server อื่นแล้ว cloud ใช้ไม่ได้ แต่ไม่มีอะไรรั่ว)
 * dev server (scripts/dev-server.mjs) แทน content ของ meta ด้วย contentSecurityPolicy(<url ของ environment ตาม hostname>)
 * → อนุญาตเฉพาะโดเมน Supabase ของ environment ปัจจุบัน (connect-src: REST / Auth / Storage / Edge Function, img-src: signed URL)
 * prod (D5): header ของ Netlify = headerPolicy(<url ของ prod>) (netlify.toml — test ตรวจว่าตรงกัน)
 *   + scripts/build-public.mjs แทน meta ของ public/index.html ด้วย contentSecurityPolicy(<url ของ prod>)
 *   → meta = header ลบ frame-ancestors (ใช้ใน meta ไม่ได้) — สองนโยบายถูกบังคับพร้อมกัน จึงต้องไม่ขัดกัน
 */

export const BASE_CSP = "default-src 'self'; img-src 'self' blob: data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'";

/** origin ของ URL (https เท่านั้น) / ใช้ไม่ได้ = null */
export function httpsOrigin(url) {
  try {
    const parsed = new URL(String(url || ''));
    return parsed.protocol === 'https:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

/**
 * @param {string | null | undefined} cloudUrl URL ของโปรเจกต์ Supabase ของ environment นี้ (ไม่มี = นโยบายพื้นฐาน)
 * @returns {string}
 */
export function contentSecurityPolicy(cloudUrl) {
  const origin = httpsOrigin(cloudUrl);
  if (!origin) return BASE_CSP;
  return [
    "default-src 'self'",
    `img-src 'self' blob: data: ${origin}`,
    "style-src 'self'",
    "script-src 'self'",
    `connect-src 'self' ${origin}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'"
  ].join('; ');
}

/** นโยบายที่ส่งเป็น HTTP header (D5) = นโยบายของ environment + frame-ancestors 'none' (กันถูกฝังใน iframe — ใช้ได้เฉพาะใน header) */
export function headerPolicy(cloudUrl) {
  return contentSecurityPolicy(cloudUrl) + "; frame-ancestors 'none'";
}

const CSP_META = /(<meta http-equiv="Content-Security-Policy" content=")[^"]*(")/;

/** HTML → แทนนโยบายใน meta CSP (ไม่มี meta = ไม่แตะ) — dev server และ build ของ prod ใช้ร่วมกัน */
export function withCspMeta(html, policy) {
  return html.replace(CSP_META, (match, open, close) => open + policy + close);
}
