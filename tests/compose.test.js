/* S14: จัดช่ออัตโนมัติ (core/compose.js) — ตำแหน่ง ขนาด ลำดับชั้น และความคงที่ */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOUQUET_SLOTS, COMPOSE, FILLER_SLOTS, GEOMETRY, STEM_HEADS } from '../src/content/asset-geometry.js';
import { PARTS } from '../src/content/catalog.js';
import { anchorOf, composeBouquet, composeStem, dominantStem, roundRobin, scaleFor, wrapScaleFor } from '../src/core/compose.js';

const STEM_IDS = PARTS.stem.map((part) => part.id);
const zone = GEOMETRY.bouquet.flowerZone;
const block = (stems, extra = {}) => ({ stems, fillers: [], wrap: 'kraft', ribbon: 'red', ...extra });
/** กระจาย n ดอกให้หลายชนิด (ชนิดละไม่เกิน 3) */
const mixed = (n) => Array.from({ length: Math.ceil(n / 3) }, (_, i) => ({ productId: STEM_IDS[i], count: Math.min(3, n - i * 3) }));
/** กรอบหัวดอกหลังวาง (ยังไม่หมุน — หมุนรอบกึ่งกลางหัวดอก จุดกึ่งกลางจึงไม่ย้าย) */
function headBox(layer) {
  const head = STEM_HEADS[layer.id];
  const s = layer.width / GEOMETRY.stem.canvas[0];
  return { x0: layer.left + head.x0 * s, y0: layer.top + head.y0 * s, x1: layer.left + head.x1 * s, y1: layer.top + head.y1 * s, w: (head.x1 - head.x0) * s, h: (head.y1 - head.y0) * s };
}

describe('ตาราง BOUQUET_SLOTS / FILLER_SLOTS', () => {
  it('มีครบ 1–12 ดอก จำนวนจุด = จำนวนดอก / ดอกเสริม 6 จุด', () => {
    for (let n = 1; n <= 12; n++) assert.equal(BOUQUET_SLOTS[n].length, n, String(n));
    assert.equal(FILLER_SLOTS.length, 6);
  });

  it('S15 ขนาดหัวดอก: 1 → 1.0 / 2–3 → .95 / 4–6 → .90 / 7–12 → .82 / แถวหลังเล็กกว่า 8%', () => {
    assert.deepEqual([1, 2, 3, 4, 6, 7, 12].map(scaleFor), [1, 0.95, 0.95, 0.9, 0.9, 0.82, 0.82]);
    assert.equal(COMPOSE.backRowFactor, 0.92);
  });

  it('S15 ขนาดกระดาษห่อรอบคอช่อ: 1–2 → .72 / 3–4 → .80 / 5–6 → .88 / 7–9 → .95 / 10–12 → 1.0 และกระดาษ ริบบิ้น ย่อรอบจุดคอช่อ', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 9, 10, 12].map(wrapScaleFor), [0.72, 0.72, 0.8, 0.8, 0.88, 0.88, 0.95, 0.95, 1, 1]);
    const c = composeBouquet(block([{ productId: 'daisy', count: 1 }]));
    for (const l of c.layers.filter((x) => ['wrap-back', 'wrap-front', 'ribbon'].includes(x.kind))) {
      // คอช่อ (560,1000) อยู่ที่ตำแหน่งเดิมหลังย่อ
      assert.ok(Math.abs(l.left + 560 * (l.width / 1120) - 560) < 0.01 && Math.abs(l.top + 1000 * (l.height / 1400) - 1000) < 0.01, l.kind);
      assert.equal(l.width, 1120 * 0.72);
    }
  });

  it('S15 ช่อแน่นพอกันทุกจำนวน: กลุ่มหัวดอกกว้าง 68–82% ของกระดาษห่อด้านหลัง (2–12 ดอก — 1 ดอกหัวเดียวทำไม่ได้ ดูรายงาน)', () => {
    for (let n = 2; n <= 12; n++) {
      const c = composeBouquet(block([{ productId: 'rose-red', count: n }]));
      const boxes = c.layers.filter((l) => l.kind === 'stem').map(headBox);
      const span = Math.max(...boxes.map((b) => b.x1)) - Math.min(...boxes.map((b) => b.x0));
      const cover = span / ((COMPOSE.wrapBackSpan[1] - COMPOSE.wrapBackSpan[0]) * c.wrapScale);
      assert.ok(cover >= 0.68 && cover <= 0.82, `n=${n} ${cover.toFixed(2)}`);
    }
  });

  it('กึ่งกลางหัวดอกทุกจุดอยู่ในโซน y120–820 / หัวดอกทรงกลม (ไม่ใช่ช่อยาวอย่างกล้วยไม้) อยู่ในโซนทั้งหัว', () => {
    for (let n = 1; n <= 12; n++) {
      for (const id of STEM_IDS) {
        const c = composeBouquet(block([{ productId: id, count: n }]));
        for (const layer of c.layers.filter((l) => l.kind === 'stem')) {
          const b = headBox(layer);
          const cy = (b.y0 + b.y1) / 2;
          assert.ok(cy >= zone.y0 && cy <= zone.y1, `${id} n=${n} cy=${cy}`);
          if (b.h <= b.w * 1.3) assert.ok(b.y0 >= zone.y0 - 1 && b.y1 <= zone.y1, `${id} n=${n} ${b.y0.toFixed(0)}–${b.y1.toFixed(0)}`);
        }
      }
    }
  });

  it('ช่อแน่น: ระยะถึงดอกข้างเคียงที่ใกล้สุด ≈ 0.45–0.95 เท่าของความกว้างหัวดอก (ซ้อนกัน 5–55% — S15 หัวใหญ่ขึ้น ช่อแน่นขึ้น)', () => {
    for (let n = 3; n <= 12; n++) {
      const c = composeBouquet(block([{ productId: 'rose-red', count: n }]));
      const heads = c.layers.filter((l) => l.kind === 'stem').map(headBox).map((b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.w }));
      for (const h of heads) {
        const d = Math.min(...heads.filter((o) => o !== h).map((o) => Math.hypot(o.x - h.x, o.y - h.y)));
        assert.ok(d / h.w >= 0.45 && d / h.w <= 0.95, `n=${n} ratio ${(d / h.w).toFixed(2)}`);
      }
    }
  });
});

