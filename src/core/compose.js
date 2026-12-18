/* compose.js — จัดช่อดอกไม้อัตโนมัติ (pure logic: คำนวณชั้นภาพและตำแหน่ง ไม่แตะ DOM)
 *
 * ผลลัพธ์ใช้ได้ทุกที่ที่วาดช่อจัดเอง/ดอกเดียว (ภาพตัวอย่างในหน้าสร้าง, หน้าผู้รับ, รูปย่อหน้ารายการ)
 * ผ่าน ui/components/bouquet-composer.js — ตำแหน่งทั้งหมดเป็นพิกัดใน canvas (ช่อ 1120×1400 / ดอกเดียว 600×1500)
 *
 * จัดช่อ (composeBouquet):
 * - ลำดับชั้นจากล่างขึ้นบน: wrap-back → ดอกเสริม → ดอกแถวหลัง → ดอกแถวหน้า → wrap-front → ribbon
 * - จุดวางหัวดอก: BOUQUET_SLOTS[จำนวนดอก] (asset-geometry.js ตารางจูนมือ ไม่สุ่ม) — จำนวนเดิม = ช่อหน้าตาเดิมทุกครั้ง
 * - แจกชนิดดอกแบบสลับกัน (round-robin) ตามลำดับที่ส่งมา → ชนิดเดียวกันไม่จับกลุ่ม
 * - กึ่งกลางหัวดอก (STEM_HEADS) วางบน slot / หมุนก้านให้ปลายชี้เข้าหาคอช่อ / ขนาดตามจำนวนดอก (แถวหลังเล็กกว่า 8%)
 * - S15: กระดาษห่อ ริบบิ้น จุดวางดอก/ดอกเสริม และเส้นตัดก้าน ย่อรอบคอช่อด้วย wrapScaleFor(จำนวนดอก) → ดอกน้อยได้ช่อเล็กที่แน่นเท่ากัน
 * - ก้านและดอกเสริมถูกตัดด้วย COMPOSE.stemClip (ใต้ y640 เหลือเฉพาะในสามเหลี่ยมเหนือคอช่อ) แล้ว wrap-front ทับ
 *
 * เค้กเป่าเทียน (composeCake, S19 / วางเป็นวงบนผิวหน้า S20): ชั้น cake → เทียน/ไฟ/ควัน ทีละเล่มจากด้านหลังไปด้านหน้า ตาม CAKE_COMPOSE
 *
 * ลูกโป่ง (balloonFan, S20): ขนาดและระยะเป็น px ตามกรอบของของขวัญหลัก — กางเป็นพัด เชือกรวมที่กลางขอบล่าง
 *
 * สติกเกอร์ (placeStickers, S21): มุมการ์ดตามลำดับ slot — เลื่อนออกนอกขอบเมื่อชนสิ่งที่ห้ามบัง (px เทียบกับการ์ด)
 */
import {
  BALLOON_COMPOSE, BALLOON_HEADS, BALLOON_STRINGS, BOUQUET_SLOTS, CAKE_COMPOSE, CAKE_TOP_ELLIPSE, CANDLE_BASES, CANDLE_WICKS, COMPOSE, FILLER_SLOTS,
  FLAME_BASE, GEOMETRY, SMOKE_BASE, STEM_HEADS, STICKER_COMPOSE
} from '../content/asset-geometry.js';
import { getPart } from './parts.js';

