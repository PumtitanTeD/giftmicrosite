/* D1: field และชนิดที่ไม่รู้จักต้องไม่หายเมื่อแก้ไขแล้วบันทึก — ตรวจครบทุกชนิดในที่เดียว
 *
 * ทำไมต้องมี: เมื่อมี cloud (D3+) client หลายเวอร์ชันแก้ของขวัญชิ้นเดียวกันได้ เวอร์ชันเก่าที่อ่านแล้วเขียนกลับต้องไม่ทำข้อมูลของเวอร์ชันใหม่หาย
 * (DECISIONS ข้อ 21 / DATA-MODEL "การแก้ไข")
 *
 * KINDS = ทะเบียนเดียวของทุกชนิด: block ทุก BlockType + block ชนิดที่ไม่รู้จัก / packaging ทุก PackagingType + ชนิดที่ไม่รู้จัก / schedule
 *   แต่ละชนิดใส่ field ที่ไม่รู้จัก (FUTURE) ไว้ทุกระดับที่มี object (block, รายการดอก, สติกเกอร์ทีละชิ้น, packaging, schedule)
 *   แล้ววนผ่านเส้นทางจริงของหน้าแก้ไข: save → get (normalize) → giftToInput → editGift → save → get
 *   ทั้ง "ไม่แก้ส่วนนั้น" (แก้แค่ชื่อผู้รับ) และ "แก้ส่วนนั้นเอง" (ค่าใหม่ที่รู้จัก)
 * เพิ่ม BlockType / PackagingType ใหม่โดยไม่เพิ่มที่นี่ → test "ทะเบียนครบ" ไม่ผ่าน
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BlockType, PackagingType, createGift, editGift, giftToInput } from '../src/core/gift.js';
import { toOffsetIso } from '../src/core/schedule.js';
import { createStorage } from '../src/services/storage/index.js';
import { photoInput } from './shared/storage-contract.js';

const FUTURE = Object.freeze({ addedIn: 'v99', nested: { keep: [1, 2, 3] } });
const BASE = { recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['สวัสดี'], theme: 'warm' };
const SIGN = [[100, 200, 300, 120, 500, 260], [620, 180]];
const inDays = (days) => toOffsetIso(new Date(Date.now() + days * 86400000));

/** ใส่ FUTURE ให้ object (สำเนา) */
const tag = (object) => ({ ...object, future: structuredClone(FUTURE) });

/**
 * @typedef {Object} Kind
 * @property {string} name
 * @property {'block' | 'packaging' | 'schedule'} on
 * @property {string} [type] BlockType / PackagingType ที่ชนิดนี้ครอบ (ใช้ตรวจว่าทะเบียนครบ)
 * @property {object} input ค่าของ createGift ที่ทำให้มีชนิดนี้
 * @property {(gift: object) => void} plant ใส่ field ที่ไม่รู้จักลงในชนิดนี้ (แก้ gift ตรง — จำลองข้อมูลจากเวอร์ชันใหม่กว่า)
 * @property {(gift: object) => object} pick ส่วนของ gift ที่ต้องอยู่ครบ
 * @property {((input: object) => void) | null} edit แก้ส่วนนั้นด้วยค่าใหม่ที่รู้จัก (null = ฟอร์มแก้ส่วนนี้ไม่ได้ — เช่น ชนิดที่ไม่รู้จัก)
 * @property {(before: object, after: object) => void} [afterEdit] ตรวจหลังแก้ส่วนนั้น (ค่าเริ่มต้น: FUTURE ทุกจุดยังอยู่)
 */

const blockOf = (gift, type) => gift.blocks.find((b) => b.type === type);
/** block ทุกตัวของชนิดนี้: ใส่ FUTURE ที่ block + รายการย่อย */
function plantBlocks(type, lists = []) {
  return (gift) => {
    gift.blocks = gift.blocks.map((block) => {
      if (block.type !== type) return block;
      const next = tag(block);
      for (const key of lists) next[key] = next[key].map(tag);
      return next;
    });
  };
}
const pickBlocks = (type) => (gift) => gift.blocks.filter((b) => b.type === type).map(({ id, ...rest }) => ({ ...rest, idKept: typeof id === 'string' }));

