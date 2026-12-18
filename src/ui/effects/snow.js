/* effects/snow.js — เกล็ดหิมะตกช้าๆ ตลอดเวลาในหน้าผู้รับ (ธีม xmas, S18 — ambient: เริ่มตั้งแต่เปิดหน้า)
 * - FESTIVE_FX.snowflakes จุด / 1 รอบ = MOTION.snowMs (CSS วนไม่จบ) — เริ่มเหลื่อมกันด้วย delay ติดลบ จึงกระจายเต็มจอตั้งแต่แรก
 * - ตำแหน่ง ขนาด ความเร็ว และการแกว่งสุ่มต่อเกล็ด ส่งให้ CSS ทาง custom property (CSP ห้าม style attribute)
 * - สีจาก token ของธีม (styles/unwrap.css) / pointer-events: none / reduced motion = ไม่แสดงเลย
 * - ไม่จบเอง: view เรียก cleanup ตอน unmount
 */
import { FESTIVE_FX, MOTION } from '../../config.js';
import { el } from '../dom.js';

const between = (min, max) => min + Math.random() * (max - min);

/**
 * @param {HTMLElement} stage
 * @param {{ reducedMotion?: boolean }} [options]
 * @returns {() => void} cleanup
 */
export function snow(stage, { reducedMotion = false } = {}) {
  if (reducedMotion) return () => {};
  const layer = el('div', { class: 'snow', 'aria-hidden': 'true' });
  for (let i = 0; i < FESTIVE_FX.snowflakes; i++) {
    const flake = el('span', { class: 'snowflake' });
    const duration = MOTION.snowMs * between(0.8, 1.25);
    flake.style.setProperty('--flake-x', between(2, 98).toFixed(1) + '%');
    flake.style.setProperty('--flake-size', between(5, 10).toFixed(1) + 'px');
    flake.style.setProperty('--flake-drift', between(-40, 40).toFixed(0) + 'px');
    flake.style.setProperty('--flake-duration', duration.toFixed(0) + 'ms');
    flake.style.setProperty('--flake-delay', (-Math.random() * duration).toFixed(0) + 'ms');
    layer.appendChild(flake);
  }
  stage.appendChild(layer);
  return () => layer.remove();
}