/**
 * @typedef {Object} Layer ภาพหนึ่งชั้น (หน่วย = px ใน canvas)
 * @property {string} kind      wrap-back | filler | stem | wrap-front | ribbon | sleeve | cake | candle | flame | smoke
 * @property {string} id        id ของชิ้นส่วน
 * @property {string} src
 * @property {number} left
 * @property {number} top
 * @property {number} width     ความกว้างที่วาด (ความสูงตามสัดส่วนไฟล์)
 * @property {number} height
 * @property {number} originX   จุดหมุน เทียบกับมุมซ้ายบนของภาพที่วาด
 * @property {number} originY
 * @property {number} rotate    องศา (บวก = ตามเข็มนาฬิกา)
 * @property {boolean} clipped  อยู่ในกลุ่มที่ถูกตัดด้วย stemClip
 * @property {'b'|'f'} [row]
 * @property {number} [index]   ลำดับเทียน (ซ้าย → ขวา) ของ flame / smoke — ใช้ไล่ดับทีละเล่ม (S19)
 *
 * @typedef {{ canvas: readonly [number, number], layers: Layer[], clip: readonly (readonly [number, number])[] | null, count: number, accent: string | null }} Composition
 */

const [SW, SH] = GEOMETRY.stem.canvas;
const NECK = GEOMETRY.bouquet.neck;

const stepScale = (table, count) => (table.find((entry) => count <= entry.upTo) || table[table.length - 1]).scale;

/** ขนาดหัวดอกตามจำนวนดอกทั้งหมด */
export const scaleFor = (count) => stepScale(COMPOSE.scales, count);
/** ขนาดกระดาษห่อ (และจุดวางดอก) รอบคอช่อ ตามจำนวนดอกทั้งหมด */
export const wrapScaleFor = (count) => stepScale(COMPOSE.wrapScales, count);

/** ย่อจุดเข้าหาคอช่อ */
const towardNeck = ([x, y], k) => [NECK[0] + (x - NECK[0]) * k, NECK[1] + (y - NECK[1]) * k];

/** จุดยึด (กึ่งกลางหัวดอก) ในหน่วยของไฟล์ก้าน 600×1500 */
export function anchorOf(id) {
  const head = STEM_HEADS[id];
  if (head) return [(head.x0 + head.x1) / 2, (head.y0 + head.y1) / 2];
  const fallback = COMPOSE.fillerAnchors[id];
  return fallback ? [fallback[0], fallback[1]] : [SW / 2, SH / 2];
}

/**
 * แจกชนิดแบบสลับกัน: [{a,3},{b,2}] → a b a b a
 * @param {{ productId: string, count: number }[]} items
 * @returns {string[]}
 */
export function roundRobin(items) {
  const left = items.map((item) => ({ id: item.productId, n: Math.max(0, Math.floor(item.count) || 0) }));
  const out = [];
  while (left.some((item) => item.n > 0)) {
    for (const item of left) {
      if (item.n > 0) {
        out.push(item.id);
        item.n--;
      }
    }
  }
  return out;
}

/** มุมที่หมุนก้านให้ปลายก้าน (เดิมชี้ลงตรง) ชี้เข้าหาจุด target */
function angleTowards(x, y, target) {
  return Math.atan2(-(target[0] - x), target[1] - y) * 180 / Math.PI;
}

function stemLayer(kind, part, x, y, scale, row) {
  const [ax, ay] = anchorOf(part.id);
  const width = SW * scale;
  return {
    kind,
    id: part.id,
    src: part.image,
    left: x - ax * scale,
    top: y - ay * scale,
    width,
    height: SH * scale,
    originX: ax * scale,
    originY: ay * scale,
    rotate: +angleTowards(x, y, NECK).toFixed(2),
    clipped: true,
    ...(row ? { row } : {})
  };
}

const fullLayer = (kind, id, src, [width, height]) => ({ kind, id, src, left: 0, top: 0, width, height, originX: 0, originY: 0, rotate: 0, clipped: false });
/** ชั้นเต็ม canvas ที่ย่อรอบคอช่อ */
const wrapLayer = (kind, id, src, k) => {
  const [W, H] = GEOMETRY.bouquet.canvas;
  return { kind, id, src, left: NECK[0] * (1 - k), top: NECK[1] * (1 - k), width: W * k, height: H * k, originX: 0, originY: 0, rotate: 0, clipped: false };
};

