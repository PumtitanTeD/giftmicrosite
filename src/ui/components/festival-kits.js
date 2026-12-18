/* festival-kits.js — "เริ่มจากชุดเทศกาล" บนสุดของหน้าสร้าง (S18 — หน้าแก้ไขไม่แสดง)
 * การ์ดเล็ก 3 ใบ (ปุ่มจริง): ภาพย่อช่อเทศกาลบนพื้นสีของธีมนั้น + ชื่อเทศกาล
 * แตะแล้ว gift-form.js ตั้งค่าให้ (ธีม + ช่อ + ซอง + เปิดเทมเพลตที่โอกาสนั้น) — component นี้แค่แจ้งว่าเลือกชุดไหน
 * ข้อมูลชุด: src/content/festivals.js / ชื่อ: occasion.<id>.name
 */
import { FESTIVALS } from '../../content/festivals.js';
import { getProduct } from '../../core/products.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

const TITLE_ID = 'festival-title';

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {(festival: import('../../content/festivals.js').Festival) => void} config.onPick
 * @returns {{ root: HTMLElement }}
 */
export function buildFestivalKits({ scope, onPick }) {
  const cards = FESTIVALS.map((festival) => {
    const product = getProduct(festival.product);
    const button = el('button', { type: 'button', class: 'festival-card', 'data-festival': festival.id }, [
      el('span', { class: 'festival-media', 'data-theme': festival.theme, 'aria-hidden': 'true' }, [
        product ? el('img', { src: product.thumb, alt: '', width: product.thumbWidth, height: product.thumbHeight, loading: 'lazy', decoding: 'async' }) : null
      ]),
      el('span', { class: 'festival-name', text: t(`occasion.${festival.id}.name`) })
    ]);
    scope.on(button, 'click', () => onPick(festival));
    return el('li', null, [button]);
  });
  return {
    root: el('section', { class: 'festival-kits', 'aria-labelledby': TITLE_ID }, [
      el('h2', { id: TITLE_ID, class: 'festival-title', text: t('create.festivalTitle') }),
      el('ul', { class: 'festival-list' }, cards)
    ])
  };
}
