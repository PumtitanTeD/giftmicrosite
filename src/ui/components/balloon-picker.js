/* balloon-picker.js — ส่วน "ลูกโป่ง" ใต้ "เลือกของขวัญ" ของหน้าสร้าง/แก้ไข (S20 ของเสริม — ไม่นับเป็นของขวัญหลัก)
 * - การ์ดแบบ checkbox 5 สี (แดง / ชมพู / ทอง / ฟ้า / หัวใจแดง) เลือกได้หลายสี — ไม่เลือกเลย = ไม่มีลูกโป่ง
 * - checkbox จริงซ่อนแบบ visually-hidden (Tab ทีละตัว / Space สลับ) การ์ดใช้หน้าตาเดียวกับ choice-cards.js
 * - ภาพในการ์ดครอปเฉพาะตัวลูกโป่ง (styles/components.css .balloon-media) / lazy
 * getValue() คืนสีที่เลือกตามลำดับ BALLOON_COLORS หรือ null เมื่อไม่เลือก (รูปแบบ input.balloons ของ createGift)
 */
import { balloonPartId } from '../../core/compose.js';
import { BALLOON_COLORS } from '../../core/gift.js';
import { getPart } from '../../core/parts.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { partName } from '../format.js';

let pickerCount = 0; // id ของคำใบ้ไม่ซ้ำ

/**
 * @param {{ initial?: readonly string[] | null }} [config] สีเดิม (หน้าแก้ไข) — สีที่ไม่รู้จักถูกข้าม
 * @returns {{ root: HTMLFieldSetElement, getValue(): string[] | null }}
 */
export function buildBalloonPicker({ initial = null } = {}) {
  const chosen = new Set(Array.isArray(initial) ? initial : []);
  const colors = BALLOON_COLORS.filter((color) => getPart('balloon', balloonPartId(color)));
  const inputs = colors.map((color) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'checkbox', name: 'balloons', value: color, class: 'visually-hidden', checked: chosen.has(color)
  })));
  const hintId = 'balloon-hint-' + (++pickerCount);
  const cards = colors.map((color, i) => {
    const part = getPart('balloon', balloonPartId(color));
    return el('label', { class: 'choice-option' }, [
      inputs[i],
      el('span', { class: 'choice-card' }, [
        el('img', { class: 'choice-media balloon-media', src: part.image, width: part.width, height: part.height, alt: '', loading: 'lazy', decoding: 'async' }),
        el('span', { class: 'choice-title', text: partName('balloon', color) }),
        el('span', { class: 'choice-check', 'aria-hidden': 'true', text: '✓' })
      ])
    ]);
  });
  const root = /** @type {HTMLFieldSetElement} */ (el('fieldset', { class: 'choice-group balloon-picker', 'aria-describedby': hintId }, [
    el('legend', { text: t('create.balloons') }),
    el('p', { id: hintId, class: 'choice-hint muted small', text: t('create.balloonsHint') }),
    el('div', { class: 'choice-options' }, cards)
  ]));
  return {
    root,
    getValue() {
      const picked = inputs.filter((input) => input.checked).map((input) => input.value);
      return picked.length ? picked : null;
    }
  };
}
