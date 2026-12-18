/* S13: ซองจดหมาย 10 แบบ + การห่อ — ข้อมูล ข้อความ เวลา และขอบเขตของโค้ด (การเปิดซองจริงตรวจใน e2e) */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { MOTION, SPARKLE } from '../src/config.js';
import { DEFAULT_INK, PARTS } from '../src/content/catalog.js';
import { BOX_PACKAGING, createGift, envelopePackaging, packagingOf, summarizeGift, validateGift } from '../src/core/gift.js';
import { partsOf } from '../src/core/parts.js';
import { t } from '../src/i18n/th.js';

/** ซองที่เปิดใช้ (ไม่รวม hidden — S17) */
const OPEN_ENVELOPES = PARTS.envelope.filter((part) => !part.hidden);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** ตามบรีฟ S13 — ลำดับ = ลำดับในตัวเลือก */
const NAMES = {
  'env-cream': 'ครีมคลาสสิก', 'env-kraft': 'คราฟท์ผูกเชือก', 'env-floral': 'ดอกไม้ผลิ', 'env-pink-heart': 'หัวใจสีชมพู',
  'env-navy-gold': 'กรมท่าขอบทอง', 'env-vintage': 'วินเทจแสตมป์', 'env-watercolor': 'สีน้ำพาสเทล',
  'acr-clear': 'อะคริลิกใส', 'acr-frost': 'อะคริลิกฝ้า', 'acr-rose-gold': 'อะคริลิกโรสโกลด์',
  // S18 ซองเทศกาล: บรีฟเขียน "ซองคริสต์มาส" ฯลฯ — เก็บชื่อไม่มีคำว่า "ซอง" เหมือนซองอื่น (หน้ารายการแสดง "ซอง{name}")
  'env-xmas': 'คริสต์มาส', 'env-newyear': 'ปีใหม่ดำทอง', 'env-valentine': 'วาเลนไทน์'
};

