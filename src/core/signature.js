/* signature.js — ลายเซ็นมือ (S21) — pure logic
 * เส้น = array แบนของพิกัด [x0, y0, x1, y1, …] ในพื้นที่ SIGNATURE.width × SIGNATURE.height (0–1000 × 0–400)
 * - แผ่นเซ็นในหน้าสร้าง normalize จากขนาดแผ่น (อัตราส่วน 5:2 เท่าพื้นที่พิกัด) แล้วลดจุดด้วย Ramer–Douglas–Peucker
 * - เพดาน: จุดรวม LIMITS.signaturePoints / จำนวนเส้น LIMITS.signatureStrokes — เกินแล้วหยุดรับเส้นใหม่ (addStroke)
 * - วาดเป็นเส้นโค้ง (S22): Catmull-Rom ผ่านทุกจุดที่เก็บ → cubic Bézier (bezierSegments) ใช้ทั้งแผ่นเซ็น (canvas) และหน้าผู้รับ (SVG path)
 */
import { LIMITS, SIGNATURE } from '../config.js';

/** จำนวนจุดของเส้นเดียว (คู่ x, y) */
export const strokePoints = (stroke) => Math.floor((Array.isArray(stroke) ? stroke.length : 0) / 2);

/** จำนวนจุดรวมทุกเส้น */
export function signaturePointCount(strokes) {
  return (Array.isArray(strokes) ? strokes : []).reduce((sum, stroke) => sum + strokePoints(stroke), 0);
}

/**
 * พิกัดบนแผ่น (px เทียบกับมุมซ้ายบน) → พื้นที่พิกัดของลายเซ็น ตัดให้อยู่ในขอบ
 * @param {number} x @param {number} y @param {number} width ความกว้างแผ่น (px) @param {number} height
 * @returns {[number, number]}
 */
export function toSignatureSpace(x, y, width, height) {
  const clamp = (value, max) => Math.min(max, Math.max(0, value));
  return [clamp((x / width) * SIGNATURE.width, SIGNATURE.width), clamp((y / height) * SIGNATURE.height, SIGNATURE.height)];
}

/** ระยะตั้งฉากจากจุด p ถึงส่วนของเส้น a–b */
function distance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * ลดจุดด้วย Ramer–Douglas–Peucker (วนด้วย stack ไม่ใช้ recursion — เส้นยาวไม่ล้น call stack)
 * แล้วปัดเป็นจำนวนเต็ม (ข้อมูลเล็กลง ความคลาดเคลื่อนเพิ่มไม่เกินครึ่งหน่วย) และตัดจุดซ้ำที่ติดกัน
 * @param {readonly number[]} stroke array แบน [x0, y0, …]
 * @param {number} [tolerance] ค่าเริ่มต้น SIGNATURE.tolerance
 * @returns {number[]}
 */
export function simplifyStroke(stroke, tolerance = SIGNATURE.tolerance) {
  const n = strokePoints(stroke);
  if (n === 0) return [];
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack = n > 2 ? [[0, n - 1]] : [];
  while (stack.length) {
    const [first, last] = stack.pop();
    let index = -1;
    let max = tolerance;
    for (let i = first + 1; i < last; i++) {
      const d = distance(stroke[i * 2], stroke[i * 2 + 1], stroke[first * 2], stroke[first * 2 + 1], stroke[last * 2], stroke[last * 2 + 1]);
      if (d > max) { max = d; index = i; }
    }
    if (index >= 0) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (!keep[i]) continue;
    const x = Math.round(stroke[i * 2]);
    const y = Math.round(stroke[i * 2 + 1]);
    if (out.length && out[out.length - 2] === x && out[out.length - 1] === y) continue;
    out.push(x, y);
  }
  return out;
}

/**
 * เพิ่มเส้น (ลดจุดแล้ว) เข้าลายเซ็นตามเพดาน — เส้นที่ทำให้จุดรวมเกินถูกตัดเหลือเท่าที่ยังใส่ได้
 * @param {readonly number[][]} strokes เส้นเดิม
 * @param {readonly number[]} stroke เส้นใหม่ (ยังไม่ลดจุด)
 * @returns {{ strokes: number[][], full: boolean }} full = ถึงเพดานแล้ว (จุดหรือจำนวนเส้น) → หยุดรับเส้นใหม่
 */
export function addStroke(strokes, stroke) {
  const next = strokes.map((item) => [...item]);
  if (isSignatureFull(next)) return { strokes: next, full: true };
  const simple = simplifyStroke(stroke);
  const room = LIMITS.signaturePoints - signaturePointCount(next);
  const fitted = simple.slice(0, Math.max(0, room) * 2);
  if (fitted.length) next.push(fitted);
  return { strokes: next, full: isSignatureFull(next) || fitted.length < simple.length };
}

/** ถึงเพดานแล้ว: จุดรวมครบ หรือจำนวนเส้นครบ */
export function isSignatureFull(strokes) {
  return signaturePointCount(strokes) >= LIMITS.signaturePoints || strokes.length >= LIMITS.signatureStrokes.max;
}

