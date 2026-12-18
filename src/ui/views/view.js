/* views/view.js — หน้าผู้รับ + state machine ของการแกะของขวัญ
 *
 * data-state ที่ .gift-view: closed → opening → open  (ไม่จำสถานะ: เข้าหน้านี้ทุกครั้งเริ่มที่ closed)
 *
 * opening แบ่งเป็นช่วง (ตัวแปร phase) — เวลาทั้งหมดมาจาก config.MOTION:
 *   lid     กล่องสั่น → ฝาลอยออก                       CSS ล้วน
 *   exit    กล่องจางหาย (class is-box-out)              ถ้ามีช่อดอกไม้: ช่อลอยขึ้นจากปากกล่องพร้อมกัน + กลีบดอกร่วง
 *   reveal  การ์ดขึ้น (class is-revealing)              เริ่มเมื่อกล่องหายสนิทแล้วเท่านั้น — กล่องกับการ์ดไม่ซ้อนกัน
 * - ก่อนแกะ การ์ดและช่อดอกไม้ไม่อยู่ใน DOM / ระหว่างช่วง exit การ์ดอยู่ใน DOM แต่ visibility: hidden
 *   (จองพื้นที่ไว้ให้ช่อดอกไม้ลอยไปถึงตำแหน่งจริง โดยยังมองไม่เห็นและ screen reader อ่านไม่ได้)
 * - ทุกจุดที่รอ animationend มี timeout สำรอง
 * - ของขวัญหลัก (S19): ช่อดอกไม้ (bouquet.js) หรือเค้ก (cake-hero.js) — ตัวแปรชื่อ bouquet ใช้ interface เดียวกัน
 *   effect ของธีม (พลุ หัวใจ) วางรอบกรอบของของขวัญหลักจาก layout (heroArea) ณ ตอนเริ่ม
 * - ambient ของธีม (S18 เช่น snow ของ xmas): เล่นตลอดเวลาตั้งแต่เปิดหน้า (ตอนกล่องยังปิดด้วย) — เริ่มใหม่เมื่อ "แกะอีกครั้ง" / หยุดตอน unmount
 * - effect: ของสินค้า (config.PRODUCT_EFFECTS เช่น petals) เริ่มตอนช่วง exit, ของธีม (เช่น confetti) เริ่มตอนช่วง reveal
 *   และหลังช่อหยุด (config.PRODUCT_SETTLE_EFFECTS เช่น sparkle) เล่นครั้งเดียวต่อการแกะหนึ่งครั้ง
 * - reduced motion: แตะแล้วเห็นช่อดอกไม้ + การ์ดทันที
 * - การ์ดหลายหน้า (S11): ตัวเปลี่ยนหน้า components/card-pager.js / ลูกศรซ้าย-ขวาทำงานเมื่อ open และ sheet ตอบกลับปิดอยู่
 * - ตอบขอบคุณ (S11): ใต้การ์ด แสดงเมื่ออ่านถึงหน้าสุดท้าย (หน้าเดียว = ทันทีที่แกะเสร็จ) — components/reply-sheet.js
 * - อัลบั้มรูป (S17, 2 รูปขึ้นไป): components/photo-album.js — ลูกศรที่อัลบั้มจัดการแล้ว (focus อยู่ในอัลบั้ม) ไม่เปลี่ยนหน้าการ์ด
 * - แกะอีกครั้ง: กลับหน้า 1 + รูปแรก ซ่อนส่วนตอบกลับ เริ่มใหม่ทั้งหมด
 * - ซองจดหมาย (packaging = envelope, S13) แทนกล่อง — ถอดรหัสทุกชั้นก่อนแสดง (โหลดไม่ได้ = ใช้กล่อง + การ์ดแบบเดิม)
 *   env-open    ตราเด้งแล้วจาง → ฝาปิดพับขึ้น → ฝาเปิดพับลง         CSS ล้วน (sealPopMs + flapOpenMs)
 *   env-letter  ตรึงซองไว้ที่เดิม วาง layout สุดท้ายแบบมองไม่เห็น จดหมายเลื่อนขึ้น (letterSlideMs)
 *               ถ้ามีดอกไม้: ช่อเริ่มลอยขึ้นจากหลังจดหมายที่ครึ่งทาง (bouquetRiseMs) → ประกายหลังช่อหยุด
 *   env-settle  ซองจางและเลื่อนลง การ์ดจดหมายขยายจากตำแหน่งจดหมายไปที่จริง (letterSettleMs)
 *   จบเมื่อการ์ดถึงที่และช่อหยุดแล้ว (เวลาจาก config.MOTION ทั้งหมด — รอด้วย timer ไม่ใช่ animationend)
 * - สติกเกอร์ (S21): วางตำแหน่งเมื่อการ์ดอยู่ที่จริงแล้ว (finish) แล้วเด้งเข้ามาทีละชิ้น / วางใหม่เมื่อขนาดเปลี่ยนหรือส่วนตอบกลับแสดง
 * - ลายเซ็นมือ (S21): เขียนลายเซ็นตอนถึงหน้าสุดท้ายครั้งแรก (หน้าเดียว = ตอนแกะเสร็จ) / แกะอีกครั้ง = เล่นใหม่
 * - ตั้งเวลาเปิด (S22): ยังไม่ถึงเวลา → หน้าล็อก (components/locked-gift.js) — ไม่โหลดรูป ไม่สร้างเนื้อหา จนกว่าจะถึงเวลา
 *   หรือกด "ข้ามเวลา" ในแถบตัวอย่าง (เฉพาะ preview) → แล้วจึงทำขั้นปกติ + ป้ายกุญแจหาย sparkle "ถึงเวลาแล้ว แตะเพื่อแกะ"
 * - เสียง (S23): ปุ่มเสียงมุมขวาบน + chip "เปิดเสียง" ตอนกล่อง/ซองปิด (sound-controls.js) / AudioContext สร้างตอนแตะครั้งแรก
 *   จังหวะ → เสียง ผูกที่เดียว: ฟัง event "gift:cue" (ui/cue.js) แล้วแปลงด้วย SOUND_CUES / เพลง (ถ้ามีไฟล์) เริ่มหลังแกะเสร็จ
 * - unmount() ถอด listener, ยกเลิก timer, หยุด effect หยุดทุกเสียง และ revoke object URL ทั้งหมด
 */
