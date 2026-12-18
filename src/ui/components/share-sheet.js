/* share-sheet.js — แผ่นส่งลิงก์ให้ผู้รับ + แผ่นรายการคำตอบขอบคุณ (D4)
 *
 * openShare(): เข้าสู่ระบบแล้ว = แผ่นส่งลิงก์ / ยังไม่เข้าสู่ระบบ = แผ่นเข้าสู่ระบบ (จำเจตนาไว้ — main.js นำของขวัญชิ้นนั้นขึ้นบัญชี
 *   หลังเข้าสู่ระบบแล้วหน้ารายการเปิดแผ่นส่งลิงก์ต่อทันที) / ปิดแผ่นเข้าสู่ระบบเองโดยไม่เข้าสู่ระบบ = ลืมเจตนา
 * แผ่นส่งลิงก์ (<dialog> modal):
 *   - ไม่มีลิงก์ที่ใช้ได้ → สร้างให้ทันที (token 32 byte ในเครื่อง / DB เก็บแค่ hash) แล้วแสดงลิงก์ #/g/<token>
 *   - มีลิงก์ที่ใช้ได้และเครื่องนี้จำ token ไว้ → แสดงลิงก์เดิม (คัดลอกได้อีก) / token ไม่อยู่ในเครื่องนี้ → บอกว่าคัดลอกไม่ได้ + สร้างใหม่ได้
 *   - "คัดลอกลิงก์" (clipboard — ไม่ได้ = เลือกข้อความไว้ให้) / "แชร์" (Web Share API — มีเมื่อเครื่องรองรับ)
 *   - "ลิงก์ใช้ได้ถึง {วันที่}" + คำเตือนเก็บลิงก์ / "ปิดลิงก์" (confirm) / "สร้างลิงก์ใหม่" (confirm — DB ปิดลิงก์เดิมให้ในคำสั่งเดียวกัน)
 * ทุกอย่างผ่าน sharing (main.js สร้าง) — ไม่ import services/cloud ตรง (กฎ layer) / token ไม่ถูก log
 *
 * @typedef {Object} SharingUi
 * @property {() => boolean} signedIn
 * @property {any} shares storage.shares ของบัญชี (list / create / revoke / overview / replies) — null เมื่อยังไม่เข้าสู่ระบบ
 * @property {(giftId: string) => { shareId: string, token: string } | null} remembered
 * @property {(giftId: string, shareId: string, token: string) => void} remember
 * @property {(giftId: string) => void} forget
 * @property {(token: string) => string} linkFor
 * @property {(giftId: string) => void} setPending
 * @property {() => void} clearPending
 * @property {() => Promise<string | null> | null} takePending
 * @property {import('./account.js').AccountUi} account
 */
import { activeShare } from '../../core/share.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { errorText, formatDate, formatTime } from '../format.js';
import { buildSignInSheet } from './account.js';

let sheetCount = 0;
/** แผ่นเข้าสู่ระบบ 1 แผ่นต่อ scope ของ view (กดซ้ำไม่สร้าง <dialog> เพิ่ม) */
const signInSheets = new WeakMap();

/** <dialog> แผ่นล่างแบบเดียวกับแผ่นเข้าสู่ระบบ — ปิดแล้วคืน focus ให้ปุ่มที่เปิด และถอดออกจาก DOM */
function buildDialog({ scope, title, opener, className }) {
  const titleId = 'sheet-title-' + (++sheetCount);
  const close = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: t('common.close') });
  const body = el('div', { class: 'app-sheet-body' });
  const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'app-sheet ' + className, 'aria-labelledby': titleId }, [
    el('div', { class: 'app-sheet-head' }, [el('h2', { id: titleId, text: title }), close]),
    body
  ]));
  scope.on(close, 'click', () => dialog.close());
  scope.on(dialog, 'click', (event) => { if (event.target === dialog) dialog.close(); });
  scope.on(dialog, 'close', () => {
    dialog.remove();
    if (opener && opener.isConnected) opener.focus();
  });
  scope.onDispose(() => { if (dialog.open) dialog.close(); dialog.remove(); });
  document.body.appendChild(dialog);
  dialog.showModal();
  return { dialog, body };
}

/**
 * @param {{ scope: any, sharing: SharingUi, giftId: string, opener: HTMLElement | null, toast: { show(message: string): void }, confirm?: (message: string) => boolean }} deps
 */
export function openShare({ scope, sharing, giftId, opener, toast, confirm = (message) => window.confirm(message) }) {
  if (!sharing.signedIn()) {
    sharing.setPending(giftId);
    if (!signInSheets.has(scope)) {
      let lastOpener = opener;
      const sheet = buildSignInSheet({
        scope, account: sharing.account, opener: () => lastOpener,
        onClose: () => { if (!sharing.signedIn()) sharing.clearPending(); }
      });
      signInSheets.set(scope, { open: (next) => { lastOpener = next; sheet.open(); } });
    }
    signInSheets.get(scope).open(opener);
    return;
  }
  buildShareSheet({ scope, sharing, giftId, opener, toast, confirm });
}

