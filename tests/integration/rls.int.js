/* D2 integration: RLS + สิทธิ์ storage กับ Supabase dev จริง
 * - B อ่าน/แก้/ลบ ของขวัญ / asset / ลิงก์ / คำตอบ ของ A ไม่ได้ และสร้างของผูกกับของขวัญของ A ไม่ได้
 * - anon (publishable key ไม่ login) ทำอะไรกับตารางไม่ได้เลย และเรียก RPC ของ Edge Function ไม่ได้
 * - B อ่าน/เขียน/ลบ ไฟล์ใน folder ของ A ไม่ได้
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import { REACTIONS } from '../../src/content/reactions.js';
import {
  BUCKET, admin, anonClient, callFunction, createUser, deleteUser, imageBlob, leftovers, must, newGift, photoInput, sweepTestUsers
} from './helpers.js';

const TABLES = ['gifts', 'gift_assets', 'shares', 'replies'];
let A;
let B;
const ownerOf = {}; // ของ A ที่ใช้ทดสอบ: { giftId, assetPath, shareId, replyId }

before(async () => {
  await sweepTestUsers();
  A = await createUser('rlsa');
  B = await createUser('rlsb');
  const { gift, assets } = newGift({ photo: photoInput() });
  await A.storage.gifts.save(gift, assets);
  const share = await A.storage.shares.create(gift.id);
  // คำตอบจริง 1 รายการ (ผ่าน Edge Function เหมือนผู้รับ)
  assert.equal((await callFunction('open-gift', { token: share.token })).status, 200);
  assert.equal((await callFunction('send-reply', { token: share.token, reaction: REACTIONS[0], text: 'ขอบคุณ' })).status, 201);
  const reply = await must(admin().from('replies').select('id').eq('share_id', share.shareId).single(), 'reply');
  Object.assign(ownerOf, { giftId: gift.id, assetPath: `${A.id}/${gift.id}/${assets[0].id}`, assetId: assets[0].id, shareId: share.shareId, replyId: reply.id });
});

after(async () => {
  for (const user of [A, B]) if (user) await deleteUser(user.id);
  assert.deepEqual(await leftovers([A, B].filter(Boolean).map((u) => u.id)), []);
});

const idOf = (table) => ({ gifts: ownerOf.giftId, gift_assets: ownerOf.assetId, shares: ownerOf.shareId, replies: ownerOf.replyId })[table];

describe('B กับข้อมูลของ A (ตาราง)', () => {
  it('อ่านไม่ได้: select ตรง id ได้ว่าง ทุกตาราง', async () => {
    for (const table of TABLES) {
      const { data, error } = await B.client.from(table).select('*').eq('id', idOf(table));
      assert.equal(error, null, table);
      assert.deepEqual(data, [], table);
    }
    assert.deepEqual(await B.storage.gifts.list(), []);
    assert.equal(await B.storage.gifts.get(ownerOf.giftId), null);
    assert.deepEqual(await B.storage.shares.replies([ownerOf.giftId]), []);
  });

  it('แก้ไม่ได้: update ไม่โดนแถวใดเลย / replies ไม่มีสิทธิ์ update เลย — ข้อมูลของ A เหมือนเดิม', async () => {
    const before = await must(admin().from('gifts').select('doc, updated_at').eq('id', ownerOf.giftId).single(), 'gift');
    const gift = await B.client.from('gifts').update({ doc: { ...before.doc, recipient: { name: 'B แก้' } } }).eq('id', ownerOf.giftId).select('id');
    assert.deepEqual(gift.data, []);
    const asset = await B.client.from('gift_assets').update({ width: 1 }).eq('id', ownerOf.assetId).select('id');
    assert.deepEqual(asset.data, []);
    const share = await B.client.from('shares').update({ revoked_at: new Date().toISOString(), expires_at: '2999-01-01T00:00:00Z' }).eq('id', ownerOf.shareId).select('id');
    assert.deepEqual(share.data, []);
    const reply = await B.client.from('replies').update({ text: 'B แก้' }).eq('id', ownerOf.replyId).select('id');
    assert.ok(reply.error, 'replies ไม่มี grant update ให้ authenticated');
    const after = await must(admin().from('gifts').select('doc, updated_at').eq('id', ownerOf.giftId).single(), 'gift');
    assert.deepEqual(after, before);
    const shareRow = await must(admin().from('shares').select('revoked_at').eq('id', ownerOf.shareId).single(), 'share');
    assert.equal(shareRow.revoked_at, null);
  });

  it('ลบไม่ได้: delete ไม่โดนแถวใดเลย — ทุกแถวของ A ยังอยู่', async () => {
    for (const table of TABLES) {
      const res = await B.client.from(table).delete().eq('id', idOf(table)).select('id');
      if (table === 'replies') assert.ok(res.error, 'replies ไม่มี grant delete ให้ authenticated');
      else assert.deepEqual(res.data, [], table);
      const still = await must(admin().from(table).select('id').eq('id', idOf(table)), table);
      assert.equal(still.length, 1, table);
    }
    await B.storage.gifts.remove(ownerOf.giftId); // ผ่าน adapter ก็ไม่โดน
    assert.ok(await A.storage.gifts.get(ownerOf.giftId));
  });

  it('สร้างของผูกกับของขวัญของ A ไม่ได้: asset / ลิงก์ / ของขวัญที่ owner = A / คำตอบ', async () => {
    const asset = await B.client.from('gift_assets').insert({
      id: randomUUID(), gift_id: ownerOf.giftId, kind: 'photo', storage_path: `${B.id}/${ownerOf.giftId}/x`, bytes: 1, mime: 'image/jpeg'
    });
    assert.ok(asset.error, 'asset ของของขวัญคนอื่น');
    const share = await B.client.from('shares').insert({ gift_id: ownerOf.giftId, token_hash: '\\x' + 'ab'.repeat(32) });
    assert.ok(share.error, 'ลิงก์ของของขวัญคนอื่น');
    const { gift } = newGift();
    const forged = await B.client.from('gifts').insert({ id: gift.id, owner_id: A.id, schema_version: gift.schemaVersion, doc: gift });
    assert.ok(forged.error, 'ของขวัญที่อ้างว่าเป็นของ A');
    const reply = await B.client.from('replies').insert({ share_id: ownerOf.shareId, gift_id: ownerOf.giftId, reaction: 'love' });
    assert.ok(reply.error, 'เขียนคำตอบตรง');
    const own = await A.client.from('replies').insert({ share_id: ownerOf.shareId, gift_id: ownerOf.giftId, reaction: 'love' });
    assert.ok(own.error, 'เจ้าของก็เขียนคำตอบตรงไม่ได้ (ผ่าน send-reply เท่านั้น)');
    assert.equal((await must(admin().from('replies').select('id').eq('gift_id', ownerOf.giftId), 'replies')).length, 1);
  });

  it('เจ้าของ (A) อ่านของตัวเองได้ครบ — ยืนยันว่า test ข้างบนไม่ได้ผ่านเพราะไม่มีข้อมูล', async () => {
    for (const table of TABLES) {
      const rows = await must(A.client.from(table).select('id').eq('id', idOf(table)), table);
      assert.equal(rows.length, 1, table);
    }
    assert.equal((await A.storage.shares.replies([ownerOf.giftId])).length, 1);
  });
});

describe('B กับไฟล์ของ A (storage)', () => {
  it('อ่านไม่ได้: download / signed URL / list folder ของ A', async () => {
    const files = B.client.storage.from(BUCKET);
    assert.ok((await files.download(ownerOf.assetPath)).error, 'download');
    assert.ok((await files.createSignedUrl(ownerOf.assetPath, 60)).error, 'signed URL');
    const listed = await files.list(`${A.id}/${ownerOf.giftId}`);
    assert.deepEqual(listed.data || [], [], 'list');
  });

  it('เขียนไม่ได้: อัปโหลดเข้า folder ของ A / folder ตัวเองแต่ของขวัญของ A / ทับไฟล์ของ A', async () => {
    const files = B.client.storage.from(BUCKET);
    const blob = imageBlob(100);
    assert.ok((await files.upload(`${A.id}/${ownerOf.giftId}/${randomUUID()}`, blob, { contentType: 'image/jpeg' })).error, 'folder ของ A');
    assert.ok((await files.upload(`${B.id}/${ownerOf.giftId}/${randomUUID()}`, blob, { contentType: 'image/jpeg' })).error, 'ของขวัญของ A ใน folder ตัวเอง');
    assert.ok((await files.upload(ownerOf.assetPath, blob, { contentType: 'image/jpeg', upsert: true })).error, 'ทับไฟล์ของ A');
    const original = await must(A.client.storage.from(BUCKET).download(ownerOf.assetPath), 'A download');
    assert.equal(original.size, photoInput().bytes, 'ไฟล์ของ A ไม่ถูกทับ');
  });

  it('ลบไม่ได้: remove ไฟล์ของ A แล้วไฟล์ยังอยู่', async () => {
    await B.client.storage.from(BUCKET).remove([ownerOf.assetPath]);
    const still = await A.client.storage.from(BUCKET).download(ownerOf.assetPath);
    assert.equal(still.error, null);
  });
});

describe('anon (ไม่ login)', () => {
  it('ทุกตาราง: select / insert / update / delete ถูกปฏิเสธด้วย permission denied (ไม่ใช่แค่ได้ว่าง)', async () => {
    const anon = anonClient();
    for (const table of TABLES) {
      for (const [op, request] of [
        ['select', anon.from(table).select('*').limit(1)],
        ['insert', anon.from(table).insert({ id: randomUUID() })],
        ['update', anon.from(table).update({ created_at: new Date().toISOString() }).eq('id', idOf(table))],
        ['delete', anon.from(table).delete().eq('id', idOf(table))]
      ]) {
        const { error } = await request;
        assert.ok(error, `${op} ${table}`);
        assert.equal(error.code, '42501', `${op} ${table}: ${error.message}`);
      }
    }
  });

  it('RPC ของ Edge Function / เก็บกวาด เรียกไม่ได้ทั้ง anon และผู้ใช้ที่ login', async () => {
    const calls = [
      ['open_share', { p_token_hash: 'ab'.repeat(32) }],
      ['record_share_open', { p_share_id: ownerOf.shareId }],
      ['insert_reply', { p_share_id: ownerOf.shareId, p_reaction: 'love', p_text: null }],
      ['issue_cleanup_ticket', { p_min_age_seconds: 0, p_owner: null }],
      ['claim_cleanup_ticket', { p_ticket: randomUUID() }],
      ['list_orphan_assets', { p_min_age_seconds: 0, p_owner: null, p_limit: 10 }]
    ];
    for (const client of [anonClient(), B.client]) {
      for (const [fn, args] of calls) {
        const { error } = await client.rpc(fn, args);
        assert.ok(error, fn);
      }
    }
    const share = await must(admin().from('shares').select('open_count').eq('id', ownerOf.shareId).single(), 'share');
    assert.equal(share.open_count, 1, 'record_share_open ไม่ได้ทำงาน');
  });

  it('storage: download / signed URL / list / upload ไม่ได้', async () => {
    const files = anonClient().storage.from(BUCKET);
    assert.ok((await files.download(ownerOf.assetPath)).error, 'download');
    assert.ok((await files.createSignedUrl(ownerOf.assetPath, 60)).error, 'signed URL');
    assert.deepEqual((await files.list(A.id)).data || [], [], 'list');
    assert.ok((await files.upload(`${A.id}/${ownerOf.giftId}/${randomUUID()}`, imageBlob(10), { contentType: 'image/jpeg' })).error, 'upload');
  });
});