import { MOTION } from '../../config.js';
import { MUSIC_TRACKS, SOUND_CUES } from '../../content/audio.js';
import { musicTrackFor } from '../../core/audio.js';
import { BlockType, PackagingType, packagingOf } from '../../core/gift.js';
import { getPart } from '../../core/parts.js';
import { openAtOf } from '../../core/schedule.js';
import { productEffects, productSettleEffects } from '../../core/products.js';
import { getTheme } from '../../core/themes.js';
import { isAppError } from '../../core/errors.js';
import { t } from '../../i18n/th.js';
import { createCardPager } from '../components/card-pager.js';
import { buildEnvelope, decodeEnvelope } from '../components/envelope.js';
import { buildGiftBox } from '../components/gift-box.js';
import { buildGiftContent } from '../components/gift-content.js';
import { buildLockBadge, buildLockedGift } from '../components/locked-gift.js';
import { buildLoadError, buildNotFound } from '../components/panels.js';
import { buildPreviewBar } from '../components/preview-bar.js';
import { buildLoading } from '../components/panels.js';
import { buildReply } from '../components/reply-sheet.js';
import { openShare } from '../components/share-sheet.js';
import { buildSoundControls } from '../components/sound-controls.js';
import { CUE_EVENT, cue } from '../cue.js';
import { createScope, el } from '../dom.js';
import { runEffects } from '../effects/index.js';

const VIEW_BODY_CLASS = 'is-view'; // ซ่อน topbar ของแอปขณะอยู่หน้าผู้รับ
const BOX_MOUTH = 0.38;            // ปากกล่องอยู่ที่ 38% ของความสูงตัวกล่อง (ดู .gift-box-body ใน unwrap.css)

export function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * ห่อเนื้อหาของขวัญด้วยขั้นแกะ — คืน element .gift-view ที่เริ่มในสถานะ closed
 * @param {import('../../core/gift.js').Gift} gift
 * @param {ReturnType<typeof buildGiftContent>} content
 * @param {ReturnType<typeof createScope>} scope
 * @param {ReturnType<typeof buildEnvelope> | null} [envelope] ซองที่ถอดรหัสทุกชั้นแล้ว (null = กล่อง)
 * @param {Object} [options]
 * @param {HTMLElement[]} [options.closedExtras] อยู่ใน view เฉพาะตอนกล่องปิด (chip "เปิดเสียง")
 * @param {{ enabled?: boolean, onSend?: Function }} [options.reply] ส่งต่อให้ buildReply (D4: หน้าผู้รับจริงส่งได้)
 * @param {HTMLElement | null} [options.footer] ท้ายหน้าหลังแกะเสร็จ (D4: "อยากส่งของขวัญแบบนี้บ้างไหม") — หายเมื่อแกะอีกครั้ง
 * @returns {{ view: HTMLElement, focusBox(): void, open(): void }}
 */
