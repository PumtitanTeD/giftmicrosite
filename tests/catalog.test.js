/* ตรวจแคตตาล็อกสินค้า: ข้อมูล ↔ ไฟล์ภาพ ↔ ข้อความใน i18n และกฎคอนเทนต์ (ดิจิทัล ฟรี)
 * CREDITS, manifest และชิ้นส่วน (PARTS) ตรวจใน tests/assets.test.js */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { LIMITS, MOTION, PRODUCT_EFFECTS, PRODUCT_SETTLE_EFFECTS } from '../src/config.js';
import { CATALOG } from '../src/content/catalog.js';
import { OCCASIONS } from '../src/content/templates.js';
import { getProduct, productEffects, productSettleEffects, productsForOccasion, selectableProducts } from '../src/core/products.js';
import { has, keys, t } from '../src/i18n/th.js';
import { EFFECTS } from '../src/ui/effects/index.js';
import { readWebp } from './shared/webp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTS_DIR = path.join(ROOT, 'assets', 'products');
const MAX_IMAGE_BYTES = 500 * 1024;
const ids = CATALOG.map((product) => product.id);
/** ตามบรีฟ S6 (3 ช่อแรก) S12 (10 ช่อใหม่) และ S18 (ช่อเทศกาล 3) — ลำดับ = ลำดับในตัวเลือก */
const SPEC = {
  'rose-red': ['กุหลาบแดง', 'บอกรักจากใจ', 'ช่อกุหลาบแดง', '#c8243c', ['anniversary', 'miss']],
  sunflower: ['ทานตะวัน', 'ส่งความสดใสและกำลังใจ', 'ช่อทานตะวัน', '#f2b320', ['cheer', 'birthday', 'congrats']],
  'tulip-mix': ['ทิวลิปคละสี', 'ส่งความสุขและความปรารถนาดี', 'ช่อทิวลิปคละสี', '#e8608c', ['birthday', 'thanks', 'congrats']],
  'rose-pink': ['กุหลาบชมพู', 'ขอบคุณและชื่นชมจากใจ', 'ช่อกุหลาบชมพู', '#e0607e', ['thanks', 'birthday']],
  'rose-white': ['กุหลาบขาว', 'ความรักที่บริสุทธิ์และจริงใจ', 'ช่อกุหลาบขาว', '#d9c49a', ['anniversary', 'sorry']],
  'lily-white': ['ลิลลี่ขาว', 'ความสงบและความปรารถนาดี', 'ช่อลิลลี่ขาว', '#8fae6b', ['thanks', 'cheer']],
  'peony-pink': ['พีโอนี', 'ความสุข โชคดี และรุ่งเรือง', 'ช่อพีโอนีสีชมพู', '#e5738f', ['birthday', 'congrats', 'anniversary']],
  'hydrangea-blue': ['ไฮเดรนเยีย', 'ขอบคุณที่เข้าใจกันเสมอ', 'ช่อไฮเดรนเยียสีฟ้า', '#6f86d6', ['sorry', 'thanks']],
  carnation: ['คาร์เนชั่น', 'ความรักและความผูกพันที่มีต่อแม่', 'ช่อคาร์เนชั่นสีชมพูแดง', '#d9445a', ['mother', 'thanks']],
  'orchid-purple': ['กล้วยไม้ม่วง', 'ความสง่างามและความชื่นชม', 'ช่อกล้วยไม้สีม่วง', '#a64fc0', ['congrats']],
  daisy: ['เดซี่', 'ความสดใสและมิตรภาพ', 'ช่อเดซี่', '#e8b923', ['cheer', 'birthday', 'miss']],
  lavender: ['ลาเวนเดอร์', 'ความสงบใจและความห่วงใย', 'ช่อลาเวนเดอร์', '#8c6bb1', ['miss', 'cheer']],
  jasmine: ['มะลิ', 'ความรักบริสุทธิ์ของแม่', 'ช่อดอกมะลิ', '#8fb06a', ['mother']],
  // บรีฟ S18: ช่อเทศกาล (alt เขียนเองในโค้ด — บรีฟไม่ได้ระบุ)
  'xmas-rose': ['ช่อคริสต์มาส', 'ส่งความอบอุ่นและความสุขช่วงคริสต์มาส', 'ช่อกุหลาบแดงกับกิ่งสนและลูกสน', '#b3262d', ['christmas']],
  'newyear-gold': ['ช่อปีใหม่สีทอง', 'เริ่มต้นปีใหม่ด้วยโชคดีและความสำเร็จ', 'ช่อดอกไม้โทนขาวทอง', '#d6a93e', ['newyear']],
  'valentine-heart': ['ช่อหัวใจวาเลนไทน์', 'บอกรักให้ชัดในวันแห่งความรัก', 'ช่อกุหลาบแดงจัดเป็นรูปหัวใจ', '#d42a4c', ['valentine', 'anniversary']]
};
/** บรีฟ S20: ช็อกโกแลต + ตุ๊กตา (ของขวัญหลัก category 'gift') — [ชื่อ, ความหมาย, alt, accent, occasions, kind] (alt เขียนเองในโค้ด — บรีฟไม่ได้ระบุ) */
const GIFT_SPEC = {
  'choc-heart': ['กล่องช็อกโกแลตหัวใจ', 'หวานๆ แทนคำว่ารัก', 'กล่องช็อกโกแลตรูปหัวใจ', '#c8264f', ['valentine', 'anniversary'], 'chocolate'],
  'choc-gold': ['กล่องช็อกโกแลตสีทอง', 'ของหวานสำหรับวันพิเศษ', 'กล่องช็อกโกแลตสีทองผูกโบว์', '#d6a93e', ['congrats', 'thanks', 'birthday'], 'chocolate'],
  'choc-kraft': ['ทรัฟเฟิลกล่องคราฟท์', 'ความหวานเรียบง่ายจากใจ', 'ทรัฟเฟิลช็อกโกแลตในกล่องกระดาษคราฟท์', '#a0703f', ['thanks', 'sorry'], 'chocolate'],
  'bear-brown': ['ตุ๊กตาหมีสีน้ำตาล', 'เพื่อนกอดยามคิดถึง', 'ตุ๊กตาหมีสีน้ำตาล', '#a86b3c', ['miss', 'cheer', 'birthday'], 'teddy'],
  'bear-white': ['ตุ๊กตาหมีขาวโบว์ชมพู', 'ความอ่อนโยนและความห่วงใย', 'ตุ๊กตาหมีสีขาวผูกโบว์สีชมพู', '#e8a0b4', ['sorry', 'cheer'], 'teddy'],
  'bear-pink': ['ตุ๊กตาหมีชมพูกอดหัวใจ', 'ส่งหัวใจไปให้ทั้งดวง', 'ตุ๊กตาหมีสีชมพูกอดหัวใจสีแดง', '#e06a8a', ['valentine', 'miss', 'anniversary'], 'teddy']
};
const FLOWERS = Object.keys(SPEC);
const GIFTS = Object.keys(GIFT_SPEC);
const ALL_SPEC = { ...SPEC, ...GIFT_SPEC };
const VISIBLE = Object.keys(ALL_SPEC);
const HIDDEN = CATALOG.filter((product) => product.hidden).map((product) => product.id);
const visibleIds = CATALOG.filter((product) => !product.hidden).map((product) => product.id);