/** ชนิดดอกที่มีจำนวนมากที่สุด (เสมอกัน = ตัวที่มาก่อน) — ใช้สี accent ของช่อ */
export function dominantStem(stems) {
  let best = null;
  for (const item of stems || []) {
    if (getPart('stem', item.productId) && (!best || item.count > best.count)) best = item;
  }
  return best ? best.productId : null;
}

/**
 * @param {{ stems: { productId: string, count: number }[], fillers?: { productId: string, count: number }[], wrap: string, ribbon: string }} block
 *   รับ block bouquet-custom (หรือค่าระหว่างแก้ในหน้าสร้าง) — ชิ้นส่วนที่ไม่มีในแคตตาล็อกถูกข้าม
 * @returns {Composition}
 */
export function composeBouquet(block) {
  const stemIds = roundRobin((block.stems || []).filter((item) => getPart('stem', item.productId))).slice(0, 12);
  const fillerIds = roundRobin((block.fillers || []).filter((item) => getPart('filler', item.productId))).slice(0, FILLER_SLOTS.length);
  const wrap = getPart('wrap', block.wrap);
  const ribbon = getPart('ribbon', block.ribbon);
  const count = stemIds.length;
  const scale = scaleFor(Math.max(count, 1));
  const k = wrapScaleFor(Math.max(count, 1)); // ยังไม่มีดอก: ใช้ขนาดของ 1 ดอก

  /** @type {Layer[]} */
  const layers = [];
  if (wrap) layers.push(wrapLayer('wrap-back', wrap.id, wrap.back, k));
  fillerIds.forEach((id, i) => {
    const [x, y] = towardNeck(FILLER_SLOTS[i], k);
    layers.push(stemLayer('filler', getPart('filler', id), x, y, COMPOSE.fillerScale * k));
  });
  const slots = count ? BOUQUET_SLOTS[count] : [];
  const flowers = stemIds.map((id, i) => {
    const [bx, by, row] = slots[i];
    const [x, y] = towardNeck([bx, by], k);
    return stemLayer('stem', getPart('stem', id), x, y, row === 'b' ? scale * COMPOSE.backRowFactor : scale, row);
  });
  layers.push(...flowers.filter((layer) => layer.row === 'b'), ...flowers.filter((layer) => layer.row === 'f'));
  if (wrap) layers.push(wrapLayer('wrap-front', wrap.id, wrap.front, k));
  if (ribbon) layers.push(wrapLayer('ribbon', ribbon.id, ribbon.image, k));

  // เส้นตัดก้าน: ย่อรอบคอช่อพร้อมกระดาษ แต่ขอบบนของ canvas คงที่ (หัวดอกด้านบนไม่ถูกตัด)
  const clip = COMPOSE.stemClip.map(([x, y]) => (y === 0 ? [x, y] : x === 0 || x === GEOMETRY.bouquet.canvas[0] ? [x, towardNeck([x, y], k)[1]] : towardNeck([x, y], k)));
  const dominant = dominantStem(block.stems);
  return { canvas: GEOMETRY.bouquet.canvas, layers, clip, count, wrapScale: k, accent: dominant ? getPart('stem', dominant).accent : null };
}

/**
 * ดอกเดียว + ปลอก: ก้านเลื่อนให้กึ่งกลางหัวดอกอยู่ที่ GEOMETRY.stem.headCenter แล้วปลอกทับ (canvas 600×1500)
 * @param {{ productId: string, sleeve: string }} block
 * @returns {Composition}
 */
export function composeStem(block) {
  const part = getPart('stem', block.productId);
  const sleeve = getPart('sleeve', block.sleeve);
  /** @type {Layer[]} */
  const layers = [];
  if (part) {
    const [ax, ay] = anchorOf(part.id);
    const [hx, hy] = GEOMETRY.stem.headCenter;
    layers.push({ kind: 'stem', id: part.id, src: part.image, left: hx - ax, top: hy - ay, width: SW, height: SH, originX: ax, originY: ay, rotate: 0, clipped: false });
  }
  if (sleeve) layers.push(fullLayer('sleeve', sleeve.id, sleeve.image, GEOMETRY.stem.canvas));
  return { canvas: GEOMETRY.stem.canvas, layers, clip: null, count: part ? 1 : 0, accent: part ? part.accent : null };
}

