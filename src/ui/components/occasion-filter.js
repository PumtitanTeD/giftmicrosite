/* occasion-filter.js — แถบ chip กรองตามโอกาส ("ทั้งหมด" + โอกาสชุดเดียวกับเทมเพลต) ใช้ร่วมกันโดยตัวเลือกช่อดอกไม้และหน้าภาษาดอกไม้
 * - radio จริง (ลูกศรใช้ได้) / ค่าเริ่มต้น "ทั้งหมด" / เลื่อนแนวนอนได้เฉพาะในแถบ (หน้าไม่เลื่อน)
 * - ไม่มี scrollbar / ขอบจาง / chip ที่เลือกเลื่อนเข้ามาให้เห็นเอง / วัดใหม่เมื่อขนาดเปลี่ยน: scroll-strip.js (S20 ใช้ร่วมกับแท็บของขวัญหลัก)
 * เมื่อค่าเปลี่ยน แถบส่ง event "change" ของ radio ตามปกติ — ผู้ใช้ฟังที่ root หรือที่กล่องที่ครอบอยู่
 */
import { OCCASIONS } from '../../content/templates.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { attachScrollStrip } from './scroll-strip.js';

const ALL = ''; // ค่า value ของ chip "ทั้งหมด"

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {string} config.name name ของ radio (ไม่ซ้ำกันในหน้าเดียวกัน)
 * @returns {{ root: HTMLElement, value(): string | null }} value คืน id โอกาส หรือ null = ทั้งหมด
 */
export function buildOccasionFilter({ scope, name }) {
  const radios = [ALL, ...OCCASIONS.map((occasion) => occasion.id)].map((value) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio', name, value, class: 'visually-hidden', checked: value === ALL
  })));
  const root = el('div', { class: 'occasion-filter', role: 'radiogroup', 'aria-label': t('create.flowersFilter') },
    radios.map((radio) => el('label', { class: 'occasion-chip' }, [
      radio,
      el('span', { text: radio.value === ALL ? t('create.flowersAll') : t(`occasion.${radio.value}.name`) })
    ])));

  const checked = () => radios.find((radio) => radio.checked) || radios[0];
  attachScrollStrip({ root, scope, checked: () => checked().parentElement });

  return { root, value: () => checked().value || null };
}