describe('แคตตาล็อก (src/content/catalog.js)', () => {
  it('ช่อดอกไม้ที่เปิดใช้ 16 ช่อตามลำดับในบรีฟ (S18 เปิดช่อเทศกาล) ตามด้วยช็อกโกแลต 3 + ตุ๊กตา 3 (S20)', () => {
    assert.deepEqual(visibleIds, VISIBLE);
    assert.deepEqual(CATALOG.filter((product) => product.category === 'flower').map((product) => product.id), FLOWERS);
    assert.deepEqual(CATALOG.filter((product) => product.category === 'gift').map((product) => [product.id, product.kind]), GIFTS.map((id) => [id, GIFT_SPEC[id][5]]));
    assert.ok(CATALOG.every((product) => (product.category === 'gift') === (product.kind !== undefined)), 'kind มีเฉพาะ category gift');
  });

  it('S18: ไม่เหลือช่อที่ hidden (ช่อเทศกาลเปิดแล้ว) — กลไก hidden ยังอยู่ใน core', () => {
    assert.deepEqual(HIDDEN, []);
    for (const id of HIDDEN) {
      assert.equal(getProduct(id), null, id);
      assert.ok(!selectableProducts().some((product) => product.id === id), id);
      assert.ok(!productsForOccasion(null).some((product) => product.id === id), id);
    }
  });

  it('id ไม่ซ้ำ และเป็นตัวพิมพ์เล็กคั่นด้วยขีด (ใช้ใน URL, ชื่อไฟล์ และ key ของ i18n ได้)', () => {
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/, id);
  });

  it('แก้แคตตาล็อกตอนรันไม่ได้ (frozen)', () => {
    assert.ok(Object.isFrozen(CATALOG));
    assert.ok(CATALOG.every((product) => Object.isFrozen(product)));
  });

  it('entry มี field ครบ และไม่มี field ราคา (สินค้าเป็นดิจิทัลและฟรี)', () => {
    for (const product of CATALOG) {
      const extra = Object.keys(product).filter((key) => !['id', 'category', 'kind', 'image', 'width', 'height', 'thumb', 'thumbWidth', 'thumbHeight', 'accent', 'occasions', 'retired', 'hidden'].includes(key));
      assert.deepEqual(extra, [], product.id);
      assert.ok(Number.isInteger(product.width) && product.width > 0, product.id);
      assert.ok(Number.isInteger(product.height) && product.height > 0, product.id);
      assert.equal(product.thumbWidth, 280, product.id);
      assert.equal(product.thumbHeight, 350, product.id);
      assert.equal(product.thumbWidth / product.thumbHeight, product.width / product.height, product.id + ' ภาพย่อต้องสัดส่วนเดียวกับภาพเต็ม');
    }
  });

  it('accent เป็นสี hex 6 หลัก ตามที่กำหนด', () => {
    for (const product of CATALOG) assert.match(product.accent, /^#[0-9a-f]{6}$/, product.id);
    assert.deepEqual(Object.fromEntries(CATALOG.filter((p) => !p.hidden).map((p) => [p.id, p.accent])), Object.fromEntries(VISIBLE.map((id) => [id, ALL_SPEC[id][3]])));
  });

  it('occasions ตามบรีฟ S12 / ทุก id อยู่ในชุดเดียวกับเทมเพลต / ทุกโอกาสมีช่ออย่างน้อย 1 ช่อ', () => {
    const occasionIds = OCCASIONS.map((occasion) => occasion.id);
    for (const product of CATALOG) {
      if (!product.hidden) assert.deepEqual([...product.occasions], ALL_SPEC[product.id][4], product.id);
      assert.ok(Object.isFrozen(product.occasions), product.id);
      for (const id of product.occasions) assert.ok(occasionIds.includes(id), `${product.id}: โอกาส "${id}" ไม่มีในเทมเพลต`);
    }
    for (const id of occasionIds) assert.ok(CATALOG.some((product) => product.category === 'flower' && product.occasions.includes(id)), `โอกาส "${id}" ไม่มีช่อดอกไม้`);
  });
});

