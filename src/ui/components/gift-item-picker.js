/* gift-item-picker.js — แท็บ "ช็อกโกแลต" / "ตุ๊กตา" ในส่วนของขวัญหลัก (S20)
 * - การ์ด 3 คอลัมน์ (choice-cards: radio จริง ลูกศรใช้ได้) ภาพย่อ + ชื่อ / ความหมายของตัวที่เลือกใต้ grid (live region)
 * - สินค้าจากแคตตาล็อก (category 'gift' ตาม kind) ผ่าน core/products.js — ภาพ lazy: แท็บที่ซ่อนอยู่ไม่โหลดจนกว่าจะเปิด
 * - หน้าแก้ไข: สินค้าเดิมที่เลิกใช้แล้ว (retired) ยังเป็นตัวเลือกที่เลือกไว้ (เหมือน product-picker.js)
 * getValue() คืน productId (รูปแบบ input.productId ของ createGift)
 */
import { getProduct, selectableProducts } from '../../core/products.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { productMeaning, productShortName } from '../format.js';
import { buildChoiceGroup } from './choice-cards.js';

/** หัวข้อของกลุ่มตาม kind */
const LEGEND = { chocolate: 'create.chocolatePick', teddy: 'create.teddyPick' };

/**
 * @param {{ scope: ReturnType<typeof import('../dom.js').createScope>, kind: 'chocolate' | 'teddy', selected?: string | null }} config
 * @returns {{ root: HTMLElement, kind: string, getValue(): string, select(productId: string): boolean }}
 */
export function buildGiftItemPicker({ scope, kind, selected = null }) {
  const products = selectableProducts('gift').filter((product) => product.kind === kind);
  const current = getProduct(selected);
  if (current && current.category === 'gift' && current.kind === kind && !products.includes(current)) products.push(current);
  const meaning = el('p', { class: 'choice-status muted small', 'aria-live': 'polite' });
  const group = buildChoiceGroup({
    name: 'gift-' + kind,
    legend: t(LEGEND[kind]),
    className: 'product-picker gift-item-picker',
    selected: current && current.kind === kind ? current.id : products[0].id,
    footer: el('div', { class: 'choice-footer' }, [meaning]),
    options: products.map((product) => ({
      value: product.id,
      title: productShortName(product.id), // S21: ชื่อสั้นบนการ์ด (ชื่อเต็มอยู่ในป้ายของการ์ดข้อความ)
      accent: product.accent,
      // alt ว่าง: ชื่ออยู่ในการ์ดแล้ว
      media: el('img', {
        class: 'choice-media product-media',
        src: product.thumb,
        width: product.thumbWidth,
        height: product.thumbHeight,
        alt: '',
        loading: 'lazy',
        decoding: 'async'
      })
    }))
  });
  const update = () => { meaning.textContent = productMeaning(group.getValue()); };
  scope.on(group.root, 'change', update);
  update();
  return {
    root: el('div', { class: 'hero-panel', 'data-kind': kind }, [group.root]),
    kind,
    getValue: () => group.getValue(),
    select(productId) {
      if (!group.select(productId)) return false;
      update();
      return true;
    }
  };
}