/**
 * ลายเซ็นที่เขียนได้ (validateGift): 1–60 เส้น / แต่ละเส้นมีอย่างน้อย 1 จุด (array แบนความยาวคู่) /
 * พิกัดเป็นตัวเลขในพื้นที่ 0–width × 0–height / จุดรวมไม่เกิน LIMITS.signaturePoints
 * @returns {'invalid' | 'tooFew' | 'tooMany' | null}
 */
export function signatureIssue(strokes) {
  if (!Array.isArray(strokes)) return 'invalid';
  if (strokes.length < LIMITS.signatureStrokes.min) return 'tooFew';
  if (strokes.length > LIMITS.signatureStrokes.max) return 'tooMany';
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length < 2 || stroke.length % 2 !== 0) return 'invalid';
    for (let i = 0; i < stroke.length; i++) {
      const value = stroke[i];
      const max = i % 2 === 0 ? SIGNATURE.width : SIGNATURE.height;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) return 'invalid';
    }
  }
  if (signaturePointCount(strokes) > LIMITS.signaturePoints) return 'tooMany';
  return null;
}

/** เส้นที่อ่านได้ (normalizeGift — ผ่อนปรน): array ของตัวเลขจำนวนคู่ ≥ 1 จุด / พิกัดนอกขอบถูกตัดให้อยู่ในขอบตอนวาด */
export function readableStrokes(strokes) {
  return (Array.isArray(strokes) ? strokes : [])
    .filter((stroke) => Array.isArray(stroke) && stroke.length >= 2 && stroke.length % 2 === 0 && stroke.every((value) => typeof value === 'number' && Number.isFinite(value)))
    .map((stroke) => [...stroke]);
}

/**
 * เส้นโค้งผ่านทุกจุด (S22): Catmull-Rom แบบ uniform → cubic Bézier ทีละช่วง (จุดปลายใช้ตัวเองเป็นจุดข้างเคียง)
 * ช่วง p[i] → p[i+1]: c1 = p[i] + (p[i+1] − p[i−1]) / 6, c2 = p[i+1] − (p[i+2] − p[i]) / 6
 * @param {readonly number[]} stroke
 * @returns {{ c1: [number, number], c2: [number, number], to: [number, number] }[]} ช่วงหลังจุดแรก (จุดแรก = stroke[0..1])
 */
export function bezierSegments(stroke) {
  const n = strokePoints(stroke);
  const p = (i) => {
    const k = Math.max(0, Math.min(n - 1, i));
    return [stroke[k * 2], stroke[k * 2 + 1]];
  };
  const segments = [];
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = p(i - 1);
    const [x1, y1] = p(i);
    const [x2, y2] = p(i + 1);
    const [x3, y3] = p(i + 2);
    segments.push({ c1: [x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6], c2: [x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6], to: [x2, y2] });
  }
  return segments;
}

/** ตัวเลขใน path: ทศนิยมไม่เกิน 2 ตำแหน่ง ไม่มีศูนย์ท้าย */
const num = (value) => String(Math.round(value * 100) / 100);

/**
 * path ของ SVG สำหรับเส้นหนึ่งเส้น (viewBox 0 0 width height) — เส้นโค้งตาม bezierSegments (S22)
 * จุดเดียว = เส้นยาวศูนย์ (หัวเส้นกลมทำให้เห็นเป็นจุด)
 * @param {readonly number[]} stroke
 */
export function signaturePath(stroke) {
  const n = strokePoints(stroke);
  if (n === 0) return '';
  const start = `M${num(stroke[0])} ${num(stroke[1])}`;
  if (n === 1) return start + 'l0 0';
  return start + bezierSegments(stroke).map(({ c1, c2, to }) => `C${num(c1[0])} ${num(c1[1])} ${num(c2[0])} ${num(c2[1])} ${num(to[0])} ${num(to[1])}`).join('');
}

/** ความยาวของเส้น (หน่วยพิกัด) — ใช้แบ่งเวลาแอนิเมชันเขียนลายเซ็นตามสัดส่วน */
export function strokeLength(stroke) {
  let length = 0;
  for (let i = 1; i < strokePoints(stroke); i++) length += Math.hypot(stroke[i * 2] - stroke[i * 2 - 2], stroke[i * 2 + 1] - stroke[i * 2 - 1]);
  return length;
}

/**
 * จังหวะของแต่ละเส้นตอนเล่นแอนิเมชัน: start / share = สัดส่วนของเวลารวม (0–1) ตามความยาว — เส้นจุดเดียวได้ share 0 (ขึ้นทันทีที่ถึงคิว)
 * @param {readonly number[][]} strokes
 * @returns {{ start: number, share: number }[]}
 */
export function strokeTimings(strokes) {
  const lengths = strokes.map(strokeLength);
  const total = lengths.reduce((sum, value) => sum + value, 0);
  let at = 0;
  return lengths.map((length) => {
    const share = total > 0 ? length / total : 0;
    const timing = { start: at, share };
    at += share;
    return timing;
  });
}
