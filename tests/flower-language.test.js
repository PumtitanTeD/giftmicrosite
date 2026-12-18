/* S15: หน้าภาษาดอกไม้ — ข้อความตามบรีฟ (ห้ามแก้คำ) ข้อมูล การกรอง และปลายทางของ "ส่งดอกนี้" */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { FLOWERS } from '../src/content/flowers.js';
import { OCCASIONS } from '../src/content/templates.js';
import { flowerImage, flowerKeys, flowerOccasions, flowersFor, sendTarget } from '../src/core/flowers.js';
import { t } from '../src/i18n/th.js';
import { Href, parseHash } from '../src/ui/router.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** บรีฟ S15: คำอธิบาย 18 ดอก ตามลำดับในหน้า */
const DESC = {
  'rose-red': 'กุหลาบแดงเป็นสัญลักษณ์ของความรักที่ชัดเจนที่สุด นิยมให้คนรักในวันครบรอบหรือวันที่อยากบอกความรู้สึกตรงๆ',
  'rose-pink': 'กุหลาบชมพูสื่อถึงความขอบคุณ ความชื่นชม และความอ่อนโยน ให้ได้ทั้งเพื่อน ครอบครัว และคนที่อยากขอบคุณ',
  'rose-white': 'กุหลาบขาวแทนความบริสุทธิ์และความจริงใจ เหมาะกับการเริ่มต้นใหม่ หรือการบอกว่าความรู้สึกนี้ไม่เคยเปลี่ยน',
  sunflower: 'ทานตะวันหันหน้าหาแสงเสมอ จึงเป็นตัวแทนของความสดใส ความหวัง และกำลังใจ เหมาะกับคนที่กำลังเหนื่อย',
  'tulip-red': 'ทิวลิปแดงคือการบอกรักแบบเรียบง่าย นิยมใช้บอกความรู้สึกที่จริงจังโดยไม่ต้องหวือหวา',
  'tulip-yellow': 'ทิวลิปเหลืองชวนให้นึกถึงแสงแดดและรอยยิ้ม เหมาะกับการส่งความร่าเริงให้เพื่อนหรือคนในครอบครัว',
  'tulip-pink': 'ทิวลิปชมพูสื่อถึงความห่วงใยและความปรารถนาดี ให้ได้ในแทบทุกโอกาส',
  'tulip-mix': 'ทิวลิปคละสีรวมความสุขหลายแบบไว้ในช่อเดียว เหมาะกับการแสดงความยินดีและการขอบคุณ',
  'lily-white': 'ลิลลี่ขาวให้ความรู้สึกสงบและสง่างาม นิยมใช้ส่งความปรารถนาดีและคำขอบคุณอย่างสุภาพ',
  'peony-pink': 'พีโอนีเป็นดอกไม้แห่งความสุขและโชคดี นิยมให้ในวันเกิด วันแต่งงาน และวันแห่งความสำเร็จ',
  'hydrangea-blue': 'ไฮเดรนเยียสื่อถึงความจริงใจและความเข้าใจ เหมาะกับการขอบคุณที่อีกฝ่ายเข้าใจ หรือการขอโทษอย่างจริงใจ',
  carnation: 'คาร์เนชั่นเป็นดอกไม้ที่หลายประเทศใช้แทนความรักที่มีต่อแม่ ให้ได้ทั้งวันแม่และทุกวันที่อยากขอบคุณแม่',
  'orchid-purple': 'กล้วยไม้ม่วงสื่อถึงความสง่างามและความชื่นชม เหมาะกับการแสดงความยินดีในความสำเร็จ',
  daisy: 'เดซี่เรียบง่ายและสดใส เป็นตัวแทนของมิตรภาพและความจริงใจแบบเพื่อน',
  lavender: 'ลาเวนเดอร์มีกลิ่นที่ทำให้ใจสงบ จึงสื่อถึงความห่วงใยและความคิดถึงอย่างอ่อนโยน',
  jasmine: 'มะลิเป็นดอกไม้วันแม่ของไทย สีขาวและกลิ่นหอมแทนความรักที่บริสุทธิ์ของแม่',
  // บรีฟ S18: ช่อเทศกาล
  'xmas-rose': 'กุหลาบแดงคู่กิ่งสนและลูกสนคือสีสันของคริสต์มาส สื่อถึงความอบอุ่นและการได้อยู่กับคนที่รัก',
  'newyear-gold': 'ดอกไม้โทนขาวทองแทนความรุ่งเรืองและการเริ่มต้นใหม่ เหมาะกับคำอวยพรปีใหม่',
  'valentine-heart': 'กุหลาบแดงจัดเป็นรูปหัวใจ บอกความรักได้ชัดเจนที่สุดในวันวาเลนไทน์',
  'babys-breath': 'ยิปโซดอกเล็กสีขาว สื่อถึงความรักที่บริสุทธิ์และยั่งยืน มักใช้เติมช่อให้ดูนุ่มนวลขึ้น',
  eucalyptus: 'ใบยูคาลิปตัสให้ความรู้สึกสดชื่น สื่อถึงการปกป้องและความห่วงใย ช่วยให้ช่อดูเป็นธรรมชาติ'
};