/** สีเทียนที่เลือกได้ (block cake.candleColor) → id ใน PARTS.candle */
export const CANDLE_COLORS = Object.freeze(['pink', 'blue', 'gold']);
export const candlePartId = (color) => 'candle-' + color;

/**
 * ตำแหน่งฐานเทียน n เล่มบนผิวหน้าเค้ก (pure — test ตรวจว่าทุกเล่มอยู่ในวงรีผิวหน้า) ตามกติกา CAKE_COMPOSE (S20)
 * @param {string} cakeId
 * @param {number} count 1–9
 * @returns {{ x: number, baseY: number, back: boolean, scale: number, index: number }[]}
 *   เรียงตามลำดับวาด (y น้อย → มาก: ด้านหลังก่อน) / index = ลำดับไล่ดับเทียน ซ้าย → ขวา
 */
export function candleSlots(cakeId, count) {
  const top = CAKE_TOP_ELLIPSE[cakeId];
  if (!top || !(count > 0)) return [];
  const n = Math.round(count);
  const a = top.rx * CAKE_COMPOSE.ringScale;
  const b = top.ry * CAKE_COMPOSE.ringScale;
  /** @type {[number, number][]} */
  let points;
  if (n === 1) points = [[top.cx, top.cy]];
  else if (n <= 3) points = Array.from({ length: n }, (_, k) => [top.cx - a + 2 * a * (k + 0.5) / n, top.cy]);
  else {
    const ring = n >= 8 ? n - 1 : n;
    points = Array.from({ length: ring }, (_, k) => {
      const angle = Math.PI / 2 + (2 * Math.PI * k) / ring; // 90° = ด้านหน้า (y มากสุด)
      return [top.cx + a * Math.cos(angle), top.cy + b * Math.sin(angle)];
    });
    if (n >= 8) points.push([top.cx, top.cy]);
  }
  const byX = [...points].sort((p, q) => p[0] - q[0]);
  return points
    .map(([x, y]) => {
      const back = y < top.cy - 0.5;
      return { x, baseY: y, back, scale: back ? CAKE_COMPOSE.backScale : 1, index: byX.findIndex((p) => p[0] === x && p[1] === y) };
    })
    .sort((p, q) => p.baseY - q.baseY || p.x - q.x);
}
/**
 * เค้ก + เทียนจุดไฟ (canvas 1120×1400) — ควันมีอยู่ในชั้นตั้งแต่แรก (CSS ซ่อนจนกว่าจะเป่า)
 * @param {{ productId: string, candleColor: string, candleCount: number }} block
 * @returns {Composition}
 */
