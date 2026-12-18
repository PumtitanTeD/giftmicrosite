/* effects/hearts.js — หัวใจลอยขึ้นครั้งเดียวช่วงเปิด (ธีม valentine, S18)
 * - FESTIVE_FX.hearts ดวง เริ่มจากขอบล่างของกรอบของขวัญหลัก (options.area — พิกัดของ stage จาก layout, S19) กระจายกว้างกว่ากรอบเล็กน้อย
 *   ลอยขึ้นผ่านของขวัญ แกว่ง แล้วจาง (ไม่มี area = กรอบเต็ม stage) — เวลา MOTION.heartsMs
 *   (เริ่มเหลื่อมกันไม่เกิน 35% ของเวลา) / ขนาดและระยะสุ่มต่อดวง
 * - สีจาก token ของธีม (--gift-accent / --gift-box สลับกัน — styles/unwrap.css) / pointer-events: none
 * - S20 options.count: จำนวนดวง (แตะช็อกโกแลต/ตุ๊กตา = FESTIVE_FX.tapHearts) — ไม่ระบุ = FESTIVE_FX.hearts
 * - จบแล้วลบ DOM เอง / reduced motion = ไม่แสดงเลย
 */
import { FESTIVE_FX, MOTION } from '../../config.js';
import { el } from '../dom.js';

const between = (min, max) => min + Math.random() * (max - min);
const MAX_DELAY = 0.35;

/**
 * @param {HTMLElement} stage
 * @param {{ reducedMotion?: boolean, area?: { x: number, y: number, width: number, height: number }, count?: number }} [options]
 * @returns {() => void} cleanup
 */
export function hearts(stage, { reducedMotion = false, area, count = FESTIVE_FX.hearts } = {}) {
  if (reducedMotion) return () => {};
  const box = area || { x: 0, y: 0, width: stage.clientWidth, height: stage.clientHeight };
  const height = Math.max(box.height, 160);
  const spread = box.width * 1.3; // กว้างกว่ากรอบ 15% ต่อข้าง
  const left = box.x - box.width * 0.15;
  const travel = MOTION.heartsMs * (1 - MAX_DELAY);
  const layer = el('div', { class: 'hearts', 'aria-hidden': 'true' });
  layer.style.setProperty('--hearts-bottom', (box.y + box.height).toFixed(0) + 'px');
  layer.style.setProperty('--heart-duration', travel.toFixed(0) + 'ms');
  for (let i = 0; i < count; i++) {
    const heart = el('span', { class: 'heart' });
    heart.style.setProperty('--heart-x', (left + spread * ((i + 0.5) / count) + between(-8, 8)).toFixed(1) + 'px');
    heart.style.setProperty('--heart-size', between(12, 22).toFixed(1) + 'px');
    heart.style.setProperty('--heart-rise', (-height * between(0.55, 0.95)).toFixed(0) + 'px');
    heart.style.setProperty('--heart-drift', between(-30, 30).toFixed(0) + 'px');
    heart.style.setProperty('--heart-delay', (Math.random() * MOTION.heartsMs * MAX_DELAY).toFixed(0) + 'ms');
    layer.appendChild(heart);
  }
  stage.appendChild(layer);

  let timer = null;
  const cleanup = () => {
    clearTimeout(timer);
    layer.remove();
  };
  timer = setTimeout(cleanup, MOTION.heartsMs + MOTION.fallbackSlackMs);
  return cleanup;
}
