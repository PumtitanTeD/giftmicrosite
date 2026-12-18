/* balloons.js — ลูกโป่งในหน้าผู้รับ (S20 ของเสริม ไม่นับเป็นของขวัญหลัก)
 *
 * มีของขวัญหลัก → attachBalloons(hero, …): ลูกโป่งอยู่หลังของขวัญหลัก (ใน stage เดียวกัน) ปลายเชือกรวมที่กลางขอบล่างของของขวัญ
 * ไม่มีของขวัญหลัก → buildBalloonHero(…): กลุ่มลูกโป่งเป็นตัวหลักตรงกลางเอง (interface เดียวกับ bouquet.js → view.js ทำลอยขึ้นให้)
 *
 * - ขนาดและตำแหน่ง: core/compose.js balloonFan (pure) จากขนาด layout ของของขวัญหลักและความกว้าง stage
 *   วัดใหม่ทุกครั้งที่ขนาดเปลี่ยน (ResizeObserver — ถอดตอน dispose) / จองที่ด้านบนของ stage ให้ลูกโป่งไม่ล้น
 * - แกว่งเบาๆ แต่ละลูกไม่พร้อมกัน (CSS: --balloon-phase) / ตอนแกะลอยขึ้นตามหลังของขวัญหลัก MOTION.balloonLagMs (CSS)
 * - กลุ่มลูกโป่งเป็นปุ่ม "ปล่อยลูกโป่ง": แตะ → ลอยขึ้นฟ้าทีละลูก (balloonReleaseStepMs) → "ปล่อยลูกโป่งแล้ว" (live region)
 *   + ปุ่มเล็ก "เรียกลูกโป่งกลับ" (focus ย้ายตามถ้าอยู่ที่ปุ่มลูกโป่ง)
 * - reduced motion: ไม่แกว่ง / ปล่อยแล้วหายทันที
 * - ภาพลูกโป่งโหลดไม่ได้: ตัดลูกโป่งออกทั้งชุด ของขวัญหลักยังอยู่
 * - รูปย่อหน้ารายการ (S21 ของขวัญที่มีลูกโป่งอย่างเดียว): buildBalloonThumb — กลุ่มเดียวกัน แบบนิ่ง (ไม่ใช่ปุ่ม) ย่อให้พอดีกรอบ
 */
import { MOTION } from '../../config.js';
import { balloonFan } from '../../core/compose.js';
import { t } from '../../i18n/th.js';
import { cue } from '../cue.js';
import { el } from '../dom.js';

/**
 * ส่วนลูกโป่ง (ยังไม่ผูกกับ stage)
 * @param {{ colors: readonly string[], scope?: any, reducedMotion: () => boolean, interactive?: boolean }} config
 *   interactive = false (รูปย่อ S21): กลุ่มเป็น span ตกแต่ง (aria-hidden) ไม่มีปุ่มปล่อย/เรียกกลับ
 */