export function composeCake(block) {
  const cake = getPart('cake', block.productId);
  const candle = getPart('candle', candlePartId(block.candleColor));
  /** @type {Layer[]} */
  const layers = [];
  const canvas = GEOMETRY.cake.canvas;
  if (!cake) return { canvas, layers, clip: null, count: 0, accent: null };
  layers.push(fullLayer('cake', cake.id, cake.image, canvas));
  const fx = (id) => getPart('fx', id);
  const flame = fx('flame');
  const smoke = fx('smoke');
  const slots = candle ? candleSlots(cake.id, Math.max(1, Math.min(9, Math.round(block.candleCount) || 1))) : [];
  const [wickX, wickY] = candle ? CANDLE_WICKS[candle.id] : [0, 0];
  const visible = candle ? CANDLE_BASES[candle.id] - wickY : 1;
  const height = slots.length >= CAKE_COMPOSE.manyFrom ? CAKE_COMPOSE.candleHeightMany : CAKE_COMPOSE.candleHeight;
  for (const slot of slots) { // candleSlots เรียงตามลำดับวาดแล้ว (ด้านหลังก่อน)
    const row = slot.back ? 'b' : 'f';
    const s = (height / visible) * slot.scale;
    const candleTop = slot.baseY - CANDLE_BASES[candle.id] * s;
    layers.push({ kind: 'candle', id: candle.id, src: candle.image, left: slot.x - wickX * s, top: candleTop, width: candle.width * s, height: candle.height * s, originX: 0, originY: 0, rotate: 0, clipped: false, row });
    const tipY = candleTop + wickY * s; // ปลายไส้
    if (flame) {
      const f = CAKE_COMPOSE.flameScale * slot.scale;
      layers.push({ kind: 'flame', id: flame.id, src: flame.image, left: slot.x - FLAME_BASE[0] * f, top: tipY - FLAME_BASE[1] * f, width: flame.width * f, height: flame.height * f, originX: FLAME_BASE[0] * f, originY: FLAME_BASE[1] * f, rotate: 0, clipped: false, row, index: slot.index });
    }
    if (smoke) {
      const m = CAKE_COMPOSE.smokeScale * slot.scale;
      layers.push({ kind: 'smoke', id: smoke.id, src: smoke.image, left: slot.x - SMOKE_BASE[0] * m, top: tipY - SMOKE_BASE[1] * m, width: smoke.width * m, height: smoke.height * m, originX: SMOKE_BASE[0] * m, originY: SMOKE_BASE[1] * m, rotate: 0, clipped: false, row, index: slot.index });
    }
  }
  return { canvas, layers, clip: null, count: slots.length, accent: cake.accent || null };
}

/** สีลูกโป่ง (block balloons.colors — ลำดับอยู่ที่ BALLOON_COLORS ใน core/gift.js) → id ใน PARTS.balloon */
export const balloonPartId = (color) => 'balloon-' + color;

/**
 * กางลูกโป่งเป็นพัดรอบของขวัญหลัก (pure — S20) หน่วย px ของหน้าจอ
 * - ปลายเชือกทุกเส้นรวมที่จุดเดียว (anchor = ปม) กลางของขวัญหลัก สูงจากขอบล่าง knot × ความสูงของขวัญ (ปมซ่อนอยู่หลังฐานของของขวัญ)
 *   มุมเชือก −fan..fan ซ้ายไปขวาเท่าๆ กัน (1 ลูก = ตรง)
 * - ตัวลูกโป่งทุกลูกอยู่ห่างจาก anchor เท่ากัน (R) → หัวเรียงเป็นโค้ง ลูกกลางสูงสุด
 *   ลูกที่ตัวอยู่ต่ำในไฟล์ (หัวใจ) ต่อเชือกยาวขึ้นให้อยู่ระดับเดียวกัน — เชือกส่วนที่ต่อวาดด้วย CSS (line)
 * - มีของขวัญหลัก: ตัวลูกโป่งทุกลูกอยู่เหนือกรอบของของขวัญทั้งตัว (มุมล่างของตัวลูกโป่ง ≥ heroHeight)
 *   → แตะตัวลูกโป่งได้เสมอ ไม่ชนกับปุ่มของของขวัญหลัก / เชือกผ่านหลังของขวัญลงมาที่ปม
 * - ไม่ล้นพื้นที่: มุมของตัวลูกโป่ง (รวมแกว่งสุด) เลยขอบ (stageWidth − margin) → ย่อขนาดและระยะลงพร้อมกัน
 *   (CSS จำกัดความสูงของขวัญหลักตามความกว้างไว้แล้ว ปกติจึงไม่ต้องย่อ)
 * - solo (ไม่มีของขวัญหลัก): ขนาดตามความกว้างพื้นที่ (soloHead) ระยะ = soloLength × ความกว้างตัว
 * @param {readonly string[]} colors สีที่ไม่รู้จักถูกข้าม
 * @param {{ heroHeight?: number, stageWidth: number, solo?: boolean }} box
 * @returns {{ balloons: BalloonPlacement[], top: number, reach: number, knot: number, headWidth: number }}
 *   knot = ปมสูงจากขอบล่างของของขวัญหลัก (px — 0 เมื่อ solo)
 *   balloons เรียงตามลำดับวาด (ลูกนอกก่อน ลูกกลางอยู่หน้าสุด) / top = จุดสูงสุดเหนือ anchor (รวมแกว่ง) — ใช้จองที่ด้านบน
 *   reach = ระยะแนวนอนไกลสุดจาก anchor (รวมแกว่ง)
 *
 * @typedef {Object} BalloonPlacement
 * @property {string} id
 * @property {string} color
 * @property {string} src
 * @property {number} angle  มุมเชือก (องศา ตามเข็มนาฬิกา)
 * @property {number} index  ลำดับซ้าย → ขวา (ใช้ตอนปล่อยทีละลูก)
 * @property {number} width  ขนาดภาพที่วาด (px)
 * @property {number} height
 * @property {number} line   เชือกที่ต่อจากปลายเชือกในภาพลงมาถึง anchor (px)
 * @property {{ left: number, top: number, width: number, height: number, originX: number }} box
 *   กรอบที่แสดง = ตั้งแต่ขอบบนของตัวลูกโป่งถึง anchor กว้างเท่าตัว (ตัดส่วนโปร่งของไฟล์ออก) — left/top = ตำแหน่งของกรอบในภาพ
 *   originX = ปลายเชือกนับจากขอบซ้ายของกรอบ (จุดหมุน)
 */