describe('ซองจดหมายในแคตตาล็อก', () => {
  it('13 แบบตามลำดับ: กระดาษ 7 → อะคริลิก 3 → เทศกาล 3 (S18 หัวข้อ "เทศกาล") / ชื่อตรงบรีฟ', () => {
    assert.deepEqual(PARTS.envelope.filter((part) => part.hidden), []);
    assert.deepEqual(OPEN_ENVELOPES.filter((part) => part.section === 'seasonal').map((part) => part.id), ['env-xmas', 'env-newyear', 'env-valentine']);
    assert.equal(t('create.envelopeSeasonal'), 'เทศกาล');
    assert.deepEqual(partsOf('envelope'), OPEN_ENVELOPES);
    assert.deepEqual(OPEN_ENVELOPES.map((part) => part.id), Object.keys(NAMES));
    assert.deepEqual(OPEN_ENVELOPES.map((part) => part.material), [...Array(7).fill('paper'), ...Array(3).fill('acrylic'), ...Array(3).fill('paper')]);
    for (const [id, name] of Object.entries(NAMES)) assert.equal(t(`envelope.${id}.name`), name, id);
  });

  it('จุดตัดบรรทัดของชื่อ (envelope.<id>.wrap): เอา "|" ออกแล้วเท่ากับชื่อทุกตัวอักษร (ไม่เปลี่ยนคำ)', () => {
    for (const [id, name] of Object.entries(NAMES)) {
      const wrap = t(`envelope.${id}.wrap`);
      assert.equal(wrap.replaceAll('|', ''), name, id);
      assert.ok(wrap.split('|').every((part) => part.length > 0), id);
    }
  });

  it('หมึก: กระดาษทุกแบบมี ink (hex 6 หลัก) ค่าเริ่มต้น #3a2a20 / อะคริลิกไม่มี (ใช้ตัวอักษรแบบสลักตามธีม)', () => {
    assert.equal(DEFAULT_INK, '#3a2a20');
    for (const part of OPEN_ENVELOPES) {
      if (part.material === 'paper') assert.match(part.ink, /^#[0-9a-f]{6}$/, part.id);
      else assert.equal(part.ink, undefined, part.id);
    }
    assert.equal(OPEN_ENVELOPES.find((part) => part.id === 'env-cream').ink, DEFAULT_INK);
  });
});

describe('การห่อ (packaging)', () => {
  const base = { recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี' };

  it('helper: BOX_PACKAGING ไม่เขียน field (ของขวัญเดิม = กล่อง) / envelopePackaging(id) ผ่าน validate', () => {
    assert.deepEqual(BOX_PACKAGING, { type: 'box' });
    assert.ok(Object.isFrozen(BOX_PACKAGING));
    const boxed = createGift({ ...base, packaging: BOX_PACKAGING }).gift;
    assert.equal('packaging' in boxed, false);
    assert.deepEqual(packagingOf(boxed), { type: 'box' });
    for (const part of OPEN_ENVELOPES) {
      const { gift } = createGift({ ...base, packaging: envelopePackaging(part.id) });
      assert.deepEqual(gift.packaging, { type: 'envelope', envelopeId: part.id });
      assert.deepEqual(validateGift(gift), [], part.id);
      assert.equal(summarizeGift(gift).envelopeId, part.id);
    }
  });

  it('หน้าสร้างใช้ helper เท่านั้น (ไม่ประกอบ object packaging เอง) / หน้าผู้รับอ่านด้วย packagingOf()', () => {
    const picker = source('src/ui/components/packaging-picker.js');
    assert.match(picker, /envelopePackaging\(/);
    assert.match(picker, /BOX_PACKAGING/);
    assert.doesNotMatch(picker, /type:\s*'envelope'/);
    assert.match(source('src/ui/components/gift-form.js'), /packaging: packagingPicker\.getValue\(\)/); // ฟอร์มของหน้าสร้าง/แก้ไข (S16)
    const view = source('src/ui/views/view.js');
    assert.match(view, /packagingOf\(gift\)/);
    assert.doesNotMatch(view, /gift\.packaging/);
  });

  it('ข้อความ UI ตามบรีฟ', () => {
    assert.equal(t('create.packaging'), 'เลือกการห่อ');
    assert.equal(t('create.packagingBox'), 'กล่องของขวัญ');
    assert.equal(t('create.packagingEnvelope'), 'ซองจดหมาย');
    assert.equal(t('create.envelopePaper'), 'กระดาษ');
    assert.equal(t('create.envelopeAcrylic'), 'แผ่นอะคริลิก');
    assert.equal(t('envelope.buttonLabel', { to: 'มายด์', from: 'ปั๊ม' }), 'เปิดซองจดหมายถึง มายด์ จาก ปั๊ม');
    assert.equal(t('envelope.hint'), 'แตะเพื่อเปิดซอง');
    assert.equal(t('home.metaEnvelope', { name: 'ดอกไม้ผลิ' }), 'ซองดอกไม้ผลิ');
  });
});

describe('เวลาเปิดซอง (config.MOTION)', () => {
  it('ค่าตามบรีฟ', () => {
    assert.deepEqual([MOTION.sealPopMs, MOTION.flapOpenMs, MOTION.letterSlideMs, MOTION.letterSettleMs], [200, 450, 500, 400]);
  });

  it('รวมไม่เกิน 2.6 วินาที — ทั้งไม่มีดอกไม้ และมีดอกไม้ (ช่อเริ่มครึ่งทางของจดหมายเลื่อน + ประกายหลังช่อหยุด)', () => {
    const letterOut = MOTION.sealPopMs + MOTION.flapOpenMs + MOTION.letterSlideMs;
    assert.ok(letterOut + MOTION.letterSettleMs <= 2600);
    const bouquetDone = MOTION.sealPopMs + MOTION.flapOpenMs + MOTION.letterSlideMs / 2 + MOTION.bouquetRiseMs;
    const total = Math.max(letterOut + MOTION.letterSettleMs, bouquetDone + MOTION.sparkleMs + SPARKLE.staggerMs);
    assert.ok(total <= 2600, `รวม ${total}ms`);
  });
});

describe('พิกัดมาจาก asset-geometry.js ที่เดียว', () => {
  it('envelope.css ไม่มีตัวเลขพิกัด (left / top / width / transform-origin ใช้ var(--env-*) — ยกเว้นเต็มกรอบ 100% และกึ่งกลาง 50%)', () => {
    const css = source('styles/envelope.css');
    const bad = css.split('\n').filter((line) => /(^|\s)(left|top|width|height|transform-origin)\s*:[^;]*\b(?!(?:100|50|0)%)\d+(\.\d+)?%/.test(line));
    assert.deepEqual(bad, []);
  });

  it('envelope.js คำนวณทุกค่าจาก GEOMETRY (ไม่มีตัวเลขพิกัดของซองในโค้ด)', () => {
    const code = source('src/ui/components/envelope.js');
    assert.match(code, /GEOMETRY\.envelope/);
    for (const n of ['380', '740', '700', '940', '1000', '1400', '1250']) assert.doesNotMatch(code, new RegExp(`\\b${n}\\b`), n);
  });
});
