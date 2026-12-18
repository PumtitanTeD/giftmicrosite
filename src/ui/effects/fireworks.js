/* effects/fireworks.js — พลุ 3 ลูกต่อกันช่วงเปิด (ธีม newyear, S18)
 * - แต่ละลูก: อนุภาค FESTIVE_FX.fireworks.particles เส้น พุ่งออกจากจุดเดียวเป็นวงตามมุมของตัวเอง (เส้นสั้นหมุนตามมุม) แล้วจาง
 *   ลูกถัดไปเริ่มเมื่อลูกก่อนผ่านไปครึ่งทาง — ทั้งหมดจบใน MOTION.fireworksMs
 * - สี: --gift-accent ของธีม สลับกับขาว / ชมพูอ่อน (FESTIVE_FX.fireworks.colors) ตั้งผ่าน custom property
 * - จุดระเบิดรอบกรอบของของขวัญหลัก (options.area — พิกัดของ stage จาก layout ไม่ใช่ viewport, S19): มุมซ้ายบน → มุมขวาบน → เหนือกึ่งกลาง
 *   ไม่มี area = กรอบเต็ม stage / pointer-events: none
 * - จบแล้วลบ DOM เอง / reduced motion = ไม่แสดงเลย
 */
import { FESTIVE_FX, MOTION } from '../../config.js';
import { el } from '../dom.js';

const between = (min, max) => min + Math.random() * (max - min);
/** จุดระเบิดของแต่ละลูก (สัดส่วนของกรอบ area) — ซ้ายบน → ขวาบน → เหนือกึ่งกลาง */
const CENTERS = [[0.08, 0.18], [0.92, 0.12], [0.5, -0.04]];

/**
 * @param {HTMLElement} stage
 * @param {{ reducedMotion?: boolean, area?: { x: number, y: number, width: number, height: number } }} [options]
 * @returns {() => void} cleanup
 */
export function fireworks(stage, { reducedMotion = false, area } = {}) {
  if (reducedMotion) return () => {};
  const { bursts, particles, colors } = FESTIVE_FX.fireworks;
  const box = area || { x: 0, y: 0, width: stage.clientWidth, height: stage.clientHeight };
  // ลูกหนึ่งยาว 1/2 ของเวลาทั้งหมด เริ่มห่างกัน 1/4 → ลูกที่ 3 จบพอดี MOTION.fireworksMs
  const burstMs = MOTION.fireworksMs / 2;
  const gapMs = (MOTION.fireworksMs - burstMs) / Math.max(1, bursts - 1);
  const radius = Math.min(Math.max(box.width * 0.32, 60), 150);

  const layer = el('div', { class: 'fireworks', 'aria-hidden': 'true' });
  layer.style.setProperty('--firework-duration', burstMs.toFixed(0) + 'ms');
  for (let b = 0; b < bursts; b++) {
    const [cx, cy] = CENTERS[b % CENTERS.length];
    const burst = el('span', { class: 'firework' });
    burst.style.setProperty('--firework-x', (box.x + cx * box.width + between(-16, 16)).toFixed(1) + 'px');
    burst.style.setProperty('--firework-y', (box.y + cy * box.height + between(-12, 12)).toFixed(1) + 'px');
    burst.style.setProperty('--firework-delay', (b * gapMs).toFixed(0) + 'ms');
    for (let i = 0; i < particles; i++) {
      const angle = (i / particles) * Math.PI * 2 + between(-0.12, 0.12);
      const distance = radius * between(0.7, 1);
      const spark = el('span', { class: 'firework-spark' });
      spark.style.setProperty('--spark-angle', angle.toFixed(3) + 'rad');
      spark.style.setProperty('--spark-dist', distance.toFixed(1) + 'px');
      if (i % 3) spark.style.setProperty('--spark-color', colors[(i % 3) - 1]); // i % 3 === 0 → --gift-accent (CSS)
      burst.appendChild(spark);
    }
    layer.appendChild(burst);
  }
  stage.appendChild(layer);

  let timer = null;
  const cleanup = () => {
    clearTimeout(timer);
    layer.remove();
  };
  timer = setTimeout(cleanup, MOTION.fireworksMs + MOTION.fallbackSlackMs);
  return cleanup;
}
