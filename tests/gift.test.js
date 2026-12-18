import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_THEME, LIMITS, SCHEMA_VERSION } from '../src/config.js';
import { AppError } from '../src/core/errors.js';
import {
  assertValidGift, compareNewestFirst, createGift, describeUnreadable, isIsoDate, normalizeGift,
  photoAssetIds, summarizeGift, validateAssets, validateGift
} from '../src/core/gift.js';
import { newId } from '../src/core/ids.js';

function counterIds() {
  let n = 0;
  return () => 'id-' + (++n);
}
const NOW = () => new Date('2026-01-02T03:04:05.000Z');
const env = () => ({ newId: counterIds(), now: NOW });

function photoInput() {
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
  return { blob, mime: 'image/jpeg', width: 10, height: 20, bytes: blob.size };
}

function validGift(overrides = {}) {
  const { gift } = createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี' }, env());
  return { ...gift, ...overrides };
}

const fields = (issues) => issues.map((i) => i.code + ':' + i.field).sort();

describe('createGift', () => {
  it('สร้าง v2 พร้อม block ข้อความ และตัดช่องว่างหัวท้าย', () => {
    const { gift, assets } = createGift({ recipientName: '  มายด์ ', senderName: ' ปั๊ม', messageText: '  สวัสดี\nนะ  ' }, env());
    assert.equal(gift.schemaVersion, SCHEMA_VERSION);
    assert.equal(gift.id, 'id-1');
    assert.equal(gift.createdAt, '2026-01-02T03:04:05.000Z');
    assert.equal(gift.updatedAt, gift.createdAt);
    assert.deepEqual(gift.recipient, { name: 'มายด์' });
    assert.deepEqual(gift.sender, { name: 'ปั๊ม' });
    assert.equal(gift.theme, DEFAULT_THEME);
    assert.deepEqual(gift.blocks, [{ id: 'id-2', type: 'message', text: 'สวัสดี\nนะ' }]);
    assert.deepEqual(assets, []);
    assert.deepEqual(validateGift(gift), []);
  });

  it('มีรูป: block รูปมาก่อนข้อความ และได้ asset ที่ชี้กลับมาที่ของขวัญ', () => {
    const photo = photoInput();
    const { gift, assets } = createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค', photo }, env());
    assert.deepEqual(gift.blocks.map((b) => b.type), ['photo', 'message']);
    assert.equal(assets.length, 1);
    assert.equal(assets[0].giftId, gift.id);
    assert.equal(assets[0].kind, 'image');
    assert.equal(assets[0].blob, photo.blob);
    assert.deepEqual(photoAssetIds(gift), [assets[0].id]);
    assert.deepEqual(validateAssets(gift, assets), []);
  });

  it('ธีมที่ไม่รู้จัก → default', () => {
    const { gift } = createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค', theme: 'neon' }, env());
    assert.equal(gift.theme, DEFAULT_THEME);
  });

  it('id ตั้งต้นเป็น UUID ที่ไม่ซ้ำ', () => {
    const a = newId();
    const b = newId();
    assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.notEqual(a, b);
  });
});

