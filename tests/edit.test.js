/* S16 แก้ไขของขวัญหลังบันทึก — editGift / giftToInput (core)
 * การบันทึกที่แก้แล้ว + asset เดิมถูกลบ อยู่ใน tests/shared/storage-contract.js (memory ใน npm test / IndexedDB จริงใน npm run test:browser)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PARTS } from '../src/content/catalog.js';
import { selectableProducts } from '../src/core/products.js';
import { assertValidGift, createGift, editGift, envelopePackaging, giftToInput, validateGift } from '../src/core/gift.js';
import { photoInput } from './shared/storage-contract.js';

const T0 = new Date('2026-11-01T10:00:00.000Z');
const T1 = new Date('2026-11-15T12:30:00.000Z');
let seq = 0;
const env = (now) => ({ now: () => now, newId: () => 'id-' + (++seq) });

const [product] = selectableProducts('flower');
const [stemA, stemB] = PARTS.stem;
const custom = { stems: [{ productId: stemA.id, count: 3 }, { productId: stemB.id, count: 2 }], fillers: [{ productId: PARTS.filler[0].id, count: 2 }], wrap: PARTS.wrap[1].id, ribbon: PARTS.ribbon[1].id };
const envelope = envelopePackaging(PARTS.envelope[2].id);

/** ของขวัญทุกแบบ: กล่อง/ซอง × ไม่มีดอก/ช่อสำเร็จ/ดอกเดียว/จัดเอง × หน้าเดียว/หลายหน้า × มี/ไม่มีรูป */
function variants() {
  const flowers = [{}, { productId: product.id }, { stem: { productId: stemA.id, sleeve: PARTS.sleeve[1].id } }, { customBouquet: custom }];
  const out = [];
  for (const packaging of [null, envelope]) {
    for (const flower of flowers) {
      for (const pages of [['หน้าเดียว'], ['หนึ่ง', 'สอง', 'สาม']]) {
        for (const photo of [null, photoInput(3, { thumb: true })]) {
          out.push(createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: pages, packaging, photo, theme: 'elegant', ...flower }, env(T0)));
        }
      }
    }
  }
  return out;
}

const BASE = { recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['สวัสดี'], theme: 'warm' };

describe('giftToInput → editGift (ไม่แก้อะไร)', () => {
  it('ทุกแบบได้ของขวัญเดิม ต่างแค่ updatedAt — และไม่มี asset ใหม่', () => {
    const all = variants();
    assert.equal(all.length, 32);
    for (const { gift } of all) {
      const { gift: edited, assets } = editGift(gift, giftToInput(gift), env(T1));
      assert.deepEqual(validateGift(edited), []);
      assert.deepEqual(edited, { ...gift, updatedAt: T1.toISOString() });
      assert.deepEqual(assets, []);
    }
  });

  it('ค่าที่ฟอร์มได้ ตรงกับของขวัญ', () => {
    const { gift } = createGift({ ...BASE, messagePages: ['ก', 'ข'], customBouquet: custom, packaging: envelope, photo: photoInput() }, env(T0));
    const input = giftToInput(gift);
    assert.deepEqual(input.messagePages, ['ก', 'ข']);
    assert.deepEqual(input.customBouquet, custom);
    assert.deepEqual(input.packaging, envelope);
    assert.deepEqual(input.photos, [{ blockId: gift.blocks[1].id, caption: '' }]);
    assert.equal(input.keepHero, false);
    assert.equal(input.keepPackaging, false);
    assert.equal(input.productId, undefined);
    assert.equal(input.stem, undefined);
  });
});

