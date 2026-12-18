/* controls.js — ตัวควบคุมขนาดเล็กที่ใช้ร่วมกันในส่วนของขวัญหลัก (S19 ย้ายมาจาก flower-picker.js)
 * - buildSwatches: กลุ่มวงกลมสี (radio จริงซ่อนแบบ visually-hidden → ลูกศรเปลี่ยนได้) — สีปลอก / กระดาษห่อ / ริบบิ้น / เทียน
 * - buildStepper: ปุ่ม – จำนวน + — ปุ่มที่กดไม่ได้ใช้ aria-disabled (focus ไม่หลุดตอนถึงขีดจำกัด)
 */
import { el } from '../dom.js';
import { partName } from '../format.js';

/**
 * กลุ่มวงกลมสี (radio) — ชื่อสีอ่านโดย screen reader / มองเห็นเป็นวงกลมสี swatch
 * @param {{ name: string, legend: string, kind: string, parts: { id: string, swatch: string }[], scope: any, onChange: () => void }} config
 *   kind + id → ชื่อสีจาก i18n "<kind>.<id>.name" (partName)
 */
export function buildSwatches({ name, legend, kind, parts, scope, onChange }) {
  const radios = parts.map((part, i) => /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name, value: part.id, class: 'visually-hidden', checked: i === 0 })));
  const labels = parts.map((part, i) => {
    const dot = el('span', { class: 'swatch-dot', 'aria-hidden': 'true' });
    dot.style.setProperty('--swatch', part.swatch); // CSP: ผ่าน CSSOM
    return el('label', { class: 'swatch', title: partName(kind, part.id) }, [radios[i], dot, el('span', { class: 'visually-hidden', text: partName(kind, part.id) })]);
  });
  const root = el('fieldset', { class: 'swatch-group' }, [el('legend', { text: legend }), el('div', { class: 'swatches' }, labels)]);
  scope.on(root, 'change', onChange);
  return {
    root,
    getValue: () => (radios.find((radio) => radio.checked) || radios[0]).value,
    /** เลือกสีจากโค้ด (ไม่ยิง change) — id ที่ไม่มี = คงค่าเดิม */
    setValue(id) {
      const radio = radios.find((entry) => entry.value === id);
      if (radio) radio.checked = true;
    }
  };
}

/**
 * ปุ่ม – จำนวน +
 * @param {{ lessLabel: string, moreLabel: string, scope: any, onStep: (delta: number) => void }} config
 */
export function buildStepper({ lessLabel, moreLabel, scope, onStep }) {
  const less = el('button', { type: 'button', class: 'stepper-btn', 'aria-label': lessLabel, text: '–' });
  const more = el('button', { type: 'button', class: 'stepper-btn', 'aria-label': moreLabel, text: '+' });
  const value = el('span', { class: 'stepper-value', text: '0' });
  scope.on(less, 'click', () => { if (less.getAttribute('aria-disabled') !== 'true') onStep(-1); });
  scope.on(more, 'click', () => { if (more.getAttribute('aria-disabled') !== 'true') onStep(1); });
  return {
    root: el('div', { class: 'stepper' }, [less, value, more]),
    less,
    more,
    value,
    /** แสดงจำนวน + เปิด/ปิดปุ่ม (canRemove ไม่ระบุ = จำนวน > 0) */
    set(count, canAdd, canRemove = count > 0) {
      value.textContent = String(count);
      less.setAttribute('aria-disabled', String(!canRemove));
      more.setAttribute('aria-disabled', String(!canAdd));
    }
  };
}