/** แผ่นส่งลิงก์ (เข้าสู่ระบบแล้ว) */
export function buildShareSheet({ scope, sharing, giftId, opener, toast, confirm }) {
  const { dialog, body } = buildDialog({ scope, title: t('share.open'), opener, className: 'share-sheet' });
  let busy = false;

  const show = (...nodes) => { if (dialog.open) body.replaceChildren(...nodes.filter(Boolean)); };
  const button = (text, cls, onClick) => {
    const node = el('button', { type: 'button', class: 'btn ' + cls, text });
    scope.on(node, 'click', () => { if (!busy) onClick(node); });
    return node;
  };
  const status = (text) => el('p', { class: 'share-status muted', role: 'status', text });

  /** งานที่ต่อ server: ระหว่างทำแสดงสถานะ / พลาด = ข้อความไทย + ลองใหม่ */
  async function work(label, task) {
    busy = true;
    show(status(label));
    try {
      await task();
    } catch (err) {
      if (scope.disposed) return;
      show(el('p', { class: 'field-error', role: 'alert', text: errorText(err) }), button(t('common.retry'), 'btn-primary', () => load()));
    } finally {
      busy = false;
    }
  }

  async function create() {
    const share = await sharing.shares.create(giftId);
    sharing.remember(giftId, share.shareId, share.token);
    showLink({ id: share.shareId, expiresAt: share.expiresAt, firstOpenedAt: null }, share.token);
  }

  function load() {
    return work(t('share.loading'), async () => {
      const active = activeShare(await sharing.shares.list(giftId), Date.now());
      if (scope.disposed) return;
      if (!active) { await create(); return; }
      const saved = sharing.remembered(giftId);
      if (saved && saved.shareId === active.id) showLink(active, saved.token);
      else showElsewhere(active);
    });
  }

  const expiresLine = (share) => el('p', { class: 'share-expires', text: t('share.expires', { date: formatDate(share.expiresAt) }) });
  const openedLine = (share) => (share.firstOpenedAt ? el('p', { class: 'share-opened', text: t('home.shareOpened') }) : null);

  function revokeButton(share) {
    return button(t('share.revoke'), 'btn-ghost btn-sm share-revoke', () => {
      if (!confirm(t('share.confirmRevoke'))) return;
      work(t('share.loading'), async () => {
        await sharing.shares.revoke(share.id);
        sharing.forget(giftId);
        if (scope.disposed) return;
        toast.show(t('share.revoked'));
        show(status(t('share.none')), button(t('share.renew'), 'btn-primary share-renew', () => work(t('share.loading'), create)));
      });
    });
  }

  function renewButton() {
    return button(t('share.renew'), 'btn-ghost btn-sm share-renew', () => {
      if (!confirm(t('share.confirmRenew'))) return;
      work(t('share.loading'), create); // DB ปิดลิงก์เดิมให้ (0003)
    });
  }

  function showLink(share, token) {
    const url = sharing.linkFor(token);
    const field = /** @type {HTMLInputElement} */ (el('input', { type: 'text', class: 'share-link', readonly: true, value: url, 'aria-label': t('share.linkLabel') }));
    scope.on(field, 'focus', () => field.select());
    const copy = button(t('share.copy'), 'btn-primary share-copy', async () => {
      try {
        await navigator.clipboard.writeText(url);
        toast.show(t('share.copied'));
      } catch {
        field.focus();
        field.select();
        toast.show(t('share.copyFailed'));
      }
    });
    const canShare = typeof navigator.share === 'function';
    const native = canShare ? button(t('share.native'), 'btn-secondary share-native', async () => {
      try {
        await navigator.share({ title: t('title.view'), url });
      } catch {
        /* ผู้ใช้ยกเลิก / เครื่องไม่ยอม — ยังคัดลอกได้ */
      }
    }) : null;
    show(
      field,
      el('div', { class: 'share-actions' }, [copy, native]),
      expiresLine(share),
      openedLine(share),
      el('p', { class: 'share-keep muted small', text: t('share.keep') }),
      el('div', { class: 'share-manage' }, [revokeButton(share), renewButton()])
    );
  }

  function showElsewhere(share) {
    show(
      el('p', { class: 'share-elsewhere', text: t('share.elsewhere') }),
      expiresLine(share),
      openedLine(share),
      el('div', { class: 'share-manage' }, [revokeButton(share), renewButton()])
    );
  }

  load();
}

/**
 * แผ่นรายการคำตอบขอบคุณ (แตะ "💌 {n}" บนการ์ดหน้ารายการ)
 * @param {{ scope: any, recipientName: string, replies: { reaction: string, text: string | null, createdAt: string }[], opener: HTMLElement | null }} deps
 */
export function openReplies({ scope, recipientName, replies, opener }) {
  const { body } = buildDialog({ scope, title: t('replies.title', { to: recipientName }), opener, className: 'replies-sheet' });
  body.replaceChildren(el('ul', { class: 'replies-list' }, replies.map((reply) => el('li', { class: 'replies-item' }, [
    el('p', { class: 'replies-reaction', text: t('reply.reaction.' + reply.reaction) }),
    reply.text ? el('p', { class: 'replies-text', text: reply.text }) : null,
    el('p', { class: 'replies-time muted small', text: t('replies.time', { date: formatDate(reply.createdAt), time: formatTime(Date.parse(reply.createdAt)) }) })
  ]))));
}
