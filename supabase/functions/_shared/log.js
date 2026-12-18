// log.js — log แบบ JSON บรรทัดเดียว (D1)
// ห้ามส่ง token, ข้อความของขวัญ, ข้อความตอบ หรือ signed URL เข้ามา — handler ส่งแค่ชื่อเหตุการณ์ + tag 8 ตัวแรกของ hash + ตัวเลข
// redact() เป็นด่านสุดท้าย: ค่าใดที่หน้าตาเหมือน token (base64url 43 ตัว) หรือ URL ถูกแทนด้วย [redacted]

const TOKEN_LIKE = /[A-Za-z0-9_-]{43}/g;
const URL_LIKE = /https?:\/\/\S+/g;

export const redact = (value) => String(value).replace(URL_LIKE, '[redacted-url]').replace(TOKEN_LIKE, '[redacted]');

/** @param {string} event @param {Record<string, string | number>} [fields] */
export function log(event, fields = {}) {
  const safe = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === 'number' ? value : redact(value)]));
  console.log(JSON.stringify({ event, ...safe }));
}