describe('validateGift — ครบทุก limit', () => {
  it('ของขวัญที่ถูกต้องไม่มีปัญหา', () => {
    assert.deepEqual(validateGift(validGift()), []);
  });

  it('ไม่ใช่ object', () => {
    for (const bad of [null, undefined, 'x', 1, []]) {
      assert.deepEqual(validateGift(bad), [{ code: 'invalid', field: 'gift' }]);
    }
  });

  it('ชื่อผู้รับ: ว่าง / เกิน / พอดี', () => {
    assert.deepEqual(fields(validateGift(validGift({ recipient: { name: '   ' } }))), ['required:recipient.name']);
    assert.deepEqual(fields(validateGift(validGift({ recipient: { name: 'ก'.repeat(LIMITS.recipientName + 1) } }))), ['tooLong:recipient.name']);
    assert.deepEqual(validateGift(validGift({ recipient: { name: 'ก'.repeat(LIMITS.recipientName) } })), []);
    assert.deepEqual(fields(validateGift(validGift({ recipient: null }))), ['invalid:recipient.name']);
  });

  it('ชื่อผู้ส่ง: ว่าง / เกิน / พอดี', () => {
    assert.deepEqual(fields(validateGift(validGift({ sender: { name: '' } }))), ['required:sender.name']);
    assert.deepEqual(fields(validateGift(validGift({ sender: { name: 'ก'.repeat(LIMITS.senderName + 1) } }))), ['tooLong:sender.name']);
    assert.deepEqual(validateGift(validGift({ sender: { name: 'ก'.repeat(LIMITS.senderName) } })), []);
  });

  it('ข้อความ: ว่าง / เกิน / พอดี', () => {
    const withText = (text) => validGift({ blocks: [{ id: 'm', type: 'message', text }] });
    assert.deepEqual(fields(validateGift(withText(''))), ['required:message.text']);
    assert.deepEqual(fields(validateGift(withText('ก'.repeat(LIMITS.messageText + 1)))), ['tooLong:message.text']);
    assert.deepEqual(validateGift(withText('ก'.repeat(LIMITS.messageText))), []);
    assert.deepEqual(fields(validateGift(withText(123))), ['invalid:message.text']);
  });

  it('จำนวน block ข้อความ: ต้องมี 1 พอดี', () => {
    assert.deepEqual(fields(validateGift(validGift({ blocks: [] }))), ['tooFew:blocks.message']);
    const two = [{ id: 'a', type: 'message', text: 'x' }, { id: 'b', type: 'message', text: 'y' }];
    assert.deepEqual(fields(validateGift(validGift({ blocks: two }))), ['tooMany:blocks.message']);
  });

  it('จำนวน block รูป: 0–5 (S17 อัลบั้ม) / caption ≤ 80 ตัวอักษร ไม่ว่าง', () => {
    const message = { id: 'm', type: 'message', text: 'x' };
    const photos = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, type: 'photo', assetId: 'a' + i }));
    assert.deepEqual(validateGift(validGift({ blocks: [...photos(1), message] })), []);
    assert.deepEqual(validateGift(validGift({ blocks: [...photos(5), message] })), []);
    assert.deepEqual(fields(validateGift(validGift({ blocks: [...photos(6), message] }))), ['tooMany:blocks.photo']);
    const captioned = (caption) => validateGift(validGift({ blocks: [{ id: 'p', type: 'photo', assetId: 'a', caption }, message] }));
    assert.deepEqual(captioned('ทะเลครั้งแรก'), []);
    assert.deepEqual(captioned('ก'.repeat(80)), []);
    assert.deepEqual(captioned('ก'.repeat(81)), [{ code: 'tooLong', field: 'photo.caption', blockId: 'p' }]);
    assert.deepEqual(fields(captioned('   ')), ['invalid:photo.caption']);
    assert.deepEqual(fields(captioned(5)), ['invalid:photo.caption']);
    assert.deepEqual(fields(validateGift(validGift({ blocks: [{ id: 'p', type: 'photo', assetId: '' }, message] }))), ['invalid:photo.assetId']);
  });

  it('block: id ซ้ำ / รูปร่างเสีย → invalid, ชนิดที่ไม่รู้จักแต่มี id+type → ผ่าน', () => {
    const message = { id: 'm', type: 'message', text: 'x' };
    assert.deepEqual(fields(validateGift(validGift({ blocks: [message, { id: 'm', type: 'flower' }] }))), ['invalid:blocks']);
    assert.deepEqual(fields(validateGift(validGift({ blocks: [message, null] }))), ['invalid:blocks']);
    assert.deepEqual(fields(validateGift(validGift({ blocks: 'nope' }))), ['invalid:blocks']);
    assert.deepEqual(validateGift(validGift({ blocks: [message, { id: 'f', type: 'flower', kind: 'rose' }] })), []);
  });

  it('field ระบบ: schemaVersion / id / วันที่ / theme', () => {
    assert.deepEqual(fields(validateGift(validGift({ schemaVersion: 1 }))), ['invalid:schemaVersion']);
    assert.deepEqual(fields(validateGift(validGift({ id: '' }))), ['invalid:id']);
    assert.deepEqual(fields(validateGift(validGift({ createdAt: 1700000000000 }))), ['invalid:createdAt']);
    assert.deepEqual(fields(validateGift(validGift({ updatedAt: 'เมื่อวาน' }))), ['invalid:updatedAt']);
    assert.deepEqual(fields(validateGift(validGift({ theme: '' }))), ['invalid:theme']);
  });

  it('isIsoDate รับเฉพาะรูปแบบของ toISOString', () => {
    assert.equal(isIsoDate('2026-01-02T03:04:05.000Z'), true);
    assert.equal(isIsoDate('2026-01-02'), false);
    assert.equal(isIsoDate(0), false);
    assert.equal(isIsoDate(null), false);
  });
});

