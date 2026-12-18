/* D3 นำของขวัญในเครื่องขึ้นบัญชี (services/cloud/import.js + import-marks.js) — ในเครื่อง = memory adapter / บัญชี = cloud adapter บน Supabase จำลอง
 * ของจริงกับ Supabase dev: tests/e2e/quick/import.spec.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createGift } from '../src/core/gift.js';
import { createImporter, derivedId } from '../src/services/cloud/import.js';
import { createImportMarks, parseMarks } from '../src/services/import-marks.js';
import { createStorage } from '../src/services/storage/index.js';
import { createMemoryStore } from '../src/services/storage/preferences.js';
import { createCloudStorage } from '../src/services/storage/cloud.js';
import { createFakeSupabase } from './shared/fake-supabase.js';
import { photoInput } from './shared/storage-contract.js';

async function setup(inputs, { ownerId = 'me', local = createStorage({ adapter: 'memory' }), marks = createImportMarks(createMemoryStore()), client = createFakeSupabase({ ownerId }) } = {}) {
  const cloud = createCloudStorage({ client });
  const gifts = [];
  for (const input of inputs) {
    const { gift, assets } = createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี', ...input });
    await local.gifts.save(gift, assets);
    gifts.push(gift);
  }
  const importer = createImporter({ local, cloud, marks, accountId: ownerId });
  return { local, client, cloud, marks, importer, gifts };
}

describe('นำขึ้นบัญชี', () => {
  it('ทีละชิ้นพร้อมรูป + รูปย่อ → บน cloud ครบ → ป้าย "นำขึ้นแล้ว" / ของในเครื่องไม่ถูกลบ / ความคืบหน้า i/n', async () => {
    const { local, client, cloud, marks, importer, gifts } = await setup([{ recipientName: 'หนึ่ง', photo: photoInput(1, { thumb: true }) }, { recipientName: 'สอง' }]);
    const { pending } = await importer.plan();
    const progress = [];
    const result = await importer.run(pending, (i, n) => progress.push(`${i}/${n}`));
    assert.deepEqual(progress, ['1/2', '2/2']);
    assert.deepEqual(result.failed, []);
    assert.equal(result.stopped, null);
    assert.deepEqual(result.done.sort(), gifts.map((g) => g.id).sort());
    for (const gift of gifts) assert.deepEqual(await cloud.gifts.get(gift.id), await local.gifts.get(gift.id));
    assert.equal(client.tables.gift_assets.length, 2);
    assert.equal((await local.gifts.list()).length, 2, 'ไม่ลบในเครื่องเอง');
    assert.deepEqual(marks.of('me'), Object.fromEntries(gifts.map((g) => [g.id, { id: g.id, done: true }])));
    assert.deepEqual(await importer.plan(), { pending: [], imported: (await local.gifts.list()) });
  });

  it('นำขึ้นซ้ำ (ป้ายหาย) → id เดิม ไม่เกิดของซ้ำ ไม่อัปโหลดรูปซ้ำ', async () => {
    const { client, marks, importer, gifts } = await setup([{ photo: photoInput(2, { thumb: true }) }]);
    await importer.run((await importer.plan()).pending);
    marks.unmark(gifts.map((g) => g.id));
    const uploadsBefore = client.calls.filter((c) => c === 'upload').length;
    const again = await importer.run((await importer.plan()).pending);
    assert.equal(again.done.length, 1);
    assert.equal(client.tables.gifts.length, 1);
    assert.equal(client.tables.gift_assets.length, 2);
    assert.equal(client.calls.filter((c) => c === 'upload').length, uploadsBefore, 'ไม่อัปโหลดซ้ำ');
  });

  it('บน cloud ถูกแก้แล้ว (เนื้อหาต่าง) → ไม่เขียนทับ นับว่านำขึ้นแล้ว', async () => {
    const { client, importer, gifts } = await setup([{}]);
    await importer.run((await importer.plan()).pending);
    client.tables.gifts[0].doc.recipient.name = 'แก้ในบัญชีแล้ว';
    const result = await importer.run(gifts);
    assert.deepEqual(result.done, [gifts[0].id]);
    assert.equal(client.tables.gifts[0].doc.recipient.name, 'แก้ในบัญชีแล้ว');
  });

  it('ชิ้นที่พลาด (เน็ตหลุดตอนอัปโหลด) → จดพร้อม error แล้วทำชิ้นต่อไป / ไม่ติดป้าย / ลองใหม่สำเร็จ', async () => {
    const { client, marks, importer, gifts } = await setup([{ recipientName: 'พลาด', photo: photoInput(3) }, { recipientName: 'ผ่าน' }]);
    client.failOn('upload', { name: 'TypeError', message: 'Failed to fetch' });
    const result = await importer.run((await importer.plan()).pending);
    assert.equal(result.failed.length, 1);
    assert.equal(result.failed[0].gift.recipientName, 'พลาด');
    assert.equal(result.failed[0].error.code, 'cloud/offline');
    assert.equal(result.done.length, 1);
    assert.equal(marks.of('me')[gifts[0].id], undefined);
    assert.equal(client.tables.gifts.length, 1, 'ชิ้นที่พลาดไม่ค้างครึ่งๆ บน cloud');
    const retry = await importer.run(result.failed.map((f) => f.gift));
    assert.equal(retry.done.length, 1);
    assert.equal(client.tables.gifts.length, 2);
  });

  it('เพดานเต็ม → หยุดทั้งรอบที่ชิ้นนั้น (ชิ้นหลังจากนั้นไม่ถูกลอง)', async () => {
    const { client, importer } = await setup([{ recipientName: 'ก' }, { recipientName: 'ข' }, { recipientName: 'ค' }]);
    const items = (await importer.plan()).pending;
    let tries = 0;
    const result = await importer.run(items, (i) => {
      tries = i;
      if (i === 2) client.failOn('insert:gifts', { code: 'P0001', message: 'quota/gifts' });
    });
    assert.equal(result.stopped.code, 'quota/gifts');
    assert.equal(result.done.length, 1);
    assert.equal(tries, 2);
    assert.equal((await importer.plan()).pending.length, 2);
  });

  it('อ่านกลับแล้วรูปไม่ครบ → ไม่สำเร็จ (cloud/failed) และไม่ติดป้าย', async () => {
    const { cloud, marks, importer } = await setup([{ photo: photoInput(4) }]);
    const realGet = cloud.assets.get;
    cloud.assets.get = async (id) => ({ ...(await realGet(id)), blob: new Blob([]) });
    const result = await importer.run((await importer.plan()).pending);
    assert.equal(result.failed[0].error.code, 'cloud/failed');
    assert.deepEqual(marks.of('me'), {});
  });

  it('เวลาเปิดที่ผ่านไปแล้วในเครื่อง → ขึ้นได้ไม่เปลี่ยนอะไร (ตรวจกับตัวเองเป็นของเดิม)', async () => {
    // ตั้งเวลาไว้ตอนสร้าง แล้วเวลาผ่านไป = record ในเครื่องที่ openAt อยู่ในอดีต (ใส่ตรงเพราะ save ปัจจุบันไม่ยอมเวลาในอดีต)
    const { gift } = createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี', schedule: { openAt: '2030-01-01T00:00:00Z', tz: 'Asia/Bangkok' } });
    const past = { ...gift, schedule: { openAt: '2020-01-01T00:00:00Z', tz: 'Asia/Bangkok' } };
    const local = createStorage({ adapter: 'memory', raw: { gifts: [past] } });
    const cloud = createCloudStorage({ client: createFakeSupabase({ ownerId: 'me' }) });
    const importer = createImporter({ local, cloud, marks: createImportMarks(createMemoryStore()), accountId: 'me' });
    const result = await importer.run((await importer.plan()).pending);
    assert.equal(result.done.length, 1, JSON.stringify(result.failed.map((f) => f.error.details)));
    assert.equal((await cloud.gifts.get(gift.id)).schedule.openAt, '2020-01-01T00:00:00Z');
  });

  it('ลบสำเนาในเครื่อง: เฉพาะชิ้นที่นำขึ้นบัญชีนี้แล้ว / ของในบัญชีอยู่ครบ / ป้ายถูกล้าง', async () => {
    const { local, client, marks, importer, gifts } = await setup([{ recipientName: 'ขึ้นแล้ว' }, { recipientName: 'ยังไม่ขึ้น' }, { recipientName: 'บัญชีอื่น' }]);
    await importer.run([gifts[0]].map((g) => ({ id: g.id, recipientName: 'ขึ้นแล้ว' })));
    marks.mark('other', gifts[2].id);
    assert.equal(await importer.removeImportedCopies(), 1);
    assert.deepEqual((await local.gifts.list()).map((g) => g.recipientName).sort(), ['บัญชีอื่น', 'ยังไม่ขึ้น'].sort());
    assert.equal(client.tables.gifts.length, 1);
    assert.deepEqual(marks.of('me'), {});
    assert.deepEqual(marks.of('other'), { [gifts[2].id]: { id: gifts[2].id, done: true } });
  });
});

describe('หลายบัญชีบนเครื่องเดียว (D4)', () => {
  /** เครื่องเดียว (ของในเครื่อง + ป้ายชุดเดียว) / server เดียว 2 บัญชี (RLS มองไม่เห็นของกัน แต่ id ชนกันได้) */
  async function twoAccounts(inputs) {
    const a = await setup(inputs, { ownerId: 'acc-a' });
    const b = await setup([], { ownerId: 'acc-b', local: a.local, marks: a.marks, client: a.client.asUser('acc-b') });
    return { a, b, gifts: a.gifts };
  }

  it('นำขึ้นบัญชี A แล้ว บัญชี B ยังเห็นในแถบนำขึ้น (สถานะแยกต่อบัญชี)', async () => {
    const { a, b, gifts } = await twoAccounts([{ recipientName: 'หนึ่ง' }]);
    await a.importer.run((await a.importer.plan()).pending);
    assert.equal((await a.importer.plan()).pending.length, 0);
    assert.equal((await b.importer.plan()).pending.length, 1, 'บัญชี B ยังไม่ได้นำขึ้น');
    assert.deepEqual([...a.marks.importedIds()], [gifts[0].id]);
  });

  it('id ชนกับของบัญชีอื่น → สำเนา id ใหม่ (ของขวัญ + รูป + รูปย่อ) / จำ mapping ต่อบัญชี / นำขึ้นซ้ำไม่เกิดของซ้ำ', async () => {
    const { a, b, gifts } = await twoAccounts([{ recipientName: 'มีรูป', photo: photoInput(5, { thumb: true }) }]);
    const localId = gifts[0].id;
    await a.importer.run((await a.importer.plan()).pending);
    const result = await b.importer.run((await b.importer.plan()).pending);
    assert.deepEqual(result.failed.map((f) => f.error.code), []);
    assert.deepEqual(result.done, [localId]);

    const mark = b.marks.of('acc-b')[localId];
    assert.equal(mark.done, true);
    assert.notEqual(mark.id, localId, 'สำเนาใช้ id ใหม่');
    assert.equal(mark.id, await derivedId('acc-b', localId), 'id ใหม่คำนวณซ้ำได้ (ลองใหม่ได้ id เดิม)');
    const copy = await b.cloud.gifts.get(mark.id);
    const original = await a.local.gifts.get(localId);
    const photo = (gift) => gift.blocks.find((block) => block.type === 'photo');
    assert.notEqual(photo(copy).assetId, photo(original).assetId);
    assert.notEqual(photo(copy).thumbAssetId, photo(original).thumbAssetId);
    assert.deepEqual({ ...copy, id: localId, blocks: original.blocks }, original, 'นอกจาก id เนื้อหาเหมือนเดิมทุก field');
    assert.equal((await b.cloud.assets.get(photo(copy).assetId)).blob.size, (await a.local.assets.get(photo(original).assetId)).blob.size);
    assert.deepEqual(await a.cloud.gifts.get(localId), original, 'ของบัญชี A ไม่ถูกแตะ');
    assert.equal(await b.cloud.gifts.get(localId), null, 'B มองไม่เห็นของ A');

    const rows = a.client.tables.gifts.length;
    b.marks.unmark([localId]); // ป้ายหาย → นำขึ้นซ้ำ
    const again = await b.importer.run((await b.importer.plan()).pending);
    assert.deepEqual(again.done, [localId]);
    assert.equal(a.client.tables.gifts.length, rows, 'ไม่เกิดของซ้ำ');
  });

  it('importGift (ส่งลิงก์ของของในเครื่อง): คืน id บน cloud / นำขึ้นแล้วไม่นำขึ้นซ้ำ', async () => {
    const { a, b, gifts } = await twoAccounts([{ recipientName: 'ส่งลิงก์' }]);
    const localId = gifts[0].id;
    assert.equal(await a.importer.importGift(localId), localId);
    const calls = a.client.calls.length;
    assert.equal(await a.importer.importGift(localId), localId);
    assert.ok(!a.client.calls.slice(calls).some((c) => c.startsWith('insert')), 'นำขึ้นแล้ว = ไม่เขียนซ้ำ');
    const cloudId = await b.importer.importGift(localId);
    assert.notEqual(cloudId, localId);
    assert.ok(await b.cloud.gifts.get(cloudId));
    assert.deepEqual(b.marks.of('acc-b')[localId], { id: cloudId, done: true });
  });
});

