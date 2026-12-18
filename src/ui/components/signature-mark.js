/* signature-mark.js — ลายเซ็นมือในหน้าผู้รับ (S21) เหนือบรรทัด "— {from}" ในหน้าสุดท้าย
 * - SVG (createElementNS) เส้นละ <path> ตามลำดับที่เขียน — viewBox ครอปรอบเส้น (+ ความหนาเส้น) / กว้าง ≤ 180px ชิดขวา (CSS)
 * - สี = currentColor → var(--gift-text) ของการ์ด: กระดาษใช้หมึกของซอง / อะคริลิกใช้ตัวอักษรแบบสลัก (envelope.css ตั้ง --gift-text ให้แล้ว)
 * - ความหนาเส้นปรับตามขนาดที่แสดง (SIGNATURE.viewStroke เมื่อกว้างเต็ม — เล็กลงบางลงตามสัดส่วน)
 * - เขียนลายเซ็น: stroke-dashoffset ไล่ตามลำดับเส้น รวม MOTION.signatureMs (เวลาแต่ละเส้นตามสัดส่วนความยาว — CSS --sig-start/--sig-share)
 *   view เรียก play() ตอนถึงหน้าสุดท้ายครั้งแรก / reset() ตอนแกะอีกครั้ง / reduced motion = แสดงทันที
 * - role="img" aria-label "ลายเซ็นของ {from}"
 */
import { SIGNATURE } from '../../config.js';
import { signaturePath, strokeTimings } from '../../core/signature.js';
import { t } from '../../i18n/th.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/**
 * @param {{ strokes: number[][] }} block
 * @param {{ from: string, reducedMotion?: () => boolean }} options
 * @returns {null | { root: SVGSVGElement, play(): void, reset(): void, played: boolean }}
 */
export function buildSignatureMark(block, { from, reducedMotion = () => false }) {
  const clamp = (value, max) => Math.min(max, Math.max(0, value));
  const strokes = (Array.isArray(block.strokes) ? block.strokes : [])
    .map((stroke) => stroke.map((value, i) => clamp(value, i % 2 === 0 ? SIGNATURE.width : SIGNATURE.height)))
    .filter((stroke) => stroke.length >= 2);
  if (!strokes.length) return null;

  // กรอบรอบเส้นทั้งหมด → viewBox (เผื่อครึ่งความหนาเส้น + หัวเส้นกลม)
  const xs = strokes.flatMap((stroke) => stroke.filter((_, i) => i % 2 === 0));
  const ys = strokes.flatMap((stroke) => stroke.filter((_, i) => i % 2 === 1));
  const pad = SIGNATURE.stroke;
  const x0 = Math.min(...xs) - pad;
  const y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) - Math.min(...xs) + pad * 2;
  const h = Math.max(...ys) - Math.min(...ys) + pad * 2;
  const k = Math.min(SIGNATURE.viewWidth / w, SIGNATURE.viewHeight / h, SIGNATURE.maxScale); // px ต่อหน่วยพิกัด
  const width = w * k;
  const strokePx = Math.max(SIGNATURE.minStroke, SIGNATURE.viewStroke * Math.min(1, width / SIGNATURE.viewWidth));

  const root = /** @type {SVGSVGElement} */ (svgEl('svg', {
    class: 'gift-signature',
    viewBox: `${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`,
    width: width.toFixed(1),
    height: (h * k).toFixed(1),
    role: 'img',
    'aria-label': t('gift.signatureAlt', { from }),
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': (strokePx / k).toFixed(2),
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  }));
  const timings = strokeTimings(strokes);
  strokes.forEach((stroke, i) => {
    const dot = timings[i].share === 0; // จุดเดียว / เส้นยาวศูนย์: ขึ้นทันทีเมื่อถึงคิว (dash ของเส้นยาวศูนย์ไม่แสดงหัวกลม)
    const path = svgEl('path', { d: signaturePath(stroke), pathLength: 1, class: dot ? 'is-dot' : '' });
    path.style.setProperty('--sig-start', timings[i].start.toFixed(4)); // CSP: ผ่าน CSSOM
    path.style.setProperty('--sig-share', timings[i].share.toFixed(4));
    root.appendChild(path);
  });

  const state = { played: false };
  const reset = () => {
    state.played = false;
    root.classList.remove('is-writing');
    if (reducedMotion()) root.classList.remove('is-waiting');
    else root.classList.add('is-waiting'); // รอถึงหน้าสุดท้าย — ยังไม่เห็นเส้น
  };
  reset();
  return {
    root,
    /** เขียนลายเซ็นครั้งแรกที่ถึงหน้าสุดท้าย (ครั้งต่อไปไม่เล่นซ้ำจนกว่าจะ reset) */
    play() {
      if (state.played) return;
      state.played = true;
      root.classList.remove('is-waiting');
      if (!reducedMotion()) root.classList.add('is-writing');
    },
    reset,
    get played() { return state.played; }
  };
}