export function createUnwrap(gift, content, scope, envelope = null, { closedExtras = [], onOpened = () => {}, onClosed = () => {}, reply: replyOptions = {}, footer = null } = {}) {
  const { root: view, card, title, images, bouquet, paged, album, stickers, signature } = content;
  title.setAttribute('tabindex', '-1'); // ให้ย้าย focus มาที่ชื่อผู้รับได้หลังแกะ
  card.remove();

  // ถอดรหัสภาพไว้ก่อนตั้งแต่กล่องยังปิด (ก่อนผู้รับแตะ) ตอนแกะจะได้ไม่สะดุด
  for (const image of images) {
    if (typeof image.decode === 'function') image.decode().catch(() => { /* ภาพเสีย ปล่อยผ่าน */ });
  }

  // ช่อดอกไม้: load() ถอดรหัสทุกภาพแล้ว (พัง = ไม่ส่งช่อมา) — ที่นี่กันกรณีภาพพังทีหลัง: ตัดช่อออกทั้งชิ้น ไม่ให้ขึ้นรูปแตก
  let bouquetUsable = !!bouquet;
  if (bouquet) {
    for (const image of bouquet.images) {
      scope.on(image, 'error', () => {
        bouquetUsable = false;
        bouquet.root.remove();
      });
    }
  }

  const box = buildGiftBox({ recipientName: gift.recipient.name, senderName: gift.sender.name });
  const closedEl = envelope ? envelope.root : box.root; // สิ่งที่ผู้รับแตะเพื่อเปิด
  const again = el('button', { type: 'button', class: 'gift-again', text: t('unwrap.again') });
  const reply = buildReply({ gift, scope, ...replyOptions });
  const showReply = () => {
    reply.root.hidden = false;
    if (stickers && state() === 'open') stickers.place(view); // ปุ่มตอบกลับเพิ่งเข้า layout — สติกเกอร์ต้องไม่บัง
  };
  /** ถึงหน้าสุดท้าย: ส่วนตอบกลับ + เขียนลายเซ็น (ครั้งแรก) */
  const reachEnd = () => {
    showReply();
    if (signature) signature.play();
  };
  // หลายหน้า: ส่วนตอบกลับขึ้นเมื่ออ่านถึงหน้าสุดท้าย (แล้วอยู่ต่อแม้ย้อนกลับไปหน้าก่อน)
  const pager = paged ? createCardPager({
    card, box: paged.box, pages: paged.pages, scope,
    reducedMotion: prefersReducedMotion,
    onChange: (index) => { if (index === paged.pages.length - 1 && state() === 'open') reachEnd(); }
  }) : null;

  const themeEffectNames = getTheme(gift.theme).effects;
  const ambientNames = getTheme(gift.theme).ambient || [];
  let stopAmbient = () => {};
  /** effect ตลอดเวลา: วางใหม่หลัง close() ล้างลูกของ view (replaceChildren) */
  const startAmbient = () => {
    stopAmbient();
    stopAmbient = runEffects(ambientNames, view, { reducedMotion: prefersReducedMotion() });
  };
  scope.onDispose(() => stopAmbient());
  const productEffectNames = bouquet ? productEffects(bouquet.product) : [];
  const settleEffectNames = bouquet ? productSettleEffects(bouquet.product) : [];
  let settledOnce = false; // effect หลังช่อหยุด เล่นครั้งเดียวต่อการแกะ
  /** @type {(() => void)[]} */
  let effectCleanups = [];
  const stopEffects = () => { effectCleanups.splice(0).forEach((cleanup) => cleanup()); };
  scope.onDispose(stopEffects);

  /** @type {'closed' | 'lid' | 'exit' | 'reveal' | 'done'} */
  let phase = 'closed';
  let boxCenter = null; // จุดกึ่งกลางตัวกล่อง เทียบกับ view — จุดเริ่มของ effect ของธีม
  const state = () => view.getAttribute('data-state');

  /**
   * กรอบของ element เทียบกับ view จาก layout (offsetLeft/Top) — ไม่ขึ้นกับการเลื่อนจอและไม่นับ transform ระหว่างลอยขึ้น (S19)
   * offsetParent ไม่ถึง view (เช่น sticky บน desktop) → ใช้ getBoundingClientRect เทียบกับ view แทน
   */
  function layoutBox(element) {
    let x = 0;
    let y = 0;
    let node = element;
    while (node && node !== view) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }
    if (node === view) return { x, y, width: element.offsetWidth, height: element.offsetHeight };
    const viewRect = view.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return { x: rect.left - viewRect.left, y: rect.top - viewRect.top, width: rect.width, height: rect.height };
  }
  /** กรอบของของขวัญหลัก (ไม่มี = หัวการ์ด) ณ ตอนที่ effect ของธีมเริ่ม — พลุและหัวใจวางรอบกรอบนี้ (S19) */
  const heroArea = () => layoutBox(bouquetUsable && bouquet.root.isConnected ? bouquet.image : (card.querySelector('.gift-view-head') || card));

  /** จุดกึ่งกลางของ element เทียบกับ view */
  function centerOf(element) {
    const viewRect = view.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return { x: rect.left - viewRect.left + rect.width / 2, y: rect.top - viewRect.top + rect.height / 2, rect, viewRect };
  }

  function settleBouquet() {
    if (!bouquet) return;
    bouquet.root.classList.remove('is-rising');
    bouquet.root.classList.add('is-settled'); // เริ่มแกว่งเบาๆ (CSS)
    if (settledOnce || !bouquetUsable || !bouquet.root.isConnected) return;
    settledOnce = true;
    const at = centerOf(bouquet.image);
    effectCleanups.push(runEffects(settleEffectNames, view, {
      reducedMotion: prefersReducedMotion(),
      color: bouquet.product.accent,
      area: { x: at.rect.left - at.viewRect.left, y: at.rect.top - at.viewRect.top, width: at.rect.width, height: at.rect.height }
    }));
  }

  function close(focusBox) {
    stopEffects();
    settledOnce = false;
    scope.clearTimeouts();
    phase = 'closed';
    envState = { settled: false, bouquet: false };
    view.classList.remove('is-box-out', 'has-bouquet', 'is-revealing', 'is-envelope-out');
    card.classList.remove('is-pending', 'is-letter-in');
    again.classList.remove('is-pending', 'is-fading-in');
    if (envelope) envelope.root.classList.remove('is-opening', 'is-letter-out', 'is-leaving');
    reply.close();
    reply.root.hidden = true;
    if (pager) pager.reset();
    if (album) album.reset();
    if (stickers) stickers.reset();
    if (signature) signature.reset();
    if (bouquet && bouquet.reset) bouquet.reset(); // เค้ก: จุดเทียนใหม่ (S19)
    if (bouquet) bouquet.root.classList.remove('is-rising', 'is-settled');
    if (bouquet) bouquet.root.classList.remove('is-pending');
    closedEl.removeAttribute('style'); // ล้างตำแหน่งที่ตรึงไว้ตอนช่วง exit / env-letter
    view.replaceChildren(closedEl);
    startAmbient();
    view.append(...closedExtras); // chip "เปิดเสียง" (S23) — อยู่เฉพาะตอนกล่องปิด
    onClosed();
    view.setAttribute('data-state', 'closed');
    if (focusBox) closedEl.focus();
  }

  // ---------- ซองจดหมาย ----------
  let envState = { settled: false, bouquet: false };

  /** ตรึง element ไว้ที่ตำแหน่งเดิม (absolute เทียบกับ view) ก่อน layout เปลี่ยน */
  function pin(element) {
    const viewRect = view.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    element.style.position = 'absolute';
    element.style.margin = '0';
    element.style.top = (rect.top - viewRect.top) + 'px';
    element.style.left = (rect.left - viewRect.left) + 'px';
    element.style.width = rect.width + 'px';
  }

  function openEnvelope() {
    cue(closedEl, 'envelope-open');
    closedExtras.forEach((node) => node.remove());
    view.setAttribute('data-state', 'opening');
    phase = 'env-open';
    if (prefersReducedMotion()) {
      const options = { reducedMotion: true };
      effectCleanups.push(runEffects(productEffectNames, view, options), runEffects(themeEffectNames, view, options));
      finish();
      return;
    }
    envelope.root.classList.add('is-opening'); // ตราเด้ง → ฝาปิดพับขึ้น → ฝาเปิดพับลง (CSS)
    scope.timeout(envelopeLetter, MOTION.sealPopMs + MOTION.flapOpenMs);
  }

  function envelopeLetter() {
    if (state() !== 'opening' || phase !== 'env-open') return;
    phase = 'env-letter';
    pin(envelope.root);
    view.classList.add('is-envelope-out');
    card.classList.add('is-pending');
    again.classList.add('is-pending');
    if (bouquetUsable) {
      view.classList.add('has-bouquet');
      bouquet.root.classList.add('is-pending');
      view.append(bouquet.root);
    }
    view.append(card, reply.root, again);
    envelope.root.classList.add('is-letter-out'); // จดหมายเลื่อนขึ้น (CSS)
    cue(view, 'letter-unfold');
    if (bouquetUsable) scope.timeout(envelopeBouquet, MOTION.letterSlideMs / 2);
    scope.timeout(envelopeSettle, MOTION.letterSlideMs);
  }

  // ช่อลอยขึ้นจากหลังจดหมาย (ซองอยู่ชั้นบนกว่าช่อ — ช่อโผล่จากปากซอง)
  function envelopeBouquet() {
    if (state() !== 'opening' || !phase.startsWith('env-')) return;
    const from = centerOf(envelope.sheet);
    const at = centerOf(bouquet.image);
    bouquet.root.classList.remove('is-pending');
    bouquet.root.style.setProperty('--bouquet-from-y', (from.y - at.y).toFixed(1) + 'px');
    bouquet.root.style.setProperty('--bouquet-from-x', (from.x - at.x).toFixed(1) + 'px');
    bouquet.root.classList.add('is-rising');
    effectCleanups.push(runEffects(productEffectNames, view, {
      reducedMotion: false,
      origin: { x: at.x, y: at.y - at.rect.height * 0.25 },
      spread: at.rect.width * 0.4,
      color: bouquet.product.accent
    }));
    scope.timeout(() => {
      envState.bouquet = true;
      settleBouquet(); // หยุด → ประกาย
      envelopeFinish();
    }, MOTION.bouquetRiseMs);
  }

  // จดหมายขยายเป็นการ์ด: การ์ดจริงเริ่มที่ตำแหน่ง/ขนาดของจดหมาย แล้วเลื่อนไปที่ของตัวเอง / ซองจางและเลื่อนลง
  function envelopeSettle() {
    if (state() !== 'opening' || phase !== 'env-letter') return;
    phase = 'env-settle';
    const from = envelope.sheet.getBoundingClientRect();
    const to = card.getBoundingClientRect();
    card.style.setProperty('--letter-from-x', (from.left - to.left).toFixed(1) + 'px');
    card.style.setProperty('--letter-from-y', (from.top - to.top).toFixed(1) + 'px');
    card.style.setProperty('--letter-from-s', (from.width / to.width).toFixed(4));
    card.classList.remove('is-pending');
    card.classList.add('is-letter-in');
    again.classList.remove('is-pending');
    again.classList.add('is-fading-in');
    envelope.root.classList.add('is-leaving');
    const envAt = centerOf(envelope.art);
    effectCleanups.push(runEffects(themeEffectNames, view, { reducedMotion: false, origin: { x: envAt.x, y: envAt.y }, area: heroArea() }));
    scope.timeout(() => {
      envState.settled = true;
      envelopeFinish();
    }, MOTION.letterSettleMs);
  }

  function envelopeFinish() {
    if (envState.settled && (envState.bouquet || !bouquetUsable)) finish();
  }

  function open() {
    if (state() !== 'closed') return; // กันกดซ้ำระหว่างแกะ
    if (envelope) {
      openEnvelope();
      return;
    }
    view.setAttribute('data-state', 'opening');
    cue(closedEl, 'box-open');
    closedExtras.forEach((node) => node.remove());
    phase = 'lid';
    if (prefersReducedMotion()) {
      // effect ตัดสินเองว่าจะแสดงอะไรเมื่อผู้ใช้ขอลดการเคลื่อนไหว (confetti และ petals = ไม่แสดง)
      const options = { reducedMotion: true };
      effectCleanups.push(runEffects(productEffectNames, view, options), runEffects(themeEffectNames, view, options));
      finish();
      return;
    }
    scope.timeout(exit, MOTION.shakeMs + MOTION.lidMs + MOTION.fallbackSlackMs); // เผื่อ animationend ไม่มา
  }

  // ช่วง exit: กล่องจางหาย — ถ้ามีช่อดอกไม้ ช่อลอยขึ้นจากปากกล่องไปยังตำแหน่งจริงเหนือการ์ด
  function exit() {
    if (state() !== 'opening' || phase !== 'lid') return;
    phase = 'exit';
    scope.clearTimeouts();

    // ตรึงกล่องไว้ที่เดิมก่อน layout เปลี่ยน ไม่อย่างนั้นกล่องจะกระโดด
    const boxAt = centerOf(box.art);
    boxCenter = { x: boxAt.x, y: boxAt.y };
    const mouthY = boxAt.rect.top + boxAt.rect.height * BOX_MOUTH;
    const boxRect = box.root.getBoundingClientRect();
    box.root.style.position = 'absolute';
    box.root.style.margin = '0';
    box.root.style.top = (boxRect.top - boxAt.viewRect.top) + 'px';
    box.root.style.left = (boxRect.left - boxAt.viewRect.left) + 'px';
    box.root.style.width = boxRect.width + 'px';

    // การ์ดเข้า DOM แบบมองไม่เห็น เพื่อจองพื้นที่ — จะปรากฏในช่วง reveal หลังกล่องหายสนิทแล้ว
    const withBouquet = bouquetUsable;
    card.classList.add('is-pending');
    again.classList.add('is-pending');
    view.classList.add('is-box-out');
    if (withBouquet) {
      view.classList.add('has-bouquet');
      view.append(bouquet.root);
    }
    view.append(card, reply.root, again);

    if (!withBouquet) {
      scope.timeout(reveal, MOTION.boxOutMs + MOTION.fallbackSlackMs); // เผื่อ animationend ไม่มา
      return;
    }

    // ช่อเริ่มจากปากกล่อง (ย่อ 60%) แล้วลอยขึ้นไปยังตำแหน่งจริง
    const bouquetAt = centerOf(bouquet.image);
    bouquet.root.style.setProperty('--bouquet-from-y', (mouthY - (bouquetAt.rect.top + bouquetAt.rect.height / 2)).toFixed(1) + 'px');
    bouquet.root.style.setProperty('--bouquet-from-x', (boxAt.x - bouquetAt.x).toFixed(1) + 'px'); // จอแนวนอน: ช่ออยู่คนละคอลัมน์กับกล่อง
    bouquet.root.classList.add('is-rising');
    effectCleanups.push(runEffects(productEffectNames, view, {
      reducedMotion: false,
      origin: { x: bouquetAt.x, y: bouquetAt.y - bouquetAt.rect.height * 0.25 }, // แนวดอกไม้ ส่วนบนของช่อ
      spread: bouquetAt.rect.width * 0.4,
      color: bouquet.product.accent
    }));
    scope.timeout(reveal, MOTION.bouquetRiseMs + MOTION.fallbackSlackMs); // เผื่อ animationend ไม่มา
  }

  // ช่วง reveal: กล่องหายสนิทแล้ว → การ์ดขึ้น
  function reveal() {
    if (state() !== 'opening' || phase !== 'exit') return;
    phase = 'reveal';
    scope.clearTimeouts();
    box.root.remove();
    view.classList.remove('is-box-out');
    settleBouquet();
    card.classList.remove('is-pending');
    again.classList.remove('is-pending');
    view.classList.add('is-revealing');
    effectCleanups.push(runEffects(themeEffectNames, view, { reducedMotion: false, origin: boxCenter || undefined, area: heroArea() }));
    scope.timeout(finish, MOTION.revealMs + MOTION.fallbackSlackMs); // เผื่อ animationend ไม่มา
  }

  function finish() {
    if (state() !== 'opening') return;
    phase = 'done';
    scope.clearTimeouts();
    view.classList.remove('is-box-out', 'is-revealing', 'is-envelope-out');
    card.classList.remove('is-pending', 'is-letter-in');
    again.classList.remove('is-pending', 'is-fading-in');
    if (bouquet) bouquet.root.classList.remove('is-pending');
    // ถอดเฉพาะกล่อง/ซอง — ไม่ใช้ replaceChildren เพราะ effect ที่ยังเล่นอยู่ต้องอยู่ต่อ
    closedEl.remove();
    if (!card.isConnected) { // มาทางลัด (reduced motion): ยังไม่ผ่านช่วง exit
      if (bouquetUsable) {
        view.classList.add('has-bouquet');
        view.append(bouquet.root);
      }
      view.append(card, reply.root, again);
    }
    settleBouquet();
    view.setAttribute('data-state', 'open');
    if (footer) view.append(footer);
    onOpened();
    if (!pager) reachEnd(); // หน้าเดียว: อ่านถึงหน้าสุดท้ายแล้ว
    if (stickers) {
      stickers.place(view);
      stickers.observe(view);
      stickers.play(prefersReducedMotion());
    }
    title.focus();
  }

  scope.on(closedEl, 'click', open);
  scope.on(box.lid, 'animationend', (event) => {
    if (event.target === box.lid && event.animationName === 'gift-lid-off') exit();
  });
  scope.on(box.root, 'animationend', (event) => {
    // ไม่มีช่อดอกไม้: กล่องจางจบ = เริ่มช่วง reveal (ถ้ามีช่อ รอให้ช่อลอยถึงที่ก่อน)
    if (event.target === box.root && event.animationName === 'gift-box-out' && !view.classList.contains('has-bouquet')) reveal();
  });
  if (bouquet) {
    scope.on(bouquet.root, 'animationend', (event) => {
      if (event.target === bouquet.root && event.animationName === 'gift-bouquet-rise') reveal();
    });
  }
  scope.on(card, 'animationend', (event) => {
    if (event.target === card && event.animationName === 'gift-card-in') finish();
  });
  scope.on(again, 'click', () => close(true));
  if (pager) {
    scope.on(document, 'keydown', (event) => {
      if (event.defaultPrevented) return; // อัลบั้มรูปจัดการลูกศรไปแล้ว (S17)
      if (state() !== 'open' || reply.isOpen() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = /** @type {Element} */ (event.target);
      if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (pager.handleKey(event)) event.preventDefault();
    });
  }

  close(false);
  return { view, focusBox: () => closedEl.focus({ preventScroll: true }), open };
}