/** โฟลเดอร์ภาพตามประเภทสินค้า: ช่อดอกไม้ assets/products/ / ช็อกโกแลตและตุ๊กตา assets/gifts/ (ชุด v2 ที่นำเข้าใน S17) */
const dirOf = (product) => (product.category === 'gift' ? 'assets/gifts' : 'assets/products');

describe('ไฟล์ภาพสินค้า (assets/products/ + assets/gifts/)', () => {
  it('ไฟล์ภาพมีจริง อยู่ใต้โฟลเดอร์ตามประเภท ตั้งชื่อตาม id และ path ไม่ออกนอกโปรเจกต์', () => {
    for (const product of CATALOG) {
      assert.ok(product.image.startsWith(dirOf(product) + '/'), product.id);
      assert.match(product.image, /^assets\/(products|gifts)\/[a-z0-9-]+\.(webp|png|jpg|svg)$/, product.id);
      assert.equal(path.basename(product.image, path.extname(product.image)), product.id, 'ชื่อไฟล์ต้องตรงกับ id');
      const file = path.join(ROOT, product.image);
      assert.ok(existsSync(file) && statSync(file).isFile(), `ไม่พบไฟล์ ${product.image}`);
    }
  });

  it('ภาพจริงเป็น WebP: ขนาดจริงของไฟล์ตรงกับ width/height ในแคตตาล็อก (กัน layout กระโดด)', () => {
    for (const product of CATALOG) {
      assert.ok(product.image.endsWith('.webp'), product.image);
      const info = readWebp(path.join(ROOT, product.image));
      assert.equal(info.width, product.width, product.image + ' width');
      assert.equal(info.height, product.height, product.image + ' height');
      assert.equal(info.animated, false, product.image);
    }
  });

  it('ภาพมีช่อง alpha (พื้นหลังโปร่งใส) — วางบนธีมสีใดก็ได้', () => {
    for (const product of CATALOG) {
      assert.equal(readWebp(path.join(ROOT, product.image)).alpha, true, product.image);
    }
  });

  it('แต่ละไฟล์ไม่เกิน 500KB', () => {
    for (const product of CATALOG) {
      const { bytes } = readWebp(path.join(ROOT, product.image));
      assert.ok(bytes > 0 && bytes <= MAX_IMAGE_BYTES, `${product.image} = ${Math.round(bytes / 1024)}KB`);
    }
  });

  it('ภาพย่อ: <id>-thumb.webp ขนาดตรงแคตตาล็อก มี alpha และเล็ก (≤ 40KB)', () => {
    for (const product of CATALOG) {
      assert.equal(product.thumb, `${dirOf(product)}/${product.id}-thumb.webp`);
      const info = readWebp(path.join(ROOT, product.thumb));
      assert.equal(info.width, product.thumbWidth, product.thumb);
      assert.equal(info.height, product.thumbHeight, product.thumb);
      assert.equal(info.alpha, true, product.thumb);
      assert.equal(info.animated, false, product.thumb);
      assert.ok(info.bytes <= 40 * 1024, `${product.thumb} = ${Math.round(info.bytes / 1024)}KB`);
    }
  });

  it('ไม่มีไฟล์ค้างที่แคตตาล็อกไม่ได้ใช้ (ภาพชั่วคราวถูกลบแล้ว)', () => {
    const used = new Set(CATALOG.flatMap((product) => [path.basename(product.image), path.basename(product.thumb)]));
    const stray = readdirSync(PRODUCTS_DIR).filter((name) => !used.has(name));
    assert.deepEqual(stray, []);
  });

});

