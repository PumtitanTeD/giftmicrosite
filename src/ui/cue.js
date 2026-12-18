/* cue.js — จังหวะในหน้าผู้รับ (S23) — component แจ้งว่า "เกิดอะไรขึ้น" ด้วย event "gift:cue" (bubbles) เท่านั้น
 * ไม่เรียกเสียงเอง: views/view.js ฟังที่เดียวแล้วแปลงเป็นเสียงตาม SOUND_CUES (src/content/audio.js)
 * ชื่อ cue: box-open, envelope-open, letter-unfold, cake-blow, balloons-release, page-turn, photo-swap, gift-item-tap, locked-tap,
 *   effect:<ชื่อ effect> (ส่งจาก effects/index.js runEffects)
 */
export const CUE_EVENT = 'gift:cue';

/**
 * @param {EventTarget | null | undefined} node element ในหน้าผู้รับ (ไม่อยู่ใน DOM = ไม่มีใครฟัง — ไม่เป็นไร)
 * @param {string} name
 */
export function cue(node, name) {
  if (!node || typeof node.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
  node.dispatchEvent(new CustomEvent(CUE_EVENT, { bubbles: true, detail: { name } }));
}
