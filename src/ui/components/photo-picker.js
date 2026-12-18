/* photo-picker.js — ส่วน "รูปความทรงจำ" ของฟอร์มของขวัญ (S17 อัลบั้ม: 0–LIMITS.photoBlocks.max รูป)
 *
 * - หัวส่วน + คำใบ้ "สูงสุด 5 รูป" / grid รูปย่อ + ช่อง "+ เพิ่มรูป" (ซ่อนเมื่อครบ หรือระหว่างเตรียมรูป)
 * - เลือกหลายรูปพร้อมกันได้ (input multiple) → ย่อทีละรูปตามลำดับ + "กำลังเตรียมรูป {i}/{n}…" (live region)
 *   รูปที่เตรียมเสร็จเข้า grid ทันที / เลือกเกินที่ว่าง → ใช้เฉพาะรูปแรกๆ ที่พอดี + แจ้ง / รูปที่เสียข้ามไป + แจ้ง (รูปอื่นเข้าได้ตามปกติ)
 * - แต่ละรูป: รูปย่อ + ช่องคำบรรยาย (≤ LIMITS.photoCaption, ตัวนับ) + ‹ › เลื่อนลำดับ + "เอารูปนี้ออก"
 *   ปุ่มที่สุดทางใช้ aria-disabled (ยัง focus ได้ — focus ไม่หลุดตอนเลื่อนไปสุด) / ปุ่มผูก aria-describedby กับ "รูปที่ n"
 *   เลื่อนแล้ว focus อยู่ที่ปุ่มเดิมของรูปเดิม + live region บอกตำแหน่งใหม่ / เอาออกแล้ว focus ไปรูปถัดไป (หรือช่องเพิ่มรูป)
 * - หน้าแก้ไข: initial = รูปเดิม { blockId, caption, blob } — ไม่แก้ = ใช้ asset เดิม (getValue คืน blockId)
 * - object URL ของรูปย่อทุกตัว revoke ตอนเอาออกและตอน dispose
 */
import { LIMITS } from '../../config.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { errorText } from '../format.js';

const INPUT_ID = 'f-photo';
const TITLE_ID = 'photo-title';
const HINT_ID = 'photo-hint';

/**
 * @typedef {{ key: number, blockId: string | null, image: object | null, url: string, caption: string }} PhotoItem
 *
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {{ compress: typeof import('../../services/image.js').compressImage }} config.images
 * @param {{ blockId: string, caption?: string, blob: Blob }[]} [config.initial]
 * @param {number} [config.max]
 * @returns {{ root: HTMLElement, getValue(): import('../../core/gift.js').PhotoInput[], snapshot(): string, busy(): boolean, focusAdd(): void }}
 */