describe('validateAssets / assertValidGift', () => {
  it('asset ต้องเป็นของของขวัญนี้ และมี block อ้างถึง', () => {
    const { gift, assets } = createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค', photo: photoInput() }, env());
    assert.deepEqual(validateAssets(gift, assets), []);
    assert.equal(validateAssets(gift, [{ ...assets[0], giftId: 'other' }]).length, 1);
    assert.equal(validateAssets(gift, [{ ...assets[0], id: 'not-referenced' }]).length, 1);
    assert.equal(validateAssets(gift, [{ ...assets[0], blob: 'not a blob' }]).length, 1);
    assert.equal(validateAssets(gift, [assets[0], assets[0]]).length, 1, 'id ซ้ำ');
    assert.equal(validateAssets(gift, 'nope').length, 1);
  });

  it('assertValidGift โยน AppError gift/invalid พร้อมรายการปัญหา', () => {
    assert.doesNotThrow(() => assertValidGift(validGift()));
    assert.throws(() => assertValidGift(validGift({ sender: { name: '' } })), (err) => {
      assert.ok(err instanceof AppError);
      assert.equal(err.code, 'gift/invalid');
      assert.deepEqual(err.details.issues, [{ code: 'required', field: 'sender.name' }]);
      return true;
    });
  });
});

describe('normalizeGift', () => {
  it('theme ที่ไม่รู้จัก → default', () => {
    assert.equal(normalizeGift(validGift({ theme: 'neon' })).theme, DEFAULT_THEME);
    assert.equal(normalizeGift(validGift({ theme: 42 })).theme, DEFAULT_THEME);
    assert.equal(normalizeGift(validGift({ theme: undefined })).theme, DEFAULT_THEME);
  });

  it('block ชนิดที่ไม่รู้จัก → เก็บไว้ตามเดิม (ไม่ทำข้อมูลจากเวอร์ชันใหม่หาย)', () => {
    const flower = { id: 'f', type: 'flower', kind: 'rose', count: 3 };
    const gift = normalizeGift(validGift({ blocks: [flower, { id: 'm', type: 'message', text: 'x' }] }));
    assert.deepEqual(gift.blocks[0], flower);
    assert.notEqual(gift.blocks[0], flower, 'ต้องเป็นสำเนา');
    assert.equal(gift.blocks.length, 2);
  });

  it('block ที่รูปร่างเสีย → ทิ้ง', () => {
    const blocks = [
      null, 'x', { type: 'message', text: 'ไม่มี id' }, { id: 'a' },
      { id: 'b', type: 'message', text: 123 }, { id: 'c', type: 'photo' },
      { id: 'ok', type: 'message', text: 'ดี' }, { id: 'p', type: 'photo', assetId: 'a1', alt: 'รูป' }
    ];
    const gift = normalizeGift(validGift({ blocks }));
    assert.deepEqual(gift.blocks, [
      { id: 'ok', type: 'message', text: 'ดี' },
      { id: 'p', type: 'photo', assetId: 'a1', alt: 'รูป' }
    ]);
  });

  it('คืน null ถ้ากู้ไม่ได้', () => {
    assert.equal(normalizeGift(null), null);
    assert.equal(normalizeGift('x'), null);
    assert.equal(normalizeGift([]), null);
    assert.equal(normalizeGift(validGift({ id: '' })), null);
    assert.equal(normalizeGift(validGift({ recipient: { name: 5 } })), null);
    assert.equal(normalizeGift(validGift({ sender: null })), null);
    assert.equal(normalizeGift(validGift({ schemaVersion: 1 })), null);
    assert.equal(normalizeGift(validGift({ schemaVersion: SCHEMA_VERSION + 1 })), null, 'เวอร์ชันใหม่กว่าที่โค้ดรู้จัก');
  });

  it('วันที่เสีย → null (ไม่ crash), blocks ไม่ใช่ array → []', () => {
    const gift = normalizeGift(validGift({ createdAt: 'x', updatedAt: 5, blocks: 'nope' }));
    assert.equal(gift.createdAt, null);
    assert.equal(gift.updatedAt, null);
    assert.deepEqual(gift.blocks, []);
  });

  it('ไม่แก้ object ต้นทาง', () => {
    const raw = validGift({ theme: 'neon' });
    const snapshot = structuredClone(raw);
    normalizeGift(raw);
    assert.deepEqual(raw, snapshot);
  });
});

