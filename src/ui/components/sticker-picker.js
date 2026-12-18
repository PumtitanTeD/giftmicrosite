/* sticker-picker.js — ส่วน "สติกเกอร์" ของหน้าสร้าง/แก้ไข (S21 ของเสริม) ต่อจากลูกโป่ง
 * - แถบหมวด (radio — scroll-strip.js แบบเดียวกับแถบกรองตามโอกาส) + grid 4 คอลัมน์ของหมวดที่เลือก
 *   ทุกหมวดอยู่ใน DOM ตลอด แสดงทีละหมวด → สลับหมวดแล้วที่เลือกไว้ไม่หาย
 * - การ์ดแบบ checkbox จริง (visually-hidden: Tab ทีละตัว / Space สลับ) — แตะเพื่อเลือกหรือเอาออก
 * - เลือกได้ LIMITS.stickers.max ชิ้น: ครบแล้วการ์ดที่ยังไม่เลือกเป็น aria-disabled (ยัง focus ได้ แต่ติ๊กไม่ได้) + "ครบ 4 ชิ้นแล้ว"
 * - ตัวนับ "{n}/4" (live region) / แถบ "ที่เลือกไว้" ตามลำดับที่เลือก แต่ละชิ้นมีปุ่มเอาออก (aria-label "เอา{ชื่อ}ออก")
 * getValue() คืนชื่อสติกเกอร์ตามลำดับที่เลือก หรือ null เมื่อไม่เลือก (รูปแบบ input.stickers ของ createGift)
 * setValue(names) — ชุดเทศกาลใส่ให้ (S21) / หน้าแก้ไขใช้ initial — ชื่อที่ไม่รู้จักถูกข้าม
 * keep (S22 — กลไกเดียวกับ S17): ของเดิมมีชิ้นที่ระบบไม่รู้จัก → แถบ "มีรายการเดิมที่ระบบไม่รู้จัก จะเก็บไว้เหมือนเดิม"
 *   ชิ้นที่รู้จักแสดงเป็นที่เลือกไว้ / keeping() = true จนกว่าผู้ใช้จะแก้ส่วนนี้ (เลือก เอาออก) → editGift คง block เดิมทุกตัวอักษร
 */
import { LIMITS } from '../../config.js';
import { stickerPartId } from '../../core/gift.js';
import { partsOf } from '../../core/parts.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { stickerName, stickerNameParts } from '../format.js';
import { attachScrollStrip } from './scroll-strip.js';

/** หมวด → ข้อความ (ลำดับแถบ = ลำดับในแคตตาล็อก) */
const CATEGORY_KEYS = { love: 'create.stickersLove', party: 'create.stickersParty', cute: 'create.stickersCute', festival: 'create.stickersFestival' };
const PREFIX = stickerPartId('');

let pickerCount = 0; // id ไม่ซ้ำ

/**
 * @param {{ scope: ReturnType<typeof import('../dom.js').createScope>, initial?: readonly string[] | null, keep?: boolean }} config
 * @returns {{ root: HTMLFieldSetElement, getValue(): string[] | null, setValue(names: readonly string[]): void, keeping(): boolean }}
 */
