/* D1 cloud adapter (src/services/storage/cloud.js) กับ Supabase client จำลอง
 * - storage contract ชุดเดียวกับ memory + IndexedDB (tests/shared/storage-contract.js)
 * - ลำดับการเขียน / เก็บกวาดเมื่อพลาด / แปลง error เป็น AppError / ห้ามเขียนทับ schema ใหม่กว่า / version.json
 * - ลิงก์ลับ: DB ได้แค่ hash / ปิดลิงก์ / อ่านคำตอบ
 * (ของจริงกับ Supabase dev: tests/integration/ — npm run test:integration)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SCHEMA_VERSION } from '../src/config.js';
import { hashShareToken, isShareToken } from '../src/core/share-token.js';
import { createCloudStorage, toAppError } from '../src/services/storage/cloud.js';
import { checkVersion, createWriteGate } from '../src/services/version-check.js';
import { createFakeSupabase } from './shared/fake-supabase.js';
import { make, photoInput, storageContractCases } from './shared/storage-contract.js';

describe('storage contract: cloud (Supabase จำลอง)', () => {
  const adapter = {
    create: async () => createCloudStorage({ client: createFakeSupabase() }),
    createWithRaw: async (raw) => {
      const client = createFakeSupabase();
      client.seed(raw);
      return createCloudStorage({ client });
    }
  };
  for (const testCase of storageContractCases) {
    // id บน server เป็น uuid เสมอ — case ที่ใช้ id อื่น (localOnly) มีคู่แบบ uuid ในชุดเดียวกัน
    it(testCase.name, { skip: testCase.localOnly ? 'id ไม่ใช่ uuid — มีบน server ไม่ได้' : false }, () => testCase.run({ assert, ...adapter }));
  }
});

describe('cloud adapter: การเขียน', () => {
  it('ของขวัญใหม่: แถว gift → อัปโหลด → แถว asset (D2: DB เทียบแถวกับไฟล์จริง) / path = owner/gift/asset / ชนิด photo + thumb', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift, assets } = make({ photo: photoInput(4, { thumb: true }) });
    await storage.gifts.save(gift, assets);
    assert.deepEqual(client.calls.filter((c) => !c.startsWith('select')), ['insert:gifts', 'upload', 'insert:gift_assets', 'upload', 'insert:gift_assets']);
    const rows = client.tables.gift_assets;
    assert.deepEqual(rows.map((r) => r.kind), ['photo', 'thumb']);
    for (const row of rows) assert.equal(row.storage_path, `user-1/${gift.id}/${row.id}`);
    assert.equal(client.tables.gifts[0].schema_version, SCHEMA_VERSION);
    assert.deepEqual(client.tables.gifts[0].doc, gift);
  });

  it('อัปโหลดพลาด: ของขวัญใหม่ถูกลบทั้งหมด (แถว gift / asset / ไฟล์) + error เป็น cloud/offline', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift, assets } = make({ photo: photoInput(5, { thumb: true }) });
    client.failOn('upload', { name: 'TypeError', message: 'Failed to fetch' });
    await assert.rejects(storage.gifts.save(gift, assets), { name: 'AppError', code: 'cloud/offline' });
    assert.equal(client.tables.gifts.length, 0);
    assert.equal(client.tables.gift_assets.length, 0);
    assert.equal(client.files.size, 0);
  });

  it('แถว asset ไม่ตรงกับไฟล์จริง (asset/mismatch) → ของขวัญใหม่ถูกลบทั้งหมด รวมไฟล์ที่อัปโหลดแล้ว + cloud/failed', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift, assets } = make({ photo: photoInput(6, { thumb: true }) });
    const lying = assets.map((a, i) => (i === 1 ? { ...a, bytes: a.bytes + 1000 } : a)); // รูปย่อแจ้งขนาดเกินจริง
    await assert.rejects(storage.gifts.save(gift, lying), { name: 'AppError', code: 'cloud/failed' });
    assert.equal(client.tables.gifts.length, 0);
    assert.equal(client.tables.gift_assets.length, 0);
    assert.equal(client.files.size, 0);
  });

  it('แก้ของขวัญเดิมแล้วพลาดตอนเขียน doc: รูปใหม่ถูกลบ / doc และรูปเดิมอยู่ครบ', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const first = make({ photo: photoInput(1) });
    await storage.gifts.save(first.gift, first.assets);
    const next = make({ photo: photoInput(2) });
    const edited = { ...next.gift, id: first.gift.id, createdAt: first.gift.createdAt };
    const editedAssets = next.assets.map((a) => ({ ...a, giftId: first.gift.id }));
    client.failOn('update:gifts', { message: 'canceling statement due to statement timeout', code: '57014' });
    await assert.rejects(storage.gifts.save(edited, editedAssets), { name: 'AppError', code: 'cloud/failed' });
    assert.deepEqual(client.tables.gifts[0].doc, first.gift);
    assert.deepEqual(client.tables.gift_assets.map((r) => r.id), [first.assets[0].id]);
    assert.deepEqual([...client.files.keys()], [`user-1/${first.gift.id}/${first.assets[0].id}`]);
  });

  it('record บน server มาจาก schema ใหม่กว่า → gift/newer และไม่เขียนอะไร', async () => {
    const client = createFakeSupabase();
    const { gift } = make();
    client.seed({ gifts: [{ ...gift, schemaVersion: SCHEMA_VERSION + 1 }] });
    const storage = createCloudStorage({ client });
    await assert.rejects(storage.gifts.save(gift), { name: 'AppError', code: 'gift/newer' });
    assert.equal(client.tables.gifts[0].schema_version, SCHEMA_VERSION + 1);
    assert.deepEqual(client.calls.filter((c) => !c.startsWith('select')), []);
  });

  it('version.json บอกว่า client เก่าเกิน (minSchema) → app/outdated ก่อนแตะ server', async () => {
    const client = createFakeSupabase();
    const gate = createWriteGate();
    gate.apply(await checkVersion({ fetchImpl: async () => ({ ok: true, json: async () => ({ app: '9.0.0', minSchema: SCHEMA_VERSION + 1 }) }) }));
    const storage = createCloudStorage({ client, writeGate: gate });
    await assert.rejects(storage.gifts.save(make().gift), { name: 'AppError', code: 'app/outdated' });
    assert.deepEqual(client.calls, []);
  });

  it('remove: ลบไฟล์ก่อน แล้วลบแถว gift (asset / ลิงก์ / คำตอบหายตาม cascade)', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift, assets } = make({ photo: photoInput(3, { thumb: true }) });
    await storage.gifts.save(gift, assets);
    await storage.shares.create(gift.id);
    await storage.gifts.remove(gift.id);
    assert.equal(client.files.size, 0);
    for (const table of ['gifts', 'gift_assets', 'shares']) assert.equal(client.tables[table].length, 0, table);
  });

  it('id ที่ไม่ใช่ uuid (ไม่มีบน server แน่นอน) → get / assets.get ได้ null, remove ไม่ทำอะไร โดยไม่ถาม server (D2: Postgres ตอบ 22P02)', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    assert.equal(await storage.gifts.get('nope'), null);
    assert.equal(await storage.assets.get('nope'), null);
    await storage.gifts.remove('nope');
    assert.deepEqual(client.calls, []);
  });

  it('remove พลาดกลางทาง → แถวยังอยู่ ลบซ้ำได้จนหมด (ลบไฟล์ไม่สำเร็จ / ลบไฟล์แล้วแต่ลบแถวไม่สำเร็จ)', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift, assets } = make({ photo: photoInput(7, { thumb: true }) });
    await storage.gifts.save(gift, assets);

    client.failOn('remove', { name: 'TypeError', message: 'Failed to fetch' });
    await assert.rejects(storage.gifts.remove(gift.id), { name: 'AppError', code: 'cloud/offline' });
    assert.equal(client.tables.gifts.length, 1, 'ลบไฟล์ไม่สำเร็จ = ยังไม่แตะแถว');
    assert.equal(client.files.size, 2);

    client.failOn('delete:gifts', { message: 'canceling statement due to statement timeout', code: '57014' });
    await assert.rejects(storage.gifts.remove(gift.id), { name: 'AppError', code: 'cloud/failed' });
    assert.equal(client.files.size, 0, 'ไฟล์หายแล้ว');
    assert.equal(client.tables.gift_assets.length, 2, 'แถวยังอยู่ → รู้ว่าต้องลบไฟล์ไหนตอนลองใหม่');

    await storage.gifts.remove(gift.id);
    for (const table of ['gifts', 'gift_assets']) assert.equal(client.tables[table].length, 0, table);
  });
});

describe('cloud adapter: แปลง error ของ Supabase เป็น AppError (ผู้ใช้ไม่เห็น error ดิบ)', () => {
  const cases = [
    [{ code: 'P0001', message: 'quota/gifts' }, 'quota/gifts'],
    [{ code: 'P0001', message: 'quota/bytes' }, 'quota/bytes'],
    [{ code: 'P0001', message: 'gift/newer' }, 'gift/newer'],
    [{ code: 'P0001', message: 'schedule/passed' }, 'schedule/passed'],
    [{ name: 'TypeError', message: 'Failed to fetch' }, 'cloud/offline'],
    [{ code: '42501', message: 'new row violates row-level security policy for table "gifts"' }, 'cloud/auth'],
    [{ code: 'PGRST301', message: 'JWT expired' }, 'cloud/auth'],
    [{ statusCode: '413', message: 'Payload too large' }, 'quota/bytes'],
    [{ code: '23505', message: 'duplicate key value' }, 'cloud/conflict'], // D4: id ของบัญชีอื่น (นำขึ้นบัญชีทำสำเนา id ใหม่)
    [{ code: 'P0001', message: 'asset/mismatch' }, 'cloud/failed'],
    [null, 'cloud/failed']
  ];
  for (const [raw, code] of cases) {
    it(`${raw ? raw.message : 'null'} → ${code}`, () => {
      const err = toAppError(raw);
      assert.equal(err.name, 'AppError');
      assert.equal(err.code, code);
    });
  }

  it('อัปโหลดถูก policy ของ storage ปฏิเสธ (พื้นที่เต็ม — 0002) → quota/bytes ไม่ใช่ cloud/auth และของขวัญใหม่ไม่ค้าง', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift, assets } = make({ photo: photoInput(8) });
    client.failOn('upload', { name: 'StorageApiError', status: 403, statusCode: '403', message: 'new row violates row-level security policy' });
    await assert.rejects(storage.gifts.save(gift, assets), { name: 'AppError', code: 'quota/bytes' });
    assert.equal(client.tables.gifts.length, 0);
  });

  it('เพดานจาก trigger ระหว่างบันทึก → quota/gifts และไม่มีอะไรค้าง', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    client.failOn('insert:gifts', { code: 'P0001', message: 'quota/gifts' });
    await assert.rejects(storage.gifts.save(make().gift), { name: 'AppError', code: 'quota/gifts' });
    assert.equal(client.tables.gifts.length, 0);
  });
});

describe('ลิงก์ลับ (shares)', () => {
  it('create: token กลับมาให้ผู้เรียกครั้งเดียว / DB ได้แค่ hash (\\x + hex 64) ไม่มี token', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const { gift } = make();
    await storage.gifts.save(gift);
    const share = await storage.shares.create(gift.id);
    assert.ok(isShareToken(share.token));
    assert.equal(share.shareId, client.tables.shares[0].id);
    assert.ok(share.expiresAt);
    const stored = client.tables.shares[0];
    assert.equal(stored.token_hash, '\\x' + await hashShareToken(share.token));
    assert.ok(!JSON.stringify(client.tables).includes(share.token), 'token จริงต้องไม่อยู่ใน DB');
  });

  it('revoke / list (ไม่มี token) / replies ของหลายชิ้น', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const a = make(); const b = make();
    await storage.gifts.save(a.gift);
    await storage.gifts.save(b.gift);
    const share = await storage.shares.create(a.gift.id);
    await storage.shares.revoke(share.shareId);
    const [listed] = await storage.shares.list(a.gift.id);
    assert.ok(listed.revokedAt);
    assert.deepEqual(Object.keys(listed).sort(), ['createdAt', 'expiresAt', 'firstOpenedAt', 'giftId', 'id', 'openCount', 'revokedAt']);
    client.tables.replies.push({ id: 'r1', share_id: share.shareId, gift_id: a.gift.id, reaction: 'thanks', text: 'ขอบคุณนะ', created_at: '2026-12-01T00:00:00Z' });
    client.tables.replies.push({ id: 'r2', share_id: 'x', gift_id: 'other', reaction: 'love', text: null, created_at: '2026-12-01T00:00:01Z' });
    assert.deepEqual(await storage.shares.replies([a.gift.id, b.gift.id]), [{ giftId: a.gift.id, reaction: 'thanks', text: 'ขอบคุณนะ', createdAt: '2026-12-01T00:00:00Z' }]);
    assert.deepEqual(await storage.shares.replies([]), []);
  });
});

describe('version-check service', () => {
  it('ใช้ no-store / อ่านไม่ได้ = ไม่มีอะไรใหม่', async () => {
    const seen = [];
    const result = await checkVersion({ fetchImpl: async (url, options) => { seen.push([url, options.cache]); return { ok: true, json: async () => ({ app: '99.0.0', minSchema: 1 }) }; } });
    assert.deepEqual(seen, [['version.json', 'no-store']]);
    assert.equal(result.outdated, true);
    assert.equal(result.canWrite, true);
    assert.equal((await checkVersion({ fetchImpl: async () => { throw new TypeError('offline'); } })).outdated, false);
    assert.equal((await checkVersion({ fetchImpl: async () => ({ ok: false, status: 404 }) })).outdated, false);
  });
});
