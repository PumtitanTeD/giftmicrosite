/* update-banner.js — แถบ "มีเว็บเวอร์ชันใหม่ แตะเพื่อโหลดใหม่" (D1)
 * แสดงเมื่อ FEATURES.cloud = true และ version.json บอกว่าเว็บที่เปิดอยู่เก่ากว่า (core/version.js evaluateVersion)
 * อยู่ตลอดอายุของหน้า (ไม่ใช่ view) จึงไม่ต้องลงผ่าน scope — main.js สร้างครั้งเดียว
 * ทั้งแถบเป็นปุ่มเดียว (เป้าแตะเต็มความกว้าง ≥ 44px) / role=status ให้ screen reader อ่านเมื่อแถบโผล่
 */
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

/**
 * @param {{ onReload: () => void }} config
 * @returns {HTMLElement}
 */
export function buildUpdateBanner({ onReload }) {
  const button = el('button', { type: 'button', class: 'update-banner-btn', text: t('update.banner') });
  button.addEventListener('click', () => onReload());
  return el('div', { class: 'update-banner', role: 'status' }, [button]);
}
