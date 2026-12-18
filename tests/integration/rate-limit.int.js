/* D5 integration: rate limit ต่อ IP ของ Edge Function บน Supabase dev จริง (migration 0004)
 * - send-reply เกิน SHARE.rateLimit.sendReply ครั้ง/นาที → 429 rate_limited + retryAfter + header CORS (หน้าผู้รับอ่าน error ได้)
 * - open-gift เกิน SHARE.rateLimit.openGift ครั้ง/นาที → 429 เหมือนกัน / นับแยกกันต่อ function
 * - เพดานตรวจก่อน token → ใช้ token มั่ว (404) นับได้โดยไม่ต้องสร้างของขวัญ / ไม่มีข้อมูลผู้ใช้ที่ต้องเก็บกวาด
 * - anon เรียก rate_limit_hit ตรงไม่ได้ (service_role เท่านั้น)
 * ทุกครั้งที่เรียกมาจาก IP เดียว (เครื่อง test) → เริ่มที่นาทีใหม่ และจบด้วยการรอนาทีใหม่ ไม่ให้ไฟล์ถัดไปโดนเพดานค้าง
 * ตรวจว่า DB ไม่มี IP ดิบ: ด้วยมือผ่าน execute_sql (SHARING.md "rate limit") — ตาราง app.* ไม่เปิดผ่าน API
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SHARE } from '../../src/config.js';
import { newShareToken } from '../../src/core/share-token.js';
import { ALLOWED_ORIGIN, anonClient, callFunction, nextRateWindow } from './helpers.js';

/** ยิง n ครั้งพร้อมกันทีละ batch (ให้จบในนาทีเดียวกัน) → สถานะทั้งหมด */
async function burst(name, n, extra = {}) {
  const out = [];
  for (let i = 0; i < n; i += 10) {
    const batch = Array.from({ length: Math.min(10, n - i) }, () => callFunction(name, { token: newShareToken(), ...extra }));
    out.push(...(await Promise.all(batch)));
  }
  return out;
}

function assertLimited(res, name) {
  assert.equal(res.status, 429, name);
  assert.equal(res.json.error, 'rate_limited', name);
  assert.ok(Number.isInteger(res.json.retryAfter) && res.json.retryAfter >= 1 && res.json.retryAfter <= 60, String(res.json.retryAfter));
  assert.equal(res.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN, 'คำตอบ 429 ต้องมี CORS ไม่งั้นหน้าผู้รับอ่าน error ไม่ได้');
}

before(() => nextRateWindow());
after(() => nextRateWindow());

describe('0004: rate limit ต่อ IP (นาทีเดียวกัน)', () => {
  it(`send-reply: ${SHARE.rateLimit.sendReply} ครั้งแรกผ่านถึงขั้นตรวจ token (404) / ครั้งถัดไป → 429 rate_limited`, async () => {
    const first = await burst('send-reply', SHARE.rateLimit.sendReply, { reaction: 'love' });
    assert.deepEqual(first.map((r) => r.status), Array(SHARE.rateLimit.sendReply).fill(404));
    assertLimited(await callFunction('send-reply', { token: newShareToken(), reaction: 'love' }), 'send-reply');
  });

  it('นับแยกต่อ function: send-reply เต็มแล้ว open-gift ยังใช้ได้ / open-gift เกินเพดาน → 429', async () => {
    const first = await burst('open-gift', SHARE.rateLimit.openGift, { peek: true });
    assert.deepEqual(first.map((r) => r.status), Array(SHARE.rateLimit.openGift).fill(404));
    assertLimited(await callFunction('open-gift', { token: newShareToken(), peek: true }), 'open-gift');
  });

  it('origin อื่นได้ 403 ก่อนถึงเพดาน (ไม่นับ และไม่บอกว่าโดนจำกัด)', async () => {
    const res = await callFunction('open-gift', { token: newShareToken() }, { origin: 'https://evil.example' });
    assert.equal(res.status, 403);
  });
});

describe('0004: สิทธิ์', () => {
  it('anon เรียก rate_limit_hit ตรงไม่ได้', async () => {
    const { error } = await anonClient().rpc('rate_limit_hit', { p_bucket: 'open-gift', p_ip: '1.2.3.4', p_limit: 1 });
    assert.ok(error, 'anon ต้องเรียกไม่ได้');
  });
});
