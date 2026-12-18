/* cake-picker.js — แท็บ "เค้ก" ในส่วนของขวัญหลัก (S19)
 * - grid เค้ก 5 แบบ 3 คอลัมน์ (choice-cards: radio จริง) / สีเทียน 3 วงกลมสี / จำนวนเทียน – n + (LIMITS.cakeCandles ค่าเริ่มต้น 3)
 * - ภาพตัวอย่างเค้กพร้อมเทียนจุดไฟ (cake-composer.js — ไฟนิ่ง) อัปเดตทุกครั้งที่เปลี่ยน + ป้าย "<ชื่อเค้ก> · เทียน n เล่ม" (live region)
 * - ภาพเค้กในตัวเลือก/ตัวอย่าง lazy: แท็บที่ซ่อนอยู่ไม่โหลดภาพจนกว่าจะเปิดแท็บเค้ก
 * getValue() คืน { productId, candleColor, candleCount } (รูปแบบ input.cake ของ createGift)
 */
import { LIMITS } from '../../config.js';
import { CANDLE_COLORS, candlePartId } from '../../core/compose.js';
import { getPart, partsOf } from '../../core/parts.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { cakeLabel, cakeName } from '../format.js';
import { renderCake } from './cake-composer.js';
import { buildChoiceGroup } from './choice-cards.js';
import { buildStepper, buildSwatches } from './controls.js';

const DEFAULT_CANDLES = 3;

/**
 * @param {{ scope: ReturnType<typeof import('../dom.js').createScope> }} config
 * @returns {{ root: HTMLElement, getValue(): { productId: string, candleColor: string, candleCount: number }, setValue(cake: object): void }}
 */
export function buildCakePicker({ scope }) {
  const { min, max } = LIMITS.cakeCandles;
  let count = DEFAULT_CANDLES;
  const cakes = partsOf('cake');
  const choice = buildChoiceGroup({
    name: 'cake',
    legend: t('create.cakePick'),
    className: 'cake-picker',
    selected: cakes[0].id,
    options: cakes.map((part) => ({
      value: part.id,
      title: cakeName(part.id),
      accent: part.accent,
      media: el('img', { class: 'choice-media cake-media', src: part.image, width: part.width, height: part.height, alt: '', loading: 'lazy', decoding: 'async' })
    }))
  });
  const colors = buildSwatches({
    name: 'cake-candle',
    legend: t('create.candleColor'),
    kind: 'candle',
    parts: CANDLE_COLORS.map((color) => ({ id: color, swatch: getPart('candle', candlePartId(color)).swatch })),
    scope,
    onChange: () => update()
  });
  const stepper = buildStepper({
    lessLabel: t('create.candleLess'),
    moreLabel: t('create.candleMore'),
    scope,
    onStep: (delta) => {
      count = Math.max(min, Math.min(max, count + delta));
      update();
    }
  });
  const art = el('div', { class: 'cake-art' });
  const label = el('p', { class: 'cake-preview-label small', 'aria-live': 'polite' });

  const value = () => ({ productId: choice.getValue(), candleColor: colors.getValue(), candleCount: count });
  function update() {
    stepper.set(count, count < max, count > min);
    const cake = value();
    art.replaceChildren(renderCake(cake, { lazy: true }).root);
    label.textContent = cakeLabel(cake);
  }
  scope.on(choice.root, 'change', update);
  update();

  return {
    root: el('div', { class: 'hero-panel cake-panel', 'data-kind': 'cake' }, [
      el('div', { class: 'cake-preview' }, [art, label]),
      el('div', { class: 'cake-controls' }, [
        choice.root,
        colors.root,
        el('fieldset', { class: 'swatch-group cake-count' }, [el('legend', { text: t('create.candleCount') }), stepper.root])
      ])
    ]),
    getValue: value,
    /** ค่าเดิมจากของขวัญ (หน้าแก้ไข) — เค้ก/สีที่ไม่รู้จักคงค่าเริ่มต้น / จำนวนถูกจำกัดในช่วง */
    setValue(cake) {
      if (!cake) return;
      choice.select(cake.productId);
      colors.setValue(cake.candleColor);
      if (Number.isInteger(cake.candleCount)) count = Math.max(min, Math.min(max, cake.candleCount));
      update();
    }
  };
}
