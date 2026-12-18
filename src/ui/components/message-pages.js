/* message-pages.js — ส่วนข้อความของหน้าสร้าง: การ์ด 1–LIMITS.messagePages.max หน้า
 *
 * - เริ่มที่ 1 หน้า หน้าตาเหมือนช่องข้อความเดิม (ป้าย "ข้อความถึงเขา", id f-msg)
 * - มากกว่า 1 หน้า: ทุกหน้ามีหัว "หน้า {n}" + ตัวนับ + ปุ่ม "ลบหน้านี้" (หน้าที่มีข้อความต้อง confirm ก่อนลบ)
 * - "+ เพิ่มหน้า" อยู่ใต้หน้าสุดท้าย / ครบจำนวนสูงสุด: ซ่อนปุ่ม + แสดงคำใบ้
 * - getTarget(): หน้าที่ focus ล่าสุด (ค่าเริ่มต้นหน้า 1) — เทมเพลตใส่ลงหน้านี้
 * - initial (S16 หน้าแก้ไข): ข้อความเดิมทีละหน้า — ไม่ใส่ = หน้าเปล่า 1 หน้า
 * id ของ textarea: หน้า 1 = f-msg (ตรงกับ field message.text ของ validation), หน้าอื่น = f-msg-<n>
 */
import { LIMITS } from '../../config.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

const TITLE_ID = 'msg-title';

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {(message: string) => boolean} config.confirm
 * @param {number} [config.max]
 * @param {number} [config.maxLength]
 * @param {string[]} [config.initial]
 * @returns {{ root: HTMLElement, actions: HTMLElement, getValues(): string[], getTarget(): HTMLTextAreaElement, inputs(): HTMLTextAreaElement[] }}
 */
export function buildMessagePages({ scope, confirm, max = LIMITS.messagePages.max, maxLength = LIMITS.messageText, initial = [''] }) {
  /** @type {{ root: HTMLElement, label: HTMLLabelElement, textarea: HTMLTextAreaElement, counter: HTMLElement, remove: HTMLButtonElement }[]} */
  const pages = [];
  let target = null; // หน้าที่ focus ล่าสุด

  const title = el('span', { id: TITLE_ID, class: 'label', text: t('create.message'), hidden: true });
  const list = el('div', { class: 'message-pages' });
  const add = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: t('create.addPage') }));
  const maxHint = el('p', { class: 'muted small message-pages-max', text: t('create.pagesMax', { max }), hidden: true });
  const actions = el('div', { class: 'message-actions' }, [add, maxHint]);
  const root = el('div', { class: 'field message-field', role: 'group', 'aria-labelledby': TITLE_ID }, [title, list, actions]);

  function updateCounter(page) {
    const count = page.textarea.value.length;
    page.counter.textContent = t('create.counter', { count, max: maxLength });
    page.counter.classList.toggle('counter-warn', count >= maxLength);
  }

  function makePage() {
    const textarea = /** @type {HTMLTextAreaElement} */ (el('textarea', {
      name: 'message', maxlength: maxLength, rows: '6', placeholder: t('create.messagePlaceholder')
    }));
    const label = /** @type {HTMLLabelElement} */ (el('label', { class: 'message-page-label' }));
    const remove = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: t('create.removePage') }));
    const counter = el('span', { class: 'counter muted small', 'aria-live': 'off' });
    const page = {
      root: el('div', { class: 'message-page' }, [el('div', { class: 'message-page-head' }, [label, remove]), textarea, counter]),
      label, textarea, counter, remove
    };
    scope.on(textarea, 'focus', () => { target = page; });
    scope.on(textarea, 'input', () => updateCounter(page));
    scope.on(remove, 'click', () => removePage(page));
    updateCounter(page);
    return page;
  }

  /** id, ป้าย และปุ่มตามจำนวนหน้าปัจจุบัน */
  function render() {
    const multi = pages.length > 1;
    title.hidden = !multi;
    pages.forEach((page, index) => {
      const n = index + 1;
      page.textarea.id = n === 1 ? 'f-msg' : `f-msg-${n}`;
      page.label.htmlFor = page.textarea.id;
      page.label.id = `${page.textarea.id}-label`;
      page.label.textContent = multi ? t('create.pageLabel', { n }) : t('create.message');
      page.root.classList.toggle('is-multi', multi);
      page.remove.hidden = !multi;
      page.remove.setAttribute('aria-describedby', page.label.id); // "ลบหน้านี้" + "หน้า n"
    });
    const full = pages.length >= max;
    add.hidden = full;
    maxHint.hidden = !full;
  }

  function addPage({ focus = true, value = '' } = {}) {
    if (pages.length >= max) return;
    const page = makePage();
    page.textarea.value = value;
    updateCounter(page);
    pages.push(page);
    list.appendChild(page.root);
    render();
    if (focus) {
      page.textarea.focus({ preventScroll: true });
      page.textarea.scrollIntoView({ block: 'center' });
    }
  }

  function removePage(page) {
    if (pages.length <= 1) return;
    if (page.textarea.value.trim() && !confirm(t('create.confirmRemovePage'))) return;
    const index = pages.indexOf(page);
    pages.splice(index, 1);
    page.root.remove();
    const next = pages[Math.max(0, index - 1)];
    if (target === page) target = next;
    render();
    next.textarea.focus(); // ไม่ให้ focus หลุดไปที่ body หลังปุ่มที่กดหายไป
  }

  scope.on(add, 'click', () => addPage());
  for (const value of initial.length ? initial : ['']) addPage({ focus: false, value });

  return {
    root,
    actions,
    /** ค่าดิบของทุกหน้าตามลำดับ */
    getValues: () => pages.map((page) => page.textarea.value),
    getTarget: () => (target && pages.includes(target) ? target : pages[0]).textarea,
    inputs: () => pages.map((page) => page.textarea)
  };
}
