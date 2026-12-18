/* photo-album.js — อัลบั้มรูปแบบโพลารอยด์ในหัวการ์ดของหน้าผู้รับ (S17: ของขวัญที่มี 2 รูปขึ้นไป)
 *
 * - กรอบโพลารอยด์ซ้อนกัน: ใบบนสุด + เห็นใบถัดไป 1–2 ใบด้านหลัง (data-pos 0/1/2 — ใบอื่นซ่อน) สไตล์ใน styles/reader.css
 *   รูปข้างใน 4:5 แบบ object-fit cover / คำบรรยายอยู่ที่ขอบล่าง (ขอบล่างหนากว่า)
 *   เอียง −4° ถึง 4° แบบตายตัวต่อรูป (คำนวณจาก id ของ block — ไม่สุ่ม) / ใบที่อยู่หลัง: inert + aria-hidden
 * - เทปติดมุมบน = ภาพเทปจริง (partsOf('tape')) วนสีตามลำดับรูป / เอียงสลับซ้าย-ขวา / กว้าง ~38% ของกรอบ (CSS)
 * - เปลี่ยนรูป: ปุ่ม ‹ › / ปัด (นิ้ว ปากกา) / ลูกศรซ้าย-ขวาเมื่อ focus อยู่ในอัลบั้ม — วนรอบ (รูปสุดท้าย → รูปแรก)
 *   ถัดไป: ใบบนสุดเลื่อนออกแล้วไปอยู่หลังสุด / ก่อนหน้า: ใบหลังสุดเลื่อนกลับมาบนสุด — MOTION.photoSwapMs
 *   reduced motion = เปลี่ยนทันที / จุดบอกตำแหน่ง + "{n}/{total}" / live region "รูป {n} จาก {total}"
 *   จัดการลูกศรแล้ว preventDefault — ตัวเปลี่ยนหน้าการ์ด (view.js) ข้าม event ที่ถูกจัดการแล้ว
 * - แตะรูป (ปุ่ม "ดูรูปใหญ่") → <dialog> ดูรูปเต็ม (contain) + คำบรรยาย + ปัด/ลูกศร/ปุ่มเปลี่ยนรูป / ปิดด้วย Esc หรือปุ่ม "ปิด"
 *   สร้างเมื่อเปิดครั้งแรก อยู่ใน root ของอัลบั้ม (ได้ token ของธีม) / ปิดแล้ว focus กลับที่รูปบนสุด (รูปเดียวกับที่ดูล่าสุด)
 * - ไม่ส่ง scope (render test ใน node) = สร้างโครงอย่างเดียว ไม่ลง listener
 */
import { MOTION } from '../../config.js';
import { partsOf } from '../../core/parts.js';
import { t } from '../../i18n/th.js';
import { cue } from '../cue.js';
import { el } from '../dom.js';

const SWIPE_MIN_PX = 40;
const SWIPE_RATIO = 1.2;
const VISIBLE_BEHIND = 2; // เห็นใบด้านหลังได้สูงสุด 2 ใบ

/** มุมเอียงตายตัวต่อรูป: −4.0 ถึง 4.0 องศา จาก id (hash แบบ FNV-1a) */
export function tiltFor(id) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ((hash % 81) - 40) / 10;
}

/**
 * @param {Object} config
 * @param {{ id: string, url: string, width?: number, height?: number, caption?: string }[]} config.photos ≥ 2 รูป ตามลำดับ
 * @param {string} config.from ชื่อผู้ส่ง (alt ของรูปที่ไม่มีคำบรรยาย)
 * @param {ReturnType<typeof import('../dom.js').createScope>} [config.scope]
 * @param {() => boolean} [config.reducedMotion]
 * @returns {{ root: HTMLElement, images: HTMLImageElement[], reset(): void, get index(): number }}
 */