describe('ข้อความของสินค้าใน i18n', () => {
  it('ทุกสินค้าที่เปิดใช้มีชื่อ ความหมาย และ alt (hidden ยังไม่ต้องมี)', () => {
    for (const id of visibleIds) {
      for (const part of ['name', 'meaning', 'alt']) {
        assert.ok(has(`product.${id}.${part}`), `ขาด product.${id}.${part}`);
        assert.ok(t(`product.${id}.${part}`).trim().length > 0);
      }
    }
  });

  it('ชื่อ ความหมาย และ alt ตรงตามบรีฟทุกช่อ', () => {
    for (const id of VISIBLE) {
      const [name, meaning, alt] = ALL_SPEC[id];
      assert.deepEqual([t(`product.${id}.name`), t(`product.${id}.meaning`), t(`product.${id}.alt`)], [name, meaning, alt], id);
    }
  });

  it('ข้อความตรงตามที่กำหนด', () => {
    assert.equal(t('product.rose-red.name'), 'กุหลาบแดง');
    assert.equal(t('product.rose-red.meaning'), 'บอกรักจากใจ');
    assert.equal(t('product.sunflower.name'), 'ทานตะวัน');
    assert.equal(t('product.sunflower.meaning'), 'ส่งความสดใสและกำลังใจ');
    assert.equal(t('product.tulip-mix.name'), 'ทิวลิปคละสี');
    assert.equal(t('product.tulip-mix.meaning'), 'ส่งความสุขและความปรารถนาดี');
  });

  it('ป้ายในการ์ดของหน้าผู้รับ: "<ชื่อช่อ> · <ความหมาย>"', () => {
    assert.equal(t('gift.productLabel', { name: t('product.rose-red.name'), meaning: t('product.rose-red.meaning') }), 'กุหลาบแดง · บอกรักจากใจ');
  });

  it('ไม่มี key ของสินค้าที่ไม่อยู่ในแคตตาล็อก', () => {
    const orphan = keys()
      .filter((key) => key.startsWith('product.'))
      .filter((key) => !visibleIds.some((id) => key.startsWith(`product.${id}.`)));
    assert.deepEqual(orphan, []);
  });

  it('กฎคอนเทนต์: ไม่มีข้อความเรื่องราคา การชำระเงิน หรือการส่งของจริง', () => {
    const forbidden = /บาท|฿|ราคา|ชำระ|จ่ายเงิน|สั่งซื้อ|ซื้อ|ตะกร้า|จัดส่ง|ค่าส่ง/;
    const found = keys().filter((key) => forbidden.test(t(key)));
    assert.deepEqual(found, []);
  });
});

