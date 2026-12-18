/* D1 token ของลิงก์ลับ: ฝั่ง client (src/core/share-token.js) กับฝั่ง Edge Function (supabase/functions/_shared/token.js)
 * เขียนแยกกันโดยตั้งใจ — ต้องตรวจรูปแบบเหมือนกันและได้ hash เดียวกันทุกกรณี (DB เก็บ hash ที่ client คำนวณ / function คำนวณจาก token ที่ผู้รับส่งมา)
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';

import { SHARE } from '../src/config.js';
import { TOKEN_LENGTH, decodeShareToken, encodeBase64Url, hashShareToken, isShareToken, newShareToken } from '../src/core/share-token.js';
import { hashToken, parseToken, tokenTag } from '../supabase/functions/_shared/token.js';

const nodeHash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const nodeB64Url = (bytes) => Buffer.from(bytes).toString('base64url');

describe('token ของลิงก์ลับ', () => {
  it('256-bit → base64url 43 ตัวอักษร ไม่มี padding / ใช้ crypto.getRandomValues', () => {
    assert.equal(SHARE.tokenBytes, 32);
    assert.equal(TOKEN_LENGTH, 43);
    const token = newShareToken();
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(newShareToken(), token);
  });

  it('encode ตรงกับ base64url มาตรฐาน (Buffer) และ decode กลับได้ byte เดิม', () => {
    for (let i = 0; i < 200; i++) {
      const bytes = new Uint8Array(randomBytes(32));
      const token = encodeBase64Url(bytes);
      assert.equal(token, nodeB64Url(bytes));
      assert.deepEqual(decodeShareToken(token), bytes);
      assert.deepEqual(parseToken(token), bytes);
    }
  });

  it('แหล่งสุ่มผิด → error (ห้ามตกไปใช้ Math.random)', () => {
    assert.throws(() => newShareToken(() => new Uint8Array(8)));
    assert.throws(() => newShareToken(() => { throw new Error('no crypto'); }));
  });

  it('hash ฝั่ง client = ฝั่ง function = SHA-256 ของ byte ดิบ (เทียบกับ node:crypto)', async () => {
    const vectors = [new Uint8Array(32), new Uint8Array(32).fill(255), Uint8Array.from({ length: 32 }, (_, i) => i)];
    for (let i = 0; i < 50; i++) vectors.push(new Uint8Array(randomBytes(32)));
    for (const bytes of vectors) {
      const token = encodeBase64Url(bytes);
      const client = await hashShareToken(token);
      const server = await hashToken(token);
      assert.equal(client, nodeHash(bytes));
      assert.equal(server, client);
      assert.match(client, /^[0-9a-f]{64}$/);
    }
  });

  it('ค่าอ้างอิงคงที่ (ถ้าเปลี่ยนวิธี hash = ลิงก์ที่แชร์ไปแล้วเปิดไม่ได้ทั้งหมด)', async () => {
    const token = encodeBase64Url(Uint8Array.from({ length: 32 }, (_, i) => i));
    assert.equal(token, 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8');
    assert.equal(await hashShareToken(token), '630dcd2966c4336691125448bbb25b4ff412a49c732db2c8abc1b8581bd710dd');
  });

  it('รูปแบบผิดถูกปฏิเสธทั้งสองฝั่งเหมือนกัน (ยาวผิด / ตัวอักษรนอกชุด / padding / bit ท้ายไม่เป็นศูนย์ / ไม่ใช่ string)', async () => {
    const good = newShareToken();
    const lastBitsSet = good.slice(0, 42) + 'B'; // ตัวสุดท้ายเก็บ 4 bit ที่ใช้ + 2 bit ส่วนเกิน — 'B' = ส่วนเกินไม่เป็นศูนย์
    const cases = [good.slice(1), good + 'A', good.slice(0, 42) + '+', good.slice(0, 42) + '/', good.slice(0, 41) + '==', lastBitsSet, '', null, 42, { token: good }];
    for (const bad of cases) {
      assert.equal(isShareToken(bad), false, String(bad));
      assert.equal(parseToken(bad), null, String(bad));
      assert.equal(await hashShareToken(bad), null);
      assert.equal(await hashToken(bad), null);
    }
  });

  it('tag สำหรับ log สั้นและไม่ใช่ token', async () => {
    const token = newShareToken();
    const tag = tokenTag(await hashToken(token));
    assert.equal(tag.length, 8);
    assert.ok(!token.includes(tag));
  });
});
