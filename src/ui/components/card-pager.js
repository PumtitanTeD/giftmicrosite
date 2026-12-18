/* card-pager.js — อ่านการ์ดหลายหน้าทีละหน้า (หน้าผู้รับ)
 *
 * - "หน้า" = ข้อความแต่ละหน้าเท่านั้น หัวการ์ด (ชื่อ ป้ายดอกไม้ รูป) อยู่นิ่ง (S12)
 * - คำใบ้ "ปัดเพื่ออ่าน…" อยู่ท้ายหน้า 1 / ลายเซ็น + วันที่อยู่ท้ายหน้าสุดท้าย (gift-content.js)
 *   ทั้งสองอยู่ในหน้าของตัวเอง จึงไม่ต้องจองแถวแยก — ไม่มีที่ว่างเกินบนหน้าที่สั้น และไม่มีอะไรขยับ
 * - ข้อความทุกหน้าซ้อนอยู่ในช่อง grid เดียวกัน (.gift-pages) → ความสูงส่วนข้อความ = หน้าที่ยาวที่สุดเสมอ
 *   ทั้งตอน mount, ตอน resize และตอนรูปโหลดเสร็จ โดยไม่ต้องวัดด้วย JS — layout ไม่กระโดดตอนเปลี่ยนหน้า
 * - หน้าที่ไม่ได้แสดง: visibility hidden + inert (focus และ screen reader เข้าไม่ถึง)
 * - เปลี่ยนหน้า: ปุ่ม ‹ › / ปัดซ้าย-ขวา (นิ้ว ปากกา) / ลูกศรซ้าย-ขวา (view.js ส่งต่อมาที่ handleKey)
 *   เลื่อน + จางใน MOTION.pageTurnMs (CSS: styles/reader.css) / reduced motion = เปลี่ยนทันที
 * - ปุ่มที่สุดทางใช้ aria-disabled (ยัง focus ได้) ไม่ใช้ disabled — focus จะไม่หลุดตอนถึงหน้าแรก/หน้าสุดท้าย
 * - live region อ่าน "หน้า n จาก total" ทุกครั้งที่เปลี่ยน / คำใบ้ "ปัดเพื่ออ่าน…" หายหลังเปลี่ยนหน้าครั้งแรก
 */
import { MOTION } from '../../config.js';
import { t } from '../../i18n/th.js';
import { cue } from '../cue.js';
import { el } from '../dom.js';

const SWIPE_MIN_PX = 40;      // ระยะปัดขั้นต่ำ
const SWIPE_RATIO = 1.2;      // ต้องปัดแนวนอนมากกว่าแนวตั้ง (กันชนกับการเลื่อนจอ)

/**
 * @param {Object} config
 * @param {HTMLElement} config.card
 * @param {HTMLElement} config.box .gift-pages (กล่องที่ซ้อนหน้า — รับการปัด)
 * @param {HTMLElement[]} config.pages
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {() => boolean} config.reducedMotion
 * @param {(index: number) => void} [config.onChange]
 */