/**
 * เสียง (S23): ปุ่ม + การปลดล็อก AudioContext ตอนแตะครั้งแรก + แปลง cue เป็นเสียง (จุดเดียว) + หยุดทุกเสียงตอน unmount
 * @param {any} audio services/audio.js (null = ไม่มีเสียง)
 * @param {HTMLElement} container
 * @param {string} theme
 * @param {ReturnType<typeof createScope>} view
 * @returns {null | ReturnType<typeof buildSoundControls>}
 */
export function setupSound(audio, container, theme, view) {
  if (!audio) return null;
  const controls = buildSoundControls({ audio, scope: view, theme });
  // capture: ปลดล็อกก่อนที่ตัวจัดการของปุ่ม (เช่น กล่อง) จะส่ง cue — เสียงแรกจึงดังได้ทันที
  const unlock = () => { audio.unlock(); };
  view.on(container, 'pointerdown', unlock, { capture: true });
  view.on(container, 'keydown', unlock, { capture: true });
  view.on(container, CUE_EVENT, (event) => {
    const sound = SOUND_CUES[event.detail && event.detail.name];
    if (sound) audio.play(sound);
  });
  view.onDispose(() => audio.stopAll());
  return controls;
}

/** กล่อง (buildGiftBox) หรือซองที่ถอดรหัสทุกชั้นแล้ว — ซองโหลดไม่ได้ = กล่อง (เหมือนขั้นแกะปกติ) / null = unmount ระหว่างรอ */
export async function buildClosed(gift, view) {
  const names = { recipientName: gift.recipient.name, senderName: gift.sender.name };
  const packaging = packagingOf(gift);
  const part = packaging.type === PackagingType.Envelope ? getPart('envelope', packaging.envelopeId) : null;
  if (part) {
    const envelope = buildEnvelope(part, names);
    if (await decodeEnvelope(envelope).then(() => true, () => false)) return view.disposed ? null : envelope;
  }
  return view.disposed ? null : buildGiftBox(names);
}

