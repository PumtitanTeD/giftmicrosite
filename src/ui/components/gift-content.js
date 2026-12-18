/* gift-content.js — ตัวของขวัญที่ผู้รับเห็น
 * การ์ด: หัว (eyebrow + ชื่อผู้รับ) → blocks ตามลำดับ → ลายเซ็น
 * การ์ดหลายหน้า (message.pages, อ่านผ่าน messagePages() เสมอ) — S12:
 *   หัวการ์ด (eyebrow ชื่อ ป้ายดอกไม้ รูป) อยู่นิ่ง / เปลี่ยนหน้าเฉพาะส่วนข้อความ (.gift-pages แทนที่ข้อความในตำแหน่งเดิม)
 *   ลายเซ็น + วันที่อยู่ท้ายหน้าสุดท้าย (ใต้ข้อความ) จึงโชว์เฉพาะหน้าสุดท้าย และไม่จองที่บนหน้าอื่น
 *   หน้าเดียว: โครงเดิมทุกอย่าง
 * รูป (S17): 1 รูป = แบบเดิม (+ คำบรรยายใต้รูปถ้ามี) / 2 รูปขึ้นไป = อัลบั้มโพลารอยด์ (photo-album.js) ที่ตำแหน่งของรูปแรก
 *   — อยู่ในหัวการ์ดส่วนที่นิ่ง (ไม่เปลี่ยนตามหน้าข้อความ) / ใช้ได้ทั้งการ์ดกล่องและการ์ดจดหมาย
 * ช่อดอกไม้ (block product): ในการ์ดเป็นป้ายเล็ก "ชื่อช่อ · ความหมาย" ส่วนภาพช่อเป็นตัวหลักอยู่นอกและเหนือการ์ด
 *   — คืนเป็น bouquet ให้ views/view.js วางและทำ animation
 * ของขวัญหลัก (S19–S20): ช่อดอกไม้ / เค้ก / ช็อกโกแลต · ตุ๊กตา (gift-item-hero.js) — ลูกโป่ง (ของเสริม) อยู่หลังของขวัญหลัก
 *   หรือเป็นตัวหลักเองเมื่อไม่มีของขวัญหลัก (balloons.js)
 * สติกเกอร์ + ลายเซ็นมือ (S21 ของเสริม): สติกเกอร์เป็นชั้นบนการ์ด (card-stickers.js — view.js วางตำแหน่งและสั่งเด้ง)
 *   ลายเซ็นมือ (signature-mark.js) อยู่ในส่วนท้ายเหนือบรรทัด "— {from}" (หลายหน้า = หน้าสุดท้าย) — view.js สั่งเขียนตอนถึงหน้าสุดท้าย
 *   ทั้งสองไม่ใช่ block ในลำดับการ์ด (ไม่มีตัววาดใน BLOCK_RENDERERS)
 * สีทั้งหมดมาจากตัวแปร --gift-* ตาม data-theme (styles/themes.css)
 */
import { GEOMETRY } from '../../content/asset-geometry.js';
import { BlockType, heroOf, messagePages } from '../../core/gift.js';
import { getPart } from '../../core/parts.js';
import { dominantStem } from '../../core/compose.js';
import { getProduct } from '../../core/products.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { cakeLabel, flowerLabel, formatDate, productMeaning, productName } from '../format.js';
import { attachBalloons, buildBalloonHero } from './balloons.js';
import { buildBouquet } from './bouquet.js';
import { buildCakeHero } from './cake-hero.js';
import { buildGiftItemHero } from './gift-item-hero.js';
import { buildCardStickers } from './card-stickers.js';
import { buildPhotoAlbum } from './photo-album.js';
import { buildSignatureMark } from './signature-mark.js';

/**
 * ตัววาดต่อชนิด block — เพิ่มชนิดใหม่ (วิดีโอ, ดอกไม้ ฯลฯ) โดยเพิ่ม entry ที่นี่
 * คืน null = ไม่แสดง block นี้
 * @type {Record<string, (block: any, ctx: { gift: import('../../core/gift.js').Gift, resolveAssetUrl: (assetId: string) => string | null, images: HTMLImageElement[] }) => HTMLElement | null>}
 */
const messageText = (text) => el('p', { class: 'gift-view-message', text });

