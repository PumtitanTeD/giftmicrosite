/* effects/confetti.js — กระดาษสีพุ่งจากตำแหน่งกล่อง กระจายขึ้นแล้วตก
 * - สีมาจาก --gift-accent / --gift-ribbon / --gift-box ของธีม (styles/unwrap.css)
 * - ตำแหน่งและมุมสุ่ม ส่งให้ CSS ทาง custom property ด้วย style.setProperty (CSP ห้าม style attribute)
 * - animate เฉพาะ transform / opacity เวลาอยู่ใน config.MOTION.confettiMs
 * - จบแล้วลบ DOM เอง / reduced motion = ไม่แสดงเลย
 */
import { MOTION } from '../../config.js';
import { el } from '../dom.js';

const PIECES = 28;

const between = (min, max) => min + Math.random() * (max - min);

/**
 * @param {HTMLElement} stage
 * @param {{ reducedMotion?: boolean, origin?: { x: number, y: number } }} [options]
 * @returns {() => void} cleanup
 */
export function confetti(stage, { reducedMotion = false, origin } = {}) {
  if (reducedMotion) return () => {};

  const width = stage.clientWidth;
  const start = origin || { x: width / 2, y: stage.clientHeight / 2 };
  const spread = Math.min(width * 0.45, 240); // กระจายไม่เกินครึ่งจอ

  const layer = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  layer.style.setProperty('--confetti-x', start.x + 'px');
  layer.style.setProperty('--confetti-y', start.y + 'px');

  for (let i = 0; i < PIECES; i++) {
    const piece = el('span', { class: 'confetti-piece' });
    const rise = between(-240, -90);
    piece.style.setProperty('--confetti-dx', between(-spread, spread).toFixed(1) + 'px');
    piece.style.setProperty('--confetti-rise', rise.toFixed(1) + 'px');
    piece.style.setProperty('--confetti-fall', (rise + between(180, 420)).toFixed(1) + 'px');
    piece.style.setProperty('--confetti-rot', between(-720, 720).toFixed(0) + 'deg');
    layer.appendChild(piece);
  }
  stage.appendChild(layer);

  let timer = null;
  const cleanup = () => {
    clearTimeout(timer);
    layer.remove();
  };
  timer = setTimeout(cleanup, MOTION.confettiMs + MOTION.fallbackSlackMs);
  return cleanup;
}
