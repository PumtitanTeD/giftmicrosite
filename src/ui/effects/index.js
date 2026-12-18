/* effects/index.js — registry ของ effect ที่เล่นตอนแกะของขวัญ
 *
 * effect = ฟังก์ชัน (stage, options) => cleanup
 *   stage    element .gift-view (position: relative, overflow ถูก clip แล้ว)
 *   options  { reducedMotion, origin?, spread?, color?, area?, count? }
 *            origin = จุดเริ่ม เทียบกับ stage / spread = ครึ่งความกว้างของแนวเริ่ม / color = สีที่ effect ควรใช้
 *            area = กรอบของสินค้า เทียบกับ stage (effect ที่วางรอบสินค้า เช่น sparkle) / count = จำนวนชิ้น (hearts — S20)
 *   cleanup  ลบทุกอย่างที่ effect สร้าง เรียกซ้ำได้ — view เรียกเมื่อ "แกะอีกครั้ง" และ unmount
 *
 * ใครเลือก effect:
 *   - ธีม:    config.THEMES[].effects       → เล่นตอนการ์ดขึ้น (เช่น confetti ของ playful, fireworks / hearts ของธีมเทศกาล)
 *             config.THEMES[].ambient       → เล่นตลอดเวลาในหน้าผู้รับตั้งแต่เปิดหน้า (S18 เช่น snow) — ไม่จบเอง
 *   - สินค้า: config.PRODUCT_EFFECTS[ประเภท] → เล่นตอนสินค้าปรากฏ (เช่น petals ของช่อดอกไม้)
 *             config.PRODUCT_SETTLE_EFFECTS[ประเภท] → เล่นครั้งเดียวหลังสินค้าหยุด (เช่น sparkle)
 * เพิ่ม effect ใหม่โดยเพิ่ม entry ที่นี่ + เวลาใน config.MOTION เป็น <ชื่อ>Ms
 * (tests/themes.test.js ตรวจว่าทุกชื่อใน config มีอยู่ใน registry)
 */
import { cue } from '../cue.js';
import { confetti } from './confetti.js';
import { fireworks } from './fireworks.js';
import { hearts } from './hearts.js';
import { petals } from './petals.js';
import { snow } from './snow.js';
import { sparkle } from './sparkle.js';

/**
 * @typedef {{ reducedMotion: boolean, origin?: { x: number, y: number }, spread?: number, color?: string, area?: { x: number, y: number, width: number, height: number }, count?: number }} EffectOptions
 * @type {Record<string, (stage: HTMLElement, options: EffectOptions) => () => void>}
 */
export const EFFECTS = Object.freeze({
  confetti,
  fireworks,
  hearts,
  petals,
  snow,
  sparkle
});

/**
 * เล่น effect ตามรายชื่อ — ชื่อที่ไม่รู้จักถูกข้ามเงียบๆ
 * @param {readonly string[]} names
 * @param {HTMLElement} stage
 * @param {EffectOptions} options
 * @returns {() => void} cleanup รวมของทุก effect
 */
export function runEffects(names, stage, options) {
  const cleanups = [];
  for (const name of names) {
    const effect = EFFECTS[name];
    if (typeof effect !== 'function') continue;
    try {
      cleanups.push(effect(stage, options));
      cue(stage, 'effect:' + name); // S23: เสียงของ effect ผูกที่ view.js (SOUND_CUES)
    } catch (err) {
      console.error(err); // effect เป็นของตกแต่ง พังได้โดยไม่ขวางการแกะ
    }
  }
  return () => {
    for (const cleanup of cleanups.splice(0)) {
      try { cleanup(); } catch (err) { console.error(err); }
    }
  };
}