describe('summarizeGift / compareNewestFirst', () => {
  it('สรุปจาก block แรกของแต่ละชนิด', () => {
    const gift = validGift({ blocks: [{ id: 'p', type: 'photo', assetId: 'a1' }, { id: 'm', type: 'message', text: 'ข้อความ' }] });
    assert.deepEqual(summarizeGift(gift), {
      id: gift.id, createdAt: gift.createdAt, recipientName: 'มายด์', senderName: 'ปั๊ม',
      theme: DEFAULT_THEME, messageText: 'ข้อความ', photoAssetId: 'a1', thumbAssetId: null, photoCount: 1, balloonCount: 0, balloonColors: [], productId: null, envelopeId: null, hero: null, openAt: null
    });
    // S14: ดอกไม้ block แรก (สำเนา) สำหรับรูปย่อ/meta ของหน้ารายการ
    const stem = { id: 's', type: 'stem', productId: 'daisy', sleeve: 'kraft-red' };
    assert.deepEqual(summarizeGift(validGift({ blocks: [stem, { id: 'm', type: 'message', text: 'ก' }] })).hero, stem);
    // S13: ซองที่มีอยู่ → envelopeId / ซองที่ไม่มีแล้วหรือชนิดอื่น → null (= กล่อง)
    assert.equal(summarizeGift(validGift({ packaging: { type: 'envelope', envelopeId: 'env-kraft' } })).envelopeId, 'env-kraft');
    assert.equal(summarizeGift(validGift({ packaging: { type: 'envelope', envelopeId: 'env-gone' } })).envelopeId, null);
    const withThumb = validGift({ blocks: [{ id: 'p', type: 'photo', assetId: 'a1', thumbAssetId: 't1' }] });
    assert.equal(summarizeGift(withThumb).thumbAssetId, 't1');
    assert.deepEqual(summarizeGift(validGift({ blocks: [] })).messageText, '');
    assert.equal(summarizeGift(validGift()).photoAssetId, null);
  });

  it('เรียงใหม่สุดก่อน รายการไม่มีวันที่ไปท้าย', () => {
    const list = [
      { id: 'old', createdAt: '2025-01-01T00:00:00.000Z' },
      { id: 'none', createdAt: null },
      { id: 'new', createdAt: '2026-01-01T00:00:00.000Z' }
    ];
    assert.deepEqual(list.sort(compareNewestFirst).map((g) => g.id), ['new', 'old', 'none']);
  });
});

