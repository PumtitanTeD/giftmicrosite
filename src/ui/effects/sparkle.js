/* effects/sparkle.js — ประกายดาวเล็กๆ รอบช่อดอกไม้ เล่นครั้งเดียวหลังช่อหยุด (S12)
 * - จำนวนและสีอ่อนจาก config.SPARKLE / สีหลักจาก options.color (accent ของสินค้า) สลับกับสีอ่อน
 * - ตำแหน่ง: กระจายรอบกรอบภาพช่อ (options.area เทียบกับ stage) เป็นวงรี เยื้องสุ่มเล็กน้อย
 * - animate เฉพาะ transform / opacity ใน config.MOTION.sparkleMs (เหลื่อมกันไม่เกิน STAGGER_MS รวมอยู่ในงบเวลาแกะ)
 * - จบแล้วลบ DOM เอง / reduced motion = ไม่แสดง / cleanup เรียกซ้ำได้
 */
import { MOTION, SPARKLE } from '../../config.js';
import { el } from '../dom.js';

const between = (min, max) => min + Math.random() * (max - min);

/**
 * @param {HTMLElement} stage
 * @param {{ reducedMotion?: boolean, area?: { x: number, y: number, width: number, height: number }, color?: string }} [options]
 *   area = กรอบภาพช่อดอกไม้ เทียบกับ stage
 * @returns {() => void} cleanup
 */
export function sparkle(stage, { reducedMotion = false, area, color } = {}) {
  if (reducedMotion) return () => {};
  const box = area || { x: stage.clientWidth * 0.25, y: stage.clientHeight * 0.1, width: stage.clientWidth * 0.5, height: stage.clientHeight * 0.4 };
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.42;       // แนวดอกไม้ (ส่วนบนของช่อ)
  const rx = box.width * 0.46;
  const ry = box.height * 0.36;

  const layer = el('div', { class: 'sparkles', 'aria-hidden': 'true' });
  for (let i = 0; i < SPARKLE.count; i++) {
    const angle = (i / SPARKLE.count) * Math.PI * 2 + between(-0.3, 0.3) - Math.PI / 2;
    const piece = el('span', { class: 'sparkle' });
    piece.style.setProperty('--sparkle-x', (cx + Math.cos(angle) * rx * between(0.85, 1.05)).toFixed(1) + 'px');
    piece.style.setProperty('--sparkle-y', (cy + Math.sin(angle) * ry * between(0.85, 1.05)).toFixed(1) + 'px');
    piece.style.setProperty('--sparkle-size', Math.round(between(10, 18)) + 'px');
    piece.style.setProperty('--sparkle-color', i % 2 === 0 && color ? color : SPARKLE.light);
    piece.style.setProperty('--sparkle-delay', Math.round(between(0, SPARKLE.staggerMs)) + 'ms');
    layer.appendChild(piece);
  }
  stage.appendChild(layer);

  let timer = null;
  const cleanup = () => {
    clearTimeout(timer);
    layer.remove();
  };
  // ลบตรงจังหวะที่ประกายสุดท้ายจบ (animation forwards จบที่ opacity 0 จึงไม่มีอะไรหายกะทันหัน) — อยู่ในงบเวลาแกะ 2.2 วินาที
  timer = setTimeout(cleanup, MOTION.sparkleMs + SPARKLE.staggerMs);
  return cleanup;
}