const BLOCK_RENDERERS = {
  // หลายหน้า: ตรงนี้วาดเฉพาะหน้า 1 — หน้าที่เหลือวาดใน buildGiftContent
  [BlockType.Message]: (block) => messageText(messagePages(block)[0]),

  [BlockType.Photo]: (block, ctx) => {
    const url = ctx.resolveAssetUrl(block.assetId);
    if (!url) return null; // asset หาย → แสดงแบบไม่มีรูป
    const size = ctx.resolveAssetSize ? ctx.resolveAssetSize(block.assetId) : null;
    const img = /** @type {HTMLImageElement} */ (el('img', {
      class: 'gift-view-photo',
      src: url,
      width: size ? size.width : null,   // จองพื้นที่ตามสัดส่วนจริงก่อนรูปถอดรหัสเสร็จ
      height: size ? size.height : null,
      alt: block.alt || t('gift.photoAlt', { from: ctx.gift.sender.name })
    }));
    ctx.images.push(img);
    if (!block.caption) return img;
    return el('figure', { class: 'gift-view-figure' }, [img, el('figcaption', { class: 'gift-view-figcaption', text: block.caption })]);
  },

  // สินค้าจากแคตตาล็อก (ช่อดอกไม้): ป้ายเล็กในการ์ด — ภาพช่ออยู่นอกการ์ด (ดู buildGiftContent)
  [BlockType.Product]: (block) => {
    const product = getProduct(block.productId);
    if (!product) return null; // ไม่มีในแคตตาล็อก (ข้อมูลจากเวอร์ชันอื่น) → ข้ามเงียบๆ
    return el('p', {
      class: 'gift-view-product-label',
      'data-product': product.id,
      text: t('gift.productLabel', { name: productName(product.id), meaning: productMeaning(product.id) })
    });
  },

  // ดอกเดียว / ช่อจัดเอง (S14): ป้ายเล็กในการ์ดแบบเดียวกับช่อสำเร็จ — ภาพอยู่นอกการ์ด
  [BlockType.Stem]: (block) => (usableFlower(block) ? el('p', { class: 'gift-view-product-label', 'data-kind': 'stem', text: flowerLabel(block, isStem) }) : null),
  [BlockType.BouquetCustom]: (block) => (usableFlower(block) ? el('p', { class: 'gift-view-product-label', 'data-kind': 'custom', text: flowerLabel(block, isStem) }) : null),
  // เค้ก (S19): ป้าย "<ชื่อเค้ก> · เทียน n เล่ม" — ตัวเค้กอยู่นอกการ์ด
  [BlockType.Cake]: (block) => (usableFlower(block) ? el('p', { class: 'gift-view-product-label', 'data-kind': 'cake', text: cakeLabel(block) }) : null)
};

const isStem = (id) => !!getPart('stem', id);

/** ของขวัญหลักที่แสดงได้: ช่อสำเร็จที่มีในแคตตาล็อก / ดอกเดียวที่มีก้าน / ช่อจัดเองที่มีดอกที่รู้จักอย่างน้อย 1 ดอก / เค้กที่รู้จัก (S19) */
function usableFlower(block) {
  if (block.type === BlockType.Cake) return !!getPart('cake', block.productId);
  if (block.type === BlockType.Product) return !!getProduct(block.productId);
  if (block.type === BlockType.Stem) return isStem(block.productId);
  if (block.type === BlockType.BouquetCustom) return (block.stems || []).some((item) => isStem(item.productId));
  return false;
}

/** ของขวัญหลักเหนือการ์ด (ช่อดอกไม้ / เค้ก) จาก heroOf — แสดงไม่ได้ = ไม่มี */
function bouquetFor(block, options = {}) {
  if (!block || !usableFlower(block)) return null;
  if (block.type === BlockType.Cake) return buildCakeHero({ block, scope: options.scope, reducedMotion: options.reducedMotion });
  if (block.type === BlockType.Product) {
    const product = getProduct(block.productId);
    // S20: ช็อกโกแลต / ตุ๊กตา (category gift) แตะได้ / ช่อดอกไม้ = ภาพนิ่ง
    if (product.category === 'gift') return buildGiftItemHero({ product, scope: options.scope, reducedMotion: options.reducedMotion });
    return buildBouquet({ kind: 'product', product });
  }
  const label = flowerLabel(block, isStem);
  if (block.type === BlockType.Stem) return buildBouquet({ kind: 'stem', block, accent: getPart('stem', block.productId).accent, label });
  const dominant = dominantStem(block.stems);
  return buildBouquet({ kind: 'custom', block, accent: dominant ? getPart('stem', dominant).accent : null, label });
}

