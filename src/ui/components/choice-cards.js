/* choice-cards.js — กลุ่มตัวเลือกแบบการ์ด (เลือกได้ 1 อย่าง) ใช้ร่วมกันโดยตัวเลือกธีมและตัวเลือกช่อดอกไม้
 *
 * โครง: <fieldset> + <legend> + radio จริงที่ซ่อนแบบ visually-hidden
 * จึงได้พฤติกรรมมาตรฐานของ radio group โดยไม่ต้องเขียนโค้ดคีย์บอร์ดเอง:
 * Tab เข้ากลุ่มครั้งเดียว, ลูกศรเปลี่ยนตัวเลือก, screen reader อ่านเป็นกลุ่ม
 * การ์ดคือส่วนที่มองเห็น: media (ไม่บังคับ) + ชื่อ + คำอธิบาย + ✓ เมื่อถูกเลือก (styles/components.css)
 * เมื่อค่าเปลี่ยน fieldset ส่ง event "change" ตามปกติของ radio — ผู้ใช้ component ฟังที่ root ผ่าน scope.on()
 */
import { el } from '../dom.js';

let groupCount = 0; // ใช้สร้าง id ของคำใบ้ให้ไม่ซ้ำ

/**
 * @typedef {Object} ChoiceOption
 * @property {string} value
 * @property {string} title
 * @property {string} [description]
 * @property {HTMLElement | null} [media] ภาพหรือตัวอย่างในการ์ด (ถือเป็นของตกแต่ง — ข้อความอยู่ที่ title/description)
 * @property {boolean} [wide] แถบเต็มความกว้างของ grid (เช่น ตัวเลือก "ไม่ใส่")
 * @property {string} [accent] สีประจำตัวเลือก (hex) → --choice-accent ของการ์ด (ขอบ + เงาเรืองตอนเลือก)
 * @property {string} [section] id ของหัวข้อย่อย (ใช้คู่กับ config.sections)
 * @property {string[]} [titleParts] ชื่อแบ่งเป็นช่วงที่ห้ามตัดกลาง — ตัดบรรทัดได้เฉพาะระหว่างช่วง (ข้อความรวม = title)
 *
 * @param {Object} config
 * @param {string} config.name        name ของ radio
 * @param {string} config.legend
 * @param {string} [config.hint]      คำใบ้ใต้ legend (ผูกกับกลุ่มด้วย aria-describedby)
 * @param {ChoiceOption[]} config.options
 * @param {string} [config.selected]  value ที่เลือกตอนเริ่ม (ไม่ตรงกับตัวเลือกใด = ตัวแรก)
 * @param {string} [config.className] class เพิ่มที่ fieldset
 * @param {HTMLElement | null} [config.header] element ระหว่างคำใบ้กับ grid (เช่น แถบกรอง)
 * @param {{ id: string, title: string }[]} [config.sections] แบ่งตัวเลือกเป็นหัวข้อย่อย (grid ต่อหัวข้อ) — ยังเป็น radio กลุ่มเดียว ลูกศรข้ามหัวข้อได้
 * @param {HTMLElement | null} [config.footer] element ใต้ grid (เช่น บรรทัดสถานะของตัวที่เลือก)
 * @param {boolean} [config.noneSelected] เริ่มแบบยังไม่เลือกอะไร (S17: ค่าเดิมที่ระบบไม่รู้จัก) — getValue() คืน null จนกว่าจะเลือก
 * @returns {{ root: HTMLFieldSetElement, getValue(): string | null, select(value: string): boolean, items: { value: string, element: HTMLElement }[] }}
 */
export function buildChoiceGroup({ name, legend, hint, options, selected, className, header, footer, sections, noneSelected = false }) {
  const initial = noneSelected ? null : (options.some((option) => option.value === selected) ? selected : options[0].value);

  const inputs = options.map((option) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio',
    name,
    value: option.value,
    class: 'visually-hidden',
    checked: option.value === initial
  })));

  const cards = options.map((option, index) => el('label', { class: option.wide ? 'choice-option choice-option-wide' : 'choice-option' }, [
    inputs[index],
    el('span', { class: 'choice-card' }, [
      option.media || null,
      option.titleParts && option.titleParts.length > 1
        ? el('span', { class: 'choice-title' }, option.titleParts.flatMap((part, i) => [i ? el('wbr') : null, el('span', { class: 'nobr', text: part })]))
        : el('span', { class: 'choice-title', text: option.title }),
      option.description ? el('span', { class: 'choice-desc', text: option.description }) : null,
      el('span', { class: 'choice-check', 'aria-hidden': 'true', text: '✓' })
    ])
  ]));
  options.forEach((option, index) => {
    if (option.accent) cards[index].style.setProperty('--choice-accent', option.accent); // CSP: ผ่าน CSSOM
  });

  const hintId = hint ? 'choice-hint-' + (++groupCount) : null;
  const root = el('fieldset', {
    class: className ? 'choice-group ' + className : 'choice-group',
    'aria-describedby': hintId
  }, [
    el('legend', { text: legend }),
    hint ? el('p', { id: hintId, class: 'choice-hint muted small', text: hint }) : null,
    header || null,
    ...(sections
      ? sections.map((section) => el('div', { class: 'choice-section' }, [
        el('p', { class: 'choice-section-title', text: section.title }),
        el('div', { class: 'choice-options' }, cards.filter((card, index) => options[index].section === section.id))
      ]))
      : [el('div', { class: 'choice-options' }, cards)]),
    footer || null
  ]);

  return {
    root: /** @type {HTMLFieldSetElement} */ (root),
    items: options.map((option, index) => ({ value: option.value, element: cards[index] })),
    getValue() {
      const checked = inputs.find((input) => input.checked);
      return checked ? checked.value : initial;
    },
    /** เลือกจากโค้ด (ไม่ยิง event change) — ไม่มีตัวเลือกนี้ = ไม่ทำอะไร คืน false */
    select(value) {
      const index = options.findIndex((option) => option.value === value);
      if (index < 0) return false;
      inputs[index].checked = true;
      return true;
    }
  };
}