describe('composeBouquet', () => {
  it('ลำดับชั้น: wrap-back → ดอกเสริม → แถวหลัง → แถวหน้า → wrap-front → ribbon', () => {
    const c = composeBouquet(block(mixed(7), { fillers: [{ productId: 'babys-breath', count: 2 }, { productId: 'eucalyptus', count: 1 }] }));
    const kinds = c.layers.map((l) => (l.kind === 'stem' ? 'stem-' + l.row : l.kind));
    assert.deepEqual(kinds, ['wrap-back', 'filler', 'filler', 'filler', 'stem-b', 'stem-b', 'stem-b', 'stem-b', 'stem-b', 'stem-f', 'stem-f', 'wrap-front', 'ribbon']);
    assert.equal(c.count, 7);
  });

  it('จำนวนเดิม = ช่อเหมือนเดิมทุกครั้ง (ไม่สุ่ม)', () => {
    const input = block(mixed(12), { fillers: [{ productId: 'eucalyptus', count: 6 }] });
    assert.deepEqual(composeBouquet(input), composeBouquet(structuredClone(input)));
  });

  it('สลับชนิดแบบ round-robin: ชนิดเดียวกันไม่อยู่ติดกันในลำดับ slot', () => {
    assert.deepEqual(roundRobin([{ productId: 'a', count: 3 }, { productId: 'b', count: 2 }]), ['a', 'b', 'a', 'b', 'a']);
    const c = composeBouquet(block([{ productId: 'rose-red', count: 4 }, { productId: 'tulip-yellow', count: 4 }]));
    const stems = c.layers.filter((l) => l.kind === 'stem');
    const k = c.wrapScale; // S15: จุดวางถูกย่อรอบคอช่อ
    const bySlot = BOUQUET_SLOTS[8].map(([x, y]) => stems.find((l) => Math.abs(l.left + l.originX - (560 + (x - 560) * k)) < 0.01 && Math.abs(l.top + l.originY - (1000 + (y - 1000) * k)) < 0.01).id);
    for (let i = 1; i < bySlot.length; i++) assert.notEqual(bySlot[i], bySlot[i - 1]);
  });

  it('ก้านหมุนให้ปลายชี้เข้าหาคอช่อ (560,1000): ซ้ายของคอ → ทวนเข็ม / ขวา → ตามเข็ม / ตรงกลาง → 0', () => {
    for (let n = 1; n <= 12; n++) {
      for (const l of composeBouquet(block([{ productId: 'daisy', count: n }])).layers.filter((x) => x.kind === 'stem')) {
        const x = l.left + l.originX;
        if (x < GEOMETRY.bouquet.neck[0]) assert.ok(l.rotate < 0, `n=${n} ${l.rotate}`);
        else if (x > GEOMETRY.bouquet.neck[0]) assert.ok(l.rotate > 0, `n=${n} ${l.rotate}`);
        else assert.equal(Math.abs(l.rotate), 0);
      }
    }
  });

  it('ก้านและดอกเสริมถูกตัดด้วยสามเหลี่ยม (300,640) (820,640) (560,1000) / กระดาษและริบบิ้นไม่ถูกตัด', () => {
    assert.deepEqual(COMPOSE.stemClip, [[0, 0], [1120, 0], [1120, 640], [820, 640], [560, 1000], [300, 640], [0, 640]]);
    // S15: เส้นตัดย่อรอบคอช่อพร้อมกระดาษ (ขอบบน canvas คงที่) — ปลายสามเหลี่ยมยังอยู่ที่คอช่อ
    const small = composeBouquet(block([{ productId: 'daisy', count: 1 }]));
    assert.deepEqual(small.clip[0], [0, 0]);
    assert.deepEqual(small.clip[4], [560, 1000]);
    assert.ok(Math.abs(small.clip[3][1] - (1000 - 360 * 0.72)) < 0.01);
    const c = composeBouquet(block(mixed(5), { fillers: [{ productId: 'babys-breath', count: 1 }] }));
    for (const l of c.layers) assert.equal(l.clipped, l.kind === 'stem' || l.kind === 'filler', l.kind);
  });

  it('ยังไม่มีดอก: เหลือกระดาษห่อ + ริบบิ้น / ชิ้นส่วนที่ไม่มีในแคตตาล็อกถูกข้าม / เกิน 12 ดอกตัดที่ 12', () => {
    assert.deepEqual(composeBouquet(block([])).layers.map((l) => l.kind), ['wrap-back', 'wrap-front', 'ribbon']);
    assert.equal(composeBouquet(block([{ productId: 'orchid-9000', count: 3 }, { productId: 'daisy', count: 1 }])).count, 1);
    assert.equal(composeBouquet(block([{ productId: 'daisy', count: 20 }])).count, 12);
  });

  it('accent = ชนิดที่มีจำนวนมากที่สุด (เสมอกัน = ตัวแรก)', () => {
    assert.equal(dominantStem([{ productId: 'daisy', count: 2 }, { productId: 'rose-red', count: 5 }]), 'rose-red');
    assert.equal(dominantStem([{ productId: 'daisy', count: 2 }, { productId: 'rose-red', count: 2 }]), 'daisy');
    assert.equal(composeBouquet(block([{ productId: 'tulip-red', count: 3 }])).accent, '#d23a3a');
  });
});

describe('composeStem (ดอกเดียว + ปลอก)', () => {
  it('กึ่งกลางหัวดอกอยู่ที่ headCenter (300,330) และปลอกทับก้าน ทุกดอก × ทุกปลอก', () => {
    for (const stem of PARTS.stem) {
      for (const sleeve of PARTS.sleeve) {
        const c = composeStem({ productId: stem.id, sleeve: sleeve.id });
        assert.deepEqual(c.layers.map((l) => l.kind), ['stem', 'sleeve']);
        const [ax, ay] = anchorOf(stem.id);
        assert.deepEqual([c.layers[0].left + ax, c.layers[0].top + ay], [...GEOMETRY.stem.headCenter]);
        assert.equal(c.accent, stem.accent);
      }
    }
  });
});
