/* card-stickers.js — สติกเกอร์บนการ์ดหน้าผู้รับ (S21) ใช้ทั้งการ์ดกล่องและการ์ดจดหมาย
 *
 * - ชั้น .gift-stickers ซ้อนบนการ์ด (absolute, ไม่รับ pointer, aria-hidden — เป็นของตกแต่ง)
 * - ตำแหน่งคำนวณ pure ใน core/compose.js placeStickers: มุมการ์ดตามลำดับ slot เกยขอบ 30% เอียงตายตัว
 *   สิ่งที่ห้ามบัง (obstacles) วัดจาก layout จริง: บรรทัดตัวหนังสือทุกบรรทัดในการ์ด (หัวการ์ด ข้อความทุกหน้า ลายเซ็น วันที่)
 *   + ภาพ/SVG/ส่วนที่กดได้ในการ์ด (รูป อัลบั้ม ปุ่มเปลี่ยนหน้า) + ส่วนที่กดได้นอกการ์ดที่อยู่ก่อนการ์ด (ของขวัญหลัก เช่น ปุ่มเป่าเทียน)
 *   ส่วนที่อยู่ใต้การ์ด (ปุ่มตอบกลับ แกะอีกครั้ง) ไม่ขวาง แต่การ์ดจองที่ด้านล่างเท่าที่สติกเกอร์ยื่นลงมา (--stickers-room)
 *   → ปุ่มเหล่านั้นเลื่อนลงพ้นสติกเกอร์เอง (แบบเดียวกับที่ลูกโป่งจองที่ด้านบน) / จอแคบ ปุ่มตอบกลับกว้างเกือบเต็มการ์ด จึงชนมุมล่างแทบทุกครั้ง
 *   พื้นที่ที่วางได้ = กรอบของหน้าผู้รับ (ไม่ล้นจอด้านข้าง) — วางไม่ได้ = ไม่แสดงชิ้นนั้น
 * - วัดใหม่เมื่อขนาดการ์ดหรือหน้าเปลี่ยน (ResizeObserver) และเมื่อ view สั่ง (เช่น ส่วนตอบกลับเพิ่งแสดง)
 * - เด้งเข้ามาหลังการ์ดขึ้น ทีละชิ้นห่าง MOTION.stickerStepMs (CSS: is-popping + --sticker-i) / reduced motion = แสดงทันที
 */
import { placeStickers } from '../../core/compose.js';
import { stickerPartId } from '../../core/gift.js';
import { getPart } from '../../core/parts.js';
import { el } from '../dom.js';

/** element ที่ห้ามบังทั้งกรอบ (ในการ์ด) */
const CARD_SOLID = 'img, svg, canvas, video, button, a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])';
/** ส่วนที่กดได้นอกการ์ด (ในหน้าผู้รับเดียวกัน) */
const VIEW_INTERACTIVE = 'button, a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])';
const EDGE = 4; // ระยะห่างจากขอบของหน้าผู้รับ (px)
const ROOM_GAP = 8; // ระยะห่างระหว่างสติกเกอร์ที่ยื่นลงมากับปุ่มใต้การ์ด (px)

/**
 * @param {{ items: readonly { id: string }[] }} block
 * @param {{ scope?: ReturnType<typeof import('../dom.js').createScope> }} [options]
 * @returns {null | { root: HTMLElement, images: HTMLImageElement[], place(view: HTMLElement): void, observe(view: HTMLElement): void, play(reducedMotion: boolean): void, reset(): void }}
 */
