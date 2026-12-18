/* gift-box.js — กล่องของขวัญ
 * ตัวกล่องวาดด้วย CSS ล้วน (styles/unwrap.css) สีจาก --gift-box / --gift-ribbon ของธีมที่ครอบอยู่
 * - buildGiftBoxArt(): ตัวกล่องอย่างเดียว (ใช้ซ้ำในตัวเลือกธีม)
 * - buildGiftBox(): กล่อง + ป้าย = ปุ่มเดียว สำหรับหน้าผู้รับ
 */
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

/**
 * @param {{ mini?: boolean }} [options] mini = ขนาดเล็กแบบนิ่ง
 * @returns {{ root: HTMLElement, lid: HTMLElement }}
 */
export function buildGiftBoxArt({ mini = false } = {}) {
  const lid = el('span', { class: 'gift-box-lid' }, [
    el('span', { class: 'gift-box-bow' })
  ]);
  const root = el('span', { class: mini ? 'gift-box gift-box-mini' : 'gift-box', 'aria-hidden': 'true' }, [
    el('span', { class: 'gift-box-inner' }, [
      el('span', { class: 'gift-box-body' }),
      lid
    ])
  ]);
  return { root, lid };
}

/**
 * @param {{ recipientName: string, senderName: string }} names
 * @returns {{ root: HTMLButtonElement, art: HTMLElement, lid: HTMLElement }}
 */
export function buildGiftBox({ recipientName, senderName }) {
  const art = buildGiftBoxArt();
  const root = el('button', {
    type: 'button',
    class: 'gift-box-btn',
    'aria-label': t('unwrap.buttonLabel', { to: recipientName, from: senderName })
  }, [
    art.root,
    el('span', { class: 'gift-box-label' }, [
      el('span', { class: 'gift-box-to', text: t('unwrap.to', { to: recipientName }) }),
      el('span', { class: 'gift-box-from', text: t('unwrap.from', { from: senderName }) }),
      el('span', { class: 'gift-box-hint', text: t('unwrap.hint') })
    ])
  ]);
  return { root: /** @type {HTMLButtonElement} */ (root), art: art.root, lid: art.lid };
}
