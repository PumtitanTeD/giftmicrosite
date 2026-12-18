/* cake-hero.js — เค้กเป่าเทียน: ของขวัญหลักของหน้าผู้รับ (S19) — อยู่นอกและเหนือการ์ดเหมือนช่อดอกไม้
 * interface เดียวกับ bouquet.js (root / image / images / product / decode) → views/view.js ทำ animation ลอยขึ้น
 *   แสงเรือง accent + sparkle หลังหยุด ด้วยโค้ดชุดเดียวกับช่อดอกไม้ (class gift-bouquet, data-kind="cake")
 * - ตัวเค้กเป็นปุ่ม (aria-label "เป่าเทียน") — แตะหรือ Enter/Space = เป่า / ใต้เค้กมีคำใบ้
 * - เป่า: ไฟดับไล่ทีละเล่ม (MOTION.candleStepMs) + ควันลอยแล้วจาง (CSS: is-blown) → confetti (effect เดิม)
 *   → ข้อความเด้ง "ขอให้คำอธิษฐานเป็นจริง" (live region ประกาศ) → ปุ่ม "จุดเทียนอีกครั้ง"
 * - reduced motion: ไฟไม่กะพริบ / เป่าแล้วไฟหายทันที ไม่มีควันและ confetti (CSS + effect ตัดสินเอง)
 * - timer ทุกตัวผ่าน scope → ออกจากหน้ากลางคันไม่มีอะไรค้าง / reset() (แกะอีกครั้ง) = จุดเทียนใหม่
 */
import { MOTION } from '../../config.js';
import { getPart } from '../../core/parts.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { cue } from '../cue.js';
import { runEffects } from '../effects/index.js';
import { cakeLabel } from '../format.js';
import { renderCake } from './cake-composer.js';

/**
 * @param {Object} config
 * @param {{ productId: string, candleColor: string, candleCount: number }} config.block
 * @param {ReturnType<typeof import('../dom.js').createScope>} [config.scope] ไม่ส่ง (render test) = ไม่ลง listener
 * @param {() => boolean} [config.reducedMotion]
 */
export function buildCakeHero({ block, scope, reducedMotion = () => false }) {
  const cake = getPart('cake', block.productId);
  const art = renderCake(block);
  art.root.removeAttribute('aria-hidden');
  art.root.classList.add('is-flicker');
  const label = cakeLabel(block);
  const button = el('button', { type: 'button', class: 'gift-bouquet-image gift-cake-btn', 'aria-label': t('gift.cakeBlow'), 'aria-describedby': 'gift-cake-hint' }, [art.root]);
  const hint = el('p', { id: 'gift-cake-hint', class: 'gift-cake-hint', text: t('gift.cakeHint') }); // คำอธิบายของปุ่มเค้ก
  const wish = el('p', { class: 'gift-cake-wish', hidden: true, text: t('gift.cakeWish') });
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const relight = el('button', { type: 'button', class: 'gift-cake-relight', hidden: true, text: t('gift.cakeRelight') });
  // แสงเรืองและเงาอยู่รอบตัวเค้ก (heroStage) ไม่รวมคำใบ้ด้านล่าง — ลูกโป่ง (S20) วางใน heroStage หลังเค้ก
  const heroStage = el('div', { class: 'gift-hero-stage gift-cake-stage' }, [
    el('span', { class: 'gift-bouquet-glow', 'aria-hidden': 'true' }),
    el('span', { class: 'gift-bouquet-shadow', 'aria-hidden': 'true' }),
    button
  ]);
  const root = el('div', { class: 'gift-bouquet gift-cake', 'data-product': block.productId, 'data-kind': 'cake' }, [
    heroStage,
    el('div', { class: 'gift-cake-foot' }, [hint, wish, relight, live])
  ]);
  if (cake && cake.accent) root.style.setProperty('--bouquet-accent', cake.accent);
  const flames = art.images.filter((img) => img.classList.contains('composer-flame')).length;

  let blown = false;
  let stage = null;
  let stopConfetti = () => {};
  let cancel = [];
  const clearTimers = () => { cancel.splice(0).forEach((stop) => stop()); };

  function blow() {
    if (blown) return;
    blown = true;
    cue(button, 'cake-blow');
    art.root.classList.add('is-blown');
    button.setAttribute('aria-disabled', 'true');
    hint.hidden = true;
    const quiet = reducedMotion();
    // ไฟเล่มสุดท้ายดับ → confetti + ข้อความเด้ง → ปุ่มจุดใหม่
    const outMs = quiet ? 0 : Math.max(0, flames - 1) * MOTION.candleStepMs + MOTION.candleOutMs;
    const later = (fn, ms) => { if (scope) cancel.push(scope.timeout(fn, ms)); else fn(); };
    later(() => {
      if (stage) {
        const viewRect = stage.getBoundingClientRect();
        const rect = art.root.getBoundingClientRect();
        stopConfetti = runEffects(['confetti'], stage, {
          reducedMotion: quiet,
          origin: { x: rect.left - viewRect.left + rect.width / 2, y: rect.top - viewRect.top + rect.height * 0.3 }
        });
      }
      wish.hidden = false;
      wish.classList.toggle('is-pop', !quiet);
      live.textContent = t('gift.cakeWish');
      later(() => { relight.hidden = false; }, quiet ? 0 : MOTION.wishPopMs);
    }, outMs);
  }

  /** จุดเทียนใหม่ทั้งหมด (ปุ่ม "จุดเทียนอีกครั้ง" และ "แกะอีกครั้ง") */
  function reset({ focus = false } = {}) {
    clearTimers();
    stopConfetti();
    blown = false;
    art.root.classList.remove('is-blown');
    button.removeAttribute('aria-disabled');
    hint.hidden = false;
    wish.hidden = true;
    wish.classList.remove('is-pop');
    relight.hidden = true;
    live.textContent = '';
    if (focus) button.focus({ preventScroll: true });
  }

  if (scope) {
    scope.on(button, 'click', blow);
    scope.on(relight, 'click', () => reset({ focus: true }));
    scope.onDispose(() => { clearTimers(); stopConfetti(); });
  }

  return {
    root,
    stage: heroStage,
    image: button,
    images: art.images,
    // ข้อมูลที่ view ใช้เลือก effect และสี (เหมือน product ของช่อดอกไม้)
    product: { id: block.productId, category: 'cake', accent: cake ? cake.accent : null },
    label,
    decode: () => Promise.all(art.images.map((img) => img.decode())),
    /** stage ของ effect (article.gift-view) — gift-content.js ส่งให้หลังสร้าง root */
    attach(element) { stage = element; },
    blow,
    reset,
    get blown() { return blown; }
  };
}