describe('editGift', () => {
  it('คง id และ createdAt / updatedAt เปลี่ยน / แก้ได้ทุกส่วน', () => {
    const { gift } = createGift({ ...BASE, productId: product.id }, env(T0));
    const input = {
      recipientName: '  แม่ ', senderName: 'ลูก', messagePages: ['ใหม่ 1', 'ใหม่ 2'], theme: 'playful',
      packaging: envelope, stem: { productId: stemB.id, sleeve: PARTS.sleeve[2].id }, photo: photoInput(9, { thumb: true })
    };
    const { gift: edited, assets } = editGift(gift, input, env(T1));
    assert.deepEqual(validateGift(edited), []);
    assert.equal(edited.id, gift.id);
    assert.equal(edited.createdAt, gift.createdAt);
    assert.equal(edited.updatedAt, T1.toISOString());
    assert.equal(edited.recipient.name, 'แม่');
    assert.equal(edited.sender.name, 'ลูก');
    assert.equal(edited.theme, 'playful');
    assert.deepEqual(edited.packaging, envelope);
    assert.deepEqual(edited.blocks.map((b) => b.type), ['stem', 'photo', 'message']);
    assert.deepEqual(edited.blocks[0], { id: edited.blocks[0].id, type: 'stem', productId: stemB.id, sleeve: PARTS.sleeve[2].id });
    assert.deepEqual(edited.blocks[2].pages, ['ใหม่ 1', 'ใหม่ 2']);
    assert.equal(edited.blocks[2].id, gift.blocks[1].id, 'block ข้อความคง id เดิม');
    assert.equal(assets.length, 2);
    assert.ok(assets.every((a) => a.giftId === gift.id), 'asset ใหม่ผูกกับ id เดิม');
  });

  it('กลับเป็นกล่อง = ไม่มี field packaging / กลับเป็นหน้าเดียว = ไม่มี pages / ไม่ใส่ดอกไม้ = ไม่มี block ดอกไม้', () => {
    const { gift } = createGift({ ...BASE, messagePages: ['ก', 'ข'], packaging: envelope, customBouquet: custom }, env(T0));
    const { gift: edited } = editGift(gift, { ...BASE, packaging: { type: 'box' } }, env(T1));
    assert.equal('packaging' in edited, false);
    assert.deepEqual(edited.blocks.map((b) => b.type), ['message']);
    assert.equal('pages' in edited.blocks[0], false);
    assert.equal(edited.blocks[0].text, 'สวัสดี');
  });

  it('รูป (S17 หลายรูป): เก็บไว้ / caption / เรียงใหม่ / เปลี่ยน / เอาออก / เพิ่มใหม่', () => {
    const { gift } = createGift({ ...BASE, photos: [{ image: photoInput(1, { thumb: true }) }, { image: photoInput(2), caption: ' ทะเล ' }] }, env(T0));
    const [p1, p2] = gift.blocks.filter((b) => b.type === 'photo');
    assert.equal(p2.caption, 'ทะเล', 'caption ตัดช่องว่างหัวท้าย');
    assert.equal('caption' in p1, false, 'caption ว่าง = ไม่มี field');

    const kept = editGift(gift, { ...BASE, photos: [{ blockId: p1.id }, { blockId: p2.id, caption: 'ทะเล' }] }, env(T1));
    assert.deepEqual(kept.gift.blocks.filter((b) => b.type === 'photo'), [p1, p2]);
    assert.deepEqual(kept.assets, []);

    const old = { ...gift, blocks: gift.blocks.map((b) => (b.id === p1.id ? { ...b, alt: 'รูปเดิม', futureCrop: 1 } : b)) };
    const swapped = editGift(old, { ...BASE, photos: [{ blockId: p2.id }, { blockId: p1.id, caption: 'ใหม่' }] }, env(T1));
    const [s1, s2] = swapped.gift.blocks.filter((b) => b.type === 'photo');
    assert.equal(s1.id, p2.id);
    assert.equal('caption' in s1, false, 'ลบ caption ได้');
    assert.deepEqual(s2, { ...p1, alt: 'รูปเดิม', futureCrop: 1, caption: 'ใหม่' }, 'รูปเดิมคง field อื่นทั้งหมด');

    const replaced = editGift(gift, { ...BASE, photos: [{ image: photoInput(3) }, { blockId: p2.id }] }, env(T1));
    const [r1] = replaced.gift.blocks.filter((b) => b.type === 'photo');
    assert.notEqual(r1.id, p1.id, 'รูปใหม่ = block ใหม่');
    assert.equal(r1.assetId, replaced.assets[0].id);
    assert.equal('thumbAssetId' in r1, false);
    assert.equal(replaced.assets.length, 1);

    const removed = editGift(gift, { ...BASE, photos: [] }, env(T1));
    assert.deepEqual(removed.gift.blocks.map((b) => b.type), ['message']);
    assert.deepEqual(editGift(gift, { ...BASE, photos: [{ blockId: 'ไม่มี' }] }, env(T1)).gift.blocks.map((b) => b.type), ['message'], 'blockId ที่ไม่มีถูกข้าม');

    const plain = createGift(BASE, env(T0)).gift;
    const five = Array.from({ length: 5 }, (_, i) => ({ image: photoInput(10 + i, { thumb: true }), caption: 'รูป ' + i }));
    const added = editGift(plain, { ...BASE, productId: product.id, photos: five }, env(T1));
    assert.deepEqual(added.gift.blocks.map((b) => b.type), ['product', 'photo', 'photo', 'photo', 'photo', 'photo', 'message']);
    assert.equal(added.assets.length, 10);
    assert.deepEqual(validateGift(added.gift), []);
    assert.deepEqual(added.gift.blocks.filter((b) => b.type === 'photo').map((b) => b.caption), ['รูป 0', 'รูป 1', 'รูป 2', 'รูป 3', 'รูป 4']);
  });

  it('รูปทั้งชุดอยู่ที่ตำแหน่งรูปแรกเดิม — block ที่ไม่รู้จักระหว่างรูปอยู่ที่เดิม', () => {
    const { gift } = createGift({ ...BASE, photos: [{ image: photoInput(1) }, { image: photoInput(2) }] }, env(T0));
    const [p1, p2, message] = gift.blocks;
    const mixed = { ...gift, blocks: [p1, { id: 'x', type: 'sticker' }, p2, message] };
    const { gift: edited } = editGift(mixed, { ...BASE, photos: [{ blockId: p2.id }, { blockId: p1.id }] }, env(T1));
    assert.deepEqual(edited.blocks.map((b) => b.id), [p2.id, p1.id, 'x', message.id]);
  });

  it('field / block ที่ไม่รู้จักยังอยู่ (round-trip) ทุกระดับ', () => {
    const { gift } = createGift({ ...BASE, customBouquet: custom, packaging: envelope, photo: photoInput() }, env(T0));
    const future = structuredClone({
      ...gift,
      futureTop: { a: 1 },
      recipient: { ...gift.recipient, futureRecipient: 'x' },
      sender: { ...gift.sender, futureSender: 'y' },
      packaging: { ...gift.packaging, futureSeal: 'wax' },
      blocks: [
        { id: 'sticker-1', type: 'sticker', futureData: [1, 2] },
        ...gift.blocks.map((b) => {
          if (b.type === 'bouquet-custom') return { ...b, futureVase: 'glass', stems: b.stems.map((item) => ({ ...item, futureColor: 'gold' })) };
          if (b.type === 'message') return { ...b, futureFont: 'hand' };
          if (b.type === 'photo') return { ...b, futureCrop: [0, 0, 1, 1] };
          return b;
        })
      ]
    });
    const input = { ...giftToInput(future), recipientName: 'ใหม่', messagePages: ['แก้แล้ว'], customBouquet: { ...custom, stems: [{ productId: stemA.id, count: 5 }] } };
    const { gift: edited } = editGift(future, input, env(T1));
    assert.deepEqual(validateGift(edited), []);
    assert.deepEqual(edited.futureTop, { a: 1 });
    assert.equal(edited.recipient.futureRecipient, 'x');
    assert.equal(edited.recipient.name, 'ใหม่');
    assert.equal(edited.sender.futureSender, 'y');
    assert.equal(edited.packaging.futureSeal, 'wax', 'ซองเดิมไม่เปลี่ยน → คงทั้งก้อน');
    assert.deepEqual(edited.blocks[0], { id: 'sticker-1', type: 'sticker', futureData: [1, 2] }, 'block ไม่รู้จักอยู่ที่เดิม');
    const bouquet = edited.blocks.find((b) => b.type === 'bouquet-custom');
    assert.equal(bouquet.futureVase, 'glass');
    assert.deepEqual(bouquet.stems, [{ productId: stemA.id, count: 5, futureColor: 'gold' }]);
    const message = edited.blocks.find((b) => b.type === 'message');
    assert.equal(message.futureFont, 'hand');
    assert.equal(message.text, 'แก้แล้ว');
    assert.deepEqual(edited.blocks.find((b) => b.type === 'photo').futureCrop, [0, 0, 1, 1]);

    // เปลี่ยนซอง: field ที่ไม่รู้จักของซองยังอยู่ / packaging ชนิดที่ไม่รู้จัก + ฟอร์มยังเป็นกล่อง → คงไว้
    const otherEnvelope = envelopePackaging(PARTS.envelope[0].id);
    assert.deepEqual(editGift(future, { ...input, packaging: otherEnvelope }, env(T1)).gift.packaging, { ...otherEnvelope, futureSeal: 'wax' });
    const crate = { ...future, packaging: { type: 'crate', size: 'L' } };
    assert.deepEqual(editGift(crate, { ...input, packaging: { type: 'box' } }, env(T1)).gift.packaging, { type: 'crate', size: 'L' });
  });

  it('S17 ของที่ไม่มีในแคตตาล็อก (ไม่ใช่ retired): giftToInput ตั้ง keepHero / keepPackaging', () => {
    const { gift } = createGift(BASE, env(T0));
    const msg = gift.blocks[0];
    const cases = [
      [{ id: 'f', type: 'product', productId: 'galaxy-rose' }, true],
      [{ id: 'f', type: 'stem', productId: 'lotus', sleeve: PARTS.sleeve[0].id }, true],
      [{ id: 'f', type: 'stem', productId: stemA.id, sleeve: 'silk' }, true],
      [{ id: 'f', type: 'bouquet-custom', stems: [{ productId: 'lotus', count: 2 }], fillers: [], wrap: PARTS.wrap[0].id, ribbon: PARTS.ribbon[0].id }, true],
      [{ id: 'f', type: 'bouquet-custom', stems: [{ productId: stemA.id, count: 2 }], fillers: [], wrap: 'velvet', ribbon: PARTS.ribbon[0].id }, true],
      [{ id: 'f', type: 'product', productId: product.id }, false]
    ];
    for (const [flower, keep] of cases) {
      const input = giftToInput({ ...gift, blocks: [flower, msg] });
      assert.equal(input.keepHero, keep, JSON.stringify(flower));
      if (keep) assert.ok(!input.productId && !input.stem && !input.customBouquet, 'ไม่ส่งค่าที่แสดงไม่ได้ให้ฟอร์ม');
    }
    assert.equal(giftToInput({ ...gift, packaging: { type: 'envelope', envelopeId: 'env-galaxy' } }).keepPackaging, true);
    assert.equal(giftToInput({ ...gift, packaging: { type: 'crate' } }).keepPackaging, true);
    assert.equal(giftToInput({ ...gift, packaging: envelope }).keepPackaging, false);
    assert.equal(giftToInput(gift).keepPackaging, false);
  });

  it('S17 แก้ส่วนอื่นแล้วบันทึก → productId / envelopeId ที่ไม่รู้จักยังอยู่ทุกตัวอักษร / บันทึกผ่าน assertValidGift เมื่อเทียบกับของเดิม', () => {
    const { gift } = createGift(BASE, env(T0));
    const unknownFlower = { id: 'f1', type: 'product', productId: 'galaxy-rose', futureGlow: true };
    const stored = { ...gift, packaging: { type: 'envelope', envelopeId: 'env-galaxy', foil: 'gold' }, blocks: [unknownFlower, ...gift.blocks] };
    const input = { ...giftToInput(stored), recipientName: 'แม่', messagePages: ['ข้อความใหม่'] };
    const { gift: edited } = editGift(stored, input, env(T1));
    assert.deepEqual(edited.blocks[0], unknownFlower);
    assert.deepEqual(edited.packaging, stored.packaging);
    assert.equal(edited.recipient.name, 'แม่');
    // เขียนเข้มงวดเหมือนเดิม: validateGift ยังจับ / assertValidGift ยกเว้นเมื่อไม่เปลี่ยนจาก record เดิม
    assert.deepEqual(validateGift(edited).map((issue) => issue.field).sort(), ['packaging.envelopeId', 'product.productId']);
    assertValidGift(edited, [], stored);
    assert.throws(() => assertValidGift(edited, []), { code: 'gift/invalid' }, 'ไม่มี record เดิม = ตรวจเต็ม');
    // เปลี่ยนค่า (ไม่ใช่ของเดิมทุกตัวอักษร) → ตรวจเต็ม
    assert.throws(() => assertValidGift({ ...edited, blocks: [{ ...unknownFlower, productId: 'galaxy-rose-2' }, ...edited.blocks.slice(1)] }, [], stored), { code: 'gift/invalid' });
    assert.throws(() => assertValidGift({ ...edited, packaging: { type: 'envelope', envelopeId: 'env-galaxy' } }, [], stored), { code: 'gift/invalid' });
    // ผู้ใช้เลือกค่าใหม่เองในส่วนนั้น → ค่าใหม่แทนที่
    const chosen = editGift(stored, { ...input, keepHero: false, keepPackaging: false, productId: product.id, packaging: { type: 'box' } }, env(T1)).gift;
    assert.equal(chosen.blocks[0].productId, product.id);
    assert.equal('packaging' in chosen, false);
    assert.deepEqual(validateGift(chosen), []);
  });

  it('createdAt เสีย (null) → ใช้ updatedAt เดิม หรือเวลาตอนนี้', () => {
    const { gift } = createGift(BASE, env(T0));
    assert.equal(editGift({ ...gift, createdAt: null }, giftToInput(gift), env(T1)).gift.createdAt, T0.toISOString());
    assert.equal(editGift({ ...gift, createdAt: null, updatedAt: null }, giftToInput(gift), env(T1)).gift.createdAt, T1.toISOString());
  });
});