export function buildPhotoAlbum({ photos, from, scope, reducedMotion = () => false }) {
  const total = photos.length;
  const tapes = partsOf('tape');
  let index = 0;
  let cancelFallback = () => {};

  /** @type {HTMLImageElement[]} */
  const images = [];
  const altOf = (photo, i) => photo.caption || t('gift.photoAltN', { n: i + 1, from });

  const cards = photos.map((photo, i) => {
    const img = /** @type {HTMLImageElement} */ (el('img', {
      class: 'gift-polaroid-img', src: photo.url, alt: altOf(photo, i), decoding: 'async',
      width: photo.width || null, height: photo.height || null
    }));
    images.push(img);
    const tape = tapes.length ? tapes[i % tapes.length] : null;
    const zoom = el('button', { type: 'button', class: 'gift-polaroid-photo', 'aria-label': t('gift.albumZoom') }, [img]);
    const card = el('figure', { class: 'gift-polaroid', 'data-side': i % 2 === 0 ? 'left' : 'right' }, [
      tape ? el('img', { class: 'gift-polaroid-tape', src: tape.image, alt: '', 'aria-hidden': 'true', width: tape.width, height: tape.height, decoding: 'async' }) : null,
      zoom,
      el('figcaption', { class: 'gift-polaroid-caption', text: photo.caption || '' })
    ]);
    card.style.setProperty('--tilt', tiltFor(photo.id) + 'deg'); // CSP: ผ่าน CSSOM
    return { card, zoom };
  });

  const prev = el('button', { type: 'button', class: 'gift-page-btn', 'aria-label': t('gift.albumPrev'), text: '‹' });
  const next = el('button', { type: 'button', class: 'gift-page-btn', 'aria-label': t('gift.albumNext'), text: '›' });
  const dots = photos.map(() => el('span', { class: 'gift-page-dot' }));
  const position = el('span', { class: 'gift-page-pos' });
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const stack = el('div', { class: 'gift-album-stack' }, cards.map((entry) => entry.card));
  const root = el('div', { class: 'gift-album', role: 'group', 'aria-label': t('gift.albumLabel', { from }) }, [
    stack,
    el('div', { class: 'gift-pager gift-album-nav' }, [
      prev,
      el('div', { class: 'gift-page-indicator', 'aria-hidden': 'true' }, [el('span', { class: 'gift-page-dots' }, dots), position]),
      next
    ]),
    live
  ]);

  const wrap = (i) => ((i % total) + total) % total;

  function settle() {
    cancelFallback();
    for (const { card } of cards) card.classList.remove('is-out', 'is-in');
  }

  function paint() {
    cards.forEach(({ card }, i) => {
      const pos = wrap(i - index);
      card.setAttribute('data-pos', pos <= VISIBLE_BEHIND ? String(pos) : 'hidden');
      const top = pos === 0;
      card.inert = !top;
      if (top) card.removeAttribute('aria-hidden');
      else card.setAttribute('aria-hidden', 'true');
    });
    dots.forEach((dot, i) => dot.classList.toggle('is-current', i === index));
    position.textContent = t('gift.albumPosition', { n: index + 1, total });
  }

  /** @param {number} target @param {'next' | 'prev'} dir */
  function show(target, dir) {
    const to = wrap(target);
    if (to === index) return;
    settle();
    const leaving = cards[index].card;
    const hadFocus = leaving.contains(document.activeElement);
    index = to;
    paint();
    cue(root, 'photo-swap');
    live.textContent = t('gift.albumStatus', { n: index + 1, total });
    if (!reducedMotion() && scope) {
      if (dir === 'next') leaving.classList.add('is-out');      // ใบบนสุดเลื่อนออกแล้วไปอยู่หลังสุด
      else cards[index].card.classList.add('is-in');             // ใบหลังสุดกลับมาบนสุด
      cancelFallback = scope.timeout(settle, MOTION.photoSwapMs + MOTION.fallbackSlackMs);
    }
    if (hadFocus) cards[index].zoom.focus({ preventScroll: true }); // ใบเดิมกลายเป็น inert → ย้าย focus ไปใบใหม่
  }

  // ---------- dialog ดูรูปใหญ่ (สร้างเมื่อเปิดครั้งแรก) ----------
  /** @type {null | { dialog: HTMLDialogElement, img: HTMLImageElement, caption: HTMLElement, position: HTMLElement, live: HTMLElement }} */
  let box = null;
  let boxIndex = 0;

  function paintBox() {
    const photo = photos[boxIndex];
    box.img.src = photo.url;
    box.img.alt = altOf(photo, boxIndex);
    box.caption.textContent = photo.caption || '';
    box.caption.hidden = !photo.caption;
    box.position.textContent = t('gift.albumPosition', { n: boxIndex + 1, total });
  }

  function stepBox(delta) {
    boxIndex = wrap(boxIndex + delta);
    paintBox();
    box.live.textContent = t('gift.albumStatus', { n: boxIndex + 1, total });
  }

  function buildBox() {
    const img = /** @type {HTMLImageElement} */ (el('img', { class: 'gift-lightbox-img', alt: '', decoding: 'async' }));
    const caption = el('p', { class: 'gift-lightbox-caption' });
    const position = el('span', { class: 'gift-lightbox-pos' });
    const boxLive = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
    const boxPrev = el('button', { type: 'button', class: 'gift-lightbox-btn', 'aria-label': t('gift.albumPrev'), text: '‹' });
    const boxNext = el('button', { type: 'button', class: 'gift-lightbox-btn', 'aria-label': t('gift.albumNext'), text: '›' });
    const close = el('button', { type: 'button', class: 'gift-lightbox-close', text: t('common.close') });
    const figure = el('div', { class: 'gift-lightbox-figure' }, [img, caption]);
    const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'gift-lightbox', 'aria-label': t('gift.albumLabel', { from }) }, [
      el('div', { class: 'gift-lightbox-bar' }, [position, close]),
      figure,
      el('div', { class: 'gift-lightbox-nav' }, [boxPrev, boxNext]),
      boxLive
    ]));
    box = { dialog, img, caption, position, live: boxLive };
    scope.on(close, 'click', () => dialog.close());
    scope.on(boxPrev, 'click', () => stepBox(-1));
    scope.on(boxNext, 'click', () => stepBox(1));
    scope.on(dialog, 'keydown', (event) => {
      if (event.key === 'ArrowRight') { stepBox(1); event.preventDefault(); }
      else if (event.key === 'ArrowLeft') { stepBox(-1); event.preventDefault(); }
    });
    swipe(figure, (delta) => stepBox(delta));
    scope.on(dialog, 'close', () => {
      // อัลบั้มไปอยู่ที่รูปที่ดูล่าสุด (ไม่ต้อง animation) แล้วคืน focus ที่รูปนั้น
      if (boxIndex !== index) { settle(); index = boxIndex; paint(); }
      cards[index].zoom.focus({ preventScroll: true });
    });
    scope.onDispose(() => { if (dialog.open) dialog.close(); });
    root.append(dialog);
  }

  function openBox() {
    if (!box) buildBox();
    boxIndex = index;
    paintBox();
    box.live.textContent = '';
    if (!box.dialog.open) box.dialog.showModal();
  }

  /** ปัดซ้าย-ขวา (นิ้ว/ปากกา — เมาส์ลากไม่นับ) — touch-action: pan-y ใน CSS ให้เลื่อนจอแนวตั้งได้ */
  function swipe(target, onSwipe) {
    let start = null;
    scope.on(target, 'pointerdown', (event) => {
      start = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY, id: event.pointerId };
    });
    scope.on(target, 'pointercancel', () => { start = null; });
    scope.on(target, 'pointerup', (event) => {
      if (!start || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * SWIPE_RATIO) onSwipe(dx < 0 ? 1 : -1);
    });
  }

  if (scope) {
    scope.on(prev, 'click', () => show(index - 1, 'prev'));
    scope.on(next, 'click', () => show(index + 1, 'next'));
    scope.on(root, 'keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (box && box.dialog.open) return; // dialog จัดการเอง
      if (event.key === 'ArrowRight') { show(index + 1, 'next'); event.preventDefault(); }
      else if (event.key === 'ArrowLeft') { show(index - 1, 'prev'); event.preventDefault(); }
    });
    swipe(stack, (delta) => show(index + delta, delta > 0 ? 'next' : 'prev'));
    for (const { card, zoom } of cards) {
      scope.on(zoom, 'click', openBox);
      scope.on(card, 'animationend', (event) => { if (event.target === card) settle(); });
    }
  }
  paint();

  return {
    root,
    images,
    /** กลับไปรูปแรก ปิด dialog (แกะอีกครั้ง) */
    reset() {
      settle();
      if (box && box.dialog.open) box.dialog.close();
      index = 0;
      live.textContent = '';
      paint();
    },
    get index() { return index; }
  };
}