function buildBalloonGroup({ colors, scope, reducedMotion, interactive = true }) {
  // ภาพทุกลูก (ลำดับซ้าย → ขวา) — ขนาดจริงตั้งตอน layout()
  const sample = balloonFan(colors, { heroHeight: 100, stageWidth: 10000 }).balloons;
  const items = sample.map((balloon) => {
    const img = /** @type {HTMLImageElement} */ (el('img', { class: 'gift-balloon-img', src: balloon.src, alt: '', decoding: 'async' }));
    const node = el('span', { class: 'gift-balloon', 'data-color': balloon.color }, [img, el('span', { class: 'gift-balloon-line' })]);
    return { color: balloon.color, index: balloon.index, img, node };
  });
  const count = items.length;
  const button = interactive
    ? el('button', { type: 'button', class: 'gift-balloons', 'aria-label': t('gift.balloonsRelease') }, items.map((item) => item.node))
    : el('span', { class: 'gift-balloons', 'aria-hidden': 'true' }, items.map((item) => item.node));
  const message = el('p', { class: 'gift-balloons-done', hidden: true, text: t('gift.balloonsReleased') });
  const recall = el('button', { type: 'button', class: 'gift-balloons-recall', hidden: true, text: t('gift.balloonsRecall') });
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const foot = el('div', { class: 'gift-balloons-foot' }, [message, recall, live]);

  let released = false;
  let cancel = () => {};

  /**
   * วางลูกโป่งตามขนาดจริง — คืนจุดสูงสุดเหนือขอบล่างของ stage (px)
   * @param {{ heroHeight?: number, stageWidth: number, solo?: boolean }} box
   */
  function layout(box) {
    // สีตามลำดับเดิม (items เรียงตามลำดับวาด) — index ของผลลัพธ์จึงตรงกับ item.index
    const fan = balloonFan([...items].sort((p, q) => p.index - q.index).map((item) => item.color), box);
    const px = (value) => value.toFixed(1) + 'px';
    fan.balloons.forEach((balloon, order) => {
      const item = items.find((entry) => entry.index === balloon.index);
      const style = item.node.style; // CSP: ผ่าน CSSOM
      style.setProperty('--balloon-w', px(balloon.width));
      style.setProperty('--balloon-h', px(balloon.height));
      style.setProperty('--balloon-box-w', px(balloon.box.width));
      style.setProperty('--balloon-box-h', px(balloon.box.height));
      style.setProperty('--balloon-crop-x', px(balloon.box.left));
      style.setProperty('--balloon-crop-y', px(balloon.box.top));
      style.setProperty('--balloon-origin-x', px(balloon.box.originX));
      style.setProperty('--balloon-angle', balloon.angle.toFixed(2) + 'deg');
      style.setProperty('--balloon-phase', count > 1 ? (item.index / count).toFixed(3) : '0');
      style.setProperty('--balloon-step', String(item.index));
      style.zIndex = String(order + 1); // ลูกนอกอยู่หลัง ลูกกลางอยู่หน้า
    });
    // กรอบของปุ่ม (ขอบ focus) = พื้นที่ที่ลูกโป่งกางอยู่ (stage กว้างเท่าไรก็ไม่เกินนั้น — balloonFan ไม่ให้ล้นอยู่แล้ว)
    button.style.setProperty('--balloons-w', px(fan.reach * 2));
    button.style.setProperty('--balloons-h', px(fan.top));
    button.style.setProperty('--balloons-knot', px(fan.knot));
    return fan.top + fan.knot; // จุดสูงสุด เหนือขอบล่างของ stage
  }

  function showReleased() {
    button.hidden = true;
    message.hidden = false;
    recall.hidden = false;
    live.textContent = t('gift.balloonsReleased');
  }

  function release() {
    if (released) return;
    released = true;
    cue(button, 'balloons-release');
    const hadFocus = document.activeElement === button;
    button.setAttribute('aria-disabled', 'true');
    const done = () => {
      showReleased();
      if (hadFocus) recall.focus({ preventScroll: true }); // ปุ่มลูกโป่งหายไป: focus ไม่หลุดออกนอกหน้า
    };
    if (reducedMotion() || !scope) { done(); return; }
    button.classList.add('is-released');
    cancel = scope.timeout(done, Math.max(0, count - 1) * MOTION.balloonReleaseStepMs + MOTION.balloonReleaseMs);
  }

  /** เรียกกลับ (animate = ลอยลงมาที่เดิม) */
  function bringBack({ animate = false, focus = false } = {}) {
    cancel();
    released = false;
    button.hidden = false;
    button.removeAttribute('aria-disabled');
    button.classList.remove('is-released', 'is-returning');
    message.hidden = true;
    recall.hidden = true;
    live.textContent = '';
    if (animate && !reducedMotion()) {
      void button.offsetWidth; // เริ่ม animation ใหม่
      button.classList.add('is-returning');
    }
    if (focus) button.focus({ preventScroll: true });
  }

  if (scope && interactive) {
    scope.on(button, 'click', release);
    scope.on(recall, 'click', () => bringBack({ animate: true, focus: true }));
    scope.on(button, 'animationend', (event) => {
      if (event.target === items[items.length - 1]?.node && event.animationName === 'gift-balloon-return') button.classList.remove('is-returning');
    });
    scope.onDispose(() => cancel());
  }

  return {
    button,
    foot,
    images: items.map((item) => item.img),
    count,
    layout,
    release,
    reset: () => bringBack(),
    get released() { return released; },
    decode: () => Promise.all(items.map((item) => item.img.decode()))
  };
}

/** วัดใหม่เมื่อขนาดเปลี่ยน (ResizeObserver) — ไม่มี (render test) = วางครั้งเดียวด้วยขนาดตอนนี้ */
function observe(scope, targets, apply) {
  apply();
  if (typeof ResizeObserver !== 'function') return;
  const observer = new ResizeObserver(() => apply());
  for (const target of targets) observer.observe(target);
  if (scope) scope.onDispose(() => observer.disconnect());
}

/**
 * ผูกลูกโป่งกับของขวัญหลัก (bouquet / cake / gift item) — คืน hero เดิมที่เพิ่มลูกโป่งแล้ว
 * @param {{ root: HTMLElement, stage: HTMLElement, image: HTMLElement, decode(): Promise<unknown>, reset?: () => void }} hero
 * @param {{ colors: readonly string[] }} block
 * @param {{ scope?: any, reducedMotion?: () => boolean }} [options]
 */