/** หลังแก้: FUTURE ของ block และรายการย่อยที่ยังอยู่ (id/productId เดิม) ต้องอยู่ */
function keepsFuture(type, lists = []) {
  return (before, after) => {
    const a = after.blocks.filter((b) => b.type === type);
    assert.ok(a.length > 0, `${type}: block หาย`);
    for (const block of a) {
      assert.deepEqual(block.future, FUTURE, `${type}: field ที่ไม่รู้จักของ block หาย`);
      for (const key of lists) {
        for (const item of block[key]) assert.deepEqual(item.future, FUTURE, `${type}.${key}: field ที่ไม่รู้จักของรายการเดิมหาย`);
      }
    }
    const ids = before.blocks.filter((b) => b.type === type).map((b) => b.id);
    if (type !== BlockType.Photo) assert.deepEqual(a.map((b) => b.id), ids, `${type}: id ของ block เปลี่ยน`);
  };
}

/** @type {Kind[]} */
const KINDS = [
  {
    name: 'message (หลายหน้า)', on: 'block', type: BlockType.Message,
    input: { messagePages: ['หน้า 1', 'หน้า 2'] },
    plant: plantBlocks(BlockType.Message), pick: pickBlocks(BlockType.Message),
    edit: (input) => { input.messagePages = ['หน้า 1 แก้แล้ว', 'หน้า 2', 'หน้า 3']; },
    afterEdit: keepsFuture(BlockType.Message)
  },
  {
    name: 'photo (2 รูป + คำบรรยาย + รูปย่อ)', on: 'block', type: BlockType.Photo,
    input: { photos: [{ image: photoInput(1, { thumb: true }), caption: 'รูปแรก' }, { image: photoInput(2) }] },
    plant: plantBlocks(BlockType.Photo), pick: pickBlocks(BlockType.Photo),
    edit: (input) => { input.photos = input.photos.map((p, i) => ({ ...p, caption: 'คำบรรยายใหม่ ' + i })).reverse(); },
    afterEdit: (before, after) => {
      keepsFuture(BlockType.Photo)(before, after);
      const ids = (gift) => gift.blocks.filter((b) => b.type === BlockType.Photo).map((b) => b.id);
      assert.deepEqual(ids(after), [...ids(before)].reverse(), 'สลับลำดับแล้ว id เดิมอยู่ครบ');
    }
  },
  {
    name: 'product (ช่อสำเร็จ)', on: 'block', type: BlockType.Product,
    input: { productId: 'rose-red' },
    plant: plantBlocks(BlockType.Product), pick: pickBlocks(BlockType.Product),
    edit: (input) => { input.productId = 'sunflower'; },
    afterEdit: keepsFuture(BlockType.Product)
  },
  {
    name: 'stem (ดอกเดียว)', on: 'block', type: BlockType.Stem,
    input: { stem: { productId: 'tulip-pink', sleeve: 'pink-white' } },
    plant: plantBlocks(BlockType.Stem), pick: pickBlocks(BlockType.Stem),
    edit: (input) => { input.stem = { ...input.stem, sleeve: 'kraft-red' }; },
    afterEdit: keepsFuture(BlockType.Stem)
  },
  {
    name: 'bouquet-custom (จัดช่อเอง)', on: 'block', type: BlockType.BouquetCustom,
    input: { customBouquet: { stems: [{ productId: 'rose-red', count: 3 }, { productId: 'daisy', count: 2 }], fillers: [{ productId: 'babys-breath', count: 1 }], wrap: 'kraft', ribbon: 'red' } },
    plant: plantBlocks(BlockType.BouquetCustom, ['stems', 'fillers']), pick: pickBlocks(BlockType.BouquetCustom),
    edit: (input) => { input.customBouquet.stems = input.customBouquet.stems.map((s) => ({ ...s, count: s.count + 1 })); },
    afterEdit: keepsFuture(BlockType.BouquetCustom, ['stems', 'fillers'])
  },
  {
    name: 'cake (เค้กเป่าเทียน)', on: 'block', type: BlockType.Cake,
    input: { cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 7 } },
    plant: plantBlocks(BlockType.Cake), pick: pickBlocks(BlockType.Cake),
    edit: (input) => { input.cake = { ...input.cake, candleCount: 3 }; },
    afterEdit: keepsFuture(BlockType.Cake)
  },
  {
    name: 'balloons (ลูกโป่ง)', on: 'block', type: BlockType.Balloons,
    input: { balloons: ['red', 'gold'] },
    plant: plantBlocks(BlockType.Balloons), pick: pickBlocks(BlockType.Balloons),
    edit: (input) => { input.balloons = [...input.balloons, 'heart']; },
    afterEdit: keepsFuture(BlockType.Balloons)
  },
  {
    name: 'stickers (สติกเกอร์)', on: 'block', type: BlockType.Stickers,
    input: { stickers: ['cat', 'crown'] },
    plant: plantBlocks(BlockType.Stickers, ['items']), pick: pickBlocks(BlockType.Stickers),
    edit: (input) => { input.stickers = [...input.stickers, 'duck']; },
    afterEdit: (before, after) => {
      const block = blockOf(after, BlockType.Stickers);
      assert.deepEqual(block.future, FUTURE);
      assert.deepEqual(block.items.map((i) => i.id), ['cat', 'crown', 'duck']);
      assert.deepEqual(block.items.filter((i) => i.id !== 'duck').map((i) => i.future), [FUTURE, FUTURE], 'ชิ้นเดิมคง field ที่ไม่รู้จัก');
    }
  },
  {
    name: 'signature (ลายเซ็นมือ)', on: 'block', type: BlockType.Signature,
    input: { signature: SIGN },
    plant: plantBlocks(BlockType.Signature), pick: pickBlocks(BlockType.Signature),
    edit: (input) => { input.signature = [[10, 10, 400, 300]]; },
    afterEdit: keepsFuture(BlockType.Signature)
  },
  {
    name: 'block ชนิดที่ไม่รู้จัก (อยู่ที่เดิม)', on: 'block',
    input: {},
    plant: (gift) => { gift.blocks.splice(0, 0, { id: 'future-video', type: 'video', src: 'clip-1', ...structuredClone(FUTURE) }); },
    pick: (gift) => ({ index: gift.blocks.findIndex((b) => b.type === 'video'), block: gift.blocks.find((b) => b.type === 'video') }),
    edit: null
  },
  {
    name: 'ดอกไม้ที่ไม่มีในแคตตาล็อกนี้ (keepHero)', on: 'block',
    input: { productId: 'rose-red' },
    plant: (gift) => { const block = blockOf(gift, BlockType.Product); block.productId = 'orchid-from-v99'; Object.assign(block, structuredClone(FUTURE)); },
    pick: pickBlocks(BlockType.Product),
    edit: null
  },
  {
    name: 'สติกเกอร์ที่ระบบไม่รู้จัก (keepStickers)', on: 'block',
    input: { stickers: ['cat'] },
    plant: (gift) => { const block = blockOf(gift, BlockType.Stickers); block.items.push(tag({ id: 'hologram-from-v99' })); },
    pick: pickBlocks(BlockType.Stickers),
    edit: null
  },
  {
    name: 'packaging box (มี field ที่ไม่รู้จัก)', on: 'packaging', type: PackagingType.Box,
    input: {},
    plant: (gift) => { gift.packaging = tag({ type: PackagingType.Box }); },
    pick: (gift) => gift.packaging,
    edit: null // กล่องไม่มีค่าให้แก้ (เปลี่ยนเป็นซอง = ค่าใหม่คนละชนิด)
  },
  {
    name: 'packaging envelope', on: 'packaging', type: PackagingType.Envelope,
    input: { packaging: { type: 'envelope', envelopeId: 'env-kraft' } },
    plant: (gift) => { gift.packaging = tag(gift.packaging); },
    pick: (gift) => gift.packaging,
    edit: (input) => { input.packaging = { type: 'envelope', envelopeId: 'env-floral' }; },
    afterEdit: (before, after) => assert.deepEqual(after.packaging, { ...before.packaging, envelopeId: 'env-floral' })
  },
  {
    name: 'packaging ชนิดที่ไม่รู้จัก (keepPackaging)', on: 'packaging',
    input: {},
    plant: (gift) => { gift.packaging = tag({ type: 'basket', basketId: 'wicker' }); },
    pick: (gift) => gift.packaging,
    edit: null
  },
  {
    name: 'packaging ซองที่ไม่มีในแคตตาล็อกนี้ (keepPackaging)', on: 'packaging',
    input: { packaging: { type: 'envelope', envelopeId: 'env-kraft' } },
    plant: (gift) => { gift.packaging = tag({ type: 'envelope', envelopeId: 'env-from-v99' }); },
    pick: (gift) => gift.packaging,
    edit: null
  },
  {
    name: 'schedule (ตั้งเวลาเปิด)', on: 'schedule',
    input: { schedule: { openAt: inDays(3), tz: 'Asia/Bangkok' } },
    plant: (gift) => { gift.schedule = tag(gift.schedule); },
    pick: (gift) => gift.schedule,
    edit: (input) => { input.schedule = { openAt: inDays(5), tz: 'Asia/Bangkok' }; },
    afterEdit: (before, after) => assert.deepEqual(after.schedule.future, FUTURE)
  }
];

