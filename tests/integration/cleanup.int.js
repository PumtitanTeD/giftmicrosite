/* D2 integration: ไฟล์ค้าง + Edge Function cleanup-assets บน Supabase dev
 * - ลบของขวัญผ่าน adapter = ไฟล์หายก่อน แล้วแถวหาย (ไม่มีไฟล์ค้าง)
 * - ไฟล์ที่ไม่มีแถวอ้าง (อัปโหลดแล้วแอปปิด / บัญชีถูกลบ) → cleanup-assets ลบจริง / ไฟล์ที่มีแถวอ้างไม่ถูกแตะ
 * - ไฟล์ใหม่กว่า 24 ชม. ไม่ถูกลบ (ตั๋วปกติของ cron) / ตั๋วจำกัด folder ของผู้ใช้ได้ / ตั๋วใช้ครั้งเดียว / ไม่มีตั๋ว = 404
 * test ออกตั๋วผ่าน RPC issue_cleanup_ticket (service_role) โดยตั้งอายุไฟล์ขั้นต่ำ 0 วินาทีและจำกัดเฉพาะ folder ของผู้ใช้ทดสอบ
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import {
  BUCKET, admin, callFunction, createUser, deleteUser, imageBlob, leftovers, must, newGift, photoInput, sweepTestUsers, userFiles
} from './helpers.js';

let A;
let B;
const extra = []; // ผู้ใช้ที่ถูกลบกลาง test (ตรวจว่าไม่มีอะไรค้างตอนจบ)

before(async () => {
  await sweepTestUsers();
  A = await createUser('cleana');
  B = await createUser('cleanb');
});

after(async () => {
  for (const user of [A, B]) if (user) await deleteUser(user.id);
  assert.deepEqual(await leftovers([A, B, ...extra].filter(Boolean).map((u) => u.id)), []);
});

const ticket = (minAgeSeconds, owner) => must(admin().rpc('issue_cleanup_ticket', { p_min_age_seconds: minAgeSeconds, p_owner: owner }), 'ticket');
const cleanup = (body) => callFunction('cleanup-assets', body, { origin: null });
async function orphan(user, giftId) {
  const path = `${user.id}/${giftId}/${randomUUID()}`;
  await must(user.client.storage.from(BUCKET).upload(path, imageBlob(500), { contentType: 'image/jpeg' }), 'upload orphan');
  return path;
}

describe('ลบของขวัญ', () => {
  it('adapter remove: ไฟล์รูป + รูปย่อหายจาก storage แล้วแถว gift / asset / ลิงก์หายตาม', async () => {
    const { gift, assets } = newGift({ photo: photoInput() });
    await A.storage.gifts.save(gift, assets);
    await A.storage.shares.create(gift.id);
    assert.equal((await userFiles(A.id)).length, 2);
    await A.storage.gifts.remove(gift.id);
    assert.deepEqual(await userFiles(A.id), []);
    for (const table of ['gifts', 'gift_assets', 'shares']) {
      const rows = await must(admin().from(table).select('id').eq(table === 'gifts' ? 'id' : 'gift_id', gift.id), table);
      assert.equal(rows.length, 0, table);
    }
  });
});

describe('cleanup-assets', () => {
  let keep; // ของขวัญของ A ที่มีรูปอ้างอยู่
  before(async () => {
    const { gift, assets } = newGift({ photo: photoInput() });
    await A.storage.gifts.save(gift, assets);
    keep = { gift, paths: assets.map((a) => `${A.id}/${gift.id}/${a.id}`) };
  });

  it('ไม่มีตั๋ว / ตั๋วผิดรูปแบบ / ตั๋วที่ไม่มีอยู่ → 404 / GET → 405 / ไม่มี header CORS', async () => {
    for (const body of [{}, { ticket: 'x' }, { ticket: randomUUID() }]) {
      const res = await cleanup(body);
      assert.equal(res.status, 404, JSON.stringify(body));
      assert.deepEqual(res.json, { error: 'not_found' });
    }
    assert.equal((await callFunction('cleanup-assets', null, { method: 'GET', origin: null })).status, 405);
    const fromSite = await cleanup({ ticket: randomUUID() });
    assert.equal(fromSite.headers.get('access-control-allow-origin'), null);
  });

  it('ตั๋วปกติ (24 ชม.): ไฟล์ค้างที่เพิ่งเกิดยังไม่ถูกลบ (กันไฟล์ที่กำลังอัปโหลดก่อนเขียนแถว)', async () => {
    const path = await orphan(A, keep.gift.id);
    const res = await cleanup({ ticket: await ticket(null, A.id) });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { removed: 0, more: false });
    assert.ok((await userFiles(A.id)).includes(path));
  });

  it('ลบไฟล์ค้างของผู้ใช้ตามตั๋วจริง / ไฟล์ที่มีแถวอ้างไม่ถูกแตะ / folder ของผู้ใช้อื่นไม่ถูกแตะ / ตั๋วใช้ซ้ำไม่ได้', async () => {
    const { gift } = newGift();
    await B.storage.gifts.save(gift);
    const otherUser = await orphan(B, gift.id);
    const t = await ticket(0, A.id);
    const res = await cleanup({ ticket: t });
    assert.equal(res.status, 200);
    assert.equal(res.json.removed, 1, 'ไฟล์ค้างจาก test ก่อนหน้า');
    assert.deepEqual((await userFiles(A.id)).sort(), [...keep.paths].sort());
    assert.ok((await userFiles(B.id)).includes(otherUser), 'ตั๋วของ A ไม่แตะ folder ของ B');
    assert.equal((await cleanup({ ticket: t })).status, 404, 'ตั๋วใช้แล้ว');
    const opened = await A.storage.assets.get(keep.gift.blocks.find((b) => b.type === 'photo').assetId);
    assert.equal(opened.blob.size, photoInput().bytes, 'รูปที่ใช้อยู่โหลดได้');
  });

  it('บัญชีถูกลบ: แถวหายตาม cascade แต่ไฟล์ค้าง → cleanup-assets ลบให้', async () => {
    const C = await createUser('cleanc');
    extra.push(C);
    const { gift, assets } = newGift({ photo: photoInput() });
    await C.storage.gifts.save(gift, assets);
    await must(admin().auth.admin.deleteUser(C.id), 'deleteUser (ไม่ลบไฟล์ก่อน)');
    assert.equal((await must(admin().from('gift_assets').select('id').eq('owner_id', C.id), 'rows')).length, 0);
    assert.equal((await userFiles(C.id)).length, 2, 'ไฟล์ค้าง');
    const res = await cleanup({ ticket: await ticket(0, C.id) });
    assert.deepEqual(res.json, { removed: 2, more: false });
    assert.deepEqual(await userFiles(C.id), []);
  });
});
