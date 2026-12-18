/* account.js — ส่วนบัญชีบนหน้ารายการ (D3)
 *
 * - buildAccountBar: ยังไม่เข้าสู่ระบบ = ปุ่ม "เข้าสู่ระบบ" (เปิดแผ่นอธิบาย) / เข้าสู่ระบบแล้ว = ชื่อจาก Google + เมนู "ออกจากระบบ"
 *   ไม่มีอีเมลบนหน้าจอเลย (profile ไม่มีอีเมล — core/account.js)
 * - buildSignInSheet: <dialog> modal อธิบายสั้นๆ + ปุ่ม "เข้าสู่ระบบด้วย Google" (redirect ทั้งหน้า)
 * - buildImportBanner: แถบ "มีของขวัญในเครื่องนี้ n ชิ้น" → นำขึ้นทีละชิ้นพร้อมความคืบหน้า / ชิ้นที่พลาด + ลองใหม่ / เพดานเต็ม = หยุดพร้อมข้อความ
 * - buildRemoveCopies: ลิงก์เล็ก "ลบสำเนาในเครื่องที่นำขึ้นแล้ว" (confirm ก่อน — ไม่มีการลบอัตโนมัติ)
 * ทุกอย่างเรียกผ่าน account (main.js สร้าง) — ไม่ import services/cloud ตรง (กฎ layer)
 *
 * @typedef {Object} AccountUi
 * @property {boolean} available มีปุ่มเข้าสู่ระบบ (FEATURES.cloud + hostname ตรงกับ environment ที่ตั้งค่าแล้ว)
 * @property {{ id: string, name: string } | null} profile
 * @property {import('../../core/errors.js').AppError | null} error เข้าสู่ระบบไม่สำเร็จตอนกลับจาก Google (แสดงครั้งเดียว)
 * @property {Set<string>} importedIds ของขวัญในเครื่องที่นำขึ้นบัญชีแล้ว (ป้าย "นำขึ้นแล้ว" ตอนยังไม่เข้าสู่ระบบ)
 * @property {() => Promise<void>} signIn
 * @property {() => Promise<void>} signOut
 * @property {null | { plan(): Promise<{ pending: any[], imported: any[] }>, run(items: any[], onProgress: (i: number, n: number) => void): Promise<{ done: string[], failed: { gift: any, error: any }[], stopped: any }>, removeImportedCopies(): Promise<number> }} importer
 * @property {boolean} importDismissed
 * @property {() => void} dismissImport
 */
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { errorText } from '../format.js';

const SHEET_TITLE_ID = 'signin-title';

/**
 * @param {{ scope: any, account: AccountUi, opener: () => HTMLElement | null, onClose?: () => void }} deps
 *   onClose (D4) = แผ่นปิด (ผู้ใช้ปิดเอง / หน้าถูกสร้างใหม่) — ไม่เรียกเมื่อหน้าเว็บถูกแทนด้วยหน้า Google
 * @returns {{ open(): void }}
 */
export function buildSignInSheet({ scope, account, opener, onClose = () => {} }) {
  /** @type {HTMLDialogElement | null} */
  let dialog = null;
  function build() {
    const close = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: t('common.close') });
    const google = el('button', { type: 'button', class: 'btn btn-primary signin-google', text: t('account.google') });
    const error = el('p', { class: 'field-error', role: 'alert', hidden: true });
    dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'app-sheet signin-sheet', 'aria-labelledby': SHEET_TITLE_ID }, [
      el('div', { class: 'app-sheet-head' }, [el('h2', { id: SHEET_TITLE_ID, text: t('account.signIn') }), close]),
      el('div', { class: 'app-sheet-body' }, [el('p', { class: 'signin-text', text: t('account.sheetText') }), google, error])
    ]));
    scope.on(close, 'click', () => dialog.close());
    scope.on(dialog, 'click', (event) => { if (event.target === dialog) dialog.close(); });
    scope.on(dialog, 'close', () => { onClose(); const target = opener(); if (target && target.isConnected) target.focus(); });
    scope.on(google, 'click', async () => {
      google.disabled = true;
      error.hidden = true;
      try {
        await account.signIn(); // ปกติหน้าเว็บถูกแทนด้วยหน้า Google ก่อน promise จบ
      } catch (err) {
        if (scope.disposed) return;
        error.textContent = errorText(err);
        error.hidden = false;
        google.disabled = false;
      }
    });
    scope.onDispose(() => { if (dialog.open) dialog.close(); dialog.remove(); });
    document.body.appendChild(dialog);
  }
  return {
    open() {
      if (!dialog) build();
      if (!dialog.open) dialog.showModal();
    }
  };
}

/**
 * ออกจากระบบสำเร็จ → main.js สร้างหน้ารายการใหม่ (โหมดในเครื่อง) และแสดง toast เอง
 * @param {{ scope: any, account: AccountUi, toast: { show(message: string): void } }} deps
 * @returns {HTMLElement | null}
 */