/** ของขวัญที่บันทึกแล้วซึ่งมีชนิดนี้พร้อม field ที่ไม่รู้จัก (เขียนลง storage แบบดิบ = จำลองว่ามาจากเวอร์ชันใหม่กว่า) */
async function seeded(kind) {
  const { gift, assets } = createGift({ ...BASE, ...structuredClone(kind.input) });
  const record = structuredClone({ ...gift, futureTop: structuredClone(FUTURE), recipient: tag(gift.recipient), sender: tag(gift.sender) });
  kind.plant(record);
  const storage = createStorage({ adapter: 'memory', raw: { gifts: [record], assets } });
  return { storage, id: gift.id };
}

async function editAndSave(storage, id, change) {
  const existing = await storage.gifts.get(id);
  const input = giftToInput(existing);
  change(input);
  const { gift, assets } = editGift(existing, input);
  await storage.gifts.save(gift, assets);
  return { before: existing, after: await storage.gifts.get(id) };
}

describe('D1 ทะเบียนชนิดครบ', () => {
  it('ทุก BlockType และ PackagingType มีอยู่ใน KINDS (เพิ่มชนิดใหม่ต้องเพิ่มที่นี่)', () => {
    const covered = (on) => new Set(KINDS.filter((k) => k.on === on && k.type).map((k) => k.type));
    assert.deepEqual([...covered('block')].sort(), Object.values(BlockType).sort());
    assert.deepEqual([...covered('packaging')].sort(), Object.values(PackagingType).sort());
    assert.ok(KINDS.some((k) => k.on === 'schedule'));
  });
});

