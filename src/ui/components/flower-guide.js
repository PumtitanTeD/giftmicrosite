/* flower-guide.js — เนื้อหาภาษาดอกไม้ (S15): คำนำ + แถบกรองตามโอกาส + การ์ดดอกไม้ + หมายเหตุ
 * ใช้ 2 ที่ด้วยเนื้อหาเดียวกัน: หน้า #/flowers (views/flowers.js) และ <dialog> ในตัวเลือกดอกไม้ของหน้าสร้าง (flower-picker.js)
 *
 * การ์ด: ภาพย่อ / ชื่อ / ความหมายสั้น (ข้อความเดิม) / คำอธิบาย / chip "เหมาะกับ" / ปุ่ม "ส่งดอกนี้"
 * - "ส่งดอกนี้": มีช่อสำเร็จ → โหมดช่อสำเร็จ / มีแต่ดอกเดี่ยว → โหมดดอกเดียว / ดอกเสริม → ไม่มีปุ่ม (core/flowers.js sendTarget)
 *   หน้า #/flowers เป็นลิงก์ไป #/create?product=… หรือ ?stem=… / ใน dialog เป็นปุ่มที่เลือกดอกในฟอร์มเดิม (onSend) ไม่เปลี่ยนหน้า
 * - ปุ่ม "ส่งดอกนี้" มีหลายปุ่มข้อความเดียวกัน: aria-describedby ชี้ชื่อดอก ให้ screen reader รู้ว่าปุ่มของดอกไหน
 */
import { flowerImage, flowerKeys, flowerOccasions, flowersFor, sendTarget } from '../../core/flowers.js';
import { FLOWERS } from '../../content/flowers.js';
import { t } from '../../i18n/th.js';
import { Href } from '../router.js';
import { el } from '../dom.js';
import { buildOccasionFilter } from './occasion-filter.js';

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {string} config.idPrefix คำนำหน้า id/name (ไม่ซ้ำกันในหน้าเดียวกัน)
 * @param {'h2' | 'h3'} [config.heading] ระดับหัวข้อของชื่อดอก (ใต้หัวข้อของหน้าหรือของ dialog)
 * @param {(target: { product: string } | { stem: string }) => void} [config.onSend] ไม่ใส่ = ปุ่มเป็นลิงก์ไปหน้าสร้าง
 * @returns {{ root: HTMLElement }}
 */
export function buildFlowerGuide({ scope, idPrefix, heading = 'h2', onSend }) {
  const filter = buildOccasionFilter({ scope, name: `${idPrefix}-occasion` });

  const cards = FLOWERS.map((entry) => {
    const keys = flowerKeys(entry);
    const image = flowerImage(entry);
    const target = sendTarget(entry);
    const occasions = flowerOccasions(entry);
    const nameId = `${idPrefix}-name-${entry.id}`;
    let send = null;
    if (target) {
      send = onSend
        ? el('button', { type: 'button', class: 'btn btn-secondary btn-sm flower-send', 'aria-describedby': nameId, text: t('flowers.send') })
        : el('a', { href: Href.createWith(target), class: 'btn btn-secondary btn-sm flower-send', 'aria-describedby': nameId, text: t('flowers.send') });
      if (onSend) scope.on(send, 'click', () => onSend(target));
    }
    const card = el('li', { class: 'flower-card', 'data-flower': entry.id }, [
      el('div', { class: 'flower-card-media' }, [
        image ? el('img', { src: image.src, width: image.width, height: image.height, alt: '', loading: 'lazy', decoding: 'async' }) : null
      ]),
      el('div', { class: 'flower-card-body' }, [
        el(heading, { id: nameId, class: 'flower-card-name', text: t(keys.name) }),
        el('p', { class: 'flower-card-meaning', text: t(keys.meaning) }),
        el('p', { class: 'flower-card-desc small', text: t(keys.desc) }),
        occasions.length
          ? el('div', { class: 'flower-suits' }, [
            el('span', { class: 'flower-suits-label small muted', text: t('flowers.suits') }),
            el('ul', { class: 'flower-suits-list' }, occasions.map((id) => el('li', { class: 'flower-suit small', text: t(`occasion.${id}.name`) })))
          ])
          : null,
        send
      ])
    ]);
    return { entry, card };
  });

  const list = el('ul', { class: 'flower-list' }, cards.map((item) => item.card));
  function update() {
    const shown = new Set(flowersFor(filter.value()).map((entry) => entry.id));
    for (const { entry, card } of cards) card.hidden = !shown.has(entry.id);
  }
  scope.on(filter.root, 'change', update);
  update();

  return {
    root: el('div', { class: 'flower-guide' }, [
      el('p', { class: 'flower-guide-lead muted', text: t('flowers.lead') }),
      filter.root,
      list,
      el('p', { class: 'flower-guide-note small muted', text: t('flowers.note') })
    ])
  };
}