export function buildAccountBar({ scope, account, toast }) {
  if (!account.available) return null;
  const notice = account.error ? el('p', { class: 'account-error field-error', role: 'alert', text: errorText(account.error) }) : null;

  if (!account.profile) {
    const button = el('button', { type: 'button', class: 'btn btn-secondary btn-sm account-signin', text: t('account.signIn') });
    const sheet = buildSignInSheet({ scope, account, opener: () => button });
    scope.on(button, 'click', () => sheet.open());
    return el('div', { class: 'account-bar' }, [button, notice]);
  }

  const name = account.profile.name || t('account.unnamed');
  const menuId = 'account-menu';
  const toggle = el('button', {
    type: 'button', class: 'btn btn-ghost btn-sm account-name', 'aria-expanded': 'false', 'aria-controls': menuId,
    'aria-label': t('account.menuLabel', { name }), text: name
  });
  const signOut = el('button', { type: 'button', class: 'btn btn-ghost btn-sm account-signout', text: t('account.signOut') });
  const menu = el('div', { id: menuId, class: 'account-menu', hidden: true }, [signOut]);
  const setOpen = (open) => {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  scope.on(toggle, 'click', () => setOpen(menu.hidden));
  scope.on(menu, 'keydown', (event) => { if (event.key === 'Escape') { setOpen(false); toggle.focus(); } });
  scope.on(signOut, 'click', async () => {
    signOut.disabled = true;
    try {
      await account.signOut();
    } catch (err) {
      if (scope.disposed) return;
      signOut.disabled = false;
      toast.show(errorText(err));
    }
  });
  return el('div', { class: 'account-bar' }, [el('div', { class: 'account-wrap' }, [toggle, menu]), notice]);
}

/**
 * แถบนำของขวัญในเครื่องขึ้นบัญชี — ไม่มีของรอนำขึ้น / กด "ไว้ก่อน" แล้ว = null
 * @param {{ scope: any, account: AccountUi, pending: any[], toast: { show(message: string): void }, onChanged: () => void }} deps
 * @returns {HTMLElement | null}
 */
export function buildImportBanner({ scope, account, pending, toast, onChanged }) {
  if (!account.importer || account.importDismissed || pending.length === 0) return null;
  const importer = account.importer;
  const text = el('p', { class: 'import-text', text: t('import.prompt', { n: pending.length }) });
  const status = el('p', { class: 'import-status', role: 'status', hidden: true });
  const stopped = el('p', { class: 'import-stopped field-error', role: 'alert', hidden: true });
  const start = el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: t('import.start') });
  const later = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: t('import.later') });
  const actions = el('div', { class: 'import-actions' }, [start, later]);
  const failures = el('div', { class: 'import-failed', hidden: true });
  const root = el('section', { class: 'import-banner', 'aria-label': t('import.start') }, [text, status, stopped, actions, failures]);

  let busy = false;
  async function run(items) {
    if (busy) return;
    busy = true;
    actions.hidden = true; // ระหว่างนำขึ้นเหลือแค่ความคืบหน้า
    stopped.hidden = true;
    failures.hidden = true;
    status.hidden = false;
    const result = await importer.run(items, (i, n) => {
      if (!scope.disposed) status.textContent = t('import.progress', { i, n });
    });
    if (scope.disposed) return;
    busy = false;
    status.hidden = true;
    if (result.done.length) toast.show(t('import.done', { n: result.done.length }));
    if (!result.failed.length && !result.stopped) { onChanged(); return; }

    // เหลือของรอนำขึ้น: แสดงจำนวนใหม่ + เหตุที่หยุด / รายการที่พลาด (ลองใหม่เฉพาะชิ้นที่พลาด)
    const left = (await importer.plan()).pending;
    if (scope.disposed) return;
    text.textContent = t('import.prompt', { n: left.length });
    actions.hidden = false;
    if (result.stopped) {
      stopped.textContent = errorText(result.stopped);
      stopped.hidden = false;
    }
    if (result.failed.length) showFailures(result.failed);
  }

  function showFailures(failed) {
    const retry = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: t('common.retry') });
    scope.on(retry, 'click', () => run(failed.map((f) => f.gift)));
    failures.replaceChildren(
      el('p', { class: 'import-failed-title', text: t('import.failedTitle', { n: failed.length }) }),
      el('ul', { class: 'import-failed-list' }, failed.map((f) => el('li', { text: t('import.failedItem', { to: f.gift.recipientName, reason: errorText(f.error) }) }))),
      retry
    );
    failures.hidden = false;
  }

  scope.on(start, 'click', async () => run((await importer.plan()).pending));
  scope.on(later, 'click', () => {
    account.dismissImport();
    root.remove();
  });
  return root;
}

/**
 * @param {{ scope: any, account: AccountUi, count: number, toast: { show(message: string): void }, confirm: (message: string) => boolean, onChanged: () => void }} deps
 * @returns {HTMLElement | null}
 */
export function buildRemoveCopies({ scope, account, count, toast, confirm, onChanged }) {
  if (!account.importer || count === 0) return null;
  const link = el('button', { type: 'button', class: 'link-button import-remove', text: t('import.removeCopies') });
  scope.on(link, 'click', async () => {
    if (!confirm(t('import.confirmRemove', { n: count }))) return;
    link.disabled = true;
    try {
      const removed = await account.importer.removeImportedCopies();
      if (scope.disposed) return;
      toast.show(t('import.removed', { n: removed }));
      onChanged();
    } catch (err) {
      if (scope.disposed) return;
      link.disabled = false;
      toast.show(errorText(err));
    }
  });
  return el('p', { class: 'import-remove-wrap' }, [link]);
}