describe('ข้อความตามบรีฟ S15', () => {
  it('หัวข้อ / คำนำ / หมายเหตุ / ปุ่ม / ลิงก์', () => {
    assert.equal(t('flowers.title'), 'ภาษาดอกไม้');
    assert.equal(t('flowers.lead'), 'ดอกไม้แต่ละชนิดมีความหมายในตัว เลือกให้ตรงกับสิ่งที่อยากบอก');
    assert.equal(t('flowers.note'), 'ความหมายของดอกไม้ต่างกันไปตามวัฒนธรรม ใช้เป็นแนวทางในการเลือกได้');
    assert.equal(t('flowers.suits'), 'เหมาะกับ');
    assert.equal(t('flowers.send'), 'ส่งดอกนี้');
    assert.equal(t('home.flowersLink'), 'ภาษาดอกไม้');
    assert.equal(t('create.flowersGuide'), 'ดูความหมายดอกไม้');
  });

  it('21 ดอก (S15 18 + ช่อเทศกาล S18) ตามลำดับ คำอธิบายตรงคำ', () => {
    assert.deepEqual(FLOWERS.map((entry) => entry.id), Object.keys(DESC));
    for (const entry of FLOWERS) assert.equal(t(flowerKeys(entry).desc), DESC[entry.id], entry.id);
  });

  it('ความหมายสั้น: ช่อ/ดอกเดี่ยวใช้ข้อความเดิม / ดอกเสริมตามบรีฟ', () => {
    assert.equal(t(flowerKeys(FLOWERS.find((e) => e.id === 'rose-red')).meaning), t('product.rose-red.meaning'));
    assert.equal(t(flowerKeys(FLOWERS.find((e) => e.id === 'tulip-red')).meaning), t('stem.tulip-red.meaning'));
    assert.equal(t(flowerKeys(FLOWERS.find((e) => e.id === 'babys-breath')).meaning), 'ความรักที่บริสุทธิ์และยั่งยืน');
    assert.equal(t(flowerKeys(FLOWERS.find((e) => e.id === 'eucalyptus')).meaning), 'ความสดชื่นและการปกป้อง');
    for (const entry of FLOWERS) {
      const keys = flowerKeys(entry);
      for (const key of [keys.name, keys.meaning]) assert.notEqual(t(key), key, `${entry.id}: ${key}`);
    }
  });
});