/**
 * หน้าล็อกก่อนถึงเวลาเปิด (S22) — resolve(true) เมื่อถึงเวลาหรือกด "ข้ามเวลา" / resolve(false) เมื่อ unmount
 * ใช้ซองถ้าถอดรหัสภาพได้ ไม่เช่นนั้นกล่อง (เหมือนขั้นปกติ) / ambient ของธีม (หิมะ) เล่นระหว่างรอด้วย
 * @param {{ bar?: (finish: () => void) => HTMLElement[], now?: () => number }} [options]
 *   bar = แถบตัวอย่าง (มีปุ่ม "ข้ามเวลา" ที่เรียก finish) / now = นาฬิกา (D4 หน้าผู้รับ: เวลา server)
 */
export function showLocked(container, gift, openAt, view, sound, { bar = () => [], now } = {}) {
  return new Promise((resolve) => {
    view.onDispose(() => resolve(false));
    (async () => {
      const closed = await buildClosed(gift, view);
      if (!closed) return;
      let done = false;
      let stopAmbient = () => {};
      const finish = () => {
        if (done) return;
        done = true;
        locked.stop();
        stopAmbient();
        resolve(true);
      };
      const locked = buildLockedGift({ gift, openAt, closed, scope: view, reducedMotion: prefersReducedMotion, onDone: finish, ...(now ? { now } : {}) });
      if (sound) locked.root.querySelector('.gift-locked').append(sound.chip());
      container.replaceChildren(...bar(finish), ...(sound ? [sound.corner] : []), locked.root);
      stopAmbient = runEffects(getTheme(gift.theme).ambient || [], locked.root, { reducedMotion: prefersReducedMotion() });
      view.onDispose(() => { locked.stop(); stopAmbient(); });
      locked.start();
      if (!done) locked.button.focus();
    })();
  });
}

