/* S14: ดอกเดี่ยว + จัดช่อเอง — ข้อความตามบรีฟ ข้อมูลในแคตตาล็อก ป้ายในการ์ด และขอบเขตของหน้าสร้าง */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PARTS } from '../src/content/catalog.js';
import { getPart } from '../src/core/parts.js';
import { t } from '../src/i18n/th.js';
import { flowerLabel } from '../src/ui/format.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** บรีฟ S14: ชื่อ · ความหมาย / accent */
const STEMS = {
  'rose-red': ['กุหลาบแดง', 'บอกรักจากใจ', '#c8243c'],
  'rose-pink': ['กุหลาบชมพู', 'ขอบคุณและชื่นชมจากใจ', '#e0607e'],
  'rose-white': ['กุหลาบขาว', 'ความรักที่บริสุทธิ์และจริงใจ', '#d9c49a'],
  sunflower: ['ทานตะวัน', 'ส่งความสดใสและกำลังใจ', '#f2b320'],
  'tulip-red': ['ทิวลิปแดง', 'รักแท้', '#d23a3a'],
  'tulip-yellow': ['ทิวลิปเหลือง', 'ความร่าเริงและรอยยิ้ม', '#e8b923'],
  'tulip-pink': ['ทิวลิปชมพู', 'ความห่วงใยและความปรารถนาดี', '#e8608c'],
  'lily-white': ['ลิลลี่ขาว', 'ความสงบและความปรารถนาดี', '#8fae6b'],
  'peony-pink': ['พีโอนี', 'ความสุข โชคดี และรุ่งเรือง', '#e5738f'],
  carnation: ['คาร์เนชั่น', 'ความรักและความผูกพันที่มีต่อแม่', '#d9445a'],
  daisy: ['เดซี่', 'ความสดใสและมิตรภาพ', '#e8b923'],
  'orchid-purple': ['กล้วยไม้ม่วง', 'ความสง่างามและความชื่นชม', '#a64fc0']
};

describe('ข้อความและข้อมูลตามบรีฟ S14', () => {
  it('ดอกเดี่ยว 12 ชนิด: ชื่อ · ความหมาย / accent (เท่ากับช่อชนิดเดียวกัน, ทิวลิป 3 สีตามบรีฟ)', () => {
    assert.deepEqual(PARTS.stem.map((part) => part.id), Object.keys(STEMS));
    for (const [id, [name, meaning, accent]] of Object.entries(STEMS)) {
      assert.equal(t(`stem.${id}.name`), name, id);
      assert.equal(t(`stem.${id}.meaning`), meaning, id);
      assert.equal(getPart('stem', id).accent, accent, id);
    }
  });

  it('ดอกเสริม / สีกระดาษห่อ ริบบิ้น ปลอก ตามลำดับในบรีฟ + มีสีวงกลม (hex)', () => {
    assert.deepEqual(PARTS.filler.map((p) => t(`filler.${p.id}.name`)), ['ยิปโซ', 'ใบยูคาลิปตัส']);
    assert.deepEqual(PARTS.wrap.map((p) => t(`wrap.${p.id}.name`)), ['ครีม', 'ชมพู', 'คราฟท์', 'ดำ']);
    assert.deepEqual(PARTS.ribbon.map((p) => t(`ribbon.${p.id}.name`)), ['แดง', 'ชมพู', 'ทอง', 'ขาว']);
    assert.deepEqual(PARTS.sleeve.map((p) => t(`sleeve.${p.id}.name`)), ['ครีม', 'ชมพู', 'คราฟท์', 'ดำ']);
    for (const kind of ['wrap', 'ribbon', 'sleeve']) for (const part of PARTS[kind]) assert.match(part.swatch, /^#[0-9a-f]{6}$/, `${kind} ${part.id}`);
  });

  it('ข้อความ UI ตามบรีฟ', () => {
    assert.deepEqual(['create.flowerModeProduct', 'create.flowerModeCustom', 'create.flowerModeStem'].map((k) => t(k)), ['ช่อสำเร็จ', 'จัดช่อเอง', 'ดอกเดียว']);
    assert.equal(t('create.customCount', { n: 7, max: 12 }), '7/12 ดอก');
    assert.equal(t('create.customFull', { max: 12 }), 'ครบ 12 ดอกแล้ว');
    assert.equal(t('create.customEmpty'), 'เพิ่มดอกไม้อย่างน้อย 1 ดอก');
    assert.equal(t('create.customLess', { name: 'กุหลาบแดง' }), 'ลดกุหลาบแดง');
    assert.equal(t('create.customMore', { name: 'กุหลาบแดง' }), 'เพิ่มกุหลาบแดง');
    assert.equal(t('gift.loading'), 'กำลังเตรียมของขวัญ…');
    assert.equal(t('home.metaCustom'), 'ช่อจัดเอง');
  });
});

describe('ป้ายดอกไม้ในการ์ด (flowerLabel)', () => {
  const known = (id) => !!getPart('stem', id);

  it('ดอกเดียว: "<ชื่อ> · <ความหมาย>"', () => {
    assert.equal(flowerLabel({ type: 'stem', productId: 'tulip-pink' }, known), 'ทิวลิปชมพู · ความห่วงใยและความปรารถนาดี');
  });

  it('จัดเอง: "ช่อจัดเอง · กุหลาบแดง 5 · ทิวลิปเหลือง 3" — เรียงจำนวนมากไปน้อย / 3 ชนิดแรก + "และอื่นๆ" / ข้ามชนิดที่ไม่รู้จัก', () => {
    const stems = [{ productId: 'tulip-yellow', count: 3 }, { productId: 'rose-red', count: 5 }];
    assert.equal(flowerLabel({ type: 'bouquet-custom', stems }, known), 'ช่อจัดเอง · กุหลาบแดง 5 · ทิวลิปเหลือง 3');
    const many = [...stems, { productId: 'daisy', count: 1 }, { productId: 'sunflower', count: 2 }, { productId: 'orchid-9000', count: 9 }];
    assert.equal(flowerLabel({ type: 'bouquet-custom', stems: many }, known), 'ช่อจัดเอง · กุหลาบแดง 5 · ทิวลิปเหลือง 3 · ทานตะวัน 2 · และอื่นๆ');
  });
});

describe('ขอบเขตของหน้าสร้าง', () => {
  it('บันทึกดอกไม้ 1 อย่างตามโหมดที่เลือก (flower-picker คืนค่าเฉพาะโหมดปัจจุบัน)', () => {
    assert.match(source('src/ui/components/gift-form.js'), /\.\.\.flowerPicker\.getValue\(\)/); // ฟอร์มของหน้าสร้าง/แก้ไข (S16)
    const picker = source('src/ui/components/hero-picker.js');
    for (const ret of ["return { productId: product.getValue() }", 'return { customBouquet: custom.getValue() }', 'return { stem: stem.getValue() }', 'return {}']) assert.ok(picker.includes(ret), ret);
  });

  it('ตัวจัดช่อเป็นตัวเดียวทุกที่: ภาพตัวอย่าง หน้าผู้รับ และรูปย่อ ใช้ bouquet-composer.js', () => {
    for (const file of ['src/ui/components/hero-picker.js', 'src/ui/components/bouquet.js', 'src/ui/views/home.js']) assert.match(source(file), /bouquet-composer\.js/, file);
  });
});
