/* gift-item-hero.js — ช็อกโกแลต / ตุ๊กตา: ของขวัญหลักของหน้าผู้รับ (S20) — อยู่นอกและเหนือการ์ดเหมือนช่อดอกไม้และเค้ก
 * interface เดียวกับ bouquet.js / cake-hero.js (root / image / images / product / decode / attach / reset)
 *   → views/view.js ทำ animation ลอยขึ้น + แสงเรือง + sparkle หลังหยุด ด้วยโค้ดชุดเดียวกัน (class gift-bouquet)
 * - ตัวของขวัญเป็นปุ่ม (aria-label "ชิมช็อกโกแลต" / "กอดตุ๊กตา") — แตะหรือ Enter/Space / ใต้ของขวัญมีคำใบ้
 * - แตะ: ช็อกโกแลตเด้ง / ตุ๊กตาถูกกอด (หดแนวตั้ง แล้วเด้งคืน 2 ครั้ง) — CSS (is-tap) เวลา MOTION.giftTapMs
 *   + หัวใจ FESTIVE_FX.tapHearts ดวง (effect hearts แบบย่อ รอบกรอบของขวัญ) + ข้อความ (live region ประกาศ)
 * - แตะซ้ำได้ทุกเมื่อ (เริ่ม animation ใหม่ / หัวใจชุดเดิมถูกเก็บก่อนเริ่มชุดใหม่)
 * - reduced motion: ไม่มีท่าทางและหัวใจ แสดงข้อความอย่างเดียว
 * - timer ทุกตัวผ่าน scope → ออกจากหน้ากลางคันไม่มีอะไรค้าง / reset() (แกะอีกครั้ง) = กลับเป็นสถานะเริ่ม
 */
import { FESTIVE_FX, MOTION } from '../../config.js';
import { t } from '../../i18n/th.js';
import { cue } from '../cue.js';
import { el } from '../dom.js';
import { runEffects } from '../effects/index.js';
import { productAlt } from '../format.js';

/** ข้อความต่อชนิด (kind ใน CATALOG) */
const TEXT = {
  chocolate: { hint: 'gift.chocolateHint', tap: 'gift.chocolateTap', done: 'gift.chocolateDone' },
  teddy: { hint: 'gift.teddyHint', tap: 'gift.teddyTap', done: 'gift.teddyDone' }
};

let heroCount = 0; // id ของคำใบ้ไม่ซ้ำ (ปกติมีของขวัญหลักหน้าละ 1 ชิ้น)

/**
 * @param {Object} config
 * @param {import('../../content/catalog.js').Product} config.product สินค้า category 'gift' (kind chocolate | teddy)
 * @param {ReturnType<typeof import('../dom.js').createScope>} [config.scope] ไม่ส่ง (render test) = ไม่ลง listener
 * @param {() => boolean} [config.reducedMotion]
 */
export function buildGiftItemHero({ product, scope, reducedMotion = () => false }) {
  const text = TEXT[product.kind] || TEXT.chocolate;
  const hintId = 'gift-item-hint-' + (++heroCount);
  // alt ของภาพ: ปุ่มมี aria-label อยู่แล้ว (ชื่อการกระทำ) — ภาพเป็นส่วนตกแต่ง ชื่อสินค้าอยู่ในป้ายของการ์ด
  const img = /** @type {HTMLImageElement} */ (el('img', {
    class: 'gift-item-img',
    src: product.image,
    width: product.width,
    height: product.height,
    alt: productAlt(product.id)
  }));
  const button = el('button', {
    type: 'button',
    class: 'gift-bouquet-image gift-item-btn',
    'data-kind': product.kind,
    'aria-label': t(text.tap),
    'aria-describedby': hintId
  }, [img]);
  const hint = el('p', { id: hintId, class: 'gift-hero-hint', text: t(text.hint) });
  const done = el('p', { class: 'gift-hero-done', hidden: true, text: t(text.done) });
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const heroStage = el('div', { class: 'gift-hero-stage' }, [
    el('span', { class: 'gift-bouquet-glow', 'aria-hidden': 'true' }),
    el('span', { class: 'gift-bouquet-shadow', 'aria-hidden': 'true' }),
    button
  ]);
  const root = el('div', { class: 'gift-bouquet gift-item', 'data-product': product.id, 'data-kind': product.kind }, [
    heroStage,
    el('div', { class: 'gift-hero-foot' }, [hint, done, live])
  ]);
  if (product.accent) root.style.setProperty('--bouquet-accent', product.accent);

  let stage = null;
  let stopHearts = () => {};
  let stopTap = () => {};

  function tap() {
    const quiet = reducedMotion();
    stopTap();
    stopHearts();
    hint.hidden = true;
    done.hidden = false;
    cue(button, 'gift-item-tap');
    // ประกาศซ้ำทุกครั้งที่แตะ: ล้างก่อนแล้วใส่ใหม่ในรอบถัดไป (ข้อความเดิม screen reader จะไม่อ่านซ้ำ)
    live.textContent = '';
    const announce = () => { live.textContent = t(text.done); };
    if (scope) scope.timeout(announce, 0); else announce();
    if (quiet) return;
    // เริ่ม animation ใหม่ทุกครั้ง (ถอด class → reflow → ใส่คืน)
    button.classList.remove('is-tap');
    void button.offsetWidth;
    button.classList.add('is-tap');
    done.classList.remove('is-pop');
    void done.offsetWidth;
    done.classList.add('is-pop');
    if (scope) {
      const cancel = scope.timeout(() => button.classList.remove('is-tap'), MOTION.giftTapMs);
      stopTap = () => { cancel(); button.classList.remove('is-tap'); };
    }
    if (stage) {
      const viewRect = stage.getBoundingClientRect();
      const rect = img.getBoundingClientRect();
      stopHearts = runEffects(['hearts'], stage, {
        reducedMotion: false,
        count: FESTIVE_FX.tapHearts,
        area: { x: rect.left - viewRect.left + rect.width * 0.2, y: rect.top - viewRect.top, width: rect.width * 0.6, height: rect.height * 0.7 }
      });
    }
  }

  /** กลับเป็นสถานะเริ่ม ("แกะอีกครั้ง") */
  function reset() {
    stopTap();
    stopHearts();
    hint.hidden = false;
    done.hidden = true;
    done.classList.remove('is-pop');
    live.textContent = '';
  }

  if (scope) {
    scope.on(button, 'click', tap);
    scope.onDispose(() => { stopTap(); stopHearts(); });
  }

  return {
    root,
    stage: heroStage,
    image: button,
    images: [img],
    // ข้อมูลที่ view ใช้เลือก effect และสี (entry ในแคตตาล็อก — category 'gift')
    product,
    decode: () => img.decode(),
    /** stage ของ effect (article.gift-view) — gift-content.js ส่งให้หลังสร้าง root */
    attach(element) { stage = element; },
    tap,
    reset
  };
}