export function balloonFan(colors, { heroHeight = 0, stageWidth, solo = false }) {
  const C = BALLOON_COMPOSE;
  const [W, H] = GEOMETRY.balloon.canvas;
  const list = (colors || [])
    .map((color) => ({ color, part: getPart('balloon', balloonPartId(color)) }))
    .filter((entry) => entry.part && BALLOON_HEADS[entry.part.id] && BALLOON_STRINGS[entry.part.id]);
  const n = list.length;
  if (!n || !(stageWidth > 0)) return { balloons: [], top: 0, reach: 0, knot: 0, headWidth: 0 };
  const rad = (deg) => (deg * Math.PI) / 180;
  const items = list.map(({ color, part }, i) => {
    const head = BALLOON_HEADS[part.id];
    const [sx, sy] = BALLOON_STRINGS[part.id];
    return { color, part, head, sx, sy, cy: (head.y0 + head.y1) / 2, angle: n > 1 ? -C.fan + (2 * C.fan * i) / (n - 1) : 0, index: i };
  });
  const maxRatio = Math.max(...items.map((item) => (item.head.x1 - item.head.x0) / W));
  const headWidth = Math.max(C.minHead, Math.min(C.maxHead, solo ? stageWidth * C.soloHead : heroHeight * C.headWidth));
  let k = headWidth / maxRatio / W; // px ต่อ px ของ canvas
  /** มุมทั้ง 4 ของตัวลูกโป่ง (x ตามแนวนอนจาก anchor, y ขึ้นเป็นบวก) ที่ระยะ R มุม deg */
  const corners = (item, R, scale, deg) => {
    const t = rad(deg);
    return [[item.head.x0, item.head.y0], [item.head.x1, item.head.y0], [item.head.x0, item.head.y1], [item.head.x1, item.head.y1]].map(([x, y]) => {
      const dx = (x - item.sx) * scale;
      const up = R + (item.cy - y) * scale;
      return [dx * Math.cos(t) + up * Math.sin(t), up * Math.cos(t) - dx * Math.sin(t)];
    });
  };
  const knot = solo ? 0 : heroHeight * C.knot;
  const clear = heroHeight - knot; // ขอบบนของของขวัญ เหนือปม
  // R = ระยะจาก anchor ถึงกลางตัวลูกโป่ง (ตามแนวเชือก) — มีของขวัญหลัก: มุมล่างสุดของทุกลูกอยู่เหนือขอบบนของของขวัญ
  let R = solo ? headWidth * C.soloLength : Math.max(...items.map((item) => {
    const lowest = Math.min(...corners(item, 0, k, item.angle).map(([, y]) => y)); // ที่ R = 0
    return (clear - lowest) / Math.cos(rad(item.angle));
  }));
  const swing = n > 1 ? C.sway : 0;
  const reachOf = (r, scale) => Math.max(...items.flatMap((item) => [-swing, 0, swing].flatMap((d) => corners(item, r, scale, item.angle + d).map(([x]) => Math.abs(x)))));
  const limit = stageWidth / 2 - C.margin;
  const reach = reachOf(R, k);
  if (reach > limit) {
    const f = limit / reach; // ทุกพิกัดแปรผันตรงกับ R และ k
    R *= f;
    k *= f;
  }
  const top = Math.max(...items.flatMap((item) => [-swing, 0, swing].flatMap((d) => corners(item, R, k, item.angle + d).map(([, y]) => y))));
  const balloons = items.map((item) => {
    const line = Math.max(0, R - (item.sy - item.cy) * k);
    return {
      id: item.part.id,
      color: item.color,
      src: item.part.image,
      angle: item.angle,
      index: item.index,
      width: W * k,
      height: H * k,
      line,
      box: {
        left: item.head.x0 * k,
        top: item.head.y0 * k,
        width: (item.head.x1 - item.head.x0) * k,
        height: (item.sy - item.head.y0) * k + line,
        originX: (item.sx - item.head.x0) * k
      }
    };
  });
  balloons.sort((p, q) => Math.abs(q.angle) - Math.abs(p.angle) || p.index - q.index);
  return { balloons, top, reach: reachOf(R, k), knot, headWidth: headWidth * (k / (headWidth / maxRatio / W)) };
}