export function buildStickerPicker({ scope, initial = null, keep = false }) {
  const uid = ++pickerCount;
  const max = LIMITS.stickers.max;
  const parts = partsOf('sticker');
  const nameOf = (part) => part.id.slice(PREFIX.length);
  const known = new Set(parts.map(nameOf));
  /** ลำดับที่เลือก (ชื่อ) */
  let chosen = [];
  let keeping = keep;
  const keepNotice = el('p', { class: 'keep-notice small', role: 'note', text: t('create.keepUnknown'), hidden: !keep });

  const categories = [...new Set(parts.map((part) => part.category))].filter((id) => CATEGORY_KEYS[id]);
  const tabs = categories.map((id, i) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio', name: 'sticker-category-' + uid, value: id, class: 'visually-hidden', checked: i === 0
  })));
  const strip = el('div', { class: 'occasion-filter sticker-tabs', role: 'radiogroup', 'aria-label': t('create.stickersCategory') },
    tabs.map((radio) => el('label', { class: 'occasion-chip' }, [radio, el('span', { text: t(CATEGORY_KEYS[radio.value]) })])));
  const activeTab = () => tabs.find((radio) => radio.checked) || tabs[0];
  attachScrollStrip({ root: strip, scope, checked: () => activeTab().parentElement });

  /** @type {Map<string, { input: HTMLInputElement, option: HTMLElement }>} */
  const cards = new Map();
  const panels = categories.map((category) => el('div', { class: 'choice-options sticker-options', 'data-category': category },
    parts.filter((part) => part.category === category).map((part) => {
      const name = nameOf(part);
      const input = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', name: 'stickers', value: name, class: 'visually-hidden' }));
      const option = el('label', { class: 'choice-option sticker-option' }, [
        input,
        el('span', { class: 'choice-card' }, [
          el('img', { class: 'choice-media sticker-media', src: part.image, width: part.width, height: part.height, alt: '', loading: 'lazy', decoding: 'async' }),
          // ชื่อที่ browser ตัดกลางคำ: ช่วงห้ามตัดจาก i18n (แบบเดียวกับชื่อซอง — choice-cards.js titleParts)
          stickerNameParts(name)
            ? el('span', { class: 'choice-title' }, stickerNameParts(name).flatMap((part, i) => [i ? el('wbr') : null, el('span', { class: 'nobr', text: part })]))
            : el('span', { class: 'choice-title', text: stickerName(name) }),
          el('span', { class: 'choice-check', 'aria-hidden': 'true', text: '✓' })
        ])
      ]);
      cards.set(name, { input, option });
      return option;
    })));

  const hintId = 'sticker-hint-' + uid;
  const statusId = 'sticker-status-' + uid;
  const count = el('span', { class: 'sticker-count' });
  const full = el('span', { class: 'sticker-full', hidden: true, text: t('create.stickersFull', { max }) });
  const status = el('p', { id: statusId, class: 'choice-status sticker-status small', 'aria-live': 'polite' }, [count, full]);
  const pickedList = el('ul', { class: 'sticker-picked-list' });
  const picked = el('div', { class: 'sticker-picked', hidden: true }, [
    el('p', { class: 'sticker-picked-title small', text: t('create.stickersPicked') }),
    pickedList
  ]);

  const root = /** @type {HTMLFieldSetElement} */ (el('fieldset', { class: 'choice-group sticker-picker', 'aria-describedby': hintId + ' ' + statusId }, [
    el('legend', { text: t('create.stickers') }),
    el('p', { id: hintId, class: 'choice-hint muted small', text: t('create.stickersHint', { max }) }),
    keepNotice,
    strip,
    ...panels,
    status,
    picked
  ]));

  /** ผู้ใช้แก้ส่วนสติกเกอร์แล้ว = เลิกคงของเดิม */
  function edited() {
    keeping = false;
    keepNotice.hidden = true;
  }

  function paint() {
    const isFull = chosen.length >= max;
    for (const [name, { input, option }] of cards) {
      input.checked = chosen.includes(name);
      const locked = isFull && !input.checked;
      option.classList.toggle('is-locked', locked);
      if (locked) input.setAttribute('aria-disabled', 'true');
      else input.removeAttribute('aria-disabled');
    }
    count.textContent = t('create.stickersCount', { n: chosen.length, max });
    full.hidden = !isFull;
    picked.hidden = chosen.length === 0;
    pickedList.replaceChildren(...chosen.map((name) => {
      const part = parts.find((entry) => nameOf(entry) === name);
      const remove = el('button', { type: 'button', class: 'sticker-remove', 'data-name': name, 'aria-label': t('create.stickerRemove', { name: stickerName(name) }) }, [
        el('img', { class: 'sticker-remove-img', src: part.image, width: part.width, height: part.height, alt: '', decoding: 'async' }),
        el('span', { class: 'sticker-remove-x', 'aria-hidden': 'true', text: '×' })
      ]);
      return el('li', null, [remove]);
    }));
  }

  function showCategory() {
    const current = activeTab().value;
    panels.forEach((panel) => { panel.hidden = panel.dataset.category !== current; });
  }

  // ครบแล้ว: ติ๊กการ์ดที่ยังไม่เลือกไม่ได้ (ยกเลิกการสลับของ checkbox ก่อนเกิด change)
  scope.on(root, 'click', (event) => {
    const input = /** @type {HTMLInputElement} */ (event.target);
    if (input instanceof HTMLInputElement && input.name === 'stickers' && input.checked && !chosen.includes(input.value) && chosen.length >= max) {
      event.preventDefault();
    }
  });
  scope.on(root, 'change', (event) => {
    const input = /** @type {HTMLInputElement} */ (event.target);
    if (input.name === 'stickers') {
      if (input.checked && !chosen.includes(input.value) && chosen.length < max) chosen.push(input.value);
      if (!input.checked) chosen = chosen.filter((name) => name !== input.value);
      edited();
      paint();
    } else if (tabs.includes(input)) {
      showCategory();
    }
  });
  // ปุ่มเอาออกในแถบที่เลือกไว้: focus ไปที่ปุ่มถัดไป (หรือก่อนหน้า) — ไม่มีแล้วไปที่การ์ดของชิ้นนั้น
  scope.on(pickedList, 'click', (event) => {
    const button = /** @type {HTMLElement} */ (event.target).closest('.sticker-remove');
    if (!button) return;
    const name = button.getAttribute('data-name');
    const at = chosen.indexOf(name);
    chosen = chosen.filter((entry) => entry !== name);
    edited();
    paint();
    const buttons = pickedList.querySelectorAll('.sticker-remove');
    const next = buttons[Math.min(at, buttons.length - 1)];
    if (next) next.focus();
    else cards.get(name).input.focus();
  });

  function setValue(names) {
    chosen = [...new Set((Array.isArray(names) ? names : []).filter((name) => known.has(name)))].slice(0, max);
    paint();
  }

  setValue(initial);
  showCategory();
  return {
    root,
    getValue: () => (chosen.length ? [...chosen] : null),
    /** ชุดเทศกาล: ใส่ให้ = แก้ส่วนนี้แล้ว */
    setValue(names) {
      setValue(names);
      edited();
    },
    keeping: () => keeping
  };
}