export function buildPhotoPicker({ scope, images, initial = [], max = LIMITS.photoBlocks.max }) {
  /** @type {(PhotoItem & { root: HTMLElement, label: HTMLElement, input: HTMLInputElement, counter: HTMLElement, prev: HTMLButtonElement, next: HTMLButtonElement, remove: HTMLButtonElement })[]} */
  const items = [];
  let serial = 0;
  let busy = false;

  const fileInput = /** @type {HTMLInputElement} */ (el('input', { id: INPUT_ID, name: 'photo', type: 'file', accept: 'image/*', multiple: true, class: 'visually-hidden' }));
  const grid = el('ul', { class: 'photo-grid' });
  const addLabel = el('label', { for: INPUT_ID, class: 'photo-add' }, [
    el('span', { class: 'photo-add-icon', 'aria-hidden': 'true', text: '📷' }),
    el('span', { text: t('create.photoAdd') })
  ]);
  const addTile = el('li', { class: 'photo-add-item' }, [addLabel]);
  const status = el('p', { class: 'photo-status muted small', 'aria-live': 'polite' });
  const notice = el('p', { class: 'photo-notice small', role: 'status', hidden: true });
  const error = el('p', { id: 'photo-error', class: 'field-error', role: 'alert', hidden: true });
  const root = el('div', { class: 'field photo-field', role: 'group', 'aria-labelledby': TITLE_ID, 'aria-describedby': HINT_ID }, [
    el('span', { id: TITLE_ID, class: 'label', text: t('create.photo') }),
    el('p', { id: HINT_ID, class: 'choice-hint muted small', text: t('create.photosHint', { max }) }),
    fileInput,
    grid,
    status,
    notice,
    error
  ]);

  function showMessage(node, text) {
    node.textContent = text;
    node.hidden = !text;
  }

  function makeItem({ blockId = null, image = null, blob, caption = '' }) {
    const key = ++serial;
    const url = URL.createObjectURL(blob);
    const labelId = `photo-item-${key}`;
    const inputId = `photo-caption-${key}`;
    const label = el('span', { id: labelId, class: 'photo-item-label small' });
    const input = /** @type {HTMLInputElement} */ (el('input', {
      id: inputId, type: 'text', maxlength: LIMITS.photoCaption, autocomplete: 'off', placeholder: t('create.photoCaptionPlaceholder')
    }));
    input.value = caption;
    const counter = el('span', { class: 'counter muted small', 'aria-live': 'off' });
    const button = (cls, text, aria) => /** @type {HTMLButtonElement} */ (el('button', {
      type: 'button', class: cls, text, 'aria-label': aria || null, 'aria-describedby': labelId
    }));
    const prev = button('btn btn-ghost btn-sm photo-move', '‹', t('create.photoMoveLeft'));
    const next = button('btn btn-ghost btn-sm photo-move', '›', t('create.photoMoveRight'));
    const remove = button('btn btn-ghost btn-sm', t('create.photoRemoveOne'));
    const item = {
      key, blockId, image, url, caption,
      label, input, counter, prev, next, remove,
      root: el('li', { class: 'photo-item' }, [
        el('img', { class: 'photo-thumb', src: url, alt: '', decoding: 'async' }), // ชื่อ "รูปที่ n" อยู่ที่ป้าย — รูปเป็นตัวช่วยจำ
        el('div', { class: 'photo-item-body' }, [
          label,
          el('label', { class: 'visually-hidden', for: inputId, text: t('create.photoCaptionLabel') }),
          input,
          counter,
          el('div', { class: 'photo-item-actions' }, [prev, next, remove])
        ])
      ])
    };
    const updateCounter = () => {
      counter.textContent = t('create.counter', { count: input.value.length, max: LIMITS.photoCaption });
      counter.classList.toggle('counter-warn', input.value.length >= LIMITS.photoCaption);
    };
    scope.on(input, 'input', updateCounter);
    scope.on(prev, 'click', () => move(item, -1, prev));
    scope.on(next, 'click', () => move(item, 1, next));
    scope.on(remove, 'click', () => removeItem(item));
    updateCounter();
    return item;
  }

  /** ลำดับใน DOM + ป้าย "รูปที่ n" + ปุ่มสุดทาง + ช่องเพิ่มรูป */
  function render() {
    grid.replaceChildren(...items.map((item) => item.root), addTile);
    items.forEach((item, index) => {
      item.label.textContent = t('create.photoItem', { n: index + 1 });
      item.prev.setAttribute('aria-disabled', String(index === 0));
      item.next.setAttribute('aria-disabled', String(index === items.length - 1));
    });
    addTile.hidden = busy || items.length >= max;
    root.classList.toggle('is-empty', items.length === 0);
  }

  function move(item, delta, focusTarget) {
    if (focusTarget.getAttribute('aria-disabled') === 'true') return;
    const from = items.indexOf(item);
    const to = from + delta;
    if (to < 0 || to >= items.length) return;
    items.splice(from, 1);
    items.splice(to, 0, item);
    render();
    focusTarget.focus(); // ย้าย element ใน DOM ทำให้ focus หลุด → คืนที่ปุ่มเดิม
    showMessage(status, t('create.photoMoved', { n: to + 1 }));
  }

  function drop(item) {
    URL.revokeObjectURL(item.url);
  }

  function removeItem(item) {
    const index = items.indexOf(item);
    if (index < 0) return;
    items.splice(index, 1);
    drop(item);
    render();
    showMessage(notice, '');
    const target = items[index] || items[index - 1];
    if (target) target.remove.focus();
    else fileInput.focus();
  }

  scope.on(fileInput, 'change', async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (!files.length || busy) return;
    showMessage(error, '');
    const room = max - items.length;
    const used = files.slice(0, Math.max(0, room));
    showMessage(notice, files.length > used.length ? t('create.photosTooMany', { max, n: used.length }) : '');
    if (!used.length) return;
    busy = true;
    render();
    const failures = [];
    for (let i = 0; i < used.length; i++) {
      showMessage(status, t('create.photosBusy', { i: i + 1, n: used.length }));
      try {
        const result = await images.compress(used[i]);
        if (scope.disposed) return;
        items.push(makeItem({ image: result, blob: result.thumb ? result.thumb.blob : result.blob }));
        render();
      } catch (err) {
        if (scope.disposed) return;
        failures.push(err);
      }
    }
    busy = false;
    render();
    showMessage(status, '');
    if (failures.length) {
      showMessage(error, used.length === 1 ? errorText(failures[0], 'create.photoFailed') : t('create.photosSkipped', { n: failures.length }));
    }
  });

  scope.onDispose(() => items.forEach(drop));
  for (const photo of initial.slice(0, max)) items.push(makeItem({ blockId: photo.blockId, blob: photo.blob, caption: photo.caption || '' }));
  render();

  return {
    root,
    /** รูปตามลำดับ: รูปเดิม = { blockId, caption } / รูปใหม่ = { image, caption } */
    getValue: () => items.map((item) => (item.blockId
      ? { blockId: item.blockId, caption: item.input.value }
      : { image: item.image, caption: item.input.value })),
    /** สำหรับเทียบว่ามีการแก้ (รูปแทนด้วยเลขประจำรูป ไม่ใช่ Blob) */
    snapshot: () => JSON.stringify({ busy, items: items.map((item) => [item.blockId || item.key, item.input.value]) }),
    busy: () => busy,
    focusAdd: () => fileInput.focus()
  };
}