/**
 * @typedef {{ left: number, top: number, right: number, bottom: number }} Rect
 * @typedef {Object} StickerPlacement สติกเกอร์หนึ่งชิ้นบนการ์ด (px เทียบกับมุมซ้ายบนของการ์ด)
 * @property {number} slot   ลำดับ slot (0 = ขวาบน, 1 = ซ้ายล่าง, 2 = ซ้ายบน, 3 = ขวาล่าง)
 * @property {number} left   มุมซ้ายบนของภาพ (ก่อนหมุน — หมุนรอบจุดกลาง)
 * @property {number} top
 * @property {number} size   ความกว้าง = ความสูงของภาพ
 * @property {number} angle  องศา (บวก = ตามเข็มนาฬิกา)
 * @property {Rect} box      กรอบของเนื้อสติกเกอร์หลังหมุน (ตัดขอบโปร่งของไฟล์) — ใช้ตรวจการชน
 */

const intersects = (a, b, gap = 0) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

/**
 * วางสติกเกอร์ที่มุมการ์ด (pure — S21) ตามลำดับ slot ใน STICKER_COMPOSE
 * - ขนาด = width × ความกว้างการ์ด (ไม่เกิน maxWidth) / เกยออกนอกขอบการ์ด overhang ของขนาดทั้งสองด้านของมุม / เอียงตายตัวต่อ slot
 * - ห้ามบัง: กรอบเนื้อสติกเกอร์ (หลังหมุน) ต้องไม่ทับ obstacles (ระยะห่าง gap) และไม่ทับสติกเกอร์ชิ้นก่อน
 *   → ถ้าชน เลื่อนออกนอกขอบเพิ่มทีละ step (แนวตั้งและแนวนอน เลือกที่เลื่อนน้อยที่สุด) ไม่เกิน reach × ขนาด
 *   → ออกไม่ได้ (ชนของที่อยู่นอกการ์ด และด้านข้างติดขอบจอ) = ลองทุกทิศรวมถอยเข้าหาการ์ด เลือกที่ใกล้ตำแหน่งเดิมที่สุด
 * - ต้องอยู่ใน bounds ทั้งชิ้น (เช่น พื้นที่ของหน้าผู้รับ — ไม่ล้นจอด้านข้าง) — ด้านข้างไม่พอ = ขยับเข้าหาการ์ด
 * - วางไม่ได้เลย (ทุกตำแหน่งชนหรือล้น) = null → ไม่แสดงชิ้นนั้น
 * @param {{ count: number, card: { width: number, height: number }, bounds: Rect, obstacles?: readonly Rect[] }} input
 * @returns {(StickerPlacement | null)[]}
 */