export function attachBalloons(hero, block, { scope, reducedMotion = () => false } = {}) {
  const group = buildBalloonGroup({ colors: block.colors, scope, reducedMotion });
  if (!group.count) return hero;
  const { root, stage, image } = hero;
  root.classList.add('has-balloons');
  stage.insertBefore(group.button, image); // ชั้นก่อนตัวของขวัญ = อยู่หลังของขวัญหลัก (หน้าแสงเรืองและเงา)
  root.append(group.foot);
  const remove = () => {
    root.classList.remove('has-balloons');
    group.button.remove();
    group.foot.remove();
    stage.style.removeProperty('--balloons-room');
  };
  // ภาพลูกโป่งพังภายหลัง → ตัดลูกโป่งออก (ของขวัญหลักยังอยู่)
  if (scope) for (const img of group.images) scope.on(img, 'error', remove);
  observe(scope, [image, stage], () => {
    if (!group.button.isConnected) return;
    const heroHeight = image.offsetHeight;
    const stageWidth = stage.clientWidth;
    if (!heroHeight || !stageWidth) return;
    const top = group.layout({ heroHeight, stageWidth });
    stage.style.setProperty('--balloons-room', Math.max(0, Math.ceil(top - heroHeight)) + 'px');
  });
  const decodeHero = hero.decode;
  const resetHero = hero.reset;
  return Object.assign(hero, {
    balloons: group,
    // ลูกโป่งโหลดไม่ได้ไม่ทำให้ของขวัญหลักหายไป
    decode: () => Promise.all([decodeHero(), group.decode().catch(() => remove())]),
    reset: (...args) => {
      group.reset();
      if (resetHero) resetHero(...args);
    }
  });
}

/**
 * ลูกโป่งอย่างเดียว (ไม่มีของขวัญหลัก) — กลุ่มลูกโป่งเป็นตัวหลักตรงกลาง (interface เดียวกับ bouquet.js)
 * @param {{ colors: readonly string[] }} block
 * @param {{ scope?: any, reducedMotion?: () => boolean }} [options]
 * @returns {null | { root: HTMLElement, stage: HTMLElement, image: HTMLElement, images: HTMLImageElement[], product: { id: string, category: string, accent: null }, decode(): Promise<unknown>, reset(): void, balloons: ReturnType<typeof buildBalloonGroup> }}
 */
export function buildBalloonHero(block, { scope, reducedMotion = () => false } = {}) {
  const group = buildBalloonGroup({ colors: block.colors, scope, reducedMotion });
  if (!group.count) return null;
  const stage = el('div', { class: 'gift-hero-stage gift-balloons-stage' }, [group.button]);
  const root = el('div', { class: 'gift-bouquet gift-balloon-hero has-balloons', 'data-kind': 'balloons' }, [stage, group.foot]);
  observe(scope, [stage], () => {
    const stageWidth = stage.clientWidth;
    if (!stageWidth) return;
    const top = group.layout({ stageWidth, solo: true });
    stage.style.setProperty('--balloons-room', Math.ceil(top) + 'px');
  });
  return {
    root,
    stage,
    image: stage, // กรอบที่ view ใช้วัดตำแหน่ง (ลอยขึ้น / effect ของธีม)
    images: group.images,
    product: { id: 'balloons', category: 'balloons', accent: null },
    decode: () => group.decode(),
    reset: () => group.reset(),
    balloons: group
  };
}

/** ความกว้างพื้นที่สมมติตอนวางรูปย่อ (px) — วางแบบหน้าผู้รับ (solo) แล้วย่อทั้งกลุ่มให้พอดีกรอบรูปย่อด้วย CSS */
const THUMB_STAGE = 200;

/**
 * รูปย่อหน้ารายการของขวัญที่มีลูกโป่งอย่างเดียว (S21) — กลุ่มลูกโป่งชุดเดียวกับหน้าผู้รับ แบบนิ่ง
 * @param {readonly string[]} colors สีที่ไม่รู้จักถูกข้าม
 * @returns {null | { root: HTMLElement }} root = เนื้อในของกรอบรูปย่อ (กรอบ .thumb อยู่ที่หน้ารายการ)
 */
export function buildBalloonThumb(colors) {
  const group = buildBalloonGroup({ colors, reducedMotion: () => true, interactive: false });
  if (!group.count) return null;
  const top = group.layout({ stageWidth: THUMB_STAGE, solo: true }); // ความสูงของกลุ่ม (px ก่อนย่อ)
  const width = parseFloat(group.button.style.getPropertyValue('--balloons-w')) || 0;
  // ย่อให้ด้านที่ยาวกว่า (กว้างที่กาง / สูง) เต็ม 86% ของกรอบ แล้ววางกลางกรอบแนวตั้ง — เป็นสัดส่วนต่อขนาดกรอบ (CSS คูณกับ --thumb-px)
  const fit = 0.86 / Math.max(width, top);
  group.button.style.setProperty('--thumb-fit', fit.toFixed(6));
  group.button.style.setProperty('--thumb-bottom', ((1 - top * fit) / 2).toFixed(4));
  return { root: el('span', { class: 'thumb-balloons-art' }, [group.button]) };
}