describe('โอกาสและการกรอง', () => {
  const byId = (id) => FLOWERS.find((entry) => entry.id === id);

  it('ดอกที่มีแต่ดอกเดี่ยว: ทิวลิปแดง ครบรอบ+คิดถึง / เหลือง ให้กำลังใจ+วันเกิด / ชมพู ขอบคุณ+ให้กำลังใจ', () => {
    assert.deepEqual(flowerOccasions(byId('tulip-red')), ['anniversary', 'miss']);
    assert.deepEqual(flowerOccasions(byId('tulip-yellow')), ['cheer', 'birthday']);
    assert.deepEqual(flowerOccasions(byId('tulip-pink')), ['thanks', 'cheer']);
  });

  it('มีช่อสำเร็จ = โอกาสของช่อ / ดอกเสริมไม่มี chip', () => {
    assert.deepEqual(flowerOccasions(byId('carnation')), ['mother', 'thanks']);
    assert.deepEqual(flowerOccasions(byId('babys-breath')), []);
    assert.deepEqual(flowerOccasions(byId('eucalyptus')), []);
  });

  it('โอกาสทุกตัวอยู่ในชุดเดียวกับเทมเพลต / ทุกโอกาสมีดอกอย่างน้อย 1 / ทั้งหมด = 21', () => {
    const ids = new Set(OCCASIONS.map((o) => o.id));
    for (const entry of FLOWERS) for (const id of flowerOccasions(entry)) assert.ok(ids.has(id), `${entry.id}: ${id}`);
    for (const occasion of OCCASIONS) assert.ok(flowersFor(occasion.id).length > 0, occasion.id);
    assert.equal(flowersFor(null).length, 21);
    assert.deepEqual(['christmas', 'newyear', 'valentine'].map((id) => flowersFor(id).map((entry) => entry.id)), [['xmas-rose'], ['newyear-gold'], ['valentine-heart']]);
    assert.ok(flowersFor('mother').every((entry) => flowerOccasions(entry).includes('mother')));
  });
});

describe('ส่งดอกนี้', () => {
  it('มีช่อสำเร็จ → โหมดช่อสำเร็จ / มีแต่ดอกเดี่ยว → ดอกเดียว / ดอกเสริม → ไม่มีปุ่ม', () => {
    const targets = Object.fromEntries(FLOWERS.map((entry) => [entry.id, sendTarget(entry)]));
    assert.deepEqual(targets['rose-red'], { product: 'rose-red' });
    assert.deepEqual(targets.lavender, { product: 'lavender' });
    assert.deepEqual(targets['tulip-yellow'], { stem: 'tulip-yellow' });
    assert.equal(targets['babys-breath'], null);
    assert.equal(targets.eucalyptus, null);
    assert.equal(Object.values(targets).filter((x) => x && x.product).length, 16); // 13 + ช่อเทศกาล 3 (S18)
    assert.deepEqual(targets['xmas-rose'], { product: 'xmas-rose' });
    assert.equal(Object.values(targets).filter((x) => x && x.stem).length, 3);
  });

  it('ลิงก์ไปหน้าสร้าง parse กลับได้ค่าเดิม', () => {
    for (const entry of FLOWERS) {
      const target = sendTarget(entry);
      if (!target) continue;
      assert.deepEqual(parseHash(Href.createWith(target)), { name: 'create', params: target }, entry.id);
    }
  });

  it('หน้าสร้างอ่าน ?product / ?stem แล้วเลือกให้ (preset) / dialog ไม่เปลี่ยนหน้า', () => {
    assert.match(source('src/ui/views/create.js'), /preset: \{ product: params\.product, stem: params\.stem \}/);
    const form = source('src/ui/components/gift-form.js'); // ฟอร์มของหน้าสร้าง/แก้ไข (S16)
    assert.match(form, /preset\(\{ product: preset\.product \}\)/);
    assert.match(form, /preset\(\{ stem: preset\.stem \}\)/);
    const picker = source('src/ui/components/hero-picker.js');
    assert.match(picker, /buildFlowerGuide\(\{[\s\S]*?onSend:/); // ใน dialog = ปุ่ม ไม่ใช่ลิงก์
    assert.doesNotMatch(picker, /navigate|location\.hash/);
  });
});

describe('ภาพในการ์ด', () => {
  it('ช่อสำเร็จใช้ภาพย่อของช่อ / ดอกเดี่ยวและดอกเสริมใช้รูปย่อหัวดอก 240 — ไฟล์มีจริง ไม่ใช้ภาพเต็ม', () => {
    for (const entry of FLOWERS) {
      const image = flowerImage(entry);
      assert.ok(image, entry.id);
      assert.match(image.src, /-thumb\.webp$/, entry.id);
      assert.ok(existsSync(path.join(ROOT, image.src)), image.src);
      if (!entry.product) assert.equal(image.width, 240, entry.id);
    }
  });
});
