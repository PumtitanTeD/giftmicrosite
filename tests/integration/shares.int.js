/* D4 integration: ลิงก์ลับบน Supabase dev จริง (migration 0003) + นำขึ้นบัญชีเมื่อ id ชนกับของบัญชีอื่น
 * - สร้างลิงก์ใหม่ = ลิงก์เดิมถูกปิดในคำสั่งเดียวกัน (ใช้ได้ครั้งละ 1) / ปิดซ้ำคงเวลาเดิม / เปิดกลับไม่ได้
 * - ผู้ส่งแก้ได้แค่ revoked_at + expires_at (ยืดเกิน 30 วันไม่ได้) / สร้างได้แค่ gift_id + token_hash
 * - B สร้างลิงก์ให้ของขวัญของ A ไม่ได้ และลิงก์ของ A ไม่ถูกปิดตาม (trigger ย้อนกลับพร้อมคำสั่งที่ RLS ปฏิเสธ)
 * - id ของขวัญ/asset ชนกับของบัญชีอื่น → cloud/conflict / importer ทำสำเนา id ใหม่ได้จริง (RLS มองไม่เห็นแต่ unique ชน)
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SHARE } from '../../src/config.js';
import { activeShare } from '../../src/core/share.js';
import { createImporter } from '../../src/services/cloud/import.js';
import { createImportMarks } from '../../src/services/import-marks.js';
import { createStorage } from '../../src/services/storage/index.js';
import { createMemoryStore } from '../../src/services/storage/preferences.js';
import { admin, createUser, deleteUser, leftovers, must, newGift, photoInput, sweepTestUsers } from './helpers.js';

let A;
let B;
before(async () => {
  await sweepTestUsers();
  A = await createUser('sha');
  B = await createUser('shb');
});
after(async () => {
  for (const user of [A, B]) if (user) await deleteUser(user.id);
  assert.deepEqual(await leftovers([A, B].filter(Boolean).map((u) => u.id)), []);
});

const rows = (giftId) => must(admin().from('shares').select('id, revoked_at, expires_at, created_at').eq('gift_id', giftId), 'shares');

describe('0003: ลิงก์ที่ใช้ได้ครั้งละ 1 ลิงก์', () => {
  it('สร้างลิงก์ใหม่ → ลิงก์เดิมถูกปิด / มีลิงก์ที่ใช้ได้ 1 ลิงก์เสมอ', async () => {
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    const first = await A.storage.shares.create(gift.id);
    const second = await A.storage.shares.create(gift.id);
    const list = await A.storage.shares.list(gift.id);
    assert.equal(list.length, 2);
    assert.equal(activeShare(list, Date.now()).id, second.shareId);
    assert.ok(list.find((s) => s.id === first.shareId).revokedAt);
    assert.equal((await rows(gift.id)).filter((r) => !r.revoked_at).length, 1);
  });

  it('สร้างพร้อมกัน 5 คำสั่ง → ใช้ได้ไม่เกิน 1 ลิงก์ (ล็อกต่อของขวัญ + unique index)', async () => {
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    await Promise.allSettled(Array.from({ length: 5 }, () => A.storage.shares.create(gift.id)));
    assert.equal((await rows(gift.id)).filter((r) => !r.revoked_at).length, 1);
  });

  it('ปิดซ้ำ = คงเวลาเดิม / ตั้ง revoked_at เป็น null (เปิดกลับ) ไม่มีผล', async () => {
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    const share = await A.storage.shares.create(gift.id);
    await A.storage.shares.revoke(share.shareId);
    const [once] = await rows(gift.id);
    await new Promise((r) => setTimeout(r, 50));
    await A.storage.shares.revoke(share.shareId);
    await must(A.client.from('shares').update({ revoked_at: null }).eq('id', share.shareId), 'unrevoke');
    const [after] = await rows(gift.id);
    assert.equal(after.revoked_at, once.revoked_at);
  });

  it(`ผู้ส่ง: ยืดอายุเกิน ${SHARE.expiresDays} วันไม่ได้ / ให้หมดอายุเร็วขึ้นได้ / แก้ open_count, first_opened_at, token_hash ไม่ได้ / สร้างพร้อม expires_at ไม่ได้`, async () => {
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    const share = await A.storage.shares.create(gift.id);
    const [row] = await rows(gift.id);
    const longer = await A.client.from('shares').update({ expires_at: new Date(Date.parse(row.created_at) + (SHARE.expiresDays + 1) * 86400000).toISOString() }).eq('id', share.shareId);
    assert.ok(longer.error, 'ยืดอายุ');
    const sooner = await A.client.from('shares').update({ expires_at: new Date(Date.now() + 3600000).toISOString() }).eq('id', share.shareId);
    assert.equal(sooner.error, null);
    for (const change of [{ open_count: 99 }, { first_opened_at: new Date().toISOString() }, { token_hash: '\\x' + 'cd'.repeat(32) }]) {
      const res = await A.client.from('shares').update(change).eq('id', share.shareId);
      assert.ok(res.error, JSON.stringify(Object.keys(change)));
    }
    const withExpiry = await A.client.from('shares').insert({ gift_id: gift.id, token_hash: '\\x' + 'ef'.repeat(32), expires_at: '2999-01-01T00:00:00Z' });
    assert.ok(withExpiry.error, 'กำหนด expires_at เองตอนสร้าง');
  });

  it('B สร้างลิงก์ให้ของขวัญของ A ไม่ได้ และลิงก์ของ A ยังใช้ได้ (trigger ย้อนกลับพร้อมคำสั่ง)', async () => {
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    const share = await A.storage.shares.create(gift.id);
    const forged = await B.client.from('shares').insert({ gift_id: gift.id, token_hash: '\\x' + '12'.repeat(32) });
    assert.ok(forged.error);
    const list = await rows(gift.id);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, share.shareId);
    assert.equal(list[0].revoked_at, null);
  });
});

describe('นำขึ้นบัญชีเมื่อ id ชนกับของบัญชีอื่น (แก้จาก D3)', () => {
  it('B นำขึ้นของขวัญ id เดียวกับของ A → cloud/conflict ตรง / importer ทำสำเนา id ใหม่ (ของขวัญ + รูป + รูปย่อ) ได้จริง', async () => {
    const { gift, assets } = newGift({ photo: photoInput(1500, 400) });
    await A.storage.gifts.save(gift, assets);
    await assert.rejects(B.storage.gifts.importCopy(gift, assets), (err) => err.code === 'cloud/conflict');
    assert.equal(await B.storage.gifts.get(gift.id), null, 'B มองไม่เห็นของ A');

    const local = createStorage({ adapter: 'memory' });
    await local.gifts.save(gift, assets);
    const marks = createImportMarks(createMemoryStore());
    const importer = createImporter({ local, cloud: B.storage, marks, accountId: B.id });
    const result = await importer.run((await importer.plan()).pending);
    assert.deepEqual(result.failed.map((f) => f.error.code), []);
    const cloudId = marks.of(B.id)[gift.id].id;
    assert.notEqual(cloudId, gift.id);
    const copy = await B.storage.gifts.get(cloudId);
    assert.equal(copy.recipient.name, gift.recipient.name);
    const photo = copy.blocks.find((block) => block.type === 'photo');
    assert.equal((await B.storage.assets.get(photo.assetId)).blob.size, 1500);
    assert.equal((await B.storage.assets.get(photo.thumbAssetId)).blob.size, 400);
    assert.deepEqual(await A.storage.gifts.get(gift.id), gift, 'ของ A ไม่ถูกแตะ');

    // นำขึ้นซ้ำ (ป้ายหาย) → ไม่เกิดของซ้ำ
    marks.unmark([gift.id]);
    await importer.run((await importer.plan()).pending);
    const owned = await must(admin().from('gifts').select('id').eq('owner_id', B.id), 'gifts');
    assert.deepEqual(owned.map((r) => r.id), [cloudId]);
  });
});
