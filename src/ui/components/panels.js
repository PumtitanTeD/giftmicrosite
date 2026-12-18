/* panels.js — แผงข้อความเต็มหน้า: ไม่พบของขวัญ / เปิดข้อมูลไม่ได้ */
import { ErrorCode, isAppError } from '../../core/errors.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { errorText } from '../format.js';
import { Href } from '../router.js';

export function buildNotFound() {
  return el('section', { class: 'panel not-found' }, [
    el('div', { class: 'empty-icon', 'aria-hidden': 'true', text: '🔍' }),
    el('h1', { text: t('gift.notFoundTitle') }),
    el('p', { class: 'muted', text: t('gift.notFoundText') }),
    el('a', { href: Href.home, class: 'btn btn-primary', text: t('gift.notFoundAction') })
  ]);
}

/**
 * @param {unknown} err error จาก storage — แสดงเป็นข้อความไทยเสมอ
 * @param {{ scope?: any, onRetry?: () => void, onSignIn?: () => void }} [actions] (D3) ปุ่มใต้ข้อความ — ลง listener ผ่าน scope ของ view
 *   session หมดอายุ (cloud/auth) + มี onSignIn = ปุ่ม "เข้าสู่ระบบ" / อย่างอื่น + มี onRetry = ปุ่ม "ลองใหม่"
 */
export function buildLoadError(err, { scope, onRetry, onSignIn } = {}) {
  const signIn = isAppError(err, ErrorCode.CloudAuth) && onSignIn;
  const handler = signIn ? onSignIn : onRetry;
  const action = scope && handler
    ? el('button', { type: 'button', class: 'btn btn-primary', text: t(signIn ? 'account.signIn' : 'common.retry') })
    : null;
  if (action) scope.on(action, 'click', handler);
  return el('section', { class: 'panel' }, [
    el('h1', { text: t('home.loadFailed') }),
    el('p', { class: 'muted', text: errorText(err) }),
    action
  ]);
}

/**
 * หน้าผู้รับระหว่างถอดรหัสภาพ (นานเกิน config.MOTION.loadingDelayMs) — พื้นตามธีมของของขวัญ จุดเต้นเบาๆ กลางจอ
 * reduced motion = จุดนิ่ง (styles/unwrap.css)
 * @param {string} theme
 */
export function buildLoading(theme) {
  return el('article', { class: 'gift-view gift-loading', 'data-theme': theme, role: 'status' }, [
    el('span', { class: 'gift-loading-dots', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span')]),
    el('p', { class: 'gift-loading-text', text: t('gift.loading') })
  ]);
}

