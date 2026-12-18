/* Data model รอบ 2 (S10): packaging, block stem / bouquet-custom, message.pages
 * ทั้งหมดเป็น additive ใน schema v2 (ไม่ bump เวอร์ชัน ดู docs/DATA-MODEL.md)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIMITS, SCHEMA_VERSION } from '../src/config.js';
import { PARTS } from '../src/content/catalog.js';
import {
  PAGE_SEPARATOR, createGift, messagePages, normalizeGift, packagingOf, summarizeGift, validateGift
} from '../src/core/gift.js';
import { migrateToCurrent } from '../src/core/migrate.js';
import { hasPart } from '../src/core/parts.js';
import { createStorage } from '../src/services/storage/index.js';

const NOW = () => new Date('2026-11-14T03:00:00.000Z');
function counterIds() { let n = 0; return () => 'id-' + (++n); }
const env = () => ({ newId: counterIds(), now: NOW });
const base = { recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี' };
const fields = (issues) => issues.map((i) => i.code + ':' + i.field).sort();

const message = { id: 'm', type: 'message', text: 'สวัสดี' };
const stored = (extra = {}, blocks = [message]) => ({
  schemaVersion: SCHEMA_VERSION,
  id: 'g1',
  createdAt: NOW().toISOString(),
  updatedAt: NOW().toISOString(),
  recipient: { name: 'มายด์' },
  sender: { name: 'ปั๊ม' },
  theme: 'warm',
  blocks,
  ...extra
});

const stem = (productId = 'rose-red', sleeve = 'kraft-red') => ({ id: 's', type: 'stem', productId, sleeve });
const bouquet = (overrides = {}) => ({
  id: 'b',
  type: 'bouquet-custom',
  stems: [{ productId: 'rose-red', count: 3 }, { productId: 'tulip-pink', count: 2 }],
  fillers: [{ productId: 'babys-breath', count: 1 }],
  wrap: 'kraft',
  ribbon: 'red',
  ...overrides
});

describe('core/parts.js', () => {
  it('hasPart ตรวจ id ตามชนิด และไม่หลุดไปชนิดอื่นหรือ prototype', () => {
    assert.equal(hasPart('stem', 'rose-red'), true);
    assert.equal(hasPart('sleeve', 'rose-red'), false);
    assert.equal(hasPart('envelope', 'env-kraft'), true);
    for (const [kind, id] of [['stem', 'toString'], ['constructor', 'x'], ['__proto__', 'x'], ['stem', 7], ['stem', null], ['nope', 'rose-red']]) {
      assert.equal(hasPart(kind, id), false, `${kind}/${String(id)}`);
    }
  });
});

describe('ของขวัญเดิมไม่เปลี่ยน', () => {
  it('createGift ที่ไม่ใช้ของใหม่ → ไม่มี packaging / pages และ block เหมือนก่อน S10', () => {
    const { gift } = createGift({ ...base, productId: 'rose-red' }, env());
    assert.equal('packaging' in gift, false);
    assert.deepEqual(gift.blocks, [
      { id: 'id-2', type: 'product', productId: 'rose-red' },
      { id: 'id-3', type: 'message', text: 'สวัสดี' }
    ]);
    assert.deepEqual(validateGift(gift), []);
  });

  it('packaging box ที่ส่งมา → ไม่เขียน field (box คือค่าเริ่มต้น)', () => {
    const { gift } = createGift({ ...base, packaging: { type: 'box' } }, env());
    assert.equal('packaging' in gift, false);
    assert.deepEqual(packagingOf(gift), { type: 'box' });
  });

  it('ข้อมูลที่ย้ายจาก v1 ยังผ่าน validate และ normalize แล้วไม่เปลี่ยน', () => {
    const v1 = { v: 1, id: 'old', to: 'แม่', from: 'ปั๊ม', message: 'รักแม่', photo: null, theme: 'default', createdAt: 1700000000000 };
    const { gift } = migrateToCurrent(v1);
    assert.deepEqual(validateGift(gift), []);
    assert.deepEqual(normalizeGift(gift), gift);
  });

  it('ของขวัญ v2 ก่อน S10 ทุกรูปแบบ (ไม่มีดอก / ช่อ / รูป+รูปย่อ) normalize แล้วเหมือนเดิมทุก field', () => {
    const shapes = [
      stored(),
      stored({}, [{ id: 'p', type: 'product', productId: 'sunflower' }, message]),
      stored({}, [{ id: 'ph', type: 'photo', assetId: 'a1', thumbAssetId: 'a2', alt: 'รูป' }, message])
    ];
    for (const raw of shapes) assert.deepEqual(normalizeGift(structuredClone(raw)), raw);
  });
});

describe('packaging', () => {
  it('envelope ที่อ้างซองในแคตตาล็อก → ผ่าน และ packagingOf คืนซองนั้น / ซองที่ hidden (S17) = เหมือนไม่มี', () => {
    for (const { id } of PARTS.envelope.filter((part) => part.hidden)) {
      const gift = stored({ packaging: { type: 'envelope', envelopeId: id } });
      assert.deepEqual(validateGift(gift).map((issue) => issue.field), ['packaging.envelopeId'], id);
      assert.deepEqual(packagingOf(gift), { type: 'box' });
    }
    for (const { id } of PARTS.envelope.filter((part) => !part.hidden)) {
      const gift = stored({ packaging: { type: 'envelope', envelopeId: id } });
      assert.deepEqual(validateGift(gift), [], id);
      assert.deepEqual(packagingOf(gift), { type: 'envelope', envelopeId: id });
    }
  });

  it('createGift เขียน packaging ซอง', () => {
    const { gift } = createGift({ ...base, packaging: { type: 'envelope', envelopeId: 'acr-frost' } }, env());
    assert.deepEqual(gift.packaging, { type: 'envelope', envelopeId: 'acr-frost' });
    assert.deepEqual(validateGift(gift), []);
  });

  it('envelopeId ผิด → invalid:packaging.envelopeId', () => {
    for (const envelopeId of ['env-gold', '', 'ENV-KRAFT', 'kraft', 7, null, undefined, 'toString']) {
      const packaging = envelopeId === undefined ? { type: 'envelope' } : { type: 'envelope', envelopeId };
      assert.deepEqual(fields(validateGift(stored({ packaging }))), ['invalid:packaging.envelopeId'], String(envelopeId));
    }
  });

  it('packaging ที่รูปร่างเสีย → invalid:packaging / ชนิดที่ไม่รู้จัก (จากเวอร์ชันใหม่กว่า) ผ่าน', () => {
    for (const packaging of [null, 'envelope', [], {}, { type: '' }, { type: 5 }]) {
      assert.deepEqual(fields(validateGift(stored({ packaging }))), ['invalid:packaging'], JSON.stringify(packaging));
    }
    assert.deepEqual(validateGift(stored({ packaging: { type: 'tube', color: 'gold' } })), []);
  });

  it('ตอนอ่าน: ชนิดไม่รู้จักเก็บไว้ แสดงเป็นกล่อง / ซองที่ไม่มีแล้ว แสดงเป็นกล่อง / รูปร่างเสีย → ตัด field', () => {
    const tube = normalizeGift(stored({ packaging: { type: 'tube', color: 'gold' } }));
    assert.deepEqual(tube.packaging, { type: 'tube', color: 'gold' });
    assert.deepEqual(packagingOf(tube), { type: 'box' });
    assert.deepEqual(packagingOf(normalizeGift(stored({ packaging: { type: 'envelope', envelopeId: 'env-gone' } }))), { type: 'box' });
    for (const packaging of [null, 'envelope', [], {}, { type: 7 }]) {
      assert.equal('packaging' in normalizeGift(stored({ packaging })), false, JSON.stringify(packaging));
    }
  });
});

describe('block stem (ดอกเดียว)', () => {
  it('ทุกก้านและทุกปลอกในแคตตาล็อกใช้ได้', () => {
    for (const { id } of PARTS.stem) assert.deepEqual(validateGift(stored({}, [stem(id), message])), [], id);
    for (const { id } of PARTS.sleeve) assert.deepEqual(validateGift(stored({}, [stem('daisy', id), message])), [], id);
  });

  it('createGift วาง stem ก่อนข้อความ', () => {
    const { gift } = createGift({ ...base, stem: { productId: 'sunflower', sleeve: 'pink-white' } }, env());
    assert.deepEqual(gift.blocks[0], { id: 'id-2', type: 'stem', productId: 'sunflower', sleeve: 'pink-white' });
    assert.deepEqual(validateGift(gift), []);
  });

  it('id ผิด: ก้านที่ไม่มี / filler ใช้เป็นดอกเดียวไม่ได้ / ช่อสำเร็จไม่ใช่ก้าน / ปลอกที่ไม่มี', () => {
    for (const productId of ['orchid-9000', 'babys-breath', 'tulip-mix', '', null]) {
      assert.deepEqual(fields(validateGift(stored({}, [stem(productId), message]))), ['invalid:stem.productId'], String(productId));
    }
    for (const sleeve of ['gold', 'kraft', '', null, undefined]) {
      const block = { id: 's', type: 'stem', productId: 'rose-red', sleeve };
      assert.deepEqual(fields(validateGift(stored({}, [block, message]))), ['invalid:stem.sleeve'], String(sleeve));
    }
  });

  it('ของขวัญหลักรวมกันได้ไม่เกิน 1 (ช่อสำเร็จ + ดอกเดียว → tooMany — S19 heroBlocks)', () => {
    const blocks = [{ id: 'p', type: 'product', productId: 'rose-red' }, stem(), message];
    assert.deepEqual(fields(validateGift(stored({}, blocks))), ['tooMany:blocks.hero']);
    assert.deepEqual(LIMITS.heroBlocks, { min: 0, max: 1 });
  });

  it('ตอนอ่าน: productId ที่ไม่มีเก็บไว้ / ไม่มี productId → ทิ้ง', () => {
    assert.deepEqual(normalizeGift(stored({}, [stem('orchid-9000'), message])).blocks[0], stem('orchid-9000'));
    assert.deepEqual(normalizeGift(stored({}, [{ id: 's', type: 'stem', sleeve: 'kraft-red' }, message])).blocks, [message]);
  });
});

describe('block bouquet-custom (จัดช่อเอง)', () => {
  it('ช่อที่ถูกต้องผ่าน / createGift สร้างได้', () => {
    assert.deepEqual(validateGift(stored({}, [bouquet(), message])), []);
    const { gift } = createGift({ ...base, customBouquet: { stems: [{ productId: 'daisy', count: 12 }], wrap: 'black', ribbon: 'gold' } }, env());
    assert.deepEqual(gift.blocks[0], { id: 'id-2', type: 'bouquet-custom', stems: [{ productId: 'daisy', count: 12 }], fillers: [], wrap: 'black', ribbon: 'gold' });
    assert.deepEqual(validateGift(gift), []);
  });

  it(`limit: ดอกรวม ${LIMITS.customBouquetStems.min}–${LIMITS.customBouquetStems.max} (ไม่นับ filler) / filler ไม่เกิน ${LIMITS.customBouquetFillers.max}`, () => {
    assert.deepEqual(LIMITS.customBouquetStems, { min: 1, max: 12 });
    const many = [{ productId: 'rose-red', count: 7 }, { productId: 'daisy', count: 5 }];
    assert.deepEqual(validateGift(stored({}, [bouquet({ stems: many, fillers: [{ productId: 'eucalyptus', count: 6 }] }), message])), [], '12 ดอก + filler 6 ผ่าน');
    assert.deepEqual(fields(validateGift(stored({}, [bouquet({ stems: [...many, { productId: 'sunflower', count: 1 }] }), message]))), ['tooMany:bouquet.stems']);
    assert.deepEqual(fields(validateGift(stored({}, [bouquet({ stems: [] }), message]))), ['tooFew:bouquet.stems']);
    assert.deepEqual(fields(validateGift(stored({}, [bouquet({ fillers: [{ productId: 'eucalyptus', count: 4 }, { productId: 'babys-breath', count: 3 }] }), message]))), ['tooMany:bouquet.fillers']);
  });

  it('id ผิด: ก้าน / filler สลับชนิด / ซ้ำ / กระดาษ / โบว์', () => {
    const check = (overrides, expected) => assert.deepEqual(fields(validateGift(stored({}, [bouquet(overrides), message]))), expected, JSON.stringify(overrides));
    check({ stems: [{ productId: 'eucalyptus', count: 1 }] }, ['invalid:bouquet.stems.productId']);
    check({ stems: [{ productId: 'rose-red', count: 1 }, { productId: 'rose-red', count: 2 }] }, ['invalid:bouquet.stems.productId']);
    check({ fillers: [{ productId: 'rose-red', count: 1 }] }, ['invalid:bouquet.fillers.productId']);
    check({ wrap: 'gold' }, ['invalid:bouquet.wrap']);
    check({ ribbon: 'kraft' }, ['invalid:bouquet.ribbon']);
    check({ wrap: undefined, ribbon: undefined }, ['invalid:bouquet.ribbon', 'invalid:bouquet.wrap']);
  });

  it('count ต้องเป็นจำนวนเต็ม ≥ 1 / รายการต้องเป็น array ของ object', () => {
    for (const count of [0, -1, 1.5, '2', null, NaN]) {
      assert.ok(fields(validateGift(stored({}, [bouquet({ stems: [{ productId: 'rose-red', count }] }), message]))).includes('invalid:bouquet.stems.count'), String(count));
    }
    assert.deepEqual(fields(validateGift(stored({}, [bouquet({ stems: 'rose-red' }), message]))), ['invalid:bouquet.stems']);
    assert.deepEqual(fields(validateGift(stored({}, [bouquet({ fillers: undefined }), message]))), ['invalid:bouquet.fillers']);
    assert.ok(fields(validateGift(stored({}, [bouquet({ stems: [null] }), message]))).includes('invalid:bouquet.stems'));
  });

  it('ตอนอ่าน: ตัดรายการที่เสีย เก็บ id ที่ไม่รู้จัก / stems ไม่ใช่ array → ทิ้ง block', () => {
    const raw = bouquet({ stems: [{ productId: 'orchid-9000', count: 2 }, { productId: 'rose-red', count: 0 }, 'x'], fillers: 'oops' });
    const block = normalizeGift(stored({}, [raw, message])).blocks[0];
    assert.deepEqual(block.stems, [{ productId: 'orchid-9000', count: 2 }]);
    assert.deepEqual(block.fillers, []);
    assert.deepEqual(normalizeGift(stored({}, [bouquet({ stems: null }), message])).blocks, [message]);
  });
});

describe('message.pages (การ์ดหลายหน้า)', () => {
  const pagesBlock = (pages, text = pages.join(PAGE_SEPARATOR)) => ({ id: 'm', type: 'message', text, pages });

  it('ไม่มี pages = หน้าเดียวคือ text', () => {
    assert.deepEqual(messagePages(message), ['สวัสดี']);
  });

  it(`มี pages: 1–${LIMITS.messagePages.max} หน้า แต่ละหน้า 1–${LIMITS.messageText} ตัวอักษร / text = pages ต่อกัน`, () => {
    const pages = ['หน้าแรก', 'หน้าสอง', 'หน้าสาม'];
    assert.deepEqual(validateGift(stored({}, [pagesBlock(pages)])), []);
    assert.deepEqual(messagePages(pagesBlock(pages)), pages);
    const full = Array.from({ length: LIMITS.messagePages.max }, () => 'ก'.repeat(LIMITS.messageText));
    assert.deepEqual(validateGift(stored({}, [pagesBlock(full)])), [], 'text รวมยาวเกิน 500 ได้ เมื่อแบ่งหน้า');
    assert.deepEqual(fields(validateGift(stored({}, [pagesBlock([...full, 'เกิน'])]))), ['tooMany:message.pages']);
    assert.deepEqual(fields(validateGift(stored({}, [pagesBlock([], '')]))), ['tooFew:message.pages']);
    assert.deepEqual(fields(validateGift(stored({}, [pagesBlock(['ก', '  '])]))), ['required:message.pages']);
    assert.deepEqual(fields(validateGift(stored({}, [pagesBlock(['ก'.repeat(LIMITS.messageText + 1)])]))), ['tooLong:message.pages']);
  });

  it('text ไม่ตรงกับ pages / pages ไม่ใช่ array → invalid', () => {
    assert.deepEqual(fields(validateGift(stored({}, [pagesBlock(['ก', 'ข'], 'ก')]))), ['invalid:message.text']);
    assert.deepEqual(fields(validateGift(stored({}, [{ id: 'm', type: 'message', text: 'ก', pages: 'ก' }]))), ['invalid:message.pages']);
  });

  it('createGift: หลายหน้า → pages + text รวม / หน้าเดียว → แบบเดิม (ไม่มี pages)', () => {
    const multi = createGift({ ...base, messagePages: [' หนึ่ง ', 'สอง'] }, env()).gift;
    assert.deepEqual(multi.blocks.at(-1), { id: 'id-2', type: 'message', text: 'หนึ่ง' + PAGE_SEPARATOR + 'สอง', pages: ['หนึ่ง', 'สอง'] });
    assert.deepEqual(validateGift(multi), []);
    assert.equal(summarizeGift(multi).messageText, 'หนึ่ง' + PAGE_SEPARATOR + 'สอง');
    const single = createGift({ ...base, messagePages: ['หน้าเดียว'] }, env()).gift;
    assert.deepEqual(single.blocks.at(-1), { id: 'id-2', type: 'message', text: 'หน้าเดียว' });
  });

  it('ตอนอ่าน: pages เสีย → ตัดทิ้ง ใช้ text เป็นหน้าเดียว', () => {
    for (const pages of ['x', [], [1], null]) {
      const block = normalizeGift(stored({}, [{ id: 'm', type: 'message', text: 'ก', pages }])).blocks[0];
      assert.deepEqual(block, { id: 'm', type: 'message', text: 'ก' }, JSON.stringify(pages));
    }
  });
});

describe('field ที่ไม่รู้จักอยู่ครบหลัง round-trip', () => {
  const future = () => stored({
    packaging: { type: 'envelope', envelopeId: 'env-floral', scent: 'rose' },
    futureTopLevel: { nested: [1, 2] },
    recipient: { name: 'มายด์', phoneHash: 'abc' },
    sender: { name: 'ปั๊ม', avatar: 'x' }
  }, [
    { ...stem('rose-white', 'cream-red'), tilt: 12 },
    { id: 'ph', type: 'photo', assetId: 'a1', thumbAssetId: 'a2', crop: [0, 0, 1, 1] },
    { id: 'm', type: 'message', text: 'ก' + PAGE_SEPARATOR + 'ข', pages: ['ก', 'ข'], font: 'hand' },
    { id: 'x', type: 'sticker', sticker: 'heart' }
  ]);

  it('normalizeGift: ทุกระดับ (gift, recipient/sender, packaging, block ที่รู้จัก, block ที่ไม่รู้จัก)', () => {
    assert.deepEqual(normalizeGift(future()), future());
  });

  it('bouquet-custom: field ที่ไม่รู้จักในรายการดอกอยู่ครบ', () => {
    const raw = stored({}, [bouquet({ stems: [{ productId: 'rose-red', count: 2, angle: 5 }], arrangement: 'round' }), message]);
    assert.deepEqual(normalizeGift(structuredClone(raw)), raw);
  });

  it('storage: save → get ได้ field ที่ไม่รู้จักครบ (memory adapter)', async () => {
    const storage = createStorage({ adapter: 'memory' });
    const gift = future();
    gift.blocks = gift.blocks.filter((b) => b.type !== 'photo'); // ไม่มี asset ในเคสนี้
    await storage.gifts.save(gift, []);
    assert.deepEqual(await storage.gifts.get(gift.id), gift);
  });
});
