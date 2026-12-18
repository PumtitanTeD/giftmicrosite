/* scroll-strip.js — แถบ radio ที่เลื่อนแนวนอนได้เฉพาะในแถบ (หน้าไม่เลื่อน) ใช้ร่วมกัน:
 * แถบกรองตามโอกาส (occasion-filter.js) และแท็บของขวัญหลัก ดอกไม้ | เค้ก | ช็อกโกแลต | ตุ๊กตา (hero-picker.js — S20)
 * - ไม่มี scrollbar: ขอบจางเฉพาะฝั่งที่ยังมีตัวเลือกซ่อนอยู่ (class can-left / can-right — styles/components.css .scroll-strip)
 * - ตัวเลือกที่เลือกเลื่อนเข้ามาให้เห็นเอง (เมื่อค่าเปลี่ยน)
 * - วัดใหม่เมื่อขนาดแถบเปลี่ยน (รวมตอนเพิ่งแสดงจาก hidden) ด้วย ResizeObserver — ถอดตอน unmount
 */

/**
 * @param {{ root: HTMLElement, scope: ReturnType<typeof import('../dom.js').createScope>, checked: () => HTMLElement | null }} config
 *   checked = element ที่ควรอยู่ในส่วนที่มองเห็น (เช่น label ของ radio ที่เลือก)
 */
export function attachScrollStrip({ root, scope, checked }) {
  root.classList.add('scroll-strip');
  /** ขอบจางเฉพาะฝั่งที่ยังมีตัวเลือกซ่อนอยู่ */
  function updateEdges() {
    const max = root.scrollWidth - root.clientWidth;
    root.classList.toggle('can-left', root.scrollLeft > 1);
    root.classList.toggle('can-right', root.scrollLeft < max - 1);
  }
  /** เลื่อนแถบให้ตัวที่เลือกอยู่ในส่วนที่ไม่จาง (เลื่อนเฉพาะแนวนอน ไม่ขยับหน้า) */
  function revealChecked() {
    const target = checked();
    if (!target) return;
    const item = target.getBoundingClientRect();
    const bar = root.getBoundingClientRect();
    const fade = parseFloat(getComputedStyle(root).getPropertyValue('--fade')) || 0;
    let delta = 0;
    if (item.left < bar.left + fade) delta = item.left - bar.left - fade;
    else if (item.right > bar.right - fade) delta = item.right - bar.right + fade;
    if (delta) root.scrollBy({ left: delta, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  scope.on(root, 'scroll', updateEdges, { passive: true });
  scope.on(window, 'resize', updateEdges);
  // รอให้ browser เลื่อนตาม focus (ลูกศร) เสร็จก่อน — ไม่อย่างนั้น smooth scroll ถูกยกเลิกกลางทาง (เจอใน S20)
  scope.on(root, 'change', () => scope.timeout(revealChecked, 0));
  scope.timeout(updateEdges, 0); // หลังเข้า DOM แล้วจึงวัดได้
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(updateEdges);
    observer.observe(root);
    scope.onDispose(() => observer.disconnect());
  }
  return { updateEdges, revealChecked };
}