export function placeStickers({ count, card, bounds, obstacles = [] }) {
  const C = STICKER_COMPOSE;
  const n = Math.max(0, Math.min(count, C.slots.length));
  if (!(card.width > 0) || !(card.height > 0)) return new Array(n).fill(null);
  const size = Math.min(card.width * C.width, C.maxWidth);
  const placed = [];
  return C.slots.slice(0, n).map(([sideX, sideY, angle], slot) => {
    const rad = (angle * Math.PI) / 180;
    const half = (size * (1 - 2 * C.inset) / 2) * (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)));
    const dirX = sideX === 'right' ? 1 : -1;
    const dirY = sideY === 'bottom' ? 1 : -1;
    const cx0 = (sideX === 'right' ? card.width : 0) - dirX * (0.5 - C.overhang) * size;
    const cy0 = (sideY === 'bottom' ? card.height : 0) - dirY * (0.5 - C.overhang) * size;
    const minX = bounds.left + half;
    const maxX = bounds.right - half;
    if (minX > maxX) return null;
    const limit = C.reach * size;
    const tryAt = (h, v) => {
      const cx = Math.min(maxX, Math.max(minX, cx0 + dirX * h));
      const cy = cy0 + dirY * v;
      const box = { left: cx - half, top: cy - half, right: cx + half, bottom: cy + half };
      if (box.top < bounds.top || box.bottom > bounds.bottom) return null;
      if (obstacles.some((rect) => intersects(box, rect, C.gap)) || placed.some((rect) => intersects(box, rect, C.gap))) return null;
      placed.push(box);
      return { slot, left: cx - size / 2, top: cy - size / 2, size, angle, box };
    };
    // 1) เลื่อนออกนอกขอบ (แนวตั้ง v ≥ 0 และแนวนอน h ≥ 0) — เลือกที่ระยะรวมน้อยที่สุด
    for (let d = 0; d <= 2 * limit; d += C.step) {
      for (let v = Math.max(0, d - limit); v <= Math.min(d, limit); v += C.step) {
        const spot = tryAt(d - v, v);
        if (spot) return spot;
      }
    }
    // 2) ออกนอกขอบไม่ได้ (ชนของที่อยู่นอกการ์ด เช่น ของขวัญหลักคอลัมน์ซ้ายในจอแนวนอน และด้านข้างติดขอบจอ)
    //    → ลองทุกทิศรวมถอยเข้าหาการ์ด เลือกที่ใกล้ตำแหน่งเดิมที่สุด (ยังห้ามทับทุกอย่างเหมือนเดิม)
    for (let d = C.step; d <= 2 * limit; d += C.step) {
      for (let v = -Math.min(d, limit); v <= Math.min(d, limit); v += C.step) {
        const rest = d - Math.abs(v);
        if (rest > limit) continue;
        for (const h of rest ? [-rest, rest] : [0]) {
          if (h >= 0 && v >= 0) continue; // ลองไปแล้วในข้อ 1
          const spot = tryAt(h, v);
          if (spot) return spot;
        }
      }
    }
    return null;
  });
}
