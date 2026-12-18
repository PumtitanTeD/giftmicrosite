/* product-picker.js — ตัวเลือกช่อดอกไม้ในหน้าสร้าง (ไม่ใส่ก็ได้)
 * รายการมาจากแคตตาล็อก (src/content/catalog.js) ข้อความมาจาก i18n
 * ใช้กลุ่มตัวเลือกแบบการ์ดร่วมกับตัวเลือกธีม (choice-cards.js)
 *
 * โครง: แถบกรองตามโอกาส ("ทั้งหมด" + โอกาสชุดเดียวกับเทมเพลต) → "ไม่ใส่ดอกไม้" แถบเต็มความกว้าง
 *       → ช่อดอกไม้ 3 คอลัมน์ (ภาพ + ชื่อ) → "เลือกไว้: …" (เมื่อช่อที่เลือกถูกกรองออก) → ความหมายของช่อที่เลือก (aria-live)
 * - แถบกรองเป็น radio จริง (ลูกศรใช้ได้) เลื่อนแนวนอนได้เฉพาะในแถบ ค่าเริ่มต้น "ทั้งหมด"
 *   ไม่มี scrollbar / ขอบจางเฉพาะฝั่งที่ยังเลื่อนต่อได้ (class can-left / can-right) / chip ที่เลือกเลื่อนเข้ามาให้เห็นเอง (S13)
 * - กรองแล้วช่อที่เลือกไว้ไม่อยู่ในผล: ยังเลือกไว้เหมือนเดิม (ซ่อนแค่การ์ด) ไม่เปลี่ยนค่าที่จะบันทึก
 * - การ์ดที่เลือก: ขอบ + เงาเรืองสี accent ของช่อนั้น (--choice-accent)
 * - S16 หน้าแก้ไข: selected เป็นช่อที่เลิกใช้แล้ว (retired) → ยังเป็นตัวเลือกที่เลือกไว้ (ซ่อนการ์ด แสดง "เลือกไว้: …")
 *   บันทึกซ้ำได้ตามนโยบายแคตตาล็อก / เลือกช่ออื่นแล้วกลับมาเลือกช่อนั้นไม่ได้อีก
 */
import { getProduct, productsForOccasion, selectableProducts } from '../../core/products.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { productMeaning, productName, productShortName } from '../format.js';
import { buildChoiceGroup } from './choice-cards.js';
import { buildOccasionFilter } from './occasion-filter.js';

const NONE = ''; // ค่า value ของตัวเลือก "ไม่ใส่ดอกไม้"

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope scope ของ view (ลง listener / timer / งานเก็บกวาดผ่าน scope เสมอ)
 * @param {string | null} [config.selected]
 * @param {string} [config.name]
 * @param {string} [config.category]
 * @param {boolean} [config.includeNone] มีตัวเลือก "ไม่ใส่ดอกไม้" ในกลุ่มเอง (S14: ส่วนดอกไม้ย้ายตัวเลือกนี้ไปไว้บนสุดของทั้งส่วน)
 * @param {string} [config.legend]
 * @param {string | null} [config.hint]
 * @returns {{ root: HTMLFieldSetElement, getValue(): string | null, select(productId: string): boolean }} getValue คืน productId หรือ null เมื่อไม่ใส่
 */
export function buildProductPicker({ scope, selected = null, name = 'product', category = 'flower', includeNone = true, legend = t('create.flowers'), hint = t('create.flowersHint') }) {
  // ความหมายของช่อที่เลือก: screen reader อ่านเมื่อเปลี่ยน (polite) โดยไม่ต้องอ่านความหมายของทุกการ์ด
  const meaning = el('p', { class: 'choice-status muted small', 'aria-live': 'polite' });
  const picked = el('p', { class: 'choice-picked small', hidden: true });

  const filter = buildOccasionFilter({ scope, name: `${name}-occasion` });
  const products = selectableProducts(category);
  const current = getProduct(selected);
  if (current && current.category === category && !products.includes(current)) products.push(current); // เลิกใช้แล้วแต่ของขวัญนี้ใช้อยู่

  const group = buildChoiceGroup({
    name,
    legend,
    hint: hint || undefined,
    className: 'product-picker',
    selected: selected || (includeNone ? NONE : products[0].id),
    header: filter.root,
    footer: el('div', { class: 'choice-footer' }, [picked, meaning]),
    options: [
      ...(includeNone ? [{ value: NONE, title: t('create.flowersNone'), wide: true }] : []),
      ...products.map((product) => ({
        value: product.id,
        title: productShortName(product.id), // S21: ชื่อสั้นถ้ามี (ชื่อเต็มเกิน 2 บรรทัดที่ 375px)
        accent: product.accent,
        // alt ว่าง: ชื่ออยู่ในการ์ดแล้ว ไม่ให้ screen reader อ่านซ้ำ
        media: el('img', {
          class: 'choice-media product-media',
          src: product.thumb, // ภาพย่อ: การ์ดกว้างไม่เกิน ~200px
          width: product.thumbWidth,
          height: product.thumbHeight,
          alt: '',
          loading: 'lazy',
          decoding: 'async'
        })
      }))
    ]
  });

  /** แสดงเฉพาะช่อของโอกาสที่เลือก ("ไม่ใส่ดอกไม้" อยู่เสมอ) + บรรทัด "เลือกไว้" ถ้าช่อที่เลือกถูกกรองออก */
  function update() {
    const shown = new Set(productsForOccasion(filter.value(), category).map((product) => product.id));
    for (const item of group.items) {
      if (item.value !== NONE) item.element.hidden = !shown.has(item.value);
    }
    const productId = group.getValue();
    meaning.textContent = productId ? productMeaning(productId) : '';
    const outside = !!productId && !shown.has(productId);
    picked.hidden = !outside;
    picked.textContent = outside ? t('create.flowersSelected', { name: productName(productId) }) : '';
  }
  // แถบกรองอยู่ใน fieldset เดียวกัน: event change ของทั้งสองกลุ่มมาที่ root
  scope.on(group.root, 'change', update);
  update();

  return {
    root: group.root,
    getValue() {
      return group.getValue() || null;
    },
    /** เลือกช่อจากภายนอก (หน้าภาษาดอกไม้ / ลิงก์ "ส่งดอกนี้") — ไม่มีในตัวเลือก = ไม่ทำอะไร คืน false */
    select(productId) {
      if (!group.select(productId)) return false;
      update();
      return true;
    }
  };
}