/**
 * การ์ดแบบจดหมาย (packaging = envelope, S13): พื้นการ์ด = ภาพ letter/plate ของซอง, ข้อความอยู่ใน safe area
 * ระยะขอบ = สัดส่วนของความกว้างการ์ด (ตัวเลขไม่มีหน่วย) คำนวณจาก GEOMETRY.sheet (อัตราส่วนขั้นต่ำ = canvas ของแผ่น 1000×1400 = 5:7)
 * กระดาษ: สีหมึกจากแคตตาล็อก (--letter-ink) / อะคริลิก: ตัวอักษรแบบสลักตามธีม (styles/envelope.css)
 * @param {HTMLElement} card
 * @param {{ image: string, material: 'paper' | 'acrylic', ink?: string, fixedTextSafe?: boolean }} letter
 *   fixedTextSafe (S19 จดหมายเทศกาล) = จอแคบใช้ textSafe เดียวกับจอกว้าง (ลายของแผ่นอยู่ชิดพื้นที่ข้อความ)
 */
function styleAsLetter(card, letter, scope) {
  const [w, h] = GEOMETRY.sheet.canvas;
  const safe = GEOMETRY.sheet.textSafe;
  const narrow = letter.fixedTextSafe ? safe : GEOMETRY.sheet.textSafeNarrow; // จอ < 400px (styles/envelope.css สลับใช้)
  const ratio = (value) => (value / w).toFixed(4); // CSS คูณกับความกว้างการ์ด (padding % ใช้ไม่ได้: คิดจากกล่องแม่ ไม่ใช่การ์ด)
  card.classList.add('is-letter', letter.material === 'acrylic' ? 'is-acrylic' : 'is-paper');
  const vars = {
    // url() ใน custom property ถูกตีความเทียบกับไฟล์ CSS ที่ใช้ var() (styles/) → ต้องเป็น URL เต็มเทียบกับหน้าเว็บ
    '--letter-bg': `url("${new URL(letter.image, document.baseURI).href}")`,
    '--letter-ratio': `${w} / ${h}`,
    // ค่าที่ใช้จริง (--letter-pad-*) เลือกใน CSS ตามความกว้างจอ — inline style ชนะ media query จึงตั้งเป็นชื่อแยก
    '--letter-pad-wide-l': ratio(safe.x0),
    '--letter-pad-wide-r': ratio(w - safe.x1),
    '--letter-pad-wide-t': ratio(safe.y0),
    '--letter-pad-wide-b': ratio(h - safe.y1),
    '--letter-pad-narrow-l': ratio(narrow.x0),
    '--letter-pad-narrow-r': ratio(w - narrow.x1),
    '--letter-pad-narrow-t': ratio(narrow.y0),
    '--letter-pad-narrow-b': ratio(h - narrow.y1)
  };
  if (letter.ink) vars['--letter-ink'] = letter.ink;
  for (const [name, value] of Object.entries(vars)) card.style.setProperty(name, value); // CSP: ผ่าน CSSOM
  if (scope) fitLetterPadding(card, letter, scope);
}

/** จอแคบ (styles/envelope.css สลับระยะขอบที่ 399px เดียวกัน) */
const NARROW_QUERY = '(max-width: 399px)';
const MIN_PAD_RATIO = 0.04; // ระยะขอบต่ำสุด 4% ของความกว้างการ์ด (การ์ดสูงมาก — ขอบซ้ายขวาของแผ่นถูกครอปออก)

/**
 * ระยะขอบจริงของการ์ดจดหมาย (S19): ภาพแผ่นวางแบบ cover จึงขยายตามด้านที่ต้องคลุม — คำนวณให้พื้นที่ข้อความ (textSafe)
 * ของแผ่นตรงกับตำแหน่งที่แผ่นถูกวางจริง แล้วตั้ง --letter-pad-px-* (ระยะเปลี่ยน → ความสูงเปลี่ยน → วัดใหม่ ลู่เข้าเอง)
 * ใช้ขนาด layout ของ ResizeObserver (ไม่นับ transform ระหว่างจดหมายขยายเป็นการ์ด) / หยุดตอน dispose
 */
