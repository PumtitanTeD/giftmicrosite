/* template-picker.js — เทมเพลตข้อความ: ปุ่มใต้ช่องข้อความ → panel (chip โอกาส → การ์ดข้อความ)
 *
 * - panel อยู่ในหน้า (ไม่ใช่ modal): ผู้ใช้ยังเห็นช่องข้อความที่จะถูกเติม
 * - chip โอกาสเป็น radio จริงที่ซ่อนแบบ visually-hidden: Tab เข้ากลุ่มครั้งเดียว ลูกศรเปลี่ยนโอกาส
 * - "ใช้ข้อความนี้": ใส่ลงช่องที่ getTarget() คืน (การ์ดหลายหน้า: หน้าที่ focus ล่าสุด)
 *   ช่องว่าง → ใส่เลย / มีข้อความอื่นอยู่ → confirm ก่อนแทนที่
 *   ใส่แล้วปิด panel, focus ช่องนั้น (เคอร์เซอร์ท้ายข้อความ) และเลื่อนให้อยู่กลางจอ
 * - Esc หรือปุ่ม "ปิด" → ปิด panel แล้ว focus กลับที่ปุ่มเปิด
 * ข้อมูล: src/content/templates.js / ข้อความ: i18n occasion.<id>.name, template.<id>.<n>
 */
import { OCCASIONS } from '../../content/templates.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

const PANEL_ID = 'template-panel';
const TITLE_ID = 'template-title';

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {() => HTMLTextAreaElement} config.getTarget ช่องข้อความที่จะเติม (ถามตอนกดใช้)
 * @param {(message: string) => boolean} config.confirm
 * @returns {{ root: HTMLElement }}
 */
export function buildTemplatePicker({ scope, getTarget, confirm }) {
  const toggle = el('button', {
    type: 'button',
    class: 'btn btn-secondary btn-sm template-toggle',
    'aria-expanded': 'false',
    'aria-controls': PANEL_ID,
    text: t('create.templateOpen')
  });
  const close = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: t('common.close') });

  const radios = OCCASIONS.map((occasion, index) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio',
    name: 'template-occasion',
    value: occasion.id,
    class: 'visually-hidden',
    checked: index === 0
  })));
  const chips = el('div', { class: 'template-occasions', role: 'radiogroup', 'aria-labelledby': TITLE_ID },
    OCCASIONS.map((occasion, index) => el('label', { class: 'template-chip' }, [
      radios[index],
      el('span', { text: t(`occasion.${occasion.id}.name`) })
    ])));
  const list = el('ul', { class: 'template-list' });

  const panel = el('section', { id: PANEL_ID, class: 'template-panel', 'aria-labelledby': TITLE_ID, hidden: true }, [
    el('div', { class: 'template-head' }, [
      el('h2', { id: TITLE_ID, class: 'template-title', text: t('create.templateTitle') }),
      close
    ]),
    chips,
    list
  ]);

  function selectedOccasion() {
    const checked = radios.find((radio) => radio.checked);
    return OCCASIONS.find((occasion) => occasion.id === (checked ? checked.value : OCCASIONS[0].id));
  }

  function apply(text) {
    const target = getTarget();
    const current = target.value.trim();
    if (current && current !== text && !confirm(t('create.templateConfirm'))) return;
    target.value = text;
    target.dispatchEvent(new Event('input', { bubbles: true })); // ตัวนับและสถานะ error ของฟอร์มอัปเดตเหมือนพิมพ์เอง
    setOpen(false);
    target.focus({ preventScroll: true });
    target.setSelectionRange(text.length, text.length);
    target.scrollIntoView({ block: 'center' }); // ช่องเป้าหมายอาจอยู่นอกจอ (เช่น หน้า 1 ขณะ panel อยู่ใต้หน้า 5)
  }

  function renderCards() {
    const occasion = selectedOccasion();
    list.textContent = '';
    occasion.templates.forEach((n) => {
      const key = `template.${occasion.id}.${n}`;
      const textId = `template-text-${occasion.id}-${n}`;
      const use = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', 'aria-describedby': textId, text: t('create.templateUse') });
      scope.on(use, 'click', () => apply(t(key)));
      list.appendChild(el('li', { class: 'template-card' }, [el('p', { id: textId, class: 'template-text', text: t(key) }), use]));
    });
  }

  function setOpen(open, { focus = true } = {}) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open && focus) (radios.find((radio) => radio.checked) || radios[0]).focus();
  }

  scope.on(toggle, 'click', () => setOpen(panel.hidden));
  scope.on(close, 'click', () => {
    setOpen(false);
    toggle.focus();
  });
  scope.on(chips, 'change', renderCards);
  const root = el('div', { class: 'template-picker' }, [toggle, panel]);
  // Esc ทั้งจากใน panel และที่ปุ่มเปิด (ตอน panel เปิดอยู่)
  scope.on(root, 'keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.preventDefault();
    setOpen(false);
    toggle.focus();
  });

  renderCards();
  return {
    root,
    /** เปิด panel ที่โอกาสนี้โดยไม่ย้าย focus และไม่แตะข้อความ (ชุดเทศกาล S18) — โอกาสที่ไม่รู้จัก = ไม่ทำอะไร */
    openAt(occasionId) {
      const radio = radios.find((entry) => entry.value === occasionId);
      if (!radio) return;
      radio.checked = true;
      renderCards();
      setOpen(true, { focus: false });
    }
  };
}