/** เพิ่งปลดล็อก: ป้ายกุญแจหาย + ประกาย + "ถึงเวลาแล้ว แตะเพื่อแกะ" (reduced motion = ไม่มีป้ายและประกาย) */
export function celebrateUnlock(unwrapView, view) {
  const art = unwrapView.querySelector('.gift-box, .env-art');
  const hint = unwrapView.querySelector('.gift-box-hint');
  if (hint) hint.textContent = t('gift.unlocked');
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  unwrapView.append(live);
  view.timeout(() => { live.textContent = t('gift.unlocked'); }, 0);
  if (!art || prefersReducedMotion()) return;
  const badge = buildLockBadge('is-unlocking');
  art.appendChild(badge);
  view.timeout(() => badge.remove(), MOTION.sparkleMs + MOTION.fallbackSlackMs);
  const viewRect = unwrapView.getBoundingClientRect();
  const rect = art.getBoundingClientRect();
  const stop = runEffects(['sparkle'], unwrapView, { reducedMotion: false, area: { x: rect.left - viewRect.left, y: rect.top - viewRect.top, width: rect.width, height: rect.height } });
  view.onDispose(stop);
}

/**
 * เนื้อหาพร้อมแกะ: สร้างการ์ด/ของขวัญหลัก + ถอดรหัสภาพสำคัญก่อนแสดง (แตะได้เมื่อพร้อมแล้วเท่านั้น): ชั้นของซอง + ภาพดอกไม้ตัวหลัก
 * - นานเกิน config.MOTION.loadingDelayMs → onSlow() (หน้าจอ "กำลังเตรียมของขวัญ…") — เร็วกว่านั้นไม่แสดง กันกะพริบ
 * - ซองพัง → ใช้กล่อง + การ์ดแบบเดิม / ดอกไม้พัง → ไม่มีช่อ (ป้ายในการ์ดยังอยู่) — ไม่มีรูปแตกทั้งสองกรณี
 * @param {object} gift
 * @param {ReturnType<typeof createScope>} view
 * @param {{ urls: Map<string, string>, sizes: Map<string, { width: number, height: number }>, onSlow?: (() => void) | null }} assets
 * @returns {Promise<{ content: ReturnType<typeof buildGiftContent>, envelope: ReturnType<typeof buildEnvelope> | null } | null>} null = unmount ระหว่างรอ
 */
