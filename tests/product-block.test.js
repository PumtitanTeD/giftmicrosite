/* block ชนิด 'product' — เพิ่มแบบ additive ใน schema v2 (ไม่ bump เวอร์ชัน ดู docs/DATA-MODEL.md) */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SCHEMA_VERSION } from '../src/config.js';
import { createGift, normalizeGift, summarizeGift, validateGift } from '../src/core/gift.js';
import { migrateToCurrent } from '../src/core/migrate.js';
import { createStorage } from '../src/services/storage/index.js';

const NOW = () => new Date('2026-11-14T03:00:00.000Z');
function counterIds() { let n = 0; return () => 'id-' + (++n); }
const env = () => ({ newId: counterIds(), now: NOW });
const base = { recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี' };
const fields = (issues) => issues.map((i) => i.code + ':' + i.field).sort();

function photoInput() {
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
  return { blob, mime: 'image/jpeg', width: 10, height: 20, bytes: blob.size };
}

describe('createGift + product', () => {
  it('ไม่ใส่ดอกไม้ (ไม่ส่ง / null / ว่าง) → ไม่มี block product เหมือนของขวัญก่อน S6 ทุกประการ', () => {
    const before = createGift(base, env()).gift;
    for (const productId of [undefined, null, '']) {
      const { gift } = createGift({ ...base, productId }, env());
      assert.deepEqual(gift, before, String(productId));
      assert.deepEqual(gift.blocks.map((b) => b.type), ['message']);
    }
  });

  it('ใส่ดอกไม้ → block product มาก่อนข้อความ', () => {
    const { gift, assets } = createGift({ ...base, productId: 'sunflower' }, env());
    assert.deepEqual(gift.blocks, [
      { id: 'id-2', type: 'product', productId: 'sunflower' },
      { id: 'id-3', type: 'message', text: 'สวัสดี' }
    ]);
    assert.deepEqual(assets, [], 'สินค้าไม่สร้าง asset (ภาพมาจากแคตตาล็อก)');
    assert.deepEqual(validateGift(gift), []);
  });

  it('ดอกไม้ + รูป + ข้อความ พร้อมกัน: ลำดับการแสดงผล = สินค้า → รูป → ข้อความ', () => {
    const { gift, assets } = createGift({ ...base, productId: 'rose-red', photo: photoInput() }, env());
    assert.deepEqual(gift.blocks.map((b) => b.type), ['product', 'photo', 'message']);
    assert.equal(assets.length, 1);
    assert.deepEqual(validateGift(gift), []);
  });

  it('schema ยังเป็นเวอร์ชันเดิม (เพิ่มแบบ additive ไม่ bump)', () => {
    assert.equal(SCHEMA_VERSION, 2);
    assert.equal(createGift({ ...base, productId: 'tulip-mix' }, env()).gift.schemaVersion, 2);
  });
});

describe('validateGift + product', () => {
  const withBlocks = (blocks) => ({ ...createGift(base, env()).gift, blocks });
  const message = { id: 'm', type: 'message', text: 'x' };

  it('สินค้าทุกตัวในแคตตาล็อกผ่าน', () => {
    for (const productId of ['rose-red', 'sunflower', 'tulip-mix']) {
      assert.deepEqual(validateGift(withBlocks([{ id: 'p', type: 'product', productId }, message])), [], productId);
    }
  });

  it('จำนวนเกิน limit (สินค้าได้ไม่เกิน 1)', () => {
    const two = [{ id: 'p1', type: 'product', productId: 'rose-red' }, { id: 'p2', type: 'product', productId: 'sunflower' }, message];
    // S10: นับรวมกับดอกไม้แบบอื่นด้วย (LIMITS.heroBlocks — S19)
    assert.deepEqual(fields(validateGift(withBlocks(two))), ['tooMany:blocks.hero', 'tooMany:blocks.product']);
  });

  it('productId ผิด: ไม่มีในแคตตาล็อก / ว่าง / ไม่ใช่ string / ไม่มี field', () => {
    for (const productId of ['orchid-9000', '', 'ROSE-RED', ' rose-red', 7, null, undefined, {}]) {
      const block = productId === undefined ? { id: 'p', type: 'product' } : { id: 'p', type: 'product', productId };
      assert.deepEqual(fields(validateGift(withBlocks([block, message]))), ['invalid:product.productId'], String(productId));
    }
  });

  it('สินค้าไม่ได้แทนข้อความ: ยังต้องมีข้อความ 1 ข้อความ', () => {
    assert.deepEqual(fields(validateGift(withBlocks([{ id: 'p', type: 'product', productId: 'rose-red' }]))), ['tooFew:blocks.message']);
  });
});

describe('normalizeGift / summarizeGift + product', () => {
  const stored = (blocks) => ({ ...createGift(base, env()).gift, blocks });
  const message = { id: 'm', type: 'message', text: 'x' };

  it('productId ที่ไม่มีในแคตตาล็อกและ field ที่ไม่รู้จักถูกเก็บไว้ตอนอ่าน (ไม่ทำข้อมูลจากเวอร์ชันอื่นหาย) — renderer เป็นคนข้าม', () => {
    const gift = normalizeGift(stored([{ id: 'p', type: 'product', productId: 'orchid-9000', extra: 1 }, message]));
    assert.deepEqual(gift.blocks[0], { id: 'p', type: 'product', productId: 'orchid-9000', extra: 1 });
  });

  it('block product ที่ไม่มี productId → ทิ้ง', () => {
    for (const bad of [{ id: 'p', type: 'product' }, { id: 'p', type: 'product', productId: '' }, { id: 'p', type: 'product', productId: 5 }]) {
      assert.deepEqual(normalizeGift(stored([bad, message])).blocks, [message]);
    }
  });

  it('summarizeGift มี productId ของ block แรก หรือ null', () => {
    assert.equal(summarizeGift(stored([{ id: 'p', type: 'product', productId: 'tulip-mix' }, message])).productId, 'tulip-mix');
    assert.equal(summarizeGift(stored([message])).productId, null);
  });
});

describe('ของขวัญเดิม (ก่อน S6) ไม่เปลี่ยน', () => {
  it('ของขวัญ v2 ที่ไม่มี product: validate ผ่าน, normalize ได้ของเดิม, ไม่ต้อง migrate', () => {
    const { gift } = createGift({ ...base, photo: photoInput() }, env());
    assert.deepEqual(validateGift(gift), []);
    assert.deepEqual(normalizeGift(structuredClone(gift)), gift);
    assert.deepEqual(migrateToCurrent(gift).gift, gift);
  });

  it('ของขวัญ v1 migrate แล้วไม่มี block product', () => {
    const v1 = { v: 1, id: 'old', to: 'ก', from: 'ข', message: 'ค', photo: null, theme: 'default', createdAt: Date.UTC(2025, 0, 1) };
    assert.deepEqual(migrateToCurrent(v1).gift.blocks.map((b) => b.type), ['message']);
  });

  it('storage: บันทึกและอ่านของขวัญที่มีสินค้าได้ และสรุปมี productId', async () => {
    const storage = createStorage({ adapter: 'memory' });
    const withFlower = createGift({ ...base, productId: 'rose-red', photo: photoInput() });
    const plain = createGift(base);
    await storage.gifts.save(withFlower.gift, withFlower.assets);
    await storage.gifts.save(plain.gift);
    assert.deepEqual((await storage.gifts.get(withFlower.gift.id)).blocks.map((b) => b.type), ['product', 'photo', 'message']);
    const list = await storage.gifts.list();
    assert.equal(list.find((g) => g.id === withFlower.gift.id).productId, 'rose-red');
    assert.equal(list.find((g) => g.id === plain.gift.id).productId, null);
    await assert.rejects(
      storage.gifts.save({ ...plain.gift, blocks: [{ id: 'p', type: 'product', productId: 'nope' }, ...plain.gift.blocks] }),
      { name: 'AppError', code: 'gift/invalid' }
    );
  });
});
