/* S19 เค้กเป่าเทียน: block cake (data, additive) / ของขวัญหลัก 1 ชิ้น (heroBlocks + heroOf) / การปักเทียน (composeCake)
 * พิกเซลจริง (ก้นเทียนอยู่บนเนื้อเค้ก ไม่ลอย) ตรวจใน e2e — ที่นี่ตรวจพิกัดกับ CAKE_TOP_ELLIPSE / CANDLE_WICKS / CANDLE_BASES
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIMITS, MOTION } from '../src/config.js';
import { CAKE_COMPOSE, CAKE_TOP_ELLIPSE, CANDLE_BASES, CANDLE_WICKS, FLAME_BASE } from '../src/content/asset-geometry.js';
import { PARTS } from '../src/content/catalog.js';
import { CANDLE_COLORS, candlePartId, candleSlots, composeCake } from '../src/core/compose.js';
import { createGift, editGift, giftToInput, heroOf, summarizeGift, validateGift } from '../src/core/gift.js';
import { getPart } from '../src/core/parts.js';
import { t } from '../src/i18n/th.js';

const CAKES = ['cake-strawberry', 'cake-chocolate', 'cake-thai-tea', 'cake-matcha', 'cake-rainbow'];
const BASE = { recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['สุขสันต์วันเกิด'] };
const fields = (issues) => issues.map((issue) => `${issue.code}:${issue.field}`);

describe('แคตตาล็อกเค้ก (บรีฟ S19)', () => {
  it('5 เค้กตามลำดับ ชื่อ accent โอกาสตรงบรีฟ / เทียน 3 สี / เปิดใช้แล้ว', () => {
    const spec = {
      'cake-strawberry': ['เค้กสตรอว์เบอร์รี่', '#e0607e', ['birthday']],
      'cake-chocolate': ['เค้กช็อกโกแลต', '#7a4a2e', ['birthday', 'congrats']],
      'cake-thai-tea': ['เค้กชาไทย', '#e8862f', ['birthday']],
      'cake-matcha': ['เค้กชาเขียว', '#7fa650', ['birthday']],
      'cake-rainbow': ['เค้กเรนโบว์', '#b48be0', ['birthday', 'congrats']]
    };
    assert.deepEqual(PARTS.cake.map((part) => part.id), CAKES);
    for (const part of PARTS.cake) {
      const [name, accent, occasions] = spec[part.id];
      assert.equal(t(`cake.${part.id}.name`), name);
      assert.equal(part.accent, accent);
      assert.deepEqual([...part.occasions], occasions);
      assert.ok(getPart('cake', part.id), part.id);
    }
    assert.deepEqual(CANDLE_COLORS, ['pink', 'blue', 'gold']);
    assert.deepEqual(CANDLE_COLORS.map((color) => t(`candle.${color}.name`)), ['ชมพู', 'ฟ้า', 'ทอง']);
    for (const color of CANDLE_COLORS) assert.ok(getPart('candle', candlePartId(color)), color);
    assert.ok(getPart('fx', 'flame') && getPart('fx', 'smoke'));
  });

  it('เวลาของเค้กอยู่ใน config.MOTION', () => {
    for (const key of ['flameFlickerMs', 'candleStepMs', 'candleOutMs', 'smokeMs', 'wishPopMs']) assert.ok(MOTION[key] > 0, key);
    assert.equal(MOTION.candleStepMs, 60);
  });
});

describe('block cake (additive) + ของขวัญหลัก 1 ชิ้น', () => {
  it('createGift เขียน block cake หน้าข้อความ / ผ่าน validate / heroOf อ่านได้ / summary.hero', () => {
    const { gift } = createGift({ ...BASE, cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 6 } });
    assert.deepEqual(gift.blocks.map((b) => b.type), ['cake', 'message']);
    assert.deepEqual(validateGift(gift), []);
    assert.deepEqual(heroOf(gift), gift.blocks[0]);
    assert.deepEqual(summarizeGift(gift).hero, gift.blocks[0]);
  });

  it('ค่าผิด → invalid / tooFew / tooMany ที่ cake.*', () => {
    const msg = { id: 'm', type: 'message', text: 'x' };
    const gift = (cake) => ({ ...createGift(BASE).gift, blocks: [{ id: 'c', type: 'cake', productId: 'cake-rainbow', candleColor: 'pink', candleCount: 3, ...cake }, msg] });
    assert.deepEqual(validateGift(gift({})), []);
    assert.deepEqual(fields(validateGift(gift({ productId: 'cake-durian' }))), ['invalid:cake.productId']);
    assert.deepEqual(fields(validateGift(gift({ candleColor: 'green' }))), ['invalid:cake.candleColor']);
    assert.deepEqual(fields(validateGift(gift({ candleCount: 0 }))), ['tooFew:cake.candleCount']);
    assert.deepEqual(fields(validateGift(gift({ candleCount: 10 }))), ['tooMany:cake.candleCount']);
    assert.deepEqual(fields(validateGift(gift({ candleCount: 2.5 }))), ['invalid:cake.candleCount']);
    assert.deepEqual(LIMITS.cakeCandles, { min: 1, max: 9 });
  });

  it('heroBlocks max 1: เค้ก + ช่อดอกไม้ / เค้ก 2 ก้อน → tooMany:blocks.hero / ของเดิม (ดอกไม้ 0–1) ผ่านอยู่แล้ว', () => {
    const msg = { id: 'm', type: 'message', text: 'x' };
    const cake = { id: 'c', type: 'cake', productId: 'cake-rainbow', candleColor: 'pink', candleCount: 3 };
    const base = createGift(BASE).gift;
    assert.deepEqual(fields(validateGift({ ...base, blocks: [cake, { id: 'p', type: 'product', productId: 'rose-red' }, msg] })), ['tooMany:blocks.hero']);
    assert.deepEqual(fields(validateGift({ ...base, blocks: [cake, { ...cake, id: 'c2' }, msg] })), ['tooMany:blocks.hero']);
    assert.deepEqual(LIMITS.heroBlocks, { min: 0, max: 1 });
    for (const input of [{}, { productId: 'rose-red' }, { stem: { productId: 'daisy', sleeve: 'kraft-red' } }]) {
      assert.deepEqual(validateGift(createGift({ ...BASE, ...input }).gift), [], JSON.stringify(input));
    }
  });

  it('แก้ไข: giftToInput → editGift ได้เค้กเดิม / เปลี่ยนจำนวนเทียนคง id + field ที่ไม่รู้จัก / เปลี่ยนเป็นดอกไม้ = block ใหม่', () => {
    const { gift } = createGift({ ...BASE, cake: { productId: 'cake-chocolate', candleColor: 'blue', candleCount: 5 } });
    const input = giftToInput(gift);
    assert.deepEqual(input.cake, { productId: 'cake-chocolate', candleColor: 'blue', candleCount: 5 });
    assert.equal(input.keepHero, false);
    const same = editGift(gift, input).gift;
    assert.deepEqual({ ...same, updatedAt: 0 }, { ...gift, updatedAt: 0 });
    const future = { ...gift, blocks: [{ ...gift.blocks[0], futureTopper: 'heart' }, gift.blocks[1]] };
    const more = editGift(future, { ...giftToInput(future), cake: { ...input.cake, candleCount: 9 } }).gift;
    assert.deepEqual(more.blocks[0], { ...future.blocks[0], candleCount: 9 });
    const flower = editGift(gift, { ...input, cake: null, productId: 'rose-red' }).gift;
    assert.equal(flower.blocks[0].type, 'product');
    assert.deepEqual(validateGift(flower), []);
  });
});

describe('การปักเทียนเป็นวงบนผิวหน้าเค้ก (S20 — composeCake / candleSlots)', () => {
  const ring = (cake) => {
    const e = CAKE_TOP_ELLIPSE[cake];
    return { ...e, a: e.rx * CAKE_COMPOSE.ringScale, b: e.ry * CAKE_COMPOSE.ringScale };
  };
  const near = (a, b) => Math.abs(a - b) < 1e-6;

  it('ฐานเทียนทุกเล่มอยู่ในวงรีผิวหน้า — 5 เค้ก × 1–9 เล่ม / ไม่มีสองเล่มซ้อนตำแหน่งเดียวกัน', () => {
    assert.deepEqual(Object.keys(CAKE_TOP_ELLIPSE).sort(), [...CAKES].sort());
    for (const cake of CAKES) {
      const e = CAKE_TOP_ELLIPSE[cake];
      for (let count = 1; count <= 9; count++) {
        const slots = candleSlots(cake, count);
        assert.equal(slots.length, count, `${cake} ×${count}`);
        for (const slot of slots) {
          const inside = ((slot.x - e.cx) / e.rx) ** 2 + ((slot.baseY - e.cy) / e.ry) ** 2;
          assert.ok(inside < 1, `${cake} ×${count}: (${slot.x.toFixed(1)}, ${slot.baseY.toFixed(1)}) อยู่นอกวงรีผิวหน้า (${inside.toFixed(3)})`);
        }
        const keys = new Set(slots.map((slot) => `${slot.x.toFixed(2)},${slot.baseY.toFixed(2)}`));
        assert.equal(keys.size, count, `${cake} ×${count}: เทียนซ้อนกัน`);
        assert.deepEqual(slots.map((slot) => slot.index).sort((p, q) => p - q), Array.from({ length: count }, (_, i) => i));
      }
    }
  });

  it('1 เล่ม = กลาง / 2–3 = แถวเดียวผ่านกลาง ห่างเท่ากัน / 4–7 = บนวงรี 62% เริ่มที่ 90° / 8–9 = วงรี n−1 + กลาง', () => {
    for (const cake of CAKES) {
      const r = ring(cake);
      const [one] = candleSlots(cake, 1);
      assert.ok(near(one.x, r.cx) && near(one.baseY, r.cy), cake);
      for (const n of [2, 3]) {
        const xs = candleSlots(cake, n).map((slot) => slot.x).sort((p, q) => p - q);
        assert.ok(candleSlots(cake, n).every((slot) => near(slot.baseY, r.cy)), `${cake} ×${n} ผ่านกลาง`);
        const gaps = xs.slice(1).map((x, i) => x - xs[i]);
        assert.ok(gaps.every((gap) => near(gap, gaps[0])), `${cake} ×${n} ห่างเท่ากัน`);
        assert.ok(near((xs[0] + xs[xs.length - 1]) / 2, r.cx), `${cake} ×${n} สมมาตร`);
      }
      for (let n = 4; n <= 9; n++) {
        const slots = candleSlots(cake, n);
        const onRing = slots.filter((slot) => near(((slot.x - r.cx) / r.a) ** 2 + ((slot.baseY - r.cy) / r.b) ** 2, 1));
        const center = slots.filter((slot) => near(slot.x, r.cx) && near(slot.baseY, r.cy));
        assert.equal(onRing.length, n >= 8 ? n - 1 : n, `${cake} ×${n} บนวง`);
        assert.equal(center.length, n >= 8 ? 1 : 0, `${cake} ×${n} กลาง`);
        assert.ok(slots.some((slot) => near(slot.x, r.cx) && near(slot.baseY, r.cy + r.b)), `${cake} ×${n} เริ่มที่ 90° (ด้านหน้า)`);
      }
    }
  });

  it('วาดด้านหลังก่อน (y น้อย → มาก) / เล่มหลังกลางวงรีย่อ 6% / เทียนสูง 260 (6 เล่มขึ้นไป 220) / ไฟอยู่ที่ปลายไส้ทุกสี', () => {
    for (const color of CANDLE_COLORS) {
      const id = candlePartId(color);
      const visible = CANDLE_BASES[id] - CANDLE_WICKS[id][1];
      for (const count of [5, 6, 9]) {
        const comp = composeCake({ productId: 'cake-matcha', candleColor: color, candleCount: count });
        assert.equal(comp.layers[0].kind, 'cake');
        const candles = comp.layers.filter((layer) => layer.kind === 'candle');
        const flames = comp.layers.filter((layer) => layer.kind === 'flame');
        assert.equal(candles.length, count);
        assert.equal(flames.length, count);
        assert.equal(comp.layers.filter((layer) => layer.kind === 'smoke').length, count);
        const bases = candles.map((candle) => candle.top + CANDLE_BASES[id] * (candle.height / 420));
        assert.deepEqual(bases, [...bases].sort((p, q) => p - q), `${color} ×${count}: วาดด้านหลังก่อน`);
        const target = count >= 6 ? 220 : 260;
        candles.forEach((candle, i) => {
          const scale = candle.height / 420;
          const shown = visible * scale;
          const expected = target * (candle.row === 'b' ? 0.94 : 1);
          assert.ok(Math.abs(shown - expected) < 0.01, `${color} ×${count}: สูง ${shown}`);
          assert.equal(candle.row === 'b', bases[i] < CAKE_TOP_ELLIPSE['cake-matcha'].cy - 0.5);
          const tip = [candle.left + CANDLE_WICKS[id][0] * scale, candle.top + CANDLE_WICKS[id][1] * scale];
          const flame = flames[i];
          const fs = flame.width / 120;
          assert.ok(Math.abs(flame.left + FLAME_BASE[0] * fs - tip[0]) < 0.01 && Math.abs(flame.top + FLAME_BASE[1] * fs - tip[1]) < 0.01, `${color} #${i}`);
        });
      }
    }
  });

  it('ค่าที่ไม่รู้จักไม่พัง: เค้กไม่มี → ไม่มีชั้น / สีเทียนไม่รู้จัก → เค้กเปล่า', () => {
    assert.deepEqual(composeCake({ productId: 'cake-durian', candleColor: 'pink', candleCount: 3 }).layers, []);
    assert.deepEqual(composeCake({ productId: 'cake-matcha', candleColor: 'green', candleCount: 3 }).layers.map((layer) => layer.kind), ['cake']);
  });
});