function fitLetterPadding(card, letter, scope) {
  if (typeof ResizeObserver !== 'function') return;
  const [W, H] = GEOMETRY.sheet.canvas;
  const narrow = typeof matchMedia === 'function' ? matchMedia(NARROW_QUERY) : null;
  const current = { t: -1, r: -1, b: -1, l: -1 };
  const observer = new ResizeObserver(([entry]) => {
    const size = entry.borderBoxSize && entry.borderBoxSize[0];
    const cw = size ? size.inlineSize : card.offsetWidth;
    const ch = size ? size.blockSize : card.offsetHeight;
    if (!cw || !ch) return;
    const safe = !letter.fixedTextSafe && narrow && narrow.matches ? GEOMETRY.sheet.textSafeNarrow : GEOMETRY.sheet.textSafe;
    const s = Math.max(cw / W, ch / H);
    const ox = (cw - W * s) / 2;
    const oy = (ch - H * s) / 2;
    const min = cw * MIN_PAD_RATIO;
    const next = {
      t: Math.max(min, safe.y0 * s + oy),
      r: Math.max(min, cw - (safe.x1 * s + ox)),
      b: Math.max(min, ch - (safe.y1 * s + oy)),
      l: Math.max(min, safe.x0 * s + ox)
    };
    for (const side of ['t', 'r', 'b', 'l']) {
      if (Math.abs(next[side] - current[side]) < 0.5) continue; // กันวนไม่จบจากเศษ px
      current[side] = next[side];
      card.style.setProperty('--letter-pad-px-' + side, next[side].toFixed(1) + 'px');
    }
  });
  observer.observe(card);
  scope.onDispose(() => observer.disconnect());
}

/**
 * @param {import('../../core/gift.js').Gift} gift ของขวัญที่ normalize แล้ว
 * @param {{ resolveAssetUrl: (assetId: string) => string | null, resolveAssetSize?: (assetId: string) => { width: number, height: number } | null, letter?: { image: string, material: 'paper' | 'acrylic', ink?: string, fixedTextSafe?: boolean } | null, scope?: ReturnType<typeof import('../dom.js').createScope>, reducedMotion?: () => boolean }} options
 *   letter = การ์ดแบบจดหมาย (ซองที่ถอดรหัสภาพสำเร็จแล้วเท่านั้น — ไม่มี = การ์ดแบบเดิม)
 *   scope / reducedMotion = ให้อัลบั้มรูปลง listener (ไม่ใส่ = สร้างโครงอย่างเดียว)
 * @returns {{ root: HTMLElement, card: HTMLElement, title: HTMLElement, images: HTMLImageElement[], bouquet: ReturnType<typeof buildBouquet> | null, paged: { box: HTMLElement, pages: HTMLElement[], foot: HTMLElement } | null, album: ReturnType<typeof buildPhotoAlbum> | null, stickers: ReturnType<typeof buildCardStickers>, signature: ReturnType<typeof buildSignatureMark> }}
 *   images = ภาพทั้งหมดใน card (ใช้ถอดรหัสล่วงหน้า) / bouquet = ช่อดอกไม้ของ block product แรกที่มีในแคตตาล็อก (ยังไม่อยู่ใน root)
 *   paged = การ์ดหลายหน้า (null = หน้าเดียว) — view.js สร้างตัวเปลี่ยนหน้าจากส่วนนี้
 *   stickers / signature = สติกเกอร์บนการ์ด / ลายเซ็นมือ (S21 — null = ไม่มีหรือแสดงไม่ได้)
 */
