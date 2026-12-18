/* reply-sheet.js — ตอบขอบคุณ (หน้าผู้รับ ใต้การ์ด เมื่ออ่านถึงหน้าสุดท้าย)
 *
 * ออกแบบครบแล้ว แต่ส่งจริงได้ในเฟส D4 (config.FEATURES.reply):
 * - FEATURES.reply = false: ปุ่มหลักมีป้าย "เร็วๆ นี้" / sheet เปิดดูได้ / "ส่งคำตอบ" กดไม่ได้ + บรรทัดอธิบาย
 *   และไม่บันทึกอะไรลงเครื่อง (component นี้ไม่รู้จัก storage เลย)
 * - sheet = <dialog> แบบ modal: focus อยู่ใน sheet ระหว่างเปิด (ส่วนอื่น inert), Esc ปิด, ปิดแล้วคืน focus ที่ปุ่มหลัก
 * - ปุ่มส่งใช้ aria-disabled (ยัง focus ได้ screen reader อ่านเจอพร้อมคำอธิบาย) ไม่ใช้ disabled
 * - คำตอบที่ออกแบบไว้: { giftId, reaction, text?, createdAt } (docs/DATA-MODEL.md หัวข้อ "คำตอบขอบคุณ")
 * - D4 (หน้าผู้รับจากลิงก์ลับ): onSend คืน Promise<{ remaining }> → ระหว่างส่งกดซ้ำไม่ได้ / สำเร็จ = ปิด sheet + "ส่งคำขอบคุณแล้ว"
 *   + "ส่งได้อีก {n} ครั้ง" ใต้ปุ่มหลัก (ครบแล้ว = ปุ่มหลักหายไป) / ไม่สำเร็จ = ข้อความไทยใน sheet (sheet ไม่ปิด สิ่งที่พิมพ์ไม่หาย)
 */
import { FEATURES, LIMITS } from '../../config.js';
import { REACTIONS } from '../../content/reactions.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { errorText } from '../format.js';

const TITLE_ID = 'reply-title';
const NOTE_ID = 'reply-note';

/**
 * @param {Object} config
 * @param {import('../../core/gift.js').Gift} config.gift
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {boolean} [config.enabled] ค่าเริ่มต้น FEATURES.reply
 * @param {(reply: { reaction: string, text: string }) => (void | Promise<{ remaining: number }>)} [config.onSend] D4: ส่งไป server
 * @returns {{ root: HTMLElement, isOpen(): boolean, close(): void }}
 */
export function buildReply({ gift, scope, enabled = FEATURES.reply, onSend }) {
  const open = el('button', { type: 'button', class: 'gift-reply-btn' }, [
    el('span', { text: t('reply.open') }),
    enabled ? null : el('span', { class: 'gift-reply-soon', text: t('reply.soon') })
  ]);

  const close = el('button', { type: 'button', class: 'reply-close', text: t('common.close') });
  const radios = REACTIONS.map((id) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio', name: 'reply-reaction', value: id, class: 'visually-hidden'
  })));
  const reactions = el('div', { class: 'reply-reactions', role: 'radiogroup', 'aria-labelledby': TITLE_ID },
    REACTIONS.map((id, i) => el('label', { class: 'reply-chip' }, [radios[i], el('span', { text: t(`reply.reaction.${id}`) })])));
  const text = /** @type {HTMLTextAreaElement} */ (el('textarea', {
    id: 'reply-text',
    class: 'reply-text',
    rows: '3',
    maxlength: LIMITS.replyText,
    placeholder: t('reply.textPlaceholder'),
    'aria-label': t('reply.textPlaceholder')
  }));
  const counter = el('span', { class: 'reply-counter', 'aria-live': 'off' });
  const send = el('button', {
    type: 'button',
    class: 'reply-send',
    'aria-disabled': 'true',
    'aria-describedby': enabled ? null : NOTE_ID,
    text: t('reply.send')
  });
  const note = enabled ? null : el('p', { id: NOTE_ID, class: 'reply-note', text: t('reply.disabledNote') });
  const error = el('p', { class: 'reply-error field-error', role: 'alert', hidden: true });
  const status = el('div', { class: 'gift-reply-status', role: 'status', tabindex: '-1', hidden: true });
  let sending = false;

  const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'reply-sheet', 'aria-labelledby': TITLE_ID }, [
    el('div', { class: 'reply-head' }, [
      el('h2', { id: TITLE_ID, class: 'reply-title', text: t('reply.title', { from: gift.sender.name }) }),
      close
    ]),
    reactions,
    el('div', { class: 'reply-field' }, [text, counter]),
    note,
    error,
    send
  ]));

  const reaction = () => (radios.find((radio) => radio.checked) || {}).value || null;
  const canSend = () => enabled && !!reaction() && !!onSend && !sending;

  function update() {
    counter.textContent = t('create.counter', { count: text.value.length, max: LIMITS.replyText });
    send.setAttribute('aria-disabled', String(!canSend()));
  }

  scope.on(open, 'click', () => {
    if (dialog.open) return;
    dialog.showModal();
    (radios.find((radio) => radio.checked) || radios[0]).focus();
  });
  scope.on(close, 'click', () => dialog.close());
  // แตะพื้นหลังนอก sheet = ปิด (คลิกที่ตัว dialog เอง ไม่ใช่เนื้อหาข้างใน)
  scope.on(dialog, 'click', (event) => { if (event.target === dialog) dialog.close(); });
  scope.on(dialog, 'close', () => { if (!open.hidden) open.focus(); else status.focus(); });
  scope.on(reactions, 'change', update);
  scope.on(text, 'input', update);
  scope.on(send, 'click', async () => {
    if (!canSend()) return; // FEATURES.reply = false: ไม่ทำอะไร ไม่บันทึกอะไร
    const result = onSend({ reaction: reaction(), text: text.value.trim() });
    if (!result || typeof result.then !== 'function') {
      dialog.close();
      return;
    }
    sending = true;
    error.hidden = true;
    send.setAttribute('aria-busy', 'true');
    update();
    try {
      const { remaining } = await result;
      if (scope.disposed) return;
      radios.forEach((radio) => { radio.checked = false; });
      text.value = '';
      dialog.close();
      status.replaceChildren(
        el('p', { class: 'gift-reply-sent', text: t('reply.sent') }),
        remaining > 0 ? el('p', { class: 'gift-reply-left', text: t('reply.remaining', { n: remaining }) }) : null
      );
      status.hidden = false;
      if (remaining <= 0) open.hidden = true;
    } catch (err) {
      if (scope.disposed) return;
      error.textContent = errorText(err);
      error.hidden = false;
    } finally {
      sending = false;
      send.removeAttribute('aria-busy');
      if (!scope.disposed) update();
    }
  });
  scope.onDispose(() => { if (dialog.open) dialog.close(); });

  update();
  return {
    root: el('div', { class: 'gift-reply', hidden: true }, [open, status, dialog]),
    isOpen: () => dialog.open,
    close: () => { if (dialog.open) dialog.close(); }
  };
}
