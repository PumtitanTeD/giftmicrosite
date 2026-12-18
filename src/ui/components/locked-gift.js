/* locked-gift.js — หน้าผู้รับก่อนถึงเวลาเปิด (S22)
 *
 * - กล่องหรือซองแบบปิด สีจางลงเล็กน้อย + ป้ายกุญแจ / ป้าย "ถึง/จาก" เดิม
 * - "เปิดได้ในอีก" + นับถอยหลัง "{d} วัน {hh}:{mm}:{ss}" (ไม่ถึง 1 วันไม่แสดงวัน) — countdown.js คำนวณจาก Date.now ทุก tick
 *   กลับมาที่แท็บ (visibilitychange) = คำนวณใหม่ทันที / unmount = scope ยกเลิก timer และ listener
 * - "เปิดได้ {วันที่} เวลา {เวลา} น." ตามเวลาเครื่องของผู้ดู (วันที่รูปแบบเดิมของแอป — พ.ศ.)
 * - live region: ประกาศเวลาที่เหลือทุก 1 นาที (ตัวเลขบนจอ aria-hidden เพราะเปลี่ยนทุกวินาที) / แตะก่อนเวลา → "ยังไม่ถึงเวลา รออีกนิดนะ"
 * - แตะกล่อง/ซอง → สั่นเบาๆ (reduced motion = ไม่สั่น) ไม่แกะ
 * - ไม่มีเนื้อหาของขวัญ (ข้อความ รูป ของขวัญหลัก) ในส่วนนี้เลย — view.js สร้างเนื้อหาหลังปลดล็อกเท่านั้น
 */
import { MOTION } from '../../config.js';
import { t } from '../../i18n/th.js';
import { cue } from '../cue.js';
import { el } from '../dom.js';
import { formatDate, formatTime } from '../format.js';
import { createCountdown } from './countdown.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const pad = (n) => String(n).padStart(2, '0');

/** ป้ายกุญแจ (ของตกแต่ง — aria-hidden) */
export function buildLockBadge(extraClass = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) svg.setAttribute(key, value);
  const shackle = document.createElementNS(SVG_NS, 'path');
  shackle.setAttribute('d', 'M7 11V8a5 5 0 0 1 10 0v3');
  const body = document.createElementNS(SVG_NS, 'rect');
  for (const [key, value] of Object.entries({ x: '4.5', y: '11', width: '15', height: '10', rx: '2.5' })) body.setAttribute(key, value);
  const hole = document.createElementNS(SVG_NS, 'path');
  hole.setAttribute('d', 'M12 15v2');
  svg.append(shackle, body, hole);
  return el('span', { class: ('gift-lock ' + extraClass).trim(), 'aria-hidden': 'true' }, [svg]);
}

/** ข้อความนับถอยหลังบนจอ */
export function countdownText(state) {
  const time = { hh: pad(state.hours), mm: pad(state.minutes), ss: pad(state.seconds) };
  return state.days > 0 ? t('gift.countdownDays', { d: state.days, ...time }) : t('gift.countdown', time);
}

/** ข้อความสำหรับ screen reader (ทุก 1 นาที) เช่น "เปิดได้ในอีก 2 วัน 3 ชั่วโมง 5 นาที" */
export function countdownSpeech(state) {
  const minutesLeft = state.totalMinutes;
  const days = Math.floor(minutesLeft / 1440);
  const hours = Math.floor(minutesLeft / 60) % 24;
  const minutes = minutesLeft % 60;
  const parts = [
    days ? t('gift.lockedLiveDays', { n: days }) : '',
    hours ? t('gift.lockedLiveHours', { n: hours }) : '',
    minutes ? t('gift.lockedLiveMinutes', { n: minutes }) : ''
  ].filter(Boolean);
  return t('gift.lockedLive', { left: parts.join(' ') });
}

/**
 * @param {Object} config
 * @param {import('../../core/gift.js').Gift} config.gift
 * @param {number} config.openAt ms
 * @param {{ root: HTMLElement, art: HTMLElement }} config.closed กล่อง (buildGiftBox) หรือซอง (buildEnvelope) ที่ถอดรหัสแล้ว
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {() => boolean} config.reducedMotion
 * @param {() => void} config.onDone ถึงเวลาแล้ว
 * @param {() => number} [config.now]
 * @returns {{ root: HTMLElement, button: HTMLElement, start(): void, stop(): void }}
 */
export function buildLockedGift({ gift, openAt, closed, scope, reducedMotion, onDone, now = () => Date.now() }) {
  const atId = 'locked-at';
  closed.root.setAttribute('aria-label', t('gift.lockedLabel', { to: gift.recipient.name, from: gift.sender.name }));
  closed.root.setAttribute('aria-describedby', atId);
  closed.art.appendChild(buildLockBadge());
  const timer = el('p', { class: 'gift-countdown', role: 'timer', 'aria-hidden': 'true' });
  const live = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const panel = el('div', { class: 'gift-locked' }, [
    el('p', { class: 'gift-locked-in', text: t('gift.lockedIn') }),
    timer,
    el('p', { id: atId, class: 'gift-locked-at', text: t('gift.lockedAt', { date: formatDate(new Date(openAt).toISOString()), time: formatTime(openAt) }) }),
    live
  ]);
  const root = el('article', { class: 'gift-view is-locked', 'data-theme': gift.theme, 'data-state': 'closed' }, [closed.root, panel]);

  const clock = createCountdown({
    openAt,
    now,
    setTimer: (fn, ms) => scope.timeout(fn, ms),
    onTick: (state) => { timer.textContent = countdownText(state); },
    onMinute: (state) => { live.textContent = countdownSpeech(state); },
    onDone
  });

  // แตะก่อนเวลา: สั่นเบาๆ + ข้อความ (ตั้งค่าใหม่ทุกครั้งให้ screen reader อ่านซ้ำได้)
  let cancelShake = () => {};
  scope.on(closed.root, 'click', () => {
    cue(closed.root, 'locked-tap');
    live.textContent = '';
    scope.timeout(() => { live.textContent = t('gift.lockedTap'); }, 0);
    if (reducedMotion()) return;
    cancelShake();
    closed.root.classList.remove('is-denied');
    void closed.root.offsetWidth; // เริ่ม animation ใหม่
    closed.root.classList.add('is-denied');
    cancelShake = scope.timeout(() => closed.root.classList.remove('is-denied'), MOTION.lockedShakeMs + MOTION.fallbackSlackMs);
  });
  scope.on(document, 'visibilitychange', () => { if (!document.hidden) clock.refresh(); });

  return { root, button: closed.root, start: () => clock.start(), stop: () => clock.stop() };
}