export function buildGiftContent(gift, { resolveAssetUrl, resolveAssetSize, letter = null, scope, reducedMotion }) {
  /** @type {HTMLImageElement[]} */
  const images = [];
  const ctx = { gift, resolveAssetUrl, resolveAssetSize, images };
  const messageBlock = gift.blocks.find((block) => block.type === BlockType.Message);
  const texts = messageBlock ? messagePages(messageBlock) : [];
  /** @type {{ box: HTMLElement, pages: HTMLElement[], foot: HTMLElement } | null} */
  let paged = null;
  if (texts.length > 1) {
    const pages = texts.map((text) => el('section', { class: 'gift-page' }, [messageText(text)]));
    paged = { box: el('div', { class: 'gift-pages' }, pages), pages, foot: null };
  }
  // อัลบั้ม (S17): รูปที่โหลดได้ 2 รูปขึ้นไป → อัลบั้มเดียวที่ตำแหน่งของรูปแรก (รูปที่ asset หายถูกข้าม)
  const photos = gift.blocks
    .filter((block) => block.type === BlockType.Photo && resolveAssetUrl(block.assetId))
    .map((block) => {
      const size = resolveAssetSize ? resolveAssetSize(block.assetId) : null;
      return { id: block.id, url: resolveAssetUrl(block.assetId), width: size && size.width, height: size && size.height, caption: block.caption || '' };
    });
  const album = photos.length > 1 ? buildPhotoAlbum({ photos, from: gift.sender.name, scope, reducedMotion }) : null;
  if (album) images.push(...album.images);
  let albumPlaced = false;
  const blocks = gift.blocks
    .map((block) => {
      if (paged && block === messageBlock) return paged.box; // หลายหน้า: ส่วนเปลี่ยนหน้าอยู่ตรงตำแหน่งของข้อความ
      if (album && block.type === BlockType.Photo) {
        if (albumPlaced || !resolveAssetUrl(block.assetId)) return null;
        albumPlaced = true;
        return album.root;
      }
      const render = BLOCK_RENDERERS[block.type];
      return render ? render(block, ctx) : null; // ชนิดที่ไม่รู้จัก → ข้ามเงียบๆ
    })
    .filter(Boolean);

  const dateLabel = formatDate(gift.createdAt);
  const title = el('h1', { class: 'gift-view-to', text: gift.recipient.name });
  const head = el('header', { class: 'gift-view-head' }, [
    el('p', { class: 'gift-view-eyebrow', text: t('gift.eyebrow') }),
    title
  ]);
  // ลายเซ็นมือ (S21): เหนือบรรทัด "— {from}"
  const signatureBlock = gift.blocks.find((block) => block.type === BlockType.Signature);
  const signature = signatureBlock ? buildSignatureMark(signatureBlock, { from: gift.sender.name, reducedMotion }) : null;
  const foot = el('footer', { class: 'gift-view-foot' }, [
    signature ? signature.root : null,
    el('p', { class: 'gift-view-sign', text: t('gift.signature', { from: gift.sender.name }) }),
    dateLabel ? el('time', { class: 'gift-view-date', datetime: gift.createdAt, text: dateLabel }) : null
  ]);

  // หลายหน้า: ลายเซ็นอยู่ท้ายหน้าสุดท้าย — ความสูงส่วนข้อความ = หน้าที่ยาวที่สุดรวมสิ่งที่อยู่ในหน้านั้น
  if (paged) {
    paged.foot = foot;
    paged.pages[paged.pages.length - 1].append(foot);
  }
  const card = el('div', { class: paged ? 'gift-view-card is-paged' : 'gift-view-card' }, [head, ...blocks, paged ? null : foot]);
  if (letter) styleAsLetter(card, letter, scope);
  // สติกเกอร์ (S21): ชั้นบนการ์ด — ตำแหน่งวางตอนการ์ดอยู่ที่จริงแล้ว (view.js)
  const stickerBlock = gift.blocks.find((block) => block.type === BlockType.Stickers);
  const stickers = stickerBlock ? buildCardStickers(stickerBlock, { scope }) : null;
  if (stickers) {
    card.classList.add('has-stickers');
    card.appendChild(stickers.root);
    images.push(...stickers.images);
  }

  const root = el('article', { class: 'gift-view', 'data-theme': gift.theme }, [card]);
  let bouquet = bouquetFor(heroOf(gift), { scope, reducedMotion }); // ของขวัญหลัก 1 ชิ้น (S19)
  // ลูกโป่ง (S20): หลังของขวัญหลัก / ไม่มีของขวัญหลัก = กลุ่มลูกโป่งเป็นตัวหลักเอง
  const balloons = gift.blocks.find((block) => block.type === BlockType.Balloons && Array.isArray(block.colors));
  if (balloons) bouquet = bouquet ? attachBalloons(bouquet, balloons, { scope, reducedMotion }) : buildBalloonHero(balloons, { scope, reducedMotion });
  if (bouquet && bouquet.attach) bouquet.attach(root); // เค้ก / ช็อกโกแลต / ตุ๊กตา: stage ของ effect ตอนแตะ

  return { root, card, title, images, bouquet, paged, album, stickers, signature };
}