export function createCardPager({ card, box, pages, scope, reducedMotion, onChange }) {
  const total = pages.length;
  let index = 0;
  let turned = false; // เปลี่ยนหน้าไปแล้วอย่างน้อยครั้งหนึ่ง (ซ่อนคำใบ้)
  let cancelFallback = () => {}; // timer ของตัวเอง — ไม่ใช้ clearTimeouts() ของ scope เพราะจะล้าง timer ของขั้นแกะไปด้วย

  const prev = el('button', { type: 'button', class: 'gift-page-btn', 'aria-label': t('gift.pagePrev'), text: '‹' });
  const next = el('button', { type: 'button', class: 'gift-page-btn', 'aria-label': t('gift.pageNext'), text: '›' });
  const dots = pages.map(() => el('span', { class: 'gift-page-dot' }));
  const position = el('span', { class: 'gift-page-pos' });
  const hint = el('p', { class: 'gift-page-hint', text: t('gift.swipeHint') });
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  pages[0].append(hint);
  card.append(
    el('div', { class: 'gift-pager' }, [
      prev,
      el('div', { class: 'gift-page-indicator', 'aria-hidden': 'true' }, [el('span', { class: 'gift-page-dots' }, dots), position]),
      next
    ]),
    live
  );

  /** ซ่อนแบบยังจองพื้นที่ (visibility) — ถ้าเอาออกจาก layout การ์ดจะเปลี่ยนความสูงตอนเปลี่ยนหน้า */
  function gone(node, hide) {
    node.classList.toggle('is-gone', hide);
    if (hide) node.setAttribute('aria-hidden', 'true');
    else node.removeAttribute('aria-hidden');
  }

  /** หน้าที่ค้าง animation อยู่ → จบทันที (กดรัวๆ ได้โดยไม่มีหน้าซ้อนค้าง) */
  function settle() {
    cancelFallback();
    for (const page of pages) {
      page.classList.remove('is-entering', 'is-leaving');
      page.removeAttribute('data-dir');
    }
  }

  function paint() {
    pages.forEach((page, i) => {
      const current = i === index;
      page.classList.toggle('is-current', current);
      page.inert = !current;
      if (current) page.removeAttribute('aria-hidden');
      else page.setAttribute('aria-hidden', 'true');
    });
    dots.forEach((dot, i) => dot.classList.toggle('is-current', i === index));
    position.textContent = t('gift.pagePosition', { n: index + 1, total });
    prev.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === total - 1));
    // ซ่อนแบบยังจองพื้นที่ (visibility) — ถ้าเอาออกจาก layout การ์ดจะเตี้ยลงตอนเปลี่ยนหน้าครั้งแรก
    gone(hint, turned); // ซ่อนแบบจองที่ในหน้า 1 (หน้า 1 อาจเป็นหน้าที่ยาวที่สุด)
  }

  function show(target) {
    if (target < 0 || target >= total || target === index) return;
    settle();
    const from = pages[index];
    const to = pages[target];
    const dir = target > index ? 'next' : 'prev';
    const hadFocus = from.contains(document.activeElement);
    index = target;
    turned = true;
    paint();
    cue(card, 'page-turn');
    live.textContent = t('gift.pageStatus', { n: index + 1, total });
    if (!reducedMotion()) {
      from.classList.add('is-leaving');
      to.classList.add('is-entering');
      from.dataset.dir = dir;
      to.dataset.dir = dir;
      cancelFallback = scope.timeout(settle, MOTION.pageTurnMs + MOTION.fallbackSlackMs); // เผื่อ animationend ไม่มา
    }
    if (hadFocus) to.focus({ preventScroll: true }); // focus เดิมอยู่ในหน้าที่เพิ่ง inert → ย้ายไปหน้าใหม่ ไม่หลุดไป body
    if (onChange) onChange(index);
  }

  scope.on(prev, 'click', () => show(index - 1));
  scope.on(next, 'click', () => show(index + 1));
  for (const page of pages) {
    page.setAttribute('tabindex', '-1'); // ปลายทางของ focus ตอนเปลี่ยนหน้า (ไม่อยู่ในลำดับ Tab)
    scope.on(page, 'animationend', (event) => {
      if (event.target === page && page.classList.contains('is-leaving')) settle();
    });
  }

  // ปัด: เฉพาะนิ้ว/ปากกา (เมาส์ลากใช้เลือกข้อความ) — touch-action: pan-y ใน CSS ให้การเลื่อนจอแนวตั้งยังทำงาน
  let start = null;
  scope.on(box, 'pointerdown', (event) => {
    start = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY, id: event.pointerId };
  });
  scope.on(box, 'pointercancel', () => { start = null; });
  scope.on(box, 'pointerup', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * SWIPE_RATIO) show(index + (dx < 0 ? 1 : -1));
  });

  paint();
  if (onChange) onChange(index);

  return {
    /** ลูกศรซ้าย/ขวา — คืน true ถ้าจัดการแล้ว */
    handleKey(event) {
      if (event.key === 'ArrowRight') { show(index + 1); return true; }
      if (event.key === 'ArrowLeft') { show(index - 1); return true; }
      return false;
    },
    /** กลับไปหน้า 1 และเริ่มใหม่ทั้งหมด (แกะอีกครั้ง) */
    reset() {
      settle();
      index = 0;
      turned = false;
      live.textContent = '';
      paint();
      if (onChange) onChange(index);
    },
    get index() { return index; },
    total
  };
}
