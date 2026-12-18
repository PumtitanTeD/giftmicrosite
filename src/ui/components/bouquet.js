/* bouquet.js — ดอกไม้ตัวหลักของหน้าผู้รับ (อยู่นอกและเหนือการ์ด)
 * รับได้ 3 แบบ: ช่อสำเร็จ (ภาพจากแคตตาล็อก) / ช่อจัดเอง / ดอกเดียว (ประกอบด้วย bouquet-composer.js)
 * ทุกแบบมีแสงเรืองด้านหลังในสี accent + เงาวงรีนุ่มๆ ใต้ช่อ (CSS ล้วน) และใช้ animation ชุดเดียวกัน
 * การลอยขึ้นและการแกว่งควบคุมโดย class ที่ views/view.js ใส่ (styles/unwrap.css)
 *
 * คืนค่า: root / stage (กรอบรอบช่อ — S20 ลูกโป่งวางในนี้หลังช่อ) / image (element ที่แสดงช่อ — ใช้วัดตำแหน่งและแกว่ง) / images (ภาพทั้งหมดที่ต้องถอดรหัส) /
 *         product (entry แคตตาล็อก หรือ { id, category, accent } — ใช้เลือก effect และสี) / decode()
 */
import { el } from '../dom.js';
import { productAlt } from '../format.js';
import { renderCustomBouquet, renderStem } from './bouquet-composer.js';

/**
 * @param {{ kind: 'product', product: import('../../content/catalog.js').Product }
 *   | { kind: 'custom', block: object, accent: string | null, label: string }
 *   | { kind: 'stem', block: object, accent: string | null, label: string }} source
 *   label = ข้อความแทนภาพ (ช่อจัดเอง/ดอกเดียวใช้ป้ายเดียวกับในการ์ด)
 */
export function buildBouquet(source) {
  let image;
  let images;
  let accent;
  let id;
  if (source.kind === 'product') {
    const { product } = source;
    // width/height จากแคตตาล็อก: จองพื้นที่ไว้ก่อนภาพโหลด กัน layout กระโดด
    image = /** @type {HTMLImageElement} */ (el('img', {
      class: 'gift-bouquet-image',
      src: product.image,
      width: product.width,
      height: product.height,
      alt: productAlt(product.id)
    }));
    images = [image];
    accent = product.accent;
    id = product.id;
  } else {
    const art = source.kind === 'custom' ? renderCustomBouquet(source.block) : renderStem(source.block);
    image = art.root;
    image.classList.add('gift-bouquet-image', source.kind === 'custom' ? 'is-custom' : 'is-stem');
    image.removeAttribute('aria-hidden');
    image.setAttribute('role', 'img');
    image.setAttribute('aria-label', source.label);
    images = art.images;
    accent = source.accent;
    id = source.kind;
  }
  const stage = el('div', { class: 'gift-hero-stage' }, [
    el('span', { class: 'gift-bouquet-glow', 'aria-hidden': 'true' }),
    el('span', { class: 'gift-bouquet-shadow', 'aria-hidden': 'true' }),
    image
  ]);
  const root = el('div', { class: 'gift-bouquet', 'data-product': id, 'data-kind': source.kind }, [stage]);
  if (accent) root.style.setProperty('--bouquet-accent', accent); // CSP: ตั้งผ่าน CSSOM ไม่ใช่ style attribute
  return {
    root,
    stage,
    image,
    images,
    // ช่อสำเร็จ = entry ในแคตตาล็อก / จัดเอง-ดอกเดียว = ข้อมูลเท่าที่ effect ต้องใช้ (ประเภท + สี)
    product: source.kind === 'product' ? source.product : { id: source.kind, category: 'flower', accent: accent || null },
    decode: () => Promise.all(images.map((img) => img.decode()))
  };
}