describe('รูปย่อ (photo block thumbAssetId — additive, ไม่ bump schema)', () => {
  const thumbInput = () => {
    const blob = new Blob([new Uint8Array([9])], { type: 'image/jpeg' });
    return { blob, mime: 'image/jpeg', width: 5, height: 10, bytes: blob.size };
  };

  it('มีรูปย่อ: ได้ asset 2 ตัว (รูปเต็ม + รูปย่อ) และ block ชี้ทั้งคู่', () => {
    const photo = { ...photoInput(), thumb: thumbInput() };
    const { gift, assets } = createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค', photo }, env());
    const block = gift.blocks.find((b) => b.type === 'photo');
    assert.equal(assets.length, 2);
    assert.equal(block.assetId, assets[0].id);
    assert.equal(block.thumbAssetId, assets[1].id);
    assert.equal(assets[1].giftId, gift.id);
    assert.equal(assets[1].width, 5);
    assert.equal(assets[1].blob, photo.thumb.blob);
    assert.deepEqual(photoAssetIds(gift), [assets[0].id, assets[1].id]);
    assert.deepEqual(validateGift(gift), []);
    assert.deepEqual(validateAssets(gift, assets), []);
  });

  it('ไม่มีรูปย่อ: photo block มีรูปร่างเหมือนก่อน S9 ทุก field', () => {
    const { gift, assets } = createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค', photo: photoInput() }, env());
    assert.deepEqual(Object.keys(gift.blocks[0]).sort(), ['assetId', 'id', 'type']);
    assert.equal(assets.length, 1);
    assert.equal(gift.schemaVersion, SCHEMA_VERSION);
  });

  it('validate: thumbAssetId ว่าง ไม่ใช่ string หรือซ้ำกับ assetId → invalid', () => {
    const message = { id: 'm', type: 'message', text: 'ข้อความ' };
    for (const thumbAssetId of ['', 42, null, 'a1']) {
      const gift = validGift({ blocks: [{ id: 'p', type: 'photo', assetId: 'a1', thumbAssetId }, message] });
      assert.deepEqual(fields(validateGift(gift)), ['invalid:photo.thumbAssetId'], String(thumbAssetId));
    }
  });

  it('normalize: เก็บ thumbAssetId ที่ใช้ได้ ทิ้งที่เสีย (ใช้รูปเต็มแทน)', () => {
    const base = validGift();
    const read = (thumbAssetId) => normalizeGift({ ...base, blocks: [{ id: 'p', type: 'photo', assetId: 'a1', thumbAssetId }] }).blocks[0];
    assert.equal(read('t1').thumbAssetId, 't1');
    for (const bad of ['', 42, 'a1', undefined]) assert.equal('thumbAssetId' in read(bad), false, String(bad));
  });
});

describe('describeUnreadable (รายการที่ถูกซ่อน)', () => {
  it('อ่านได้ปกติ → null', () => {
    const gift = validGift();
    assert.equal(describeUnreadable(gift, gift.id), null);
  });

  it('schema ใหม่กว่า → newer พร้อมชื่อผู้รับ', () => {
    const gift = validGift({ schemaVersion: SCHEMA_VERSION + 1, recipient: { name: '  มายด์ ' } });
    assert.deepEqual(describeUnreadable(gift, gift.id), { id: gift.id, reason: 'newer', recipientName: 'มายด์' });
  });

  it('ข้อมูลเสีย → damaged (ชื่อผู้รับ null ถ้าอ่านไม่ได้)', () => {
    assert.deepEqual(describeUnreadable({ schemaVersion: SCHEMA_VERSION, id: 'x' }, 'x'), { id: 'x', reason: 'damaged', recipientName: null });
    assert.deepEqual(describeUnreadable('ขยะ', 'y'), { id: 'y', reason: 'damaged', recipientName: null });
    assert.deepEqual(describeUnreadable({ schemaVersion: 1, recipient: { name: 'แม่' } }, 'z'), { id: 'z', reason: 'damaged', recipientName: 'แม่' });
  });

  it('key ที่ไม่ใช่ string ที่ไม่ว่าง → null (ลบผ่าน API ไม่ได้)', () => {
    for (const key of [42, '', null, undefined]) assert.equal(describeUnreadable({ broken: true }, key), null, String(key));
  });
});