export function buildCardStickers(block, { scope } = {}) {
  const parts = (Array.isArray(block.items) ? block.items : [])
    .map((item) => getPart('sticker', stickerPartId(item.id)))
    .filter(Boolean)
    .slice(0, 4);
  if (!parts.length) return null;
  const images = parts.map((part, i) => {
    const img = /** @type {HTMLImageElement} */ (el('img', { class: 'gift-sticker', src: part.image, width: part.width, height: part.height, alt: '', decoding: 'async', 'data-sticker': part.id }));
    img.style.setProperty('--sticker-i', String(i)); // CSP: ผ่าน CSSOM
    if (scope) scope.on(img, 'error', () => { img.hidden = true; }); // ภาพเสีย: ไม่โชว์รูปแตก
    return img;
  });
  const root = el('div', { class: 'gift-stickers is-waiting', 'aria-hidden': 'true' }, images);

  /** กรอบของสิ่งที่ห้ามบัง เทียบกับมุมซ้ายบนของการ์ด */
  function obstacles(card, view, origin) {
    const rel = (r) => ({ left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top });
    const rects = [];
    const push = (rect) => { if (rect.width > 0 && rect.height > 0) rects.push(rel(rect)); };
    // บรรทัดตัวหนังสือ (ไม่ใช่กรอบของ element — หัวการ์ดจัดกลาง กรอบเต็มความกว้างแต่ตัวหนังสือไม่เต็ม)
    const range = document.createRange();
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!node.textContent.trim() || !parent || parent.closest('.visually-hidden, .gift-stickers')) continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) push(rect);
    }
    for (const node of card.querySelectorAll(CARD_SOLID)) {
      if (!root.contains(node) && !node.closest('.visually-hidden')) push(node.getBoundingClientRect());
    }
    for (const node of view.querySelectorAll(VIEW_INTERACTIVE)) {
      // อยู่หลังการ์ด (ใต้การ์ด) = เลื่อนตามที่จองไว้ ไม่นับเป็นสิ่งที่ขวาง
      const after = card.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (!card.contains(node) && !after) push(node.getBoundingClientRect());
    }
    return rects;
  }

  /** วางทุกชิ้นตามขนาดจริงตอนนี้ (การ์ดต้องอยู่ใน DOM และไม่อยู่ระหว่าง transform) */
  function place(view) {
    const card = root.parentElement;
    if (!card || !card.isConnected || !view) return;
    const origin = card.getBoundingClientRect();
    if (!origin.width || !origin.height) return;
    const area = view.getBoundingClientRect();
    const placements = placeStickers({
      count: images.length,
      card: { width: origin.width, height: origin.height },
      bounds: { left: area.left - origin.left + EDGE, right: area.right - origin.left - EDGE, top: area.top - origin.top, bottom: area.bottom - origin.top },
      obstacles: obstacles(card, view, origin)
    });
    // จองที่ใต้การ์ดเท่าที่สติกเกอร์ยื่นลงมา (+ ระยะห่าง) ลบด้วยช่องว่างเดิมระหว่างแถว
    const reach = Math.max(0, ...placements.filter(Boolean).map((spot) => spot.box.bottom - origin.height));
    const gap = parseFloat(getComputedStyle(view).rowGap) || 0;
    card.style.setProperty('--stickers-room', Math.max(0, Math.ceil(reach + ROOM_GAP - gap)) + 'px');
    images.forEach((img, i) => {
      const spot = placements[i];
      img.classList.toggle('is-unplaced', !spot);
      if (!spot) return;
      img.style.left = spot.left.toFixed(1) + 'px';
      img.style.top = spot.top.toFixed(1) + 'px';
      img.style.width = spot.size.toFixed(1) + 'px';
      img.style.setProperty('--sticker-angle', spot.angle + 'deg');
    });
  }

  let observer = null;
  return {
    root,
    images,
    place,
    /** วางใหม่เมื่อขนาดการ์ดหรือหน้าเปลี่ยน (เรียกครั้งเดียว — ถอดตอน dispose) */
    observe(view) {
      if (observer || typeof ResizeObserver !== 'function' || !root.parentElement) return;
      observer = new ResizeObserver(() => place(view));
      observer.observe(root.parentElement);
      observer.observe(view);
      if (scope) scope.onDispose(() => observer.disconnect());
    },
    /** เด้งเข้ามา (ทีละชิ้น) — reduced motion: แสดงทันที */
    play(reducedMotion) {
      root.classList.remove('is-waiting', 'is-popping');
      if (!reducedMotion) {
        void root.offsetWidth; // เริ่ม animation ใหม่ทุกครั้ง
        root.classList.add('is-popping');
      }
    },
    /** ซ่อนไว้จนกว่าการ์ดจะขึ้นอีกครั้ง (แกะอีกครั้ง) */
    reset() {
      root.classList.remove('is-popping');
      root.classList.add('is-waiting');
    }
  };
}
