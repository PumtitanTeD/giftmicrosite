/* S21 สติกเกอร์ + ลายเซ็นมือ + แก้จาก S20
 * - block stickers / signature (additive ของเสริม) — validate / normalize / create / edit / round-trip
 * - ของเสริมชนิดละ 1 block (LIMITS.addOnBlocksPerType) แทน addOnBlocks รวม
 * - ลายเซ็น: ลดจุด (RDP) / เพดานจุดและจำนวนเส้น / พิกัด normalize
 * - วางสติกเกอร์ (placeStickers): slot / เกยขอบ / เอียง / ขนาด / ไม่ทับสิ่งที่ห้ามบัง / ไม่ล้นพื้นที่
 * การ render อยู่ใน render.test.js / ภาพจริง การเซ็นด้วยนิ้ว-เมาส์ และตำแหน่งบนการ์ดจริงตรวจใน e2e
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIMITS, MOTION, SIGNATURE } from '../src/config.js';
import { STICKER_COMPOSE } from '../src/content/asset-geometry.js';
import { PARTS } from '../src/content/catalog.js';
import { FESTIVALS } from '../src/content/festivals.js';
import { placeStickers } from '../src/core/compose.js';
import { createGift, editGift, giftToInput, normalizeGift, stickerPartId, summarizeGift, validateGift } from '../src/core/gift.js';
import { getPart, partsOf } from '../src/core/parts.js';
import { addStroke, bezierSegments, isSignatureFull, signatureIssue, signaturePath, signaturePointCount, simplifyStroke, strokeTimings, toSignatureSpace } from '../src/core/signature.js';
import { has, t } from '../src/i18n/th.js';

const BASE = { recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['คิดถึงนะ'] };
const fields = (issues) => issues.map((issue) => `${issue.code}:${issue.field}`);
const NOW = () => new Date('2026-11-15T03:00:00.000Z');
const LATER = () => new Date('2026-11-16T03:00:00.000Z');
const ids = () => { let n = 0; return () => 'id-' + (++n); };
const SIGN = [[100, 200, 300, 120, 500, 260], [620, 180]];

const BRIEF = {
  love: [['heart-red', 'หัวใจแดง'], ['heart-pink', 'หัวใจชมพู'], ['two-hearts', 'หัวใจคู่'], ['love-letter', 'จดหมายรัก'], ['heart-balloon', 'ลูกโป่งหัวใจ'], ['rose', 'กุหลาบ']],
  party: [['party-popper', 'พลุกระดาษ'], ['star-gold', 'ดาวทอง'], ['confetti', 'คอนเฟตตี'], ['gift-box', 'กล่องของขวัญ'], ['trophy', 'ถ้วยรางวัล'], ['crown', 'มงกุฎ']],
  cute: [['cat', 'แมว'], ['bear', 'หมี'], ['bunny', 'กระต่าย'], ['puppy', 'ลูกหมา'], ['duck', 'เป็ด'], ['cloud-smile', 'เมฆยิ้ม']],
  festival: [['xmas-tree', 'ต้นคริสต์มาส'], ['snowman', 'สโนว์แมน'], ['santa-hat', 'หมวกซานต้า'], ['firework', 'พลุ'], ['lantern', 'โคมลอย'], ['water-splash', 'สาดน้ำ']]
};

describe('แก้จาก S20', () => {
  it('ชื่อสั้นบนการ์ดตัวเลือก (product.<id>.short) — ชื่อเต็มยังอยู่สำหรับป้ายในการ์ดข้อความ', () => {
    const SHORT = { 'choc-heart': 'กล่องหัวใจ', 'choc-gold': 'กล่องทอง', 'choc-kraft': 'ทรัฟเฟิล', 'bear-brown': 'หมีน้ำตาล', 'bear-white': 'หมีขาว', 'bear-pink': 'หมีชมพู' };
    for (const [id, short] of Object.entries(SHORT)) {
      assert.equal(t(`product.${id}.short`), short, id);
      assert.notEqual(t(`product.${id}.name`), short, id);
    }
  });

  it('ของเสริมชนิดละ 1 block: ลูกโป่ง + สติกเกอร์ + ลายเซ็นพร้อมกันได้ / ชนิดเดียวกัน 2 block → tooMany:blocks.<ชนิด>', () => {
    assert.deepEqual(LIMITS.addOnBlocksPerType, { min: 0, max: 1 });
    assert.equal(LIMITS.addOnBlocks, undefined);
    const { gift } = createGift({ ...BASE, productId: 'rose-red', balloons: ['red'], stickers: ['cat'], signature: SIGN });
    assert.deepEqual(validateGift(gift), []);
    const extra = {
      balloons: { id: 'x1', type: 'balloons', colors: ['pink'] },
      stickers: { id: 'x2', type: 'stickers', items: [{ id: 'duck' }] },
      signature: { id: 'x3', type: 'signature', strokes: [[1, 1]] }
    };
    for (const [type, block] of Object.entries(extra)) {
      assert.deepEqual(fields(validateGift({ ...gift, blocks: [block, ...gift.blocks] })), [`tooMany:blocks.${type}`], type);
    }
  });
});

describe('สติกเกอร์: แคตตาล็อก + ข้อความ', () => {
  it('24 ชิ้น 4 หมวดตามบรีฟ (ลำดับ = ลำดับในตัวเลือก) เปิดใช้แล้ว ชื่อตรงบรีฟ', () => {
    const expected = Object.entries(BRIEF).flatMap(([category, list]) => list.map(([name]) => ({ id: stickerPartId(name), category })));
    assert.deepEqual(partsOf('sticker').map((part) => ({ id: part.id, category: part.category })), expected);
    assert.equal(PARTS.sticker.filter((part) => part.hidden).length, 0);
    for (const list of Object.values(BRIEF)) for (const [name, label] of list) assert.equal(t(`sticker.${name}.name`), label, name);
    assert.deepEqual(['create.stickersLove', 'create.stickersParty', 'create.stickersCute', 'create.stickersFestival'].map((key) => t(key)), ['ความรัก', 'ฉลอง', 'น่ารัก', 'เทศกาล']);
  });

  it('ช่วงห้ามตัดของชื่อ (sticker.<ชื่อ>.wrap) รวมกันแล้วเท่ากับชื่อเต็ม', () => {
    for (const part of PARTS.sticker) {
      const name = part.id.slice('sticker-'.length);
      if (has(`sticker.${name}.wrap`)) assert.equal(t(`sticker.${name}.wrap`).split('|').join(''), t(`sticker.${name}.name`), name);
    }
  });

  it('ข้อความหน้าสร้างตรงบรีฟ', () => {
    assert.equal(t('create.stickers'), 'สติกเกอร์');
    assert.equal(t('create.stickersHint', { max: LIMITS.stickers.max }), 'แปะบนการ์ดได้สูงสุด 4 ชิ้น');
    assert.equal(t('create.stickersCount', { n: 2, max: 4 }), '2/4');
    assert.equal(t('create.stickersFull', { max: 4 }), 'ครบ 4 ชิ้นแล้ว');
    assert.equal(t('create.stickersPicked'), 'ที่เลือกไว้');
    assert.equal(t('create.stickerRemove', { name: t('sticker.cat.name') }), 'เอาแมวออก');
  });

  it('ชุดเทศกาล: สติกเกอร์ 2 ชิ้นตามบรีฟ และมีในแคตตาล็อก', () => {
    assert.deepEqual(Object.fromEntries(FESTIVALS.map((festival) => [festival.id, [...festival.stickers]])),
      { christmas: ['xmas-tree', 'snowman'], newyear: ['firework', 'star-gold'], valentine: ['two-hearts', 'heart-red'] });
    for (const festival of FESTIVALS) for (const name of festival.stickers) assert.ok(getPart('sticker', stickerPartId(name)), name);
  });
});

describe('block stickers (additive ของเสริม)', () => {
  it('createGift: items ตามลำดับที่เลือก / ไม่เลือก = ไม่มี block (ของขวัญเหมือนเดิมทุก field)', () => {
    const { gift } = createGift({ ...BASE, stickers: ['crown', 'cat', 'heart-red'] }, { newId: ids(), now: NOW });
    const block = gift.blocks.find((b) => b.type === 'stickers');
    assert.deepEqual(block.items, [{ id: 'crown' }, { id: 'cat' }, { id: 'heart-red' }]);
    assert.deepEqual(validateGift(gift), []);
    for (const empty of [null, [], undefined]) {
      const plain = createGift({ ...BASE, stickers: empty, signature: empty }, { newId: ids(), now: NOW }).gift;
      assert.deepEqual(plain, createGift(BASE, { newId: ids(), now: NOW }).gift);
    }
  });

  it('validate: 1–4 ชิ้น / ไม่ซ้ำ / id ที่ไม่รู้จัก / ไม่ใช่ array', () => {
    const { gift } = createGift(BASE);
    const withItems = (items) => ({ ...gift, blocks: [{ id: 's', type: 'stickers', items }, ...gift.blocks] });
    assert.deepEqual(validateGift(withItems(['cat', 'duck', 'rose', 'crown'].map((id) => ({ id })))), []);
    assert.deepEqual(fields(validateGift(withItems([]))), ['tooFew:stickers.items']);
    assert.deepEqual(fields(validateGift(withItems(['cat', 'duck', 'rose', 'crown', 'bear'].map((id) => ({ id }))))), ['tooMany:stickers.items']);
    assert.deepEqual(fields(validateGift(withItems([{ id: 'cat' }, { id: 'cat' }]))), ['invalid:stickers.items']);
    assert.deepEqual(fields(validateGift(withItems([{ id: 'unicorn' }]))), ['invalid:stickers.items']);
    assert.deepEqual(fields(validateGift(withItems(['cat']))), ['invalid:stickers.items']);
    assert.deepEqual(fields(validateGift(withItems('cat'))), ['invalid:stickers.items']);
  });

  it('normalize: เก็บชิ้นที่อ่านได้ตามลำดับ + field ที่ไม่รู้จัก / ไม่เหลือ = ทิ้ง block', () => {
    const { gift } = createGift(BASE);
    const raw = { ...gift, blocks: [{ id: 's', type: 'stickers', future: 1, items: [{ id: 'cat', spin: 3 }, null, { id: 7 }, { id: 'unicorn' }] }, ...gift.blocks] };
    assert.deepEqual(normalizeGift(raw).blocks[0], { id: 's', type: 'stickers', future: 1, items: [{ id: 'cat', spin: 3 }, { id: 'unicorn' }] });
    const empty = { ...gift, blocks: [{ id: 's', type: 'stickers', items: [null] }, ...gift.blocks] };
    assert.equal(normalizeGift(empty).blocks.some((b) => b.type === 'stickers'), false);
  });

  it('แก้ไข: giftToInput → editGift ได้ของเดิม / เปลี่ยนลำดับ เอาออก เพิ่ม / คง id และ field ที่ไม่รู้จักของ block และชิ้นเดิม', () => {
    const { gift } = createGift({ ...BASE, balloons: ['red'], stickers: ['cat', 'duck'] }, { newId: ids(), now: NOW });
    const input = giftToInput(gift);
    assert.deepEqual(input.stickers, ['cat', 'duck']);
    assert.deepEqual(editGift(gift, input, { now: LATER }).gift, { ...gift, updatedAt: LATER().toISOString() });

    const marked = { ...gift, blocks: gift.blocks.map((b) => (b.type === 'stickers' ? { ...b, future: 'x', items: [{ id: 'cat', tilt: 5 }, { id: 'duck' }] } : b)) };
    const edited = editGift(marked, { ...giftToInput(marked), stickers: ['duck', 'rose', 'cat'] }, { newId: ids(), now: LATER }).gift;
    const block = edited.blocks.find((b) => b.type === 'stickers');
    assert.equal(block.id, gift.blocks.find((b) => b.type === 'stickers').id);
    assert.equal(block.future, 'x');
    assert.deepEqual(block.items, [{ id: 'duck' }, { id: 'rose' }, { id: 'cat', tilt: 5 }]);
    assert.deepEqual(validateGift(edited), []);

    const removed = editGift(gift, { ...giftToInput(gift), stickers: null }, { now: LATER }).gift;
    assert.equal(removed.blocks.some((b) => b.type === 'stickers'), false);
    // เพิ่มใหม่ในของขวัญที่ยังไม่มี: วางหลังลูกโป่ง ก่อนข้อความ (ลำดับ slot)
    const plain = createGift({ ...BASE, balloons: ['red'] }, { newId: ids(), now: NOW }).gift;
    const added = editGift(plain, { ...giftToInput(plain), stickers: ['cat'], signature: SIGN }, { newId: () => 'new-' + Math.random(), now: LATER }).gift;
    assert.deepEqual(added.blocks.map((b) => b.type), ['balloons', 'stickers', 'signature', 'message']);
  });
});

describe('ลายเซ็นมือ: core/signature.js', () => {
  it('ค่าระบบ + ข้อความตรงบรีฟ', () => {
    assert.deepEqual([SIGNATURE.width, SIGNATURE.height, SIGNATURE.tolerance], [1000, 400, 0.6]); // S22: เดิม 1.5
    assert.equal(LIMITS.signaturePoints, 3000);
    assert.deepEqual(LIMITS.signatureStrokes, { min: 1, max: 60 });
    assert.equal(MOTION.signatureMs, 900);
    assert.deepEqual([MOTION.stickerStepMs], [80]);
    assert.deepEqual(['create.signature', 'create.signatureHint', 'create.signatureUndo', 'create.signatureClear', 'create.signatureTooLong'].map((key) => t(key)),
      ['ลายเซ็น', 'เซ็นด้วยนิ้วหรือเมาส์ (ไม่ใส่ก็ได้)', 'ย้อนเส้น', 'ล้าง', 'ลายเซ็นยาวเกินไป ลองเซ็นให้สั้นลง']);
    assert.equal(t('gift.signatureAlt', { from: 'ปั๊ม' }), 'ลายเซ็นของ ปั๊ม');
  });

  it('normalize พิกัดจากขนาดแผ่น (5:2) และตัดให้อยู่ในขอบ', () => {
    assert.deepEqual(toSignatureSpace(170, 68, 340, 136), [500, 200]);
    assert.deepEqual(toSignatureSpace(-5, 500, 340, 136), [0, 400]);
  });

  it('RDP: จุดบนเส้นตรงหายหมด / มุมคงอยู่ / ความคลาดเคลื่อน ≤ 1.5 + ปัดเศษ / ปัดเป็นจำนวนเต็ม', () => {
    const line = Array.from({ length: 50 }, (_, i) => [i * 10, 100 + (i % 2) * 0.5]).flat(); // สั่นไม่เกิน tolerance
    assert.deepEqual(simplifyStroke(line), [0, 100, 490, 101]);
    const corner = [0, 0, 50, 0, 100, 0, 100, 50, 100, 100];
    assert.deepEqual(simplifyStroke(corner), [0, 0, 100, 0, 100, 100]);
    const dot = simplifyStroke([12.4, 30.6]);
    assert.deepEqual(dot, [12, 31]);
    // ทุกจุดเดิมอยู่ห่างจากเส้นที่ลดแล้วไม่เกิน tolerance + 1 (ปัดเศษ)
    const wave = Array.from({ length: 400 }, (_, i) => [i * 2.5, 200 + 80 * Math.sin(i / 20)]).flat();
    const simple = simplifyStroke(wave);
    assert.ok(simple.length < wave.length / 4, `ลดจุด ${wave.length / 2} → ${simple.length / 2}`);
    const seg = (px, py, ax, ay, bx, by) => { const dx = bx - ax; const dy = by - ay; const l = dx * dx + dy * dy; const k = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; return Math.hypot(px - ax - k * dx, py - ay - k * dy); };
    for (let i = 0; i < wave.length; i += 2) {
      let best = Infinity;
      for (let j = 0; j + 3 < simple.length; j += 2) best = Math.min(best, seg(wave[i], wave[i + 1], simple[j], simple[j + 1], simple[j + 2], simple[j + 3]));
      assert.ok(best <= SIGNATURE.tolerance + 1, `จุด ${i / 2} ห่าง ${best}`);
    }
  });

  it('เพดาน: จุดรวม 3000 (เส้นที่เกินถูกตัด แล้วหยุดรับ) / 60 เส้น / ย้อนเส้นแล้วรับต่อได้', () => {
    // จุดกระจาย (ลดจุดได้น้อย) — เพิ่มทีละเส้นจนเต็ม: ก่อนเต็มไม่ตัด / เส้นสุดท้ายถูกตัดให้รวมพอดี 3000
    const scatter = (seed) => Array.from({ length: 700 }, (_, i) => [((i + seed) * 397) % 1000, ((i + seed) * 211) % 400]).flat();
    let state = { strokes: [], full: false };
    let seed = 0;
    while (!state.full) {
      const before = signaturePointCount(state.strokes);
      const stroke = scatter(seed++);
      const simple = simplifyStroke(stroke).length / 2;
      assert.ok(simple > 600, 'ลดจุดได้น้อย');
      state = addStroke(state.strokes, stroke);
      const total = signaturePointCount(state.strokes);
      if (!state.full) assert.equal(total, before + simple);
      else assert.equal(total, Math.min(3000, before + simple));
    }
    assert.equal(signaturePointCount(state.strokes), 3000, 'เส้นที่ทำให้เกินถูกตัดเหลือเท่าที่ใส่ได้');
    const after = addStroke(state.strokes, [10, 10, 500, 300]);
    assert.equal(after.full, true);
    assert.deepEqual(after.strokes, state.strokes, 'ครบแล้วไม่รับเส้นใหม่');
    assert.equal(isSignatureFull(state.strokes.slice(0, -1)), false, 'ย้อนเส้น → รับต่อได้');
    let many = [];
    for (let i = 0; i < 60; i++) many = addStroke(many, [i, i, i + 5, i + 9]).strokes;
    assert.equal(many.length, 60);
    assert.equal(isSignatureFull(many), true);
    assert.equal(addStroke(many, [1, 1, 2, 2]).strokes.length, 60);
    assert.equal(isSignatureFull(many.slice(0, -1)), false);
  });

  it('signatureIssue (validate) / path / จังหวะแอนิเมชันตามความยาว', () => {
    assert.equal(signatureIssue(SIGN), null);
    assert.equal(signatureIssue([]), 'tooFew');
    assert.equal(signatureIssue('x'), 'invalid');
    assert.equal(signatureIssue([[1]]), 'invalid');
    assert.equal(signatureIssue([[1001, 0]]), 'invalid');
    assert.equal(signatureIssue([[0, 401]]), 'invalid');
    assert.equal(signatureIssue([[0, -1]]), 'invalid');
    assert.equal(signatureIssue([[0, Number.NaN]]), 'invalid');
    assert.equal(signatureIssue(Array.from({ length: 61 }, () => [1, 1])), 'tooMany');
    assert.equal(signatureIssue([Array.from({ length: 3001 }, () => [5, 5]).flat()]), 'tooMany');
    assert.equal(signaturePath([0, 0, 6, 0]), 'M0 0C1 0 5 0 6 0'); // S22 เส้นโค้ง: 2 จุด = เส้นตรง
    assert.equal(signaturePath([0, 0, 6, 6, 12, 0]), 'M0 0C1 1 4 6 6 6C8 6 11 1 12 0');
    assert.equal(signaturePath([7, 8]), 'M7 8l0 0');
    const timings = strokeTimings([[0, 0, 300, 0], [0, 0], [0, 0, 100, 0]]);
    assert.deepEqual(timings, [{ start: 0, share: 0.75 }, { start: 0.75, share: 0 }, { start: 0.75, share: 0.25 }]);
  });
});

describe('block signature (additive ของเสริม)', () => {
  it('create / validate / normalize / edit round-trip', () => {
    const { gift } = createGift({ ...BASE, signature: SIGN }, { newId: ids(), now: NOW });
    const block = gift.blocks.find((b) => b.type === 'signature');
    assert.deepEqual(block.strokes, SIGN);
    assert.notEqual(block.strokes[0], SIGN[0], 'สำเนา ไม่ใช่ array เดิม');
    assert.deepEqual(validateGift(gift), []);
    assert.deepEqual(giftToInput(gift).signature, SIGN);
    assert.deepEqual(editGift(gift, giftToInput(gift), { now: LATER }).gift, { ...gift, updatedAt: LATER().toISOString() });
    const resigned = editGift(gift, { ...giftToInput(gift), signature: [[5, 5, 9, 9]] }, { now: LATER }).gift;
    assert.equal(resigned.blocks.find((b) => b.type === 'signature').id, block.id);
    assert.deepEqual(resigned.blocks.find((b) => b.type === 'signature').strokes, [[5, 5, 9, 9]]);
    const bad = { ...gift, blocks: gift.blocks.map((b) => (b.type === 'signature' ? { ...b, strokes: [[2000, 0]] } : b)) };
    assert.deepEqual(fields(validateGift(bad)), ['invalid:signature.strokes']);
    // อ่านผ่อนปรน: เส้นที่เสียถูกตัด / ไม่เหลือ = ทิ้ง block / field ที่ไม่รู้จักคงไว้
    const raw = { ...gift, blocks: [{ id: 'g', type: 'signature', pen: 'blue', strokes: [[1, 2], 'x', [1], [3, 'y'], [2000, 5]] }, ...gift.blocks.filter((b) => b.type !== 'signature')] };
    assert.deepEqual(normalizeGift(raw).blocks[0], { id: 'g', type: 'signature', pen: 'blue', strokes: [[1, 2], [2000, 5]] });
    const empty = { ...gift, blocks: [{ id: 'g', type: 'signature', strokes: [] }, ...gift.blocks.filter((b) => b.type !== 'signature')] };
    assert.equal(normalizeGift(empty).blocks.some((b) => b.type === 'signature'), false);
  });

  it('summarizeGift: สีลูกโป่ง (รูปย่อของขวัญที่มีลูกโป่งอย่างเดียว)', () => {
    assert.deepEqual(summarizeGift(createGift({ ...BASE, balloons: ['gold', 'red'] }).gift).balloonColors, ['gold', 'red']);
    assert.deepEqual(summarizeGift(createGift(BASE).gift).balloonColors, []);
  });

  it('ของขวัญเดิม (ไม่มีสติกเกอร์/ลายเซ็น) อ่านแล้วเขียนกลับได้เหมือนเดิม', () => {
    const { gift } = createGift({ ...BASE, productId: 'rose-red', balloons: ['red'] }, { newId: ids(), now: NOW });
    const input = giftToInput(gift);
    assert.equal(input.stickers, null);
    assert.equal(input.signature, null);
    assert.deepEqual(normalizeGift(structuredClone(gift)), gift);
    assert.deepEqual(editGift(gift, input, { now: LATER }).gift, { ...gift, updatedAt: LATER().toISOString() });
  });
});

describe('วางสติกเกอร์บนการ์ด (placeStickers)', () => {
  const CARD = { width: 343, height: 520 };
  const VIEW = { left: -16, top: -300, right: 359, bottom: 900 };
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it('ตามบรีฟ: slot ขวาบน → ซ้ายล่าง → ซ้ายบน → ขวาล่าง / เอียง +12 −9 −14 +8 / กว้าง 22% ไม่เกิน 96px / เกยขอบ ~30%', () => {
    assert.deepEqual(STICKER_COMPOSE.slots, [['right', 'top', 12], ['left', 'bottom', -9], ['left', 'top', -14], ['right', 'bottom', 8]]);
    const out = placeStickers({ count: 4, card: CARD, bounds: { left: -200, top: -300, right: 600, bottom: 900 } });
    const size = CARD.width * 0.22;
    assert.deepEqual(out.map((p) => p.angle), [12, -9, -14, 8]);
    for (const p of out) assert.equal(p.size, size);
    const [tr, bl, tl, br] = out;
    const near = (a, b) => Math.abs(a - b) < 0.01;
    assert.ok(near(tr.left + size, CARD.width + 0.3 * size) && near(tr.top, -0.3 * size), 'ขวาบน');
    assert.ok(near(bl.left, -0.3 * size) && near(bl.top + size, CARD.height + 0.3 * size), 'ซ้ายล่าง');
    assert.ok(near(tl.left, -0.3 * size) && near(tl.top, -0.3 * size), 'ซ้ายบน');
    assert.ok(near(br.left + size, CARD.width + 0.3 * size) && near(br.top + size, CARD.height + 0.3 * size), 'ขวาล่าง');
    assert.equal(placeStickers({ count: 1, card: { width: 600, height: 400 }, bounds: { left: -100, top: -100, right: 700, bottom: 500 } })[0].size, 96);
    assert.equal(placeStickers({ count: 2, card: CARD, bounds: VIEW }).length, 2);
  });

  it('ชนสิ่งที่ห้ามบัง (ปุ่มเปลี่ยนหน้า ข้อความ ลายเซ็น) → เลื่อนออกนอกขอบ จนกรอบไม่ทับ / ไม่ทับกันเอง / อยู่ในพื้นที่', () => {
    const obstacles = [
      { left: 22, top: 456, right: 66, bottom: 500 },   // ปุ่มหน้าก่อน (ซ้ายล่าง)
      { left: 277, top: 456, right: 321, bottom: 500 }, // ปุ่มหน้าถัดไป (ขวาล่าง)
      { left: 30, top: 28, right: 313, bottom: 50 },    // บรรทัดหัวการ์ดยาวเต็ม
      { left: 22, top: 60, right: 321, bottom: 100 },   // ชื่อผู้รับยาว 2 บรรทัด
      { left: 180, top: 380, right: 321, bottom: 440 }  // ลายเซ็น + "— ชื่อ"
    ];
    for (const bounds of [VIEW, { left: -10, top: -120, right: 353, bottom: 640 }]) {
      const out = placeStickers({ count: 4, card: CARD, bounds, obstacles });
      assert.ok(out.every(Boolean), 'วางได้ครบ');
      for (const p of out) {
        for (const rect of obstacles) assert.ok(!hit(p.box, rect), `slot ${p.slot} ทับ ${JSON.stringify(rect)}`);
        assert.ok(p.box.left >= bounds.left && p.box.right <= bounds.right && p.box.top >= bounds.top && p.box.bottom <= bounds.bottom, `slot ${p.slot} ล้น`);
      }
      for (const a of out) for (const b of out) if (a !== b) assert.ok(!hit(a.box, b.box));
    }
  });

  it('ออกนอกขอบไม่ได้ (ปุ่มตอบกลับใต้การ์ด + ขอบจอด้านข้าง) → ถอยเข้าหาการ์ดตามแนวตั้ง โดยยังไม่ทับอะไร', () => {
    // วัดจากหน้าผู้รับจริงที่ 375px: การ์ด 343×296 / ปุ่มตอบกลับ 16px ใต้การ์ด / ปุ่มแกะอีกครั้ง
    const card = { width: 343, height: 296 };
    const bounds = { left: -12, right: 355, top: -516, bottom: 468 };
    const obstacles = [{ left: 57, top: 312, right: 286, bottom: 360 }, { left: 118, top: 376, right: 225, bottom: 420 }];
    const out = placeStickers({ count: 4, card, bounds, obstacles });
    assert.ok(out.every(Boolean));
    for (const p of out) for (const rect of obstacles) assert.ok(!hit(p.box, rect));
    const bottom = out.filter((p) => p.slot === 1 || p.slot === 3);
    for (const p of bottom) {
      assert.ok(p.top + p.size > card.height, 'ยังเกยขอบล่างอยู่');
      assert.ok(p.top + p.size < card.height + 0.3 * p.size, 'เกยน้อยกว่าปกติ (ถอยเข้ามา)');
    }
  });

  it('ด้านข้างไม่พอ (จอแคบ ขอบ 16px) → ขยับเข้าหาการ์ด ไม่ล้นจอ / วางไม่ได้เลย = null', () => {
    const out = placeStickers({ count: 4, card: { width: 288, height: 400 }, bounds: { left: -12, top: -200, right: 300, bottom: 600 } });
    for (const p of out) assert.ok(p.box.left >= -12 && p.box.right <= 300);
    const blocked = placeStickers({ count: 1, card: CARD, bounds: VIEW, obstacles: [{ left: -1000, top: -1000, right: 1000, bottom: 1000 }] });
    assert.deepEqual(blocked, [null]);
    assert.deepEqual(placeStickers({ count: 2, card: { width: 0, height: 0 }, bounds: VIEW }), [null, null]);
  });

  it('มี i18n key ที่ใช้ทั้งหมด (ไม่มี key ค้าง)', () => {
    for (const key of ['create.stickersCategory', 'create.signaturePad']) assert.ok(has(key), key);
  });
});

describe('S22 ลายเซ็นเหมือนที่เซ็น: เส้นโค้งผ่านจุดที่เก็บ', () => {
  /** จุดบนเส้นโค้งของ path (สุ่มตัวอย่างทุกช่วง Bézier ละ 24 จุด) */
  function samplePath(stroke) {
    const pts = [[stroke[0], stroke[1]]];
    let from = [stroke[0], stroke[1]];
    for (const { c1, c2, to } of bezierSegments(stroke)) {
      for (let k = 1; k <= 24; k++) {
        const u = k / 24; const v = 1 - u;
        pts.push([0, 1].map((a) => v * v * v * from[a] + 3 * v * v * u * c1[a] + 3 * v * u * u * c2[a] + u * u * u * to[a]));
      }
      from = to;
    }
    return pts;
  }
  const seg = (px, py, a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = dx * dx + dy * dy; const k = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - k * dx, py - a[1] - k * dy); };
  const farthest = (raw, curve) => {
    let worst = 0;
    for (let i = 0; i < raw.length; i += 2) {
      let best = Infinity;
      for (let j = 1; j < curve.length; j++) best = Math.min(best, seg(raw[i], raw[i + 1], curve[j - 1], curve[j]));
      worst = Math.max(worst, best);
    }
    return worst;
  };

  it('เส้นคลื่นที่ลากบนแผ่น (จุดดิบ) → เก็บ (ลดจุด 0.6 + ปัดเศษ) → path หน้าผู้รับ ห่างจากจุดเดิมไม่เกิน 2 หน่วย', () => {
    for (const [amp, period, step] of [[120, 60, 3], [60, 25, 2], [150, 110, 4.5], [30, 12, 1.5]]) {
      const raw = [];
      for (let x = 40; x <= 960; x += step) raw.push(x + Math.sin(x / 7) * 0.3, 200 + amp * Math.sin(x / period)); // มีสั่นมือเล็กน้อย
      const state = addStroke([], raw);
      const stored = state.strokes[0];
      assert.ok(stored.length < raw.length, 'ลดจุดแล้ว');
      const worst = farthest(raw, samplePath(stored));
      assert.ok(worst <= 2, `คลื่น amp ${amp} คาบ ${period}: ห่างสุด ${worst.toFixed(2)}`);
      // path ที่หน้าผู้รับใช้ = ช่วงเดียวกัน (ตัวเลขปัด 2 ตำแหน่ง)
      const d = signaturePath(stored);
      assert.equal((d.match(/C/g) || []).length, stored.length / 2 - 1);
    }
  });

  it('เส้นโค้งผ่านทุกจุดที่เก็บ (Catmull-Rom) และเพดาน 3000 จุดยังคุมอยู่ที่ tolerance 0.6', () => {
    const stroke = [0, 0, 100, 50, 200, 0, 300, 80];
    const segments = bezierSegments(stroke);
    assert.deepEqual(segments.map((s) => s.to), [[100, 50], [200, 0], [300, 80]]);
    let state = { strokes: [], full: false };
    for (let i = 0; !state.full && i < 50; i++) state = addStroke(state.strokes, Array.from({ length: 900 }, (_, k) => [(k * 37 + i) % 1000, (k * 53 + i * 7) % 400]).flat());
    assert.equal(signaturePointCount(state.strokes), 3000);
  });
});
