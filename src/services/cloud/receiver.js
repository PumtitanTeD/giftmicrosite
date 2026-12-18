/* receiver.js — หน้าผู้รับเรียก Edge Function ด้วย fetch ล้วน (D4) — ไม่โหลด supabase-js ไม่มี key ไม่มี session
 *
 * - open(token, { peek }) → open-gift: peek = ข้อมูลหน้ากล่อง (ไม่นับว่าเปิด) / ไม่ peek = เนื้อหา + signed URL ของรูป (นับว่าเปิด)
 *   คืนค่าจาก server + clockOffset (ms ที่บวกกับ Date.now() แล้วเป็นเวลา server — core/share.js clockOffset)
 * - reply(token, reaction, text) → send-reply → { remaining }
 * - image(url) → Blob ของรูปจาก signed URL
 * token อยู่ใน body ของ POST เท่านั้น (ไม่อยู่ใน URL) / ไม่มี console.log ใดๆ ในไฟล์นี้ — token ห้ามอยู่ใน log ฝั่ง client
 * request ทุกตัว: no-referrer, ไม่ส่ง cookie, ไม่ cache
 * error ทุกตัวเป็น AppError:
 *   ต่อไม่ได้ / server ล่ม (5xx) → cloud/offline · 404 → link/not-found (ไม่บอกว่ากรณีไหน) · 429 → reply/limit | reply/too-soon | cloud/rate-limited (D5) · อื่นๆ → cloud/failed
 */
import { CLOUD } from '../../config.js';
import { AppError, ErrorCode } from '../../core/errors.js';
import { clockOffset } from '../../core/share.js';

const REQUEST = Object.freeze({ referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });

/**
 * @param {{ url: string, fetchImpl?: typeof fetch, now?: () => number }} deps url = URL ของโปรเจกต์ Supabase (CLOUD.environments.<env>.url)
 */
export function createReceiverApi({ url, fetchImpl = (...args) => globalThis.fetch(...args), now = () => Date.now() }) {
  async function call(name, body) {
    let response;
    try {
      response = await fetchImpl(`${url}/functions/v1/${name}`, {
        ...REQUEST,
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (err) {
      throw new AppError(ErrorCode.CloudOffline, { cause: err });
    }
    let json = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }
    if (response.ok && json && typeof json === 'object') return json;
    const code = json && typeof json.error === 'string' ? json.error : '';
    if (response.status === 404) throw new AppError(ErrorCode.LinkNotFound);
    if (response.status === 429 && code === 'rate_limited') throw new AppError(ErrorCode.RateLimited); // D5: ต่อ IP (0004)
    if (response.status === 429) throw new AppError(code === 'reply_limit' ? ErrorCode.ReplyLimit : ErrorCode.ReplyTooSoon);
    if (response.status >= 500) throw new AppError(ErrorCode.CloudOffline, { details: { status: response.status } });
    throw new AppError(ErrorCode.CloudFailed, { details: { status: response.status } });
  }

  return {
    /** @returns {Promise<Record<string, any> & { clockOffset: number }>} */
    async open(token, { peek = false } = {}) {
      const sentAt = now();
      const result = await call(CLOUD.functions.openGift, peek ? { token, peek: true } : { token });
      return { ...result, clockOffset: clockOffset(result.serverNow, sentAt, now()) };
    },

    /** @returns {Promise<{ remaining: number }>} */
    async reply(token, reaction, text) {
      const result = await call(CLOUD.functions.sendReply, text ? { token, reaction, text } : { token, reaction });
      return { remaining: Number.isInteger(result.remaining) ? result.remaining : 0 };
    },

    /** รูปจาก signed URL — โหลดไม่ได้ (URL หมดอายุ / เน็ตหลุด) = cloud/offline */
    async image(signedUrl) {
      let response;
      try {
        response = await fetchImpl(signedUrl, REQUEST);
      } catch (err) {
        throw new AppError(ErrorCode.CloudOffline, { cause: err });
      }
      if (!response.ok) throw new AppError(ErrorCode.CloudOffline, { details: { status: response.status } });
      return response.blob();
    }
  };
}
