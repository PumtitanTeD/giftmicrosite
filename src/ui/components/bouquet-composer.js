/* bouquet-composer.js — วาดผลการจัดช่อ (core/compose.js) เป็น DOM: ตัวเดียวใช้ทั้งภาพตัวอย่าง หน้าผู้รับ และรูปย่อ
 *
 * - กรอบ = canvas ของ composition (ช่อ 1120×1400 / ดอกเดียว 600×1500) ด้วย aspect-ratio
 * - ทุกชั้นวางด้วย % ของกรอบ (left/top/width) และหมุนรอบกึ่งกลางหัวดอก (transform-origin %) → ย่อขยายตามความกว้างกรอบเอง
 *   ไม่ต้องวัดด้วย JS และใช้ได้ทุกขนาด (รูปย่อ 72px ถึงหน้าผู้รับ)
 * - ชั้นที่ clipped (ก้าน ดอกเสริม) อยู่ในกลุ่มเดียวที่ตัดด้วย clip-path ตาม composition.clip
 * - ตำแหน่งตั้งผ่าน CSSOM (style.setProperty) — CSP ห้าม style attribute
 *
 * buildStemHead(): หัวดอกสี่เหลี่ยมจัตุรัส — ใช้รูปย่อ <id>-thumb.webp 240×240 (S15) ถ้ามี ไม่เช่นนั้นครอปจากภาพก้านตาม STEM_HEADS
 */
import { STEM_HEADS } from '../../content/asset-geometry.js';
import { anchorOf, composeBouquet, composeStem } from '../../core/compose.js';
import { el } from '../dom.js';

const pct = (value, total) => (value / total * 100).toFixed(3) + '%';

/**
 * @param {import('../../core/compose.js').Composition} composition
 * @param {{ lazy?: boolean, className?: string }} [options]
 * @returns {{ root: HTMLElement, images: HTMLImageElement[], decode(): Promise<unknown> }}
 */
export function renderComposition(composition, { lazy = false, className = '' } = {}) {
  const [W, H] = composition.canvas;
  /** @type {HTMLImageElement[]} */
  const images = [];
  const layerEl = (layer) => {
    const img = /** @type {HTMLImageElement} */ (el('img', {
      class: 'composer-layer composer-' + layer.kind,
      src: layer.src,
      alt: '',
      width: Math.round(layer.width),
      height: Math.round(layer.height),
      decoding: 'async',
      loading: lazy ? 'lazy' : null,
      draggable: 'false'
    }));
    img.style.setProperty('left', pct(layer.left, W));
    img.style.setProperty('top', pct(layer.top, H));
    img.style.setProperty('width', pct(layer.width, W));
    if (layer.index !== undefined) img.style.setProperty('--i', String(layer.index)); // ลำดับไล่ดับเทียน (S19 cake-composer)
    if (layer.rotate) {
      img.style.setProperty('transform-origin', `${pct(layer.originX, layer.width)} ${pct(layer.originY, layer.height)}`);
      img.style.setProperty('transform', `rotate(${layer.rotate}deg)`);
    }
    images.push(img);
    return img;
  };

  const root = el('div', { class: ('composer ' + className).trim(), 'aria-hidden': 'true' });
  root.style.setProperty('--composer-ratio', `${W} / ${H}`);
  root.style.setProperty('--composer-w', String(W)); // ให้ CSS คำนวณความกว้างจากความสูงสูงสุดได้ (ไม่เขียนขนาด canvas ซ้ำ)
  root.style.setProperty('--composer-h', String(H));
  let clipGroup = null;
  for (const layer of composition.layers) {
    if (layer.clipped && composition.clip) {
      if (!clipGroup) {
        clipGroup = el('div', { class: 'composer-clip' });
        clipGroup.style.setProperty('clip-path', 'polygon(' + composition.clip.map(([x, y]) => `${pct(x, W)} ${pct(y, H)}`).join(', ') + ')');
        root.appendChild(clipGroup);
      }
      clipGroup.appendChild(layerEl(layer));
    } else {
      root.appendChild(layerEl(layer));
    }
  }
  return { root, images, decode: () => Promise.all(images.map((image) => image.decode())) };
}

/** ช่อจัดเอง (block bouquet-custom หรือค่าระหว่างแก้) */
export const renderCustomBouquet = (block, options) => renderComposition(composeBouquet(block), options);

/** ดอกเดียว + ปลอก */
export const renderStem = (block, options) => renderComposition(composeStem(block), { ...options, className: ((options && options.className) || '') + ' composer-stem' });

/**
 * หัวดอกครอปสี่เหลี่ยมจัตุรัส (ด้านยาว 1.15 เท่าของกรอบหัวดอก กึ่งกลางที่หัวดอก)
 * @param {{ id: string, image: string, width: number, height: number }} part ชิ้นส่วนใน PARTS.stem / PARTS.filler
 * @param {{ lazy?: boolean }} [options]
 */
export function buildStemHead(part, { lazy = true } = {}) {
  if (part.thumb) {
    const thumb = /** @type {HTMLImageElement} */ (el('img', {
      class: 'stem-head-img is-thumb', src: part.thumb, alt: '', width: part.thumbSize, height: part.thumbSize,
      decoding: 'async', loading: lazy ? 'lazy' : null, draggable: 'false'
    }));
    return { root: el('span', { class: 'stem-head', 'aria-hidden': 'true' }, [thumb]), image: thumb };
  }
  const head = STEM_HEADS[part.id];
  const [cx, cy] = anchorOf(part.id);
  const side = head ? Math.max(head.x1 - head.x0, head.y1 - head.y0) * 1.15 : part.width * 0.6;
  const img = /** @type {HTMLImageElement} */ (el('img', {
    class: 'stem-head-img', src: part.image, alt: '', width: part.width, height: part.height,
    decoding: 'async', loading: lazy ? 'lazy' : null, draggable: 'false'
  }));
  img.style.setProperty('width', pct(part.width, side));
  img.style.setProperty('left', pct(-(cx - side / 2), side));
  img.style.setProperty('top', pct(-(cy - side / 2), side)); // % ของความสูงกรอบ = ความกว้าง (จัตุรัส)
  return { root: el('span', { class: 'stem-head', 'aria-hidden': 'true' }, [img]), image: img };
}