describe('D1 field และชนิดที่ไม่รู้จักไม่หาย: แก้ส่วนอื่นแล้วบันทึก', () => {
  for (const kind of KINDS) {
    it(kind.name, async () => {
      const { storage, id } = await seeded(kind);
      const { before, after } = await editAndSave(storage, id, (input) => { input.recipientName = 'มายด์ (แก้ชื่อ)'; });
      assert.equal(after.recipient.name, 'มายด์ (แก้ชื่อ)');
      assert.deepEqual(kind.pick(after), kind.pick(before), 'ส่วนนี้ต้องเหมือนเดิมทุกตัวอักษร');
      assert.deepEqual(after.futureTop, FUTURE, 'field ระดับบนสุด');
      assert.deepEqual(after.recipient.future, FUTURE, 'field ใน recipient');
      assert.deepEqual(after.sender.future, FUTURE, 'field ใน sender');
      // บันทึกซ้ำอีกรอบ (เวอร์ชันเก่าเขียนกลับหลายครั้ง) ยังเหมือนเดิม
      const again = await editAndSave(storage, id, () => {});
      assert.deepEqual(kind.pick(again.after), kind.pick(before));
    });
  }
});

describe('D1 field ที่ไม่รู้จักไม่หาย: แก้ส่วนนั้นเองด้วยค่าใหม่', () => {
  for (const kind of KINDS.filter((k) => k.edit)) {
    it(kind.name, async () => {
      const { storage, id } = await seeded(kind);
      const { before, after } = await editAndSave(storage, id, kind.edit);
      assert.notDeepEqual(kind.pick(after), kind.pick(before), 'ค่าที่แก้ต้องถูกบันทึก');
      kind.afterEdit(before, after);
      assert.deepEqual(after.futureTop, FUTURE);
    });
  }
});