export async function prepareGift(gift, view, { urls, sizes, onSlow = null }) {
  const packaging = packagingOf(gift);
  const part = packaging.type === PackagingType.Envelope ? getPart('envelope', packaging.envelopeId) : null;
  let envelope = part ? buildEnvelope(part, { recipientName: gift.recipient.name, senderName: gift.sender.name }) : null;
  const build = () => buildGiftContent(gift, {
    resolveAssetUrl: (assetId) => urls.get(assetId) || null,
    resolveAssetSize: (assetId) => sizes.get(assetId) || null,
    letter: envelope ? { image: part.sheet, material: part.material, ink: part.ink, fixedTextSafe: !!part.fixedTextSafe } : null,
    scope: view,
    reducedMotion: prefersReducedMotion
  });
  let content = build();
  const ok = (promise) => promise.then(() => true, () => false);
  const cancelLoading = onSlow ? view.timeout(onSlow, MOTION.loadingDelayMs) : () => {};
  const [envelopeOk, bouquetOk] = await Promise.all([
    envelope ? ok(decodeEnvelope(envelope)) : Promise.resolve(false),
    content.bouquet ? ok(content.bouquet.decode()) : Promise.resolve(false)
  ]);
  cancelLoading();
  if (view.disposed) return null;
  if (envelope && !envelopeOk) {
    envelope = null;
    content = build(); // การ์ดแบบเดิม (ไม่ใช้ภาพจดหมายที่โหลดไม่ได้) — ภาพดอกไม้ถอดรหัสแล้ว ใช้ซ้ำได้ทันที
  }
  if (!bouquetOk) content.bouquet = null;
  return { content, envelope };
}

