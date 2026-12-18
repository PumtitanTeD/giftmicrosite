/* effects/petals.js — กลีบดอกร่วงครั้งเดียวตอนช่อดอกไม้ลอยขึ้น
 * - สีมาจาก options.color (accent ของสินค้าในแคตตาล็อก) ถ้าไม่มีใช้ --gift-accent ของธีม
 * - ตำแหน่ง ระยะ และมุมสุ่มต่อกลีบ ส่งให้ CSS ทาง custom property ด้วย style.setProperty (CSP ห้าม style attribute)
 * - animate เฉพาะ transform / opacity เวลาอยู่ใน config.MOTION.petalsMs (กลีบเริ่มเหลื่อมกันเล็กน้อย)
 * - จบแล้วลบ DOM เอง / reduced motion = ไม่แสดงเลย
 */
import { MOTION } from '../../config.js';
import { el } from '../dom.js';

const PETALS = 12;
const STAGGER_STEPS = 4;          // กลีบแบ่งเป็น 4 จังหวะ
const STAGGER_FRACTION = 0.08;    // แต่ละจังหวะห่างกัน 8% ของ petalsMs

const between = (min, max) => min + Math.random() * (max - min);

/**
 * @param {HTMLElement} stage
 * @param {{ reducedMotion?: boolean, origin?: { x: number, y: number }, spread?: number, color?: string }} [options]
 *   origin = จุดกึ่งกลางด้านบนของช่อ, spread = ครึ่งความกว้างของแนวที่กลีบเริ่มร่วง
 * @returns {() => void} cleanup
 */
export function petals(stage, { reducedMotion = false, origin, spread, color } = {}) {
  if (reducedMotion) return () => {};

  const width = stage.clientWidth;
  const start = origin || { x: width / 2, y: stage.clientHeight / 3 };
  const half = Math.min(spread || width * 0.3, width * 0.45);

  const layer = el('div', { class: 'petals', 'aria-hidden': 'true' });
  layer.style.setProperty('--petals-x', start.x + 'px');
  layer.style.setProperty('--petals-y', start.y + 'px');
  if (color) layer.style.setProperty('--petal-color', color);

  const step = MOTION.petalsMs * STAGGER_FRACTION;
  for (let i = 0; i < PETALS; i++) {
    const piece = el('span', { class: 'petal' });
    piece.style.setProperty('--petal-x', between(-half, half).toFixed(1) + 'px');
    piece.style.setProperty('--petal-drift', between(-60, 60).toFixed(1) + 'px');
    piece.style.setProperty('--petal-fall', between(180, 340).toFixed(1) + 'px');
    piece.style.setProperty('--petal-rot', between(-260, 260).toFixed(0) + 'deg');
    piece.style.setProperty('--petal-delay', Math.round((i % STAGGER_STEPS) * step) + 'ms');
    layer.appendChild(piece);
  }
  stage.appendChild(layer);

  let timer = null;
  const cleanup = () => {
    clearTimeout(timer);
    layer.remove();
  };
  timer = setTimeout(cleanup, MOTION.petalsMs + (STAGGER_STEPS - 1) * step + MOTION.fallbackSlackMs);
  return cleanup;
}