describe('core/products.js', () => {
  it('getProduct: id ที่เปิดใช้ → entry, อื่นๆ (รวม hidden) → null', () => {
    assert.equal(getProduct('rose-red'), CATALOG[0]);
    for (const bad of ['orchid-9000', '', 'ROSE-RED', 'constructor', '__proto__', null, undefined, 42, {}, ...HIDDEN]) {
      assert.equal(getProduct(bad), null, String(bad));
    }
  });

  it('selectableProducts: ตามลำดับแคตตาล็อก กรองตามประเภทได้ และไม่รวมที่เลิกใช้', () => {
    assert.deepEqual(selectableProducts('flower').map((p) => p.id), FLOWERS);
    assert.deepEqual(selectableProducts('gift').map((p) => p.id), GIFTS);
    assert.deepEqual(selectableProducts('no-such-category'), []);
    assert.ok(selectableProducts().every((p) => !p.retired));
  });

  it('productsForOccasion: กรองตาม occasions / ว่าง = ทั้งหมด / โอกาสที่ไม่มี = []', () => {
    assert.deepEqual(productsForOccasion(null, 'flower').map((p) => p.id), FLOWERS);
    assert.deepEqual(productsForOccasion('valentine', 'gift').map((p) => p.id), ['choc-heart', 'bear-pink']);
    assert.deepEqual(productsForOccasion('mother', 'flower').map((p) => p.id), ['carnation', 'jasmine']);
    assert.deepEqual(productsForOccasion('congrats', 'flower').map((p) => p.id), ['sunflower', 'tulip-mix', 'peony-pink', 'orchid-purple']);
    assert.deepEqual(productsForOccasion('nope', 'flower'), []);
    // S18: โอกาสเทศกาล
    assert.deepEqual(productsForOccasion('christmas', 'flower').map((p) => p.id), ['xmas-rose']);
    assert.deepEqual(productsForOccasion('newyear', 'flower').map((p) => p.id), ['newyear-gold']);
    assert.deepEqual(productsForOccasion('valentine', 'flower').map((p) => p.id), ['valentine-heart']);
    assert.ok(productsForOccasion('anniversary', 'flower').some((p) => p.id === 'valentine-heart'));
  });

  it('ข้อจำกัด: ของขวัญหนึ่งชิ้นมีสินค้าได้ 0–1', () => {
    assert.deepEqual(LIMITS.productBlocks, { min: 0, max: 1 });
  });
});

describe('effect ของสินค้า (config.PRODUCT_EFFECTS)', () => {
  it('ช่อดอกไม้มี effect "petals" และสินค้าที่ไม่รู้จัก/ประเภทอื่นไม่มี effect', () => {
    assert.deepEqual(PRODUCT_EFFECTS.flower, ['petals']);
    assert.deepEqual(productEffects(getProduct('rose-red')), ['petals']);
    assert.deepEqual(productEffects(null), []);
    assert.deepEqual(productEffects({ id: 'x', category: 'constructor' }), []);
    assert.ok(Object.isFrozen(PRODUCT_EFFECTS) && Object.isFrozen(PRODUCT_EFFECTS.flower));
  });

  it('S12: ช่อดอกไม้มี effect หลังช่อหยุด "sparkle" — อยู่ใน registry และมีเวลาใน MOTION', () => {
    assert.deepEqual(PRODUCT_SETTLE_EFFECTS.flower, ['sparkle']);
    assert.deepEqual(productSettleEffects(getProduct('peony-pink')), ['sparkle']);
    assert.deepEqual(productSettleEffects(null), []);
    for (const names of Object.values(PRODUCT_SETTLE_EFFECTS)) {
      for (const name of names) {
        assert.equal(typeof EFFECTS[name], 'function', name);
        assert.equal(typeof MOTION[name + 'Ms'], 'number', name);
      }
    }
  });

  it('ทุกประเภทใน PRODUCT_EFFECTS มีสินค้าในแคตตาล็อก และ effect ทุกชื่อมีใน registry พร้อมเวลาใน MOTION', () => {
    const categories = new Set([...CATALOG.map((product) => product.category), 'cake']); // S19: เค้กอยู่ใน PARTS.cake (ไม่มีภาพย่อแบบช่อ — วาดด้วย cake-composer)
    for (const [category, names] of Object.entries(PRODUCT_EFFECTS)) {
      assert.ok(categories.has(category), `ไม่มีสินค้าประเภท "${category}"`);
      for (const name of names) {
        assert.equal(typeof EFFECTS[name], 'function', `ไม่มี effect "${name}"`);
        assert.equal(typeof MOTION[name + 'Ms'], 'number', `ไม่มี MOTION.${name}Ms`);
      }
    }
  });
});