/**
 * @param {Object} deps
 * @param {import('../../services/storage/index.js').StorageService} deps.storage
 * @param {boolean} [deps.preview] โหมดตัวอย่างของผู้สร้าง (ค่าเริ่มต้น): แถบ "ตัวอย่างฝั่งผู้รับ" + ปุ่ม "ข้ามเวลา" ของของขวัญที่ตั้งเวลาไว้
 *   / false = ไม่มีแถบ จึงข้ามเวลาไม่ได้ (หน้าผู้รับจริงจากลิงก์ลับอยู่ที่ views/receive.js — D4)
 * @param {any} [deps.audio]
 * @param {import('../components/share-sheet.js').SharingUi | null} [deps.sharing] (D4) ปุ่ม "ส่งลิงก์ให้ผู้รับ" บนแถบตัวอย่าง — null = ไม่มีปุ่ม (ไม่มีระบบบัญชี)
 * @param {{ show(message: string): void } | null} [deps.toast]
 * @returns {import('../router.js').View}
 */
export function createGiftView({ storage, preview = true, audio = null, sharing = null, toast = null }) {
  let scope = null;
  let giftId = null;
  const onShare = sharing && toast ? (opener) => openShare({ scope, sharing, giftId, opener, toast }) : null;
  const bar = (options = {}) => (preview ? [buildPreviewBar({ ...options, scope: options.scope || scope, onShare })] : []);

  async function load(container, id, view) {
    // ซ่อน topbar ไว้ก่อนเลย กันกะพริบระหว่างรออ่านข้อมูล — ถ้าไม่พบค่อยคืน
    document.body.classList.add(VIEW_BODY_CLASS);
    view.onDispose(() => document.body.classList.remove(VIEW_BODY_CLASS));

    let gift = null;
    try {
      gift = await storage.gifts.get(id);
    } catch (err) {
      if (view.disposed) return;
      document.body.classList.remove(VIEW_BODY_CLASS);
      // D3: ออฟไลน์ / server ล่ม (ของขวัญในบัญชี) → ปุ่ม "ลองใหม่" โหลดชิ้นเดิมอีกครั้ง
      container.replaceChildren(isAppError(err) ? buildLoadError(err, { scope: view, onRetry: () => load(container, id, view) }) : buildNotFound());
      return;
    }
    if (view.disposed) return;
    if (!gift) {
      document.body.classList.remove(VIEW_BODY_CLASS);
      container.replaceChildren(buildNotFound());
      return;
    }

    // ตั้งเวลาเปิด (S22): ยังไม่ถึงเวลา → หน้าล็อก — เนื้อหา (ข้อความ รูป) ยังไม่ถูกโหลดหรือสร้างจนกว่าจะปลดล็อก
    const sound = setupSound(audio, container, gift.theme, view);
    const openAt = openAtOf(gift);
    let fromLock = false;
    if (openAt !== null && Date.now() < openAt) {
      const unlocked = await showLocked(container, gift, openAt, view, sound, { bar: (finish) => bar({ scope: view, onSkip: finish }) });
      if (view.disposed || !unlocked) return;
      fromLock = true;
    }

    // โหลดรูปเป็น object URL — revoke ทุกตัวตอน unmount
    /** @type {Map<string, string>} */
    const urls = new Map();
    /** @type {Map<string, { width: number, height: number }>} */
    const sizes = new Map();
    view.onDispose(() => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    });
    for (const block of gift.blocks) {
      if (block.type !== BlockType.Photo || urls.has(block.assetId)) continue;
      try {
        const asset = await storage.assets.get(block.assetId);
        if (view.disposed) return;
        if (asset) {
          urls.set(block.assetId, URL.createObjectURL(asset.blob));
          sizes.set(block.assetId, { width: asset.width, height: asset.height });
        }
      } catch {
        if (view.disposed) return; // อ่านรูปไม่ได้ → แสดงแบบไม่มีรูป
      }
    }

    // เพิ่งปลดล็อก (S22): หน้าล็อกค้างไว้ระหว่างเตรียม แทน "กำลังเตรียมของขวัญ…" (ไม่กะพริบเป็นหน้าอื่นก่อนกล่องที่แตะได้)
    const prepared = await prepareGift(gift, view, {
      urls, sizes,
      onSlow: fromLock ? null : () => container.replaceChildren(...bar(), buildLoading(gift.theme))
    });
    if (!prepared) return;
    const { content, envelope } = prepared;

    const track = musicTrackFor(gift);
    const unwrap = createUnwrap(gift, content, view, envelope, {
      closedExtras: sound ? [sound.chip()] : [],
      onOpened: () => { if (audio && track) audio.startMusic(MUSIC_TRACKS[track].src); }, // เพลง (ถ้ามีไฟล์) หลังแกะเสร็จ
      onClosed: () => { if (audio) audio.stopMusic(); }
    });
    container.replaceChildren(...bar(), ...(sound ? [sound.corner] : []), unwrap.view);
    if (fromLock) celebrateUnlock(unwrap.view, view);
    unwrap.focusBox(); // ปลดล็อกแล้ว: หน้าล็อกทั้งหน้าถูกแทนที่ — focus เดิม (กล่องล็อก / ปุ่มข้ามเวลา) ย้ายมาที่กล่องที่แตะได้ // ปุ่มกล่องคือสิ่งเดียวที่ทำได้ในหน้านี้ — screen reader อ่านชื่อผู้รับ/ผู้ส่งทันที
  }

  return {
    mount(container, params) {
      scope = createScope();
      giftId = params.id;
      load(container, params.id, scope);
    },
    unmount() {
      if (scope) scope.dispose();
    }
  };
}
