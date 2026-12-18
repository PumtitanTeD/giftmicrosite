/* S20 ช็อกโกแลต ตุ๊กตา ลูกโป่ง
 * - ช็อกโกแลต/ตุ๊กตา = สินค้า category 'gift' ใน CATALOG (block product เดิม — นับเป็นของขวัญหลัก)
 * - ลูกโป่ง = block balloons (additive, ของเสริม) ไม่นับใน heroBlocks / ของเสริมชนิดละ 1 block (S21 addOnBlocksPerType) / สีไม่ซ้ำ 1–5
 * - การกางลูกโป่ง (balloonFan) — ไม่ล้นพื้นที่ทุกขนาด / เชือกรวมที่จุดเดียว
 * การ render อยู่ใน render.test.js / การแตะและภาพจริงตรวจใน e2e
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FESTIVE_FX, LIMITS, MOTION, PRODUCT_EFFECTS, PRODUCT_SETTLE_EFFECTS } from '../src/config.js';
import { BALLOON_COMPOSE, BALLOON_HEADS, BALLOON_STRINGS, GEOMETRY } from '../src/content/asset-geometry.js';
import { PARTS } from '../src/content/catalog.js';
import { balloonFan, balloonPartId } from '../src/core/compose.js';
import { BALLOON_COLORS, createGift, editGift, giftToInput, heroOf, normalizeGift, summarizeGift, validateGift } from '../src/core/gift.js';
import { getPart } from '../src/core/parts.js';
import { getProduct, productSettleEffects } from '../src/core/products.js';
import { t } from '../src/i18n/th.js';

const BASE = { recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['คิดถึงนะ'] };
const fields = (issues) => issues.map((issue) => `${issue.code}:${issue.field}`);
const HEROES = {
  none: {},
  bouquet: { productId: 'rose-red' },
  stem: { stem: { productId: 'daisy', sleeve: 'kraft-red' } },
  custom: { customBouquet: { stems: [{ productId: 'rose-red', count: 3 }], fillers: [], wrap: 'kraft', ribbon: 'red' } },
  cake: { cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 6 } },
  chocolate: { productId: 'choc-heart' },
  teddy: { productId: 'bear-brown' }
};

describe('ช็อกโกแลต + ตุ๊กตา (สินค้า category gift)', () => {
  it('ข้อความหน้าผู้รับตรงบรีฟ', () => {
    assert.deepEqual(['gift.chocolateHint', 'gift.chocolateTap', 'gift.chocolateDone'].map((key) => t(key)), ['แตะเพื่อชิมความหวาน', 'ชิมช็อกโกแลต', 'ความหวานส่งถึงแล้ว']);
    assert.deepEqual(['gift.teddyHint', 'gift.teddyTap', 'gift.teddyDone'].map((key) => t(key)), ['แตะเพื่อกอดตุ๊กตา', 'กอดตุ๊กตา', 'กอดแน่นๆ ส่งไปแล้ว']);
    assert.deepEqual(['create.heroFlowers', 'create.heroCake', 'create.heroChocolate', 'create.heroTeddy'].map((key) => t(key)), ['ดอกไม้', 'เค้ก', 'ช็อกโกแลต', 'ตุ๊กตา']);
  });

  it('เป็นของขวัญหลัก (block product): ผ่าน validate / heroOf / นับใน heroBlocks (ช็อกโกแลต + เค้ก = เกิน)', () => {
    for (const id of ['choc-heart', 'choc-gold', 'choc-kraft', 'bear-brown', 'bear-white', 'bear-pink']) {
      const { gift } = createGift({ ...BASE, productId: id });
      assert.deepEqual(validateGift(gift), [], id);
      assert.equal(heroOf(gift).productId, id);
      assert.equal(getProduct(id).category, 'gift');
    }
    const { gift } = createGift({ ...BASE, productId: 'choc-gold' });
    const cake = { id: 'c', type: 'cake', productId: 'cake-matcha', candleColor: 'gold', candleCount: 3 };
    assert.deepEqual(fields(validateGift({ ...gift, blocks: [cake, ...gift.blocks] })), ['tooMany:blocks.hero']);
  });

  it('effect: ลอยขึ้น + แสงเรือง + ประกายหลังหยุด (ไม่มีกลีบดอกไม้) / หัวใจตอนแตะ 6 ดวง / เวลาอยู่ใน MOTION', () => {
    assert.deepEqual(PRODUCT_EFFECTS.gift, []);
    assert.deepEqual(productSettleEffects(getProduct('bear-pink')), ['sparkle']);
    assert.deepEqual(PRODUCT_SETTLE_EFFECTS.gift, ['sparkle']);
    assert.equal(FESTIVE_FX.tapHearts, 6);
    for (const key of ['giftTapMs', 'balloonLagMs', 'balloonSwayMs', 'balloonReleaseMs', 'balloonReleaseStepMs']) assert.ok(MOTION[key] > 0, key);
    assert.equal(MOTION.balloonLagMs, 150);
  });
});

describe('block balloons (additive ของเสริม)', () => {
  it('ข้อความตรงบรีฟ / 5 สีตามลำดับ เปิดใช้แล้ว', () => {
    assert.deepEqual([...BALLOON_COLORS], ['red', 'pink', 'gold', 'blue', 'heart']);
    assert.deepEqual(BALLOON_COLORS.map((color) => t(`balloon.${color}.name`)), ['แดง', 'ชมพู', 'ทอง', 'ฟ้า', 'หัวใจแดง']);
    for (const color of BALLOON_COLORS) assert.ok(getPart('balloon', balloonPartId(color)), color);
    assert.deepEqual([t('create.balloons'), t('create.balloonsHint')], ['ลูกโป่ง', 'ใส่เพิ่มได้ เลือกได้หลายสี']);
    assert.deepEqual([t('gift.balloonsReleased'), t('gift.balloonsRecall')], ['ปล่อยลูกโป่งแล้ว', 'เรียกลูกโป่งกลับ']);
    assert.equal(t('home.metaBalloons', { n: 3 }), 'ลูกโป่ง 3');
    assert.deepEqual(LIMITS.balloonColors, { min: 1, max: 5 });
    assert.deepEqual(LIMITS.addOnBlocksPerType, { min: 0, max: 1 }); // S21: เดิม addOnBlocks (รวมทุกชนิด)
    assert.equal(LIMITS.addOnBlocks, undefined);
  });

  it('ไม่นับเป็นของขวัญหลัก: ลูกโป่ง + ของขวัญหลักทุกชนิด (และไม่มีของขวัญหลัก) ผ่าน / heroOf ไม่ใช่ลูกโป่ง', () => {
    for (const [name, hero] of Object.entries(HEROES)) {
      for (const colors of [['red'], ['pink', 'heart', 'gold'], [...BALLOON_COLORS]]) {
        const { gift } = createGift({ ...BASE, ...hero, balloons: colors });
        assert.deepEqual(validateGift(gift), [], `${name} ${colors}`);
        const block = gift.blocks.find((b) => b.type === 'balloons');
        assert.deepEqual(block.colors, colors);
        assert.equal(!!heroOf(gift) && heroOf(gift).type === 'balloons', false, name);
        assert.equal(summarizeGift(gift).balloonCount, colors.length);
      }
    }
    // ลำดับ block: ของขวัญหลัก → ลูกโป่ง → ข้อความ
    assert.deepEqual(createGift({ ...BASE, ...HEROES.teddy, balloons: ['red'] }).gift.blocks.map((b) => b.type), ['product', 'balloons', 'message']);
    // ไม่ใส่ / ว่าง = ไม่มี block
    for (const balloons of [undefined, null, []]) {
      const { gift } = createGift({ ...BASE, balloons });
      assert.ok(!gift.blocks.some((b) => b.type === 'balloons'));
      assert.equal(summarizeGift(gift).balloonCount, 0);
    }
  });

  it('ค่าผิด: สีซ้ำ / สีที่ไม่รู้จัก → invalid / เกิน 5 → tooMany / ว่าง → tooFew / 2 block → tooMany:blocks.balloons (S21)', () => {
    const { gift } = createGift(BASE);
    const withBalloons = (...blocks) => ({ ...gift, blocks: [...blocks, ...gift.blocks] });
    const b = (colors, id = 'b') => ({ id, type: 'balloons', colors });
    assert.deepEqual(fields(validateGift(withBalloons(b(['red', 'red'])))), ['invalid:balloons.colors']);
    assert.deepEqual(fields(validateGift(withBalloons(b(['red', 'green'])))), ['invalid:balloons.colors']);
    assert.deepEqual(fields(validateGift(withBalloons(b('red')))), ['invalid:balloons.colors']);
    assert.deepEqual(fields(validateGift(withBalloons(b([])))), ['tooFew:balloons.colors']);
    assert.deepEqual(fields(validateGift(withBalloons(b(['red', 'pink', 'gold', 'blue', 'heart', 'red'])))), ['tooMany:balloons.colors', 'invalid:balloons.colors']);
    assert.deepEqual(fields(validateGift(withBalloons(b(['red']), b(['pink'], 'b2')))), ['tooMany:blocks.balloons']);
  });

  it('normalize: สีที่ไม่ใช่ string ถูกตัด / ไม่เหลือสี = ทิ้ง block / field ที่ไม่รู้จักคงไว้', () => {
    const { gift } = createGift(BASE);
    const raw = (block) => ({ ...gift, blocks: [block, ...gift.blocks] });
    const kept = normalizeGift(raw({ id: 'b', type: 'balloons', colors: ['red', 7, 'blue'], futureString: 'curly' }));
    assert.deepEqual(kept.blocks[0], { id: 'b', type: 'balloons', colors: ['red', 'blue'], futureString: 'curly' });
    for (const colors of [[], [1], undefined, 'red']) {
      assert.ok(!normalizeGift(raw({ id: 'b', type: 'balloons', colors })).blocks.some((block) => block.type === 'balloons'), String(colors));
    }
  });

  it('แก้ไข: giftToInput คืนสี / แก้สีคง id + field ที่ไม่รู้จัก / เอาออก = ไม่มี block / เพิ่มในของขวัญเดิมที่ไม่มีลูกโป่ง', () => {
    const { gift } = createGift({ ...BASE, ...HEROES.cake, balloons: ['gold', 'blue'] });
    const input = giftToInput(gift);
    assert.deepEqual(input.balloons, ['gold', 'blue']);
    assert.deepEqual({ ...editGift(gift, input).gift, updatedAt: 0 }, { ...gift, updatedAt: 0 });
    const future = { ...gift, blocks: gift.blocks.map((block) => (block.type === 'balloons' ? { ...block, futureString: 'curly' } : block)) };
    const edited = editGift(future, { ...giftToInput(future), balloons: ['red', 'heart', 'pink'] }).gift;
    const block = edited.blocks.find((b) => b.type === 'balloons');
    assert.deepEqual(block, { ...future.blocks.find((b) => b.type === 'balloons'), colors: ['red', 'heart', 'pink'] });
    assert.deepEqual(validateGift(edited), []);
    const removed = editGift(gift, { ...input, balloons: null }).gift;
    assert.ok(!removed.blocks.some((b) => b.type === 'balloons'));
    const plain = createGift({ ...BASE, productId: 'rose-red' }).gift;
    const added = editGift(plain, { ...giftToInput(plain), balloons: ['blue'] }).gift;
    assert.deepEqual(added.blocks.map((b) => b.type), ['product', 'balloons', 'message']);
    assert.equal(giftToInput(plain).balloons, null);
  });
});

describe('กางลูกโป่ง (balloonFan — S20)', () => {
  const [W] = GEOMETRY.balloon.canvas;
  /** มุมทั้ง 4 ของกรอบตัวลูกโป่ง หลังหมุนรอบ anchor (px — x จากกลาง, y ขึ้นเป็นบวก) */
  function headCorners(balloon) {
    const head = BALLOON_HEADS[balloon.id];
    const [, stringY] = BALLOON_STRINGS[balloon.id];
    const k = balloon.width / W;
    const rad = (balloon.angle * Math.PI) / 180;
    return [[head.x0, head.y0], [head.x1, head.y0], [head.x0, head.y1], [head.x1, head.y1]].map(([x, y]) => {
      const dx = (x - W / 2) * k;
      const up = balloon.line + (stringY - y) * k; // ระยะขึ้นจาก anchor ก่อนหมุน
      return [dx * Math.cos(rad) + up * Math.sin(rad), up * Math.cos(rad) - dx * Math.sin(rad)];
    });
  }
  const SIZES = [[216, 288], [253, 343], [304, 420], [142, 240], [400, 300], [120, 760]]; // [ความสูงของขวัญ, ความกว้างพื้นที่]

  it('ลูกโป่งทุกลูกอยู่ในความกว้างของพื้นที่ (ไม่ล้นจอ) — 1–5 ลูก × ทุกขนาด × มีและไม่มีของขวัญหลัก', () => {
    for (const [heroHeight, stageWidth] of SIZES) {
      for (let n = 1; n <= 5; n++) {
        for (const solo of [false, true]) {
          const fan = balloonFan(BALLOON_COLORS.slice(0, n), { heroHeight, stageWidth, solo });
          assert.equal(fan.balloons.length, n);
          for (const balloon of fan.balloons) {
            for (const [x] of headCorners(balloon)) assert.ok(Math.abs(x) <= stageWidth / 2 + 0.01, `${heroHeight}/${stageWidth} n${n} ${balloon.color} x=${x.toFixed(1)}`);
            assert.ok(balloon.line >= 0);
            // กรอบที่แสดง = ตัวลูกโป่งถึงปม: ปลายเชือก (จุดหมุน) อยู่ในกรอบ
            assert.ok(balloon.box.originX > 0 && balloon.box.originX < balloon.box.width);
            assert.ok(Math.abs(balloon.box.height - (balloon.line + (BALLOON_STRINGS[balloon.id][1] - BALLOON_HEADS[balloon.id].y0) * (balloon.width / W))) < 0.01);
          }
          assert.ok(fan.reach <= stageWidth / 2 - BALLOON_COMPOSE.margin + 0.01);
        }
      }
    }
  });

  it('มุมเชือก −25°..25° ซ้ายไปขวาเท่าๆ กัน (1 ลูก = ตรง) / ลูกกลางวาดทีหลังสุด (อยู่หน้า)', () => {
    const angles = (n) => balloonFan(BALLOON_COLORS.slice(0, n), { heroHeight: 250, stageWidth: 340 }).balloons.sort((p, q) => p.index - q.index).map((b) => b.angle);
    assert.deepEqual(angles(1), [0]);
    assert.deepEqual(angles(2), [-25, 25]);
    assert.deepEqual(angles(3), [-25, 0, 25]);
    assert.deepEqual(angles(5), [-25, -12.5, 0, 12.5, 25]);
    const order = balloonFan(BALLOON_COLORS, { heroHeight: 250, stageWidth: 340 }).balloons.map((b) => b.color);
    assert.equal(order[order.length - 1], 'gold'); // ลูกกลางของ 5 ลูก
    assert.equal(BALLOON_COMPOSE.fan, 25);
  });

  it('มีของขวัญหลัก (สูง ≤ 55% ของความกว้าง — CSS จำกัดไว้): ตัวลูกโป่งทุกลูกอยู่เหนือกรอบของขวัญทั้งตัว (แตะไม่ชนของขวัญ) ไม่ต้องย่อ / ทุกลูกห่างจาก anchor เท่ากัน (หัวใจต่อเชือกยาวกว่า)', () => {
    for (const stageWidth of [240, 288, 320, 343, 420, 480]) {
      const heroHeight = stageWidth * 0.55;
      for (let n = 1; n <= 5; n++) {
        const fan = balloonFan(BALLOON_COLORS.slice(0, n), { heroHeight, stageWidth });
        for (const balloon of fan.balloons) {
          const lowest = Math.min(...headCorners(balloon).map(([, y]) => y));
          assert.ok(lowest + fan.knot >= heroHeight - 0.01, `${stageWidth} n${n} ${balloon.color}: ${lowest.toFixed(1)} < ${heroHeight}`);
        }
        assert.ok(fan.reach <= stageWidth / 2 - BALLOON_COMPOSE.margin + 0.01, `${stageWidth} n${n} reach ${fan.reach}`);
        assert.ok(fan.headWidth >= BALLOON_COMPOSE.minHead - 0.01); // ไม่ถูกย่อ
        assert.ok(Math.abs(fan.knot - heroHeight * BALLOON_COMPOSE.knot) < 0.01 && fan.knot > 0);
      }
    }
    for (const [heroHeight, stageWidth] of SIZES.slice(0, 4)) {
      const fan = balloonFan(['red', 'heart', 'blue'], { heroHeight, stageWidth });
      const middle = fan.balloons.find((b) => b.angle === 0);
      const top = Math.max(...headCorners(middle).map(([, y]) => y));
      assert.ok(fan.top >= top);
      const centerDistance = (b) => b.line + (BALLOON_STRINGS[b.id][1] - (BALLOON_HEADS[b.id].y0 + BALLOON_HEADS[b.id].y1) / 2) * (b.width / W);
      const distances = fan.balloons.map(centerDistance);
      for (const d of distances) assert.ok(Math.abs(d - distances[0]) < 0.01);
      const heart = fan.balloons.find((b) => b.color === 'heart');
      const red = fan.balloons.find((b) => b.color === 'red');
      assert.ok(heart.line > red.line);
    }
  });

  it('สีที่ไม่รู้จักถูกข้าม / ไม่มีสี หรือพื้นที่กว้าง 0 = ไม่มีลูกโป่ง', () => {
    assert.deepEqual(balloonFan(['red', 'green', 'blue'], { heroHeight: 200, stageWidth: 300 }).balloons.map((b) => b.color).sort(), ['blue', 'red']);
    assert.deepEqual(balloonFan([], { heroHeight: 200, stageWidth: 300 }).balloons, []);
    assert.deepEqual(balloonFan(['red'], { heroHeight: 200, stageWidth: 0 }).balloons, []);
    assert.deepEqual(PARTS.balloon.map((part) => part.id), BALLOON_COLORS.map(balloonPartId));
  });
});