describe('ป้ายนำขึ้นแล้ว (import-marks)', () => {
  it('อ่านไม่ได้ / ค่าเสีย → ไม่มีป้าย (ไม่ error)', () => {
    const store = createMemoryStore();
    store.setItem('giftmicrosite.imported', '{broken');
    assert.deepEqual(createImportMarks(store).of('me'), {});
    store.setItem('giftmicrosite.imported', '[1,2]');
    assert.deepEqual(createImportMarks(store).of('me'), {});
    assert.deepEqual(parseMarks({ v: 2, accounts: { me: { g1: { id: 'x' }, g2: { id: 'g2', done: true } }, bad: 'x' } }), { me: { g2: { id: 'g2', done: true } } });
  });

  it('รูปแบบเดิมของ D3 { giftId: accountId } อ่านได้ = นำขึ้นบัญชีนั้นครบแล้ว / เขียนครั้งแรกเป็นรูปแบบใหม่ (D4)', () => {
    const store = createMemoryStore();
    store.setItem('giftmicrosite.imported', JSON.stringify({ g1: 'acc-a', g2: 'acc-b' }));
    const marks = createImportMarks(store);
    assert.deepEqual(marks.of('acc-a'), { g1: { id: 'g1', done: true } });
    assert.deepEqual([...marks.importedIds()].sort(), ['g1', 'g2']);
    marks.reserve('acc-a', 'g3', 'c3');
    assert.deepEqual(JSON.parse(store.getItem('giftmicrosite.imported')), { v: 2, accounts: { 'acc-a': { g1: { id: 'g1', done: true }, g3: { id: 'c3', done: false } }, 'acc-b': { g2: { id: 'g2', done: true } } } });
    assert.ok(!marks.importedIds().has('g3'), 'จองไว้ยังไม่นับว่านำขึ้นแล้ว');
  });
});
