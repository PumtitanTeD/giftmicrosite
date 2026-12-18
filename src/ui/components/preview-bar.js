/* preview-bar.js — แถบเครื่องมือของผู้สร้าง
 * อยู่นอกตัวของขวัญเสมอ ผู้รับจริงจะไม่เห็นส่วนนี้ (หน้าผู้รับจากลิงก์ลับ views/receive.js ไม่มีแถบนี้ — D4)
 * - onSkip (S22): ของขวัญที่ยังไม่ถึงเวลาเปิด → ปุ่ม "ข้ามเวลา" ดูแบบปลดล็อกได้โดยไม่เปลี่ยนข้อมูล (จำในหน้าเท่านั้น — reload แล้วกลับมาล็อก)
 * - onShare (D4): ปุ่ม "ส่งลิงก์ให้ผู้รับ" — main.js ตัดสินว่าจะเปิดแผ่นส่งลิงก์หรือแผ่นเข้าสู่ระบบ / ไม่ส่ง = ไม่มีปุ่ม (ไม่มีระบบบัญชี)
 */
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { Href } from '../router.js';

/**
 * @param {{ onSkip?: () => void, onShare?: ((opener: HTMLElement) => void) | null, scope?: ReturnType<typeof import('../dom.js').createScope> }} [options]
 */
export function buildPreviewBar({ onSkip, onShare, scope } = {}) {
  const skip = onSkip && scope ? el('button', { type: 'button', class: 'preview-bar-skip', text: t('preview.skipTime') }) : null;
  if (skip) scope.on(skip, 'click', onSkip);
  const share = onShare && scope ? el('button', { type: 'button', class: 'preview-bar-share', text: t('share.open') }) : null;
  if (share) scope.on(share, 'click', () => onShare(share));
  return el('nav', { class: 'preview-bar', 'aria-label': t('preview.navLabel') }, [
    el('span', { class: 'preview-bar-label', text: t('preview.label') }),
    skip,
    share,
    el('a', { href: Href.home, class: 'preview-bar-back', text: t('common.back') })
  ]);
}
