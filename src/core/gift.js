/* gift.js — data model v2 ของของขวัญ (pure logic: ไม่แตะ DOM และ storage)
 * รายละเอียด schema และนโยบาย migration: docs/DATA-MODEL.md
 */
import { LIMITS, SCHEMA_VERSION } from '../config.js';
import { AppError, ErrorCode } from './errors.js';
import { newId as defaultNewId } from './ids.js';
import { hasPart } from './parts.js';
import { getProduct } from './products.js';
import { isOffsetIso, scheduleIssue } from './schedule.js';
import { readableStrokes, signatureIssue } from './signature.js';
import { normalizeTheme } from './themes.js';

export { normalizeTheme };

/**
 * @typedef {{ id: string, type: 'message', text: string, pages?: string[] }} MessageBlock
 *   pages = การ์ดหลายหน้า (เพิ่มใน S10 ไม่บังคับ) — ถ้ามี text ต้องเท่ากับ pages ต่อกันด้วย PAGE_SEPARATOR
 *   (โค้ดที่ไม่รู้จัก pages จึงยังแสดงข้อความครบ) / ไม่มี pages = หน้าเดียวคือ text
 * @typedef {{ id: string, type: 'photo', assetId: string, thumbAssetId?: string, alt?: string, caption?: string }} PhotoBlock
 *   thumbAssetId = รูปย่อสำหรับหน้ารายการ (เพิ่มใน S9 ไม่บังคับ — ของขวัญเดิมไม่มี ใช้รูปเต็มแทน)
 *   caption = คำบรรยายรูป ≤ LIMITS.photoCaption (S17 ไม่บังคับ — ว่าง = ไม่มี field) / รูปหลายรูป = photo block หลายตัว ลำดับรูป = ลำดับ block
 * @typedef {{ id: string, type: 'product', productId: string }} ProductBlock สินค้าจากแคตตาล็อก (src/content/catalog.js)
 * @typedef {{ id: string, type: 'stem', productId: string, sleeve: string }} StemBlock ดอกเดียว (S10)
 *   productId = id ใน PARTS.stem / sleeve = id ใน PARTS.sleeve
 * @typedef {{ productId: string, count: number }} BouquetItem
 * @typedef {{ id: string, type: 'bouquet-custom', stems: BouquetItem[], fillers: BouquetItem[], wrap: string, ribbon: string }} CustomBouquetBlock
 *   จัดช่อเอง (S10): stems อ้าง PARTS.stem, fillers อ้าง PARTS.filler, wrap/ribbon อ้าง PARTS.wrap/ribbon
 * @typedef {{ type: 'box' } | { type: 'envelope', envelopeId: string }} Packaging
 *   บรรจุภัณฑ์ (S10): ไม่มี field packaging = box / envelopeId = id ใน PARTS.envelope
 * @typedef {{ id: string, type: 'cake', productId: string, candleColor: 'pink' | 'blue' | 'gold', candleCount: number }} CakeBlock
 *   เค้กเป่าเทียน (S19): productId = id ใน PARTS.cake / candleColor → PARTS.candle 'candle-<สี>' / candleCount = LIMITS.cakeCandles
 * @typedef {{ id: string, type: 'balloons', colors: string[] }} BalloonsBlock
 *   ลูกโป่ง (S20): ของเสริม ไม่นับในของขวัญหลัก / colors = สีไม่ซ้ำ 1–5 จาก BALLOON_COLORS → PARTS.balloon 'balloon-<สี>'
 * @typedef {{ id: string, type: 'stickers', items: { id: string }[] }} StickersBlock
 *   สติกเกอร์บนการ์ด (S21): ของเสริม / items = 1–4 ชิ้นไม่ซ้ำ ลำดับ = ลำดับที่เลือก (= ลำดับ slot ที่วาง) / id = ชื่อ → PARTS.sticker 'sticker-<id>'
 * @typedef {{ id: string, type: 'signature', strokes: number[][] }} SignatureBlock
 *   ลายเซ็นมือ (S21): ของเสริม / strokes = เส้นตามลำดับที่เขียน แต่ละเส้นเป็น array แบน [x0, y0, x1, y1, …]
 *   ในพื้นที่ SIGNATURE (0–1000 × 0–400) — core/signature.js
 * @typedef {{ id: string, type: string, [key: string]: unknown }} UnknownBlock block จากเวอร์ชันใหม่กว่า — เก็บไว้ ไม่แสดง
 * @typedef {MessageBlock | PhotoBlock | ProductBlock | StemBlock | CustomBouquetBlock | CakeBlock | BalloonsBlock | StickersBlock | SignatureBlock | UnknownBlock} Block
 * @typedef {ProductBlock | StemBlock | CustomBouquetBlock | CakeBlock} HeroBlock ของขวัญหลัก 1 ชิ้น (S19 — อ่านด้วย heroOf)
 *
 * @typedef {Object} Gift
 * @property {2} schemaVersion
 * @property {string} id
 * @property {string} createdAt ISO 8601 (normalizeGift อาจให้ null ถ้าข้อมูลที่เก็บไว้เสีย)
 * @property {string} updatedAt ISO 8601
 * @property {{ name: string }} recipient
 * @property {{ name: string }} sender
 * @property {string} theme
 * @property {Packaging} [packaging] ไม่มี = box
 * @property {Schedule} [schedule] ตั้งเวลาเปิด (S22) ไม่มี = เปิดได้ทันที — core/schedule.js
 * @property {Block[]} blocks ลำดับ = ลำดับการแสดงผล
 *
 * @typedef {{ openAt: string, tz: string }} Schedule
 *   openAt = ISO 8601 พร้อม offset (absolute) / tz = IANA timezone ของผู้สร้าง
 *
 * @typedef {Object} Asset
 * @property {string} id
 * @property {string} giftId
 * @property {'image'} kind
 * @property {string} mime
 * @property {number} width
 * @property {number} height
 * @property {number} bytes
 * @property {string} createdAt ISO 8601
 * @property {Blob} blob
 *
 * @typedef {Object} GiftSummary สิ่งที่หน้ารายการต้องใช้ — ไม่มี block เต็ม
 * @property {string} id
 * @property {string|null} createdAt
 * @property {string} recipientName
 * @property {string} senderName
 * @property {string} theme
 * @property {string} messageText ข้อความ block แรก ('' ถ้าไม่มี)
 * @property {string|null} photoAssetId รูป block แรก (null ถ้าไม่มี)
 * @property {string|null} thumbAssetId รูปย่อของรูป block แรก (null ถ้าไม่มี — ใช้ photoAssetId แทน)
 * @property {number} balloonCount จำนวนลูกโป่ง (S20 — หน้ารายการแสดง "· ลูกโป่ง {n}")
 * @property {string[]} balloonColors สีลูกโป่งตามลำดับ (S21 — รูปย่อของขวัญที่มีลูกโป่งอย่างเดียว)
 * @property {number} photoCount จำนวนรูป (S17 — หน้ารายการแสดงป้าย "{n} รูป" เมื่อมากกว่า 1)
 * @property {string|null} productId สินค้า block แรก (null ถ้าไม่มี — อาจเป็น id ที่ไม่มีในแคตตาล็อกแล้ว)
 * @property {string|null} envelopeId ซองที่ใช้ (ผ่าน packagingOf — null = กล่อง)
 * @property {string|null} openAt เวลาเปิดที่ตั้งไว้ (S22 — หน้ารายการแสดง "รอเวลาเปิด" จนถึงเวลา) null = ไม่ได้ตั้ง
 * @property {HeroBlock | null} hero ของขวัญหลัก (heroOf — ช่อสำเร็จ / ดอกเดียว / จัดเอง / เค้ก) — สำเนา (S19: เดิมชื่อ flower)
 *   หน้ารายการใช้ทำรูปย่อและบรรทัด meta (S14) / id ที่ไม่มีในแคตตาล็อกแล้วยังอยู่ — หน้าจอเป็นคนข้าม
 *
 * @typedef {{ code: 'required'|'tooLong'|'tooFew'|'tooMany'|'invalid'|'tooSoon'|'tooLate', field: string, blockId?: string }} ValidationIssue
 *   tooSoon / tooLate (S22) = schedule.openAt ใกล้เกินไป (< 5 นาที) / ไกลเกินไป (> 365 วัน)
 *   blockId = ปัญหาของ block ตัวนั้น (S17 — assertValidGift ใช้ยกเว้น block ดอกไม้ที่คงไว้จากข้อมูลเดิมทุกตัวอักษร)
 *
 * @typedef {Object} GiftInput
 * @property {string} recipientName
 * @property {string} senderName
 * @property {string} messageText
 * @property {string} [theme]
 * @property {string | null} [productId] สินค้าจากแคตตาล็อก (ไม่ใส่ก็ได้)
 * @property {ImageInput & { thumb?: ImageInput | null } | null} [photo] รูปเดียว (แบบเดิม — เท่ากับ photos: [{ image: photo }])
 * @property {PhotoInput[]} [photos] รูป 0–5 ตามลำดับ (S17) — ใส่แล้ว photo ถูกข้าม
 * @property {boolean} [keepHero] editGift: คง block ของขวัญหลักเดิมทุกตัวอักษร (ฟอร์มแสดงของเดิมไม่ได้ และผู้ใช้ยังไม่เลือกใหม่ — S17 keepFlower)
 * @property {boolean} [keepPackaging] editGift: คง packaging เดิมทุกตัวอักษร (เหตุผลเดียวกัน)
 * @property {boolean} [keepStickers] editGift: คง block สติกเกอร์เดิมทุกตัวอักษร (มีชิ้นที่ระบบไม่รู้จัก และผู้ใช้ยังไม่แก้ส่วนสติกเกอร์ — S22)
 * @property {string[]} [messagePages] การ์ดหลายหน้า — ถ้ามีมากกว่า 1 หน้า ใช้แทน messageText
 * @property {{ productId: string, sleeve: string } | null} [stem] ดอกเดียว
 * @property {{ stems: BouquetItem[], fillers?: BouquetItem[], wrap: string, ribbon: string } | null} [customBouquet] จัดช่อเอง
 * @property {{ productId: string, candleColor: string, candleCount: number } | null} [cake] เค้กเป่าเทียน (S19)
 * @property {string[] | null} [balloons] สีลูกโป่ง (S20 ของเสริม — ว่าง/ไม่ใส่ = ไม่มี)
 * @property {string[] | null} [stickers] สติกเกอร์ตามลำดับที่เลือก (S21 ของเสริม — ว่าง/ไม่ใส่ = ไม่มี)
 * @property {number[][] | null} [signature] ลายเซ็นมือ (S21 ของเสริม — ว่าง/ไม่ใส่ = ไม่มี)
 * @property {Packaging | null} [packaging] ไม่ใส่ = box (ไม่เขียน field)
 * @property {Schedule | null} [schedule] ตั้งเวลาเปิด (S22) — null = ไม่ตั้ง (ไม่เขียน field)
 *
 * @typedef {{ blob: Blob, mime: string, width: number, height: number, bytes: number }} ImageInput
 * @typedef {{ image?: ImageInput & { thumb?: ImageInput | null }, blockId?: string, caption?: string }} PhotoInput
 *   image = รูปใหม่ / blockId = photo block เดิมของของขวัญนี้ (editGift — asset เดิม ไม่เขียนรูปซ้ำ) / caption ว่าง = ไม่มี
 */

export const BlockType = Object.freeze({
  Message: 'message',
  Photo: 'photo',
  Product: 'product',
  Stem: 'stem',
  BouquetCustom: 'bouquet-custom',
  Cake: 'cake',
  Balloons: 'balloons',
  Stickers: 'stickers',
  Signature: 'signature'
});

/** block ที่เป็นดอกไม้ */
const FLOWER_TYPES = new Set([BlockType.Product, BlockType.Stem, BlockType.BouquetCustom]);
/** ของขวัญหลัก (S19): ดอกไม้ทุกแบบ + เค้ก — ของขวัญหนึ่งชิ้นมีได้ไม่เกิน LIMITS.heroBlocks */
const HERO_TYPES = new Set([...FLOWER_TYPES, BlockType.Cake]);
/** ของเสริม (S20–S21): ไม่นับในของขวัญหลัก — มีได้ชนิดละไม่เกิน LIMITS.addOnBlocksPerType (ลำดับ = ลำดับ slot ตอนแก้ไข) */
const ADDON_TYPES = [BlockType.Balloons, BlockType.Stickers, BlockType.Signature];
/** สีลูกโป่ง ตามลำดับในตัวเลือก (ตรงกับ PARTS.balloon 'balloon-<สี>') */
export const BALLOON_COLORS = Object.freeze(['red', 'pink', 'gold', 'blue', 'heart']);

/** สีเทียนที่เลือกได้ (ตรงกับ PARTS.candle 'candle-<สี>') */
const CANDLE_COLORS = ['pink', 'blue', 'gold'];

/** สติกเกอร์ (S21): ชื่อ → id ใน PARTS.sticker */
export const stickerPartId = (name) => 'sticker-' + name;

/**
 * ของขวัญหลักของของขวัญชิ้นนี้ = block ชนิด hero แรก (S19) — ทุกจุดที่อ่านของขวัญหลักใช้ helper นี้
 * @param {{ blocks: Block[] }} gift
 * @returns {HeroBlock | null}
 */
export function heroOf(gift) {
  return (gift && Array.isArray(gift.blocks) ? gift.blocks.find((b) => isObject(b) && HERO_TYPES.has(b.type)) : null) || null;
}

export const PackagingType = Object.freeze({ Box: 'box', Envelope: 'envelope' });

/** บรรจุภัณฑ์ — ใช้ helper นี้สร้างค่าเสมอ (หน้าสร้างไม่ประกอบ object เอง) / box = ค่าเริ่มต้น createGift ไม่เขียน field */
export const BOX_PACKAGING = Object.freeze({ type: 'box' });
/** @param {string} envelopeId id ใน PARTS.envelope @returns {Packaging} */
export function envelopePackaging(envelopeId) {
  return { type: 'envelope', envelopeId };
}

/** ตัวคั่นหน้าตอนรวม pages เป็น text ของ message block */
export const PAGE_SEPARATOR = '\n\n';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.length > 0;
const cleanText = (v) => (typeof v === 'string' ? v : '').trim();
const isCount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isPositiveInt = (v) => Number.isInteger(v) && v > 0;
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** ISO 8601 แบบที่ Date#toISOString สร้าง เท่านั้น */
export function isIsoDate(v) {
  if (typeof v !== 'string') return false;
  const ms = Date.parse(v);
  return !Number.isNaN(ms) && new Date(ms).toISOString() === v;
}

/**
 * สร้างของขวัญใหม่จากค่าที่ผู้ใช้กรอก (ยังไม่ validate — เรียก validateGift ต่อ)
 * @param {GiftInput} input
 * @param {{ newId?: () => string, now?: () => Date }} [env] ฉีดได้เพื่อ test
 * @returns {{ gift: Gift, assets: Asset[] }}
 */
export function createGift(input, env = {}) {
  const newId = env.newId || defaultNewId;
  const now = (env.now ? env.now() : new Date()).toISOString();
  const giftId = newId();
  const { blocks, assets } = buildBlocks(input, { giftId, now, newId });

  /** @type {Gift} */
  const gift = {
    schemaVersion: SCHEMA_VERSION,
    id: giftId,
    createdAt: now,
    updatedAt: now,
    recipient: { name: cleanText(input.recipientName) },
    sender: { name: cleanText(input.senderName) },
    theme: normalizeTheme(input.theme),
    blocks
  };
  // box คือค่าเริ่มต้น: ไม่เขียน field (ของขวัญที่ไม่เลือกซองจึงมีรูปร่างเหมือนก่อน S10)
  if (input.packaging && input.packaging.type !== PackagingType.Box) gift.packaging = { ...input.packaging };
  if (isObject(input.schedule)) gift.schedule = { openAt: input.schedule.openAt, tz: input.schedule.tz }; // S22: ไม่ตั้ง = ไม่เขียน field
  return { gift, assets };
}

/**
 * block + asset จากค่าที่ผู้ใช้กรอก — ใช้ร่วมกันโดย createGift และ editGift
 * @param {GiftInput} input
 * @param {{ giftId: string, now: string, newId: () => string }} env
 * @returns {{ blocks: Block[], assets: Asset[] }}
 */
function buildBlocks(input, { giftId, now, newId, existingPhotos = new Map() }) {
  /** @type {Block[]} */
  const blocks = [];
  /** @type {Asset[]} */
  const assets = [];

  // ลำดับ block = ลำดับการแสดงผล: ของขวัญหลัก → ของเสริม (ลูกโป่ง / สติกเกอร์ / ลายเซ็น) → รูป → ข้อความ
  if (isNonEmptyString(input.productId)) {
    blocks.push({ id: newId(), type: BlockType.Product, productId: input.productId });
  }
  if (input.stem) {
    blocks.push({ id: newId(), type: BlockType.Stem, productId: input.stem.productId, sleeve: input.stem.sleeve });
  }
  if (input.customBouquet) {
    const items = (list) => (Array.isArray(list) ? list : []).map((item) => ({ productId: item.productId, count: item.count }));
    blocks.push({
      id: newId(),
      type: BlockType.BouquetCustom,
      stems: items(input.customBouquet.stems),
      fillers: items(input.customBouquet.fillers),
      wrap: input.customBouquet.wrap,
      ribbon: input.customBouquet.ribbon
    });
  }
  const imageAsset = (image) => {
    const asset = {
      id: newId(),
      giftId,
      kind: 'image',
      mime: image.mime,
      width: image.width,
      height: image.height,
      bytes: image.bytes,
      createdAt: now,
      blob: image.blob
    };
    assets.push(asset);
    return asset.id;
  };
  if (input.cake) {
    blocks.push({ id: newId(), type: BlockType.Cake, productId: input.cake.productId, candleColor: input.cake.candleColor, candleCount: input.cake.candleCount });
  }
  if (Array.isArray(input.balloons) && input.balloons.length > 0) {
    blocks.push({ id: newId(), type: BlockType.Balloons, colors: [...input.balloons] });
  }
  if (Array.isArray(input.stickers) && input.stickers.length > 0) {
    blocks.push({ id: newId(), type: BlockType.Stickers, items: input.stickers.map((id) => ({ id })) });
  }
  if (Array.isArray(input.signature) && input.signature.length > 0) {
    blocks.push({ id: newId(), type: BlockType.Signature, strokes: input.signature.map((stroke) => [...stroke]) });
  }
  // รูป (S17 หลายรูป): ตามลำดับที่ส่งมา — รูปเดิม (blockId) คง block เดิมทุก field แล้วตั้ง caption ใหม่
  const photos = Array.isArray(input.photos) ? input.photos : (input.photo ? [{ image: input.photo }] : []);
  for (const item of photos) {
    if (!isObject(item)) continue;
    /** @type {PhotoBlock | null} */
    let block = null;
    if (item.image) {
      block = { id: newId(), type: BlockType.Photo, assetId: imageAsset(item.image) };
      if (item.image.thumb) block.thumbAssetId = imageAsset(item.image.thumb);
    } else if (isNonEmptyString(item.blockId) && existingPhotos.has(item.blockId)) {
      block = { ...existingPhotos.get(item.blockId) };
    }
    if (!block) continue;
    const caption = cleanText(item.caption);
    if (caption) block.caption = caption;
    else delete block.caption;
    blocks.push(block);
  }
  const pages = Array.isArray(input.messagePages) ? input.messagePages.map(cleanText) : null;
  blocks.push(pages && pages.length > 1
    ? { id: newId(), type: BlockType.Message, text: pages.join(PAGE_SEPARATOR), pages }
    : { id: newId(), type: BlockType.Message, text: cleanText(pages ? pages[0] : input.messageText) });
  return { blocks, assets };
}

/** ช่องของ block ที่ฟอร์มแก้ได้ ตามลำดับการแสดงผล — null = ชนิดที่ฟอร์มไม่รู้จัก (เก็บไว้ที่เดิม)
 *  ของเสริมแยกช่องตามชนิด (S21): balloons / stickers / signature */
const SLOT_ORDER = ['hero', ...ADDON_TYPES, 'photo', 'message'];
function slotOf(type) {
  if (HERO_TYPES.has(type)) return 'hero';
  if (ADDON_TYPES.includes(type)) return type;
  if (type === BlockType.Photo) return 'photo';
  if (type === BlockType.Message) return 'message';
  return null;
}

/** รายการดอกใหม่ โดยคง field ที่ไม่รู้จักของรายการเดิมที่ productId เดียวกัน */
function mergeItems(oldItems, nextItems) {
  const byId = new Map((Array.isArray(oldItems) ? oldItems : []).filter(isObject).map((item) => [item.productId, item]));
  return nextItems.map((item) => ({ ...(byId.get(item.productId) || {}), productId: item.productId, count: item.count }));
}

/** block เดิม + ค่าใหม่จากฟอร์ม (ช่องเดียวกัน) — คง id และ field ที่ไม่รู้จักของ block เดิม (รูปจัดการใน buildBlocks) */
function mergeBlock(old, next) {
  if (old.type !== next.type) return next; // เปลี่ยนชนิดดอกไม้ (เช่น ช่อสำเร็จ → จัดเอง) = block ใหม่
  const block = { ...old };
  switch (next.type) {
    case BlockType.Message:
      block.text = next.text;
      if (next.pages) block.pages = next.pages;
      else delete block.pages;
      return block;
    case BlockType.Product:
      block.productId = next.productId;
      return block;
    case BlockType.Stem:
      block.productId = next.productId;
      block.sleeve = next.sleeve;
      return block;
    case BlockType.Balloons:
      block.colors = next.colors;
      return block;
    case BlockType.Stickers: {
      // คง field ที่ไม่รู้จักของชิ้นเดิมที่ id เดียวกัน (เหมือนรายการดอกใน bouquet-custom)
      const byId = new Map((Array.isArray(old.items) ? old.items : []).filter(isObject).map((item) => [item.id, item]));
      block.items = next.items.map((item) => ({ ...(byId.get(item.id) || {}), id: item.id }));
      return block;
    }
    case BlockType.Signature:
      block.strokes = next.strokes;
      return block;
    case BlockType.Cake:
      block.productId = next.productId;
      block.candleColor = next.candleColor;
      block.candleCount = next.candleCount;
      return block;
    case BlockType.BouquetCustom:
      block.stems = mergeItems(old.stems, next.stems);
      block.fillers = mergeItems(old.fillers, next.fillers);
      block.wrap = next.wrap;
      block.ribbon = next.ribbon;
      return block;
    default:
      return next;
  }
}

/** packaging ใหม่: ไม่เปลี่ยนจากที่ฟอร์มแสดง และค่าเดิมยังเขียนได้ → คงของเดิมทั้งก้อน */
function mergePackaging(gift, existing, next) {
  const shown = packagingOf(existing);
  const target = next && next.type === PackagingType.Envelope ? envelopePackaging(next.envelopeId) : BOX_PACKAGING;
  const unchanged = shown.type === target.type && shown.envelopeId === target.envelopeId;
  if (unchanged) {
    const issues = [];
    checkPackaging(issues, existing);
    if (issues.length === 0) return; // gift เริ่มจากสำเนาของ existing อยู่แล้ว
  }
  if (target.type === PackagingType.Box) {
    delete gift.packaging;
    return;
  }
  const old = isObject(existing.packaging) && existing.packaging.type === target.type ? existing.packaging : {};
  gift.packaging = { ...old, ...target };
}

/**
 * ดอกไม้ที่ฟอร์มแสดงได้ (S17): block ผ่านกติกาการเขียน (ช่อในแคตตาล็อก รวมที่เลิกใช้ / ก้าน ปลอก กระดาษ ริบบิ้นที่มีอยู่)
 * ไม่ผ่าน = มาจากเวอร์ชันที่มีของมากกว่า หรือของที่ยังไม่เปิดใช้ → ฟอร์มคงไว้ทั้ง block (keepHero)
 */
function heroEditable(block) {
  const issues = [];
  checkHero(issues, block);
  return issues.length === 0;
}

/** packaging ที่ฟอร์มแสดงได้: ไม่มี field / กล่อง / ซองที่มีในแคตตาล็อก — อย่างอื่น (ชนิดหรือซองที่ไม่รู้จัก) คงไว้ (keepPackaging) */
function packagingEditable(gift) {
  if (!hasOwn(gift, 'packaging')) return true;
  const packaging = gift.packaging;
  if (!isObject(packaging)) return false;
  if (packaging.type === PackagingType.Box) return true;
  return packaging.type === PackagingType.Envelope && hasPart('envelope', packaging.envelopeId);
}

/**
 * แก้ของขวัญที่บันทึกแล้วด้วยค่าจากฟอร์ม (ยังไม่ validate — เรียก validateGift ต่อ)
 * - คง id และ createdAt / updatedAt = ตอนนี้
 * - field และ block ที่โค้ดนี้ไม่รู้จักอยู่ครบ (round-trip) — block ที่ฟอร์มแก้ได้คง id และ field ที่ไม่รู้จักของตัวเอง
 * - รูป (S17): photos ตามลำดับ — blockId = block เดิม (asset เดิม) / image = asset ใหม่ / block เดิมที่ไม่อยู่ในรายการ = เอาออก
 *   (asset ที่ไม่มีใครอ้างแล้ว storage ลบใน transaction เดียวกัน) — รูปทั้งชุดวางที่ตำแหน่งของรูปแรกเดิม
 * - keepHero / keepPackaging (S17): คงของเดิมทุกตัวอักษร (ฟอร์มแสดงไม่ได้และผู้ใช้ยังไม่เลือกใหม่)
 * - block ที่เพิ่มใหม่วางตามลำดับ ดอกไม้ → รูป → ข้อความ (ก่อน block แรกที่ต้องอยู่หลังมัน)
 * @param {Gift} existing ของขวัญที่อ่านจาก storage (normalize แล้ว)
 * @param {GiftInput} input
 * @param {{ newId?: () => string, now?: () => Date }} [env]
 * @returns {{ gift: Gift, assets: Asset[] }} assets = รูปใหม่เท่านั้น
 */
export function editGift(existing, input, env = {}) {
  const newId = env.newId || defaultNewId;
  const now = (env.now ? env.now() : new Date()).toISOString();
  const keepHero = !!input.keepHero && !!heroOf(existing);
  const keepStickers = !!input.keepStickers && existing.blocks.some((b) => b.type === BlockType.Stickers);
  const existingPhotos = new Map(existing.blocks.filter((b) => b.type === BlockType.Photo).map((b) => [b.id, b]));
  const heroless = { ...input, ...(keepHero ? { productId: null, stem: null, customBouquet: null, cake: null } : {}), ...(keepStickers ? { stickers: null } : {}) };
  const { blocks: fresh, assets } = buildBlocks(heroless, { giftId: existing.id, now, newId, existingPhotos });
  /** @type {Map<string, Block[]>} */
  const next = new Map();
  for (const block of fresh) {
    const slot = slotOf(block.type);
    next.set(slot, [...(next.get(slot) || []), block]);
  }

  const placed = new Set();
  const blocks = existing.blocks.flatMap((old) => {
    const slot = slotOf(old.type);
    if (!slot) return [old]; // ชนิดที่ไม่รู้จัก: อยู่ที่เดิม
    if (placed.has(slot)) return [];
    if (slot === 'hero' && keepHero) { placed.add(slot); return [old]; }
    if (slot === BlockType.Stickers && keepStickers) { placed.add(slot); return [old]; }
    if (!next.has(slot)) return []; // เอาออก
    placed.add(slot);
    if (slot === 'photo') return next.get(slot); // รูปทั้งชุด (block เดิมมาจาก buildBlocks แล้ว)
    return [mergeBlock(old, next.get(slot)[0])];
  });
  for (const [slot, group] of next) {
    if (placed.has(slot)) continue;
    const rank = SLOT_ORDER.indexOf(slot);
    const before = blocks.findIndex((b) => SLOT_ORDER.indexOf(slotOf(b.type)) > rank);
    blocks.splice(before < 0 ? blocks.length : before, 0, ...group);
  }

  /** @type {Gift} */
  const gift = {
    ...existing,
    schemaVersion: SCHEMA_VERSION,
    id: existing.id,
    // วันที่เดิมเสีย (normalizeGift ให้ null) → ใช้ที่ดีที่สุดที่มี เพื่อให้บันทึกได้
    createdAt: isIsoDate(existing.createdAt) ? existing.createdAt : (isIsoDate(existing.updatedAt) ? existing.updatedAt : now),
    updatedAt: now,
    recipient: { ...existing.recipient, name: cleanText(input.recipientName) },
    sender: { ...existing.sender, name: cleanText(input.senderName) },
    theme: normalizeTheme(input.theme),
    blocks
  };
  if (!input.keepPackaging) mergePackaging(gift, existing, input.packaging);
  mergeSchedule(gift, existing, input.schedule);
  return { gift, assets };
}

/** schedule ใหม่ (S22): ไม่ตั้ง = ไม่มี field / ค่าเดิมทุกตัวอักษร = คงของเดิมทั้งก้อน (รวม field ที่ไม่รู้จัก แม้เวลาผ่านไปแล้ว) */
function mergeSchedule(gift, existing, next) {
  if (!isObject(next)) {
    delete gift.schedule;
    return;
  }
  const old = isObject(existing.schedule) ? existing.schedule : null;
  if (old && old.openAt === next.openAt && old.tz === next.tz) return; // gift เริ่มจากสำเนาของ existing อยู่แล้ว
  gift.schedule = { ...(old || {}), openAt: next.openAt, tz: next.tz };
}

/**
 * ค่าเริ่มต้นของฟอร์มแก้ไข จากของขวัญที่บันทึกแล้ว — editGift(gift, giftToInput(gift)) ได้ของขวัญเดิม (ต่างแค่ updatedAt)
 * - ของขวัญหลัก = heroOf / แสดงไม่ได้ (ไม่มีในแคตตาล็อก) → keepHero
 * - packaging แสดงไม่ได้ (ชนิดหรือซองที่ไม่รู้จัก) → keepPackaging
 * - รูปเดิม = photos [{ blockId, caption }] ตามลำดับ (ฟอร์มโหลดภาพเอง)
 * @param {Gift} gift
 * - สติกเกอร์ที่มีชิ้นที่ระบบไม่รู้จัก → keepStickers (S22) / stickers = เฉพาะชิ้นที่รู้จัก (ฟอร์มแสดงไว้ — แก้เมื่อไรจึงแทนของเดิม)
 * @returns {GiftInput & { photos: PhotoInput[], messagePages: string[], packaging: Packaging, keepHero: boolean, keepPackaging: boolean, keepStickers: boolean }}
 */
export function giftToInput(gift) {
  const message = gift.blocks.find((b) => b.type === BlockType.Message);
  const hero = heroOf(gift);
  const items = (list) => (Array.isArray(list) ? list : []).map((item) => ({ productId: item.productId, count: item.count }));
  const keepHero = !!hero && !heroEditable(hero);
  const input = {
    recipientName: gift.recipient.name,
    senderName: gift.sender.name,
    messageText: message ? message.text : '',
    messagePages: message ? messagePages(message) : [''],
    theme: gift.theme,
    packaging: packagingOf(gift),
    photos: gift.blocks.filter((b) => b.type === BlockType.Photo).map((b) => ({ blockId: b.id, caption: typeof b.caption === 'string' ? b.caption : '' })),
    keepHero,
    balloons: (() => { const block = gift.blocks.find((b) => b.type === BlockType.Balloons); return block && Array.isArray(block.colors) ? [...block.colors] : null; })(),
    ...stickersInput(gift.blocks.find((b) => b.type === BlockType.Stickers)),
    signature: (() => { const block = gift.blocks.find((b) => b.type === BlockType.Signature); return block && Array.isArray(block.strokes) ? block.strokes.map((stroke) => [...stroke]) : null; })(),
    keepPackaging: !packagingEditable(gift),
    schedule: isObject(gift.schedule) && isOffsetIso(gift.schedule.openAt) ? { openAt: gift.schedule.openAt, tz: gift.schedule.tz } : null // S22
  };
  if (hero && !keepHero) {
    if (hero.type === BlockType.Product) input.productId = hero.productId;
    if (hero.type === BlockType.Stem) input.stem = { productId: hero.productId, sleeve: hero.sleeve };
    if (hero.type === BlockType.BouquetCustom) {
      input.customBouquet = { stems: items(hero.stems), fillers: items(hero.fillers), wrap: hero.wrap, ribbon: hero.ribbon };
    }
    if (hero.type === BlockType.Cake) input.cake = { productId: hero.productId, candleColor: hero.candleColor, candleCount: hero.candleCount };
  }
  return input;
}

/** สติกเกอร์ในฟอร์มแก้ไข: ชิ้นที่รู้จัก + keepStickers เมื่อ block เขียนกลับแบบเข้มงวดไม่ได้ (ชิ้นที่ระบบไม่รู้จัก — S22) */
function stickersInput(block) {
  if (!block || !Array.isArray(block.items)) return { stickers: null, keepStickers: false };
  const issues = [];
  checkStickers(issues, block);
  const known = block.items.map((item) => item.id).filter((id) => hasPart('sticker', stickerPartId(id)));
  return { stickers: known.length ? known : null, keepStickers: issues.length > 0 };
}

function checkText(issues, value, field, max) {
  if (typeof value !== 'string') issues.push({ code: 'invalid', field });
  else if (value.trim().length === 0) issues.push({ code: 'required', field });
  else if (value.length > max) issues.push({ code: 'tooLong', field });
}

/** ไม่มี pages: ตรวจ text ตามเดิม / มี pages: ตรวจทีละหน้า + จำนวนหน้า + text ต้องตรงกับ pages ที่รวมแล้ว */
function checkMessage(issues, block) {
  if (block.pages === undefined) {
    checkText(issues, block.text, 'message.text', LIMITS.messageText);
    return;
  }
  if (!Array.isArray(block.pages)) {
    issues.push({ code: 'invalid', field: 'message.pages' });
    return;
  }
  if (block.pages.length < LIMITS.messagePages.min) issues.push({ code: 'tooFew', field: 'message.pages' });
  if (block.pages.length > LIMITS.messagePages.max) issues.push({ code: 'tooMany', field: 'message.pages' });
  for (const page of block.pages) checkText(issues, page, 'message.pages', LIMITS.messageText);
  if (block.pages.every((page) => typeof page === 'string') && block.text !== block.pages.join(PAGE_SEPARATOR)) {
    issues.push({ code: 'invalid', field: 'message.text' });
  }
}

/** ไม่มี packaging = box / ชนิดที่ไม่รู้จัก (จากเวอร์ชันใหม่กว่า) ผ่าน เหมือน block ที่ไม่รู้จัก / envelope ต้องอ้างซองที่มีอยู่ */
function checkPackaging(issues, gift) {
  if (!hasOwn(gift, 'packaging')) return;
  const packaging = gift.packaging;
  if (!isObject(packaging) || !isNonEmptyString(packaging.type)) {
    issues.push({ code: 'invalid', field: 'packaging' });
    return;
  }
  if (packaging.type === PackagingType.Envelope && !hasPart('envelope', packaging.envelopeId)) {
    issues.push({ code: 'invalid', field: 'packaging.envelopeId' });
  }
}

/** รายการดอกใน bouquet-custom: { productId (อยู่ใน PARTS ชนิด kind), count จำนวนเต็ม ≥ 1 } ห้าม productId ซ้ำ — คืนจำนวนรวม */
function checkBouquetItems(issues, items, kind, field) {
  if (!Array.isArray(items)) {
    issues.push({ code: 'invalid', field });
    return 0;
  }
  const seen = new Set();
  let total = 0;
  for (const item of items) {
    if (!isObject(item)) {
      issues.push({ code: 'invalid', field });
      continue;
    }
    if (!hasPart(kind, item.productId) || seen.has(item.productId)) issues.push({ code: 'invalid', field: field + '.productId' });
    if (!isPositiveInt(item.count)) issues.push({ code: 'invalid', field: field + '.count' });
    else total += item.count;
    seen.add(item.productId);
  }
  return total;
}

/** ของขวัญหลักทุกแบบ (product / stem / bouquet-custom / cake) — ใช้ทั้ง validateGift และ heroEditable */
function checkHero(issues, block) {
  if (block.type === BlockType.Product) {
    // เขียนเข้มงวด: ต้องเป็นสินค้าที่มีในแคตตาล็อก (ตอนอ่านผ่อนปรน — renderer ข้าม id ที่ไม่รู้จัก)
    if (!getProduct(block.productId)) issues.push({ code: 'invalid', field: 'product.productId' });
  } else if (block.type === BlockType.Stem) {
    if (!hasPart('stem', block.productId)) issues.push({ code: 'invalid', field: 'stem.productId' });
    if (!hasPart('sleeve', block.sleeve)) issues.push({ code: 'invalid', field: 'stem.sleeve' });
  } else if (block.type === BlockType.BouquetCustom) {
    checkCustomBouquet(issues, block);
  } else if (block.type === BlockType.Cake) {
    if (!hasPart('cake', block.productId)) issues.push({ code: 'invalid', field: 'cake.productId' });
    if (!CANDLE_COLORS.includes(block.candleColor) || !hasPart('candle', 'candle-' + block.candleColor)) issues.push({ code: 'invalid', field: 'cake.candleColor' });
    if (!Number.isInteger(block.candleCount)) issues.push({ code: 'invalid', field: 'cake.candleCount' });
    else if (block.candleCount < LIMITS.cakeCandles.min) issues.push({ code: 'tooFew', field: 'cake.candleCount' });
    else if (block.candleCount > LIMITS.cakeCandles.max) issues.push({ code: 'tooMany', field: 'cake.candleCount' });
  }
}

/** ลูกโป่ง (S20): สีไม่ซ้ำ 1–5 สี ที่มีใน BALLOON_COLORS และ PARTS.balloon */
function checkBalloons(issues, block) {
  if (!Array.isArray(block.colors)) {
    issues.push({ code: 'invalid', field: 'balloons.colors' });
    return;
  }
  if (block.colors.length < LIMITS.balloonColors.min) issues.push({ code: 'tooFew', field: 'balloons.colors' });
  if (block.colors.length > LIMITS.balloonColors.max) issues.push({ code: 'tooMany', field: 'balloons.colors' });
  const unknown = block.colors.some((color) => !BALLOON_COLORS.includes(color) || !hasPart('balloon', 'balloon-' + color));
  if (unknown || new Set(block.colors).size !== block.colors.length) issues.push({ code: 'invalid', field: 'balloons.colors' });
}

/** สติกเกอร์ (S21): 1–4 ชิ้น ไม่ซ้ำ / id ที่มีใน PARTS.sticker */
function checkStickers(issues, block) {
  if (!Array.isArray(block.items)) {
    issues.push({ code: 'invalid', field: 'stickers.items' });
    return;
  }
  if (block.items.length < LIMITS.stickers.min) issues.push({ code: 'tooFew', field: 'stickers.items' });
  if (block.items.length > LIMITS.stickers.max) issues.push({ code: 'tooMany', field: 'stickers.items' });
  const ids = block.items.map((item) => (isObject(item) ? item.id : undefined));
  const unknown = ids.some((id) => !isNonEmptyString(id) || !hasPart('sticker', stickerPartId(id)));
  if (unknown || new Set(ids).size !== ids.length) issues.push({ code: 'invalid', field: 'stickers.items' });
}

function checkCustomBouquet(issues, block) {
  const stems = checkBouquetItems(issues, block.stems, 'stem', 'bouquet.stems');
  const fillers = checkBouquetItems(issues, block.fillers, 'filler', 'bouquet.fillers');
  if (Array.isArray(block.stems)) {
    if (stems < LIMITS.customBouquetStems.min) issues.push({ code: 'tooFew', field: 'bouquet.stems' });
    if (stems > LIMITS.customBouquetStems.max) issues.push({ code: 'tooMany', field: 'bouquet.stems' });
  }
  if (Array.isArray(block.fillers)) {
    if (fillers < LIMITS.customBouquetFillers.min) issues.push({ code: 'tooFew', field: 'bouquet.fillers' });
    if (fillers > LIMITS.customBouquetFillers.max) issues.push({ code: 'tooMany', field: 'bouquet.fillers' });
  }
  if (!hasPart('wrap', block.wrap)) issues.push({ code: 'invalid', field: 'bouquet.wrap' });
  if (!hasPart('ribbon', block.ribbon)) issues.push({ code: 'invalid', field: 'bouquet.ribbon' });
}

/**
 * ตรวจของขวัญก่อนบันทึก — คืนรายการปัญหา (ว่าง = ผ่าน)
 * block ชนิดที่ไม่รู้จักถือว่าผ่าน ถ้ามี id และ type (forward-compat)
 * @param {unknown} gift
 * @param {{ previous?: unknown }} [options] previous = record เดิมของ id นี้ (S17): ดอกไม้/packaging ที่ไม่เปลี่ยนจากเดิมทุกตัวอักษร
 *   ไม่ถูกตรวจซ้ำ (ของที่ไม่มีในแคตตาล็อกนี้ — ดู preservedIssue) / ไม่ใส่ = ตรวจเต็ม
 * @returns {ValidationIssue[]}
 */
export function validateGift(gift, { previous = null, now = Date.now() } = {}) {
  const issues = collectIssues(gift, now);
  return previous ? issues.filter((issue) => !preservedIssue(issue, gift, previous)) : issues;
}

function collectIssues(gift, now) {
  /** @type {ValidationIssue[]} */
  const issues = [];
  if (!isObject(gift)) return [{ code: 'invalid', field: 'gift' }];

  if (gift.schemaVersion !== SCHEMA_VERSION) issues.push({ code: 'invalid', field: 'schemaVersion' });
  if (!isNonEmptyString(gift.id)) issues.push({ code: 'invalid', field: 'id' });
  if (!isIsoDate(gift.createdAt)) issues.push({ code: 'invalid', field: 'createdAt' });
  if (!isIsoDate(gift.updatedAt)) issues.push({ code: 'invalid', field: 'updatedAt' });
  if (!isNonEmptyString(gift.theme)) issues.push({ code: 'invalid', field: 'theme' });

  checkText(issues, isObject(gift.recipient) ? gift.recipient.name : undefined, 'recipient.name', LIMITS.recipientName);
  checkText(issues, isObject(gift.sender) ? gift.sender.name : undefined, 'sender.name', LIMITS.senderName);
  checkPackaging(issues, gift);
  // ตั้งเวลาเปิด (S22): ไม่มี field = เปิดได้ทันที / มี = ต้องอยู่ในอนาคต ≥ 5 นาที และไม่เกิน 365 วัน (ตอนบันทึก)
  if (hasOwn(gift, 'schedule')) {
    const issue = scheduleIssue(gift.schedule, now);
    if (issue) issues.push(issue);
  }

  if (!Array.isArray(gift.blocks)) {
    issues.push({ code: 'invalid', field: 'blocks' });
    return issues;
  }

  const seenIds = new Set();
  let messages = 0;
  let photos = 0;
  let products = 0;
  let heroes = 0;
  /** @type {Map<string, number>} */
  const addOns = new Map();
  for (const block of gift.blocks) {
    if (!isObject(block) || !isNonEmptyString(block.id) || !isNonEmptyString(block.type) || seenIds.has(block.id)) {
      issues.push({ code: 'invalid', field: 'blocks' });
      continue;
    }
    seenIds.add(block.id);
    if (HERO_TYPES.has(block.type)) heroes++;
    if (ADDON_TYPES.includes(block.type)) addOns.set(block.type, (addOns.get(block.type) || 0) + 1);
    /** @type {ValidationIssue[]} */
    const own = []; // ปัญหาของ block นี้ — ติด blockId ให้ assertValidGift ยกเว้น block ดอกไม้ที่คงไว้จากข้อมูลเดิมได้
    if (block.type === BlockType.Message) {
      messages++;
      checkMessage(own, block);
    } else if (block.type === BlockType.Photo) {
      photos++;
      if (!isNonEmptyString(block.assetId)) own.push({ code: 'invalid', field: 'photo.assetId' });
      if (block.thumbAssetId !== undefined && (!isNonEmptyString(block.thumbAssetId) || block.thumbAssetId === block.assetId)) {
        own.push({ code: 'invalid', field: 'photo.thumbAssetId' });
      }
      if (block.alt !== undefined && typeof block.alt !== 'string') own.push({ code: 'invalid', field: 'photo.alt' });
      if (block.caption !== undefined) {
        if (typeof block.caption !== 'string' || !block.caption.trim()) own.push({ code: 'invalid', field: 'photo.caption' });
        else if (block.caption.length > LIMITS.photoCaption) own.push({ code: 'tooLong', field: 'photo.caption' });
      }
    } else if (HERO_TYPES.has(block.type)) {
      if (block.type === BlockType.Product) products++;
      checkHero(own, block);
    } else if (block.type === BlockType.Balloons) {
      checkBalloons(own, block);
    } else if (block.type === BlockType.Stickers) {
      checkStickers(own, block);
    } else if (block.type === BlockType.Signature) {
      const code = signatureIssue(block.strokes);
      if (code) own.push({ code, field: 'signature.strokes' });
    }
    for (const issue of own) issues.push({ ...issue, blockId: block.id });
  }
  if (messages < LIMITS.messageBlocks.min) issues.push({ code: 'tooFew', field: 'blocks.message' });
  if (messages > LIMITS.messageBlocks.max) issues.push({ code: 'tooMany', field: 'blocks.message' });
  if (photos < LIMITS.photoBlocks.min) issues.push({ code: 'tooFew', field: 'blocks.photo' });
  if (photos > LIMITS.photoBlocks.max) issues.push({ code: 'tooMany', field: 'blocks.photo' });
  if (products < LIMITS.productBlocks.min) issues.push({ code: 'tooFew', field: 'blocks.product' });
  if (products > LIMITS.productBlocks.max) issues.push({ code: 'tooMany', field: 'blocks.product' });
  for (const [type, count] of addOns) {
    if (count > LIMITS.addOnBlocksPerType.max) issues.push({ code: 'tooMany', field: 'blocks.' + type }); // blocks.balloons / blocks.stickers / blocks.signature
  }
  if (heroes < LIMITS.heroBlocks.min) issues.push({ code: 'tooFew', field: 'blocks.hero' });
  if (heroes > LIMITS.heroBlocks.max) issues.push({ code: 'tooMany', field: 'blocks.hero' });

  return issues;
}

/** id ของ asset ทั้งหมดที่ photo block ของของขวัญนี้อ้างถึง (รูปเต็ม + รูปย่อ) */
export function photoAssetIds(gift) {
  return gift.blocks
    .filter((b) => b.type === BlockType.Photo)
    .flatMap((b) => [b.assetId, b.thumbAssetId])
    .filter(isNonEmptyString);
}

/**
 * ตรวจ asset ที่จะบันทึกพร้อมของขวัญ: ต้องเป็นของของขวัญนี้ และมี photo block อ้างถึง
 * @returns {ValidationIssue[]}
 */
export function validateAssets(gift, assets) {
  if (!Array.isArray(assets)) return [{ code: 'invalid', field: 'assets' }];
  const referenced = new Set(photoAssetIds(gift));
  const seen = new Set();
  /** @type {ValidationIssue[]} */
  const issues = [];
  for (const asset of assets) {
    const ok = isObject(asset) &&
      isNonEmptyString(asset.id) && !seen.has(asset.id) &&
      asset.giftId === gift.id &&
      asset.kind === 'image' &&
      isNonEmptyString(asset.mime) &&
      isCount(asset.width) && isCount(asset.height) && isCount(asset.bytes) &&
      isIsoDate(asset.createdAt) &&
      typeof Blob !== 'undefined' && asset.blob instanceof Blob &&
      referenced.has(asset.id);
    if (ok) seen.add(asset.id);
    else issues.push({ code: 'invalid', field: 'assets' });
  }
  return issues;
}

/** เทียบค่าแบบลึก (JSON-like: object / array / ค่าพื้นฐาน) */
function sameValue(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => sameValue(value, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => hasOwn(b, key) && sameValue(a[key], b[key]));
}

/**
 * ปัญหาที่ยกเว้นได้เพราะเป็นค่าเดิมทุกตัวอักษร (S17): block ดอกไม้ / packaging ที่อ้างของที่ไม่มีในแคตตาล็อกนี้
 * (มาจากเวอร์ชันที่มีของมากกว่า หรือของที่ยังไม่เปิดใช้) — ผู้ใช้แก้ส่วนอื่นแล้วบันทึกได้โดยของเดิมไม่หาย
 * ค่าใหม่หรือค่าที่ถูกแก้ยังตรวจเข้มงวดเหมือนเดิม
 */
function preservedIssue(issue, gift, previous) {
  if (!isObject(previous)) return false;
  if (issue.blockId) {
    const block = gift.blocks.find((b) => isObject(b) && b.id === issue.blockId);
    // ของขวัญหลัก (S17) / สติกเกอร์ (S22) ที่คงไว้จากข้อมูลเดิมทุกตัวอักษร
    if (!block || !(HERO_TYPES.has(block.type) || block.type === BlockType.Stickers) || !Array.isArray(previous.blocks)) return false;
    const before = previous.blocks.find((b) => isObject(b) && b.id === issue.blockId);
    return !!before && sameValue(before, block);
  }
  if (issue.field === 'packaging' || issue.field.startsWith('packaging.')) {
    return hasOwn(previous, 'packaging') && sameValue(previous.packaging, gift.packaging);
  }
  // S22: เวลาเปิดเดิมที่ไม่ได้แก้ (เช่น ผ่านไปแล้ว) เก็บต่อได้
  if (issue.field === 'schedule' || issue.field.startsWith('schedule.')) {
    return hasOwn(previous, 'schedule') && sameValue(previous.schedule, gift.schedule);
  }
  return false;
}

/**
 * โยน AppError('gift/invalid') ถ้าของขวัญหรือ asset ไม่ผ่าน — storage เรียกก่อนเขียนทุกครั้ง
 * @param {unknown} gift
 * @param {Asset[]} [assets]
 * @param {unknown} [previous] record ที่เก็บอยู่ของ id เดียวกัน (ถ้ามี) — ดอกไม้/packaging ที่ไม่เปลี่ยนจาก record นี้ไม่ถูกตรวจซ้ำ
 */
export function assertValidGift(gift, assets = [], previous = null) {
  assertNotNewer(previous);
  const issues = validateGift(gift, { previous });
  if (issues.length === 0) issues.push(...validateAssets(gift, assets));
  if (issues.length > 0) throw new AppError(ErrorCode.GiftInvalid, { details: { issues } });
}

/**
 * record ที่เก็บอยู่มาจากแอปที่ schema ใหม่กว่า → ห้ามเขียนทับ (gift/newer — D1)
 * เช่น แท็บเก่าที่ยังเปิดค้างหลังอัปเดตเว็บ / client เวอร์ชันเก่าบนอีกเครื่องเมื่อมี cloud (DB ตรวจซ้ำด้วย trigger)
 * @param {unknown} previous
 */
export function assertNotNewer(previous) {
  if (isObject(previous) && typeof previous.schemaVersion === 'number' && previous.schemaVersion > SCHEMA_VERSION) {
    throw new AppError(ErrorCode.GiftNewer);
  }
}

/** รายการดอกที่อ่านได้: object ที่มี productId เป็น string และ count เป็นจำนวนเต็ม ≥ 1 (field อื่นเก็บไว้) */
const readableItems = (list) => (Array.isArray(list) ? list : [])
  .filter((item) => isObject(item) && isNonEmptyString(item.productId) && isPositiveInt(item.count))
  .map((item) => ({ ...item }));

/**
 * ทุก block เริ่มจากสำเนาของ raw: field ที่โค้ดนี้ไม่รู้จัก (จากเวอร์ชันใหม่กว่า) จึงอยู่ครบเมื่ออ่านแล้วเขียนกลับ
 * แล้วจึงซ่อมหรือตัดเฉพาะ field ที่รู้จักแต่ค่าเสีย
 */
function normalizeBlock(raw) {
  if (!isObject(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.type)) return null;
  const block = { ...raw };
  if (raw.type === BlockType.Message) {
    if (typeof raw.text !== 'string') return null;
    // pages เสีย → ตัดทิ้ง ใช้ text (ซึ่งมีข้อความครบทุกหน้า) เป็นหน้าเดียว
    if (hasOwn(raw, 'pages')) {
      if (Array.isArray(raw.pages) && raw.pages.length > 0 && raw.pages.every((page) => typeof page === 'string')) block.pages = [...raw.pages];
      else delete block.pages;
    }
    return block;
  }
  if (raw.type === BlockType.Photo) {
    if (!isNonEmptyString(raw.assetId)) return null;
    if (hasOwn(raw, 'thumbAssetId') && !(isNonEmptyString(raw.thumbAssetId) && raw.thumbAssetId !== raw.assetId)) delete block.thumbAssetId;
    if (hasOwn(raw, 'alt') && typeof raw.alt !== 'string') delete block.alt;
    if (hasOwn(raw, 'caption') && !(typeof raw.caption === 'string' && raw.caption.trim())) delete block.caption; // S17
    return block;
  }
  if (raw.type === BlockType.Balloons) {
    // สีที่อ่านได้ (string) เก็บไว้ตามลำดับ — สีที่ไม่รู้จัก renderer ข้ามเอง / ไม่เหลือสีเลย = ทิ้ง block
    const colors = Array.isArray(raw.colors) ? raw.colors.filter((color) => typeof color === 'string') : [];
    return colors.length ? { ...block, colors } : null;
  }
  if (raw.type === BlockType.Stickers) {
    // ชิ้นที่อ่านได้ (object ที่มี id เป็น string) เก็บไว้ตามลำดับ พร้อม field ที่ไม่รู้จัก — id ที่ไม่รู้จัก renderer ข้ามเอง / ไม่เหลือเลย = ทิ้ง block
    const items = Array.isArray(raw.items) ? raw.items.filter((item) => isObject(item) && isNonEmptyString(item.id)).map((item) => ({ ...item })) : [];
    return items.length ? { ...block, items } : null;
  }
  if (raw.type === BlockType.Signature) {
    // เส้นที่อ่านได้เก็บไว้ (พิกัดนอกขอบ SVG ตัดเอง) / ไม่เหลือเส้นเลย = ทิ้ง block
    const strokes = readableStrokes(raw.strokes);
    return strokes.length ? { ...block, strokes } : null;
  }
  if (raw.type === BlockType.Product || raw.type === BlockType.Stem || raw.type === BlockType.Cake) {
    // เก็บ id ไว้แม้ไม่มีในแคตตาล็อก (อาจมาจากเวอร์ชันที่มีของมากกว่า) — renderer ข้ามเอง
    return isNonEmptyString(raw.productId) ? block : null;
  }
  if (raw.type === BlockType.BouquetCustom) {
    if (!Array.isArray(raw.stems)) return null;
    block.stems = readableItems(raw.stems);
    block.fillers = readableItems(raw.fillers);
    return block;
  }
  return block; // ชนิดที่ยังไม่รู้จัก: เก็บไว้ตามเดิม renderer จะข้ามเอง
}

/**
 * ทำข้อมูลที่อ่านจาก storage (หรือแหล่งอื่นในอนาคต) ให้เป็น Gift ที่ UI ใช้ได้อย่างปลอดภัย
 * - theme: ชื่อเก่า (alias) → id ปัจจุบัน, ที่ไม่รู้จัก → DEFAULT_THEME
 * - block ที่รูปร่างเสีย → ทิ้ง / block ชนิดไม่รู้จัก → เก็บไว้
 * - คืน null ถ้ากู้ไม่ได้ (ไม่ใช่ object, ไม่มี id, ชื่อผู้รับ/ผู้ส่งหาย, schemaVersion ไม่ตรง)
 * @param {unknown} raw
 * @returns {Gift | null}
 */
export function normalizeGift(raw) {
  if (!isObject(raw)) return null;
  if (raw.schemaVersion !== SCHEMA_VERSION) return null;
  if (!isNonEmptyString(raw.id)) return null;
  if (!isObject(raw.recipient) || typeof raw.recipient.name !== 'string') return null;
  if (!isObject(raw.sender) || typeof raw.sender.name !== 'string') return null;

  const createdAt = isIsoDate(raw.createdAt) ? raw.createdAt : null;
  // เริ่มจากสำเนาของ raw: field ที่ไม่รู้จักทุกระดับอยู่ครบหลังอ่านแล้วเขียนกลับ (round-trip)
  const gift = {
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    id: raw.id,
    createdAt,
    updatedAt: isIsoDate(raw.updatedAt) ? raw.updatedAt : createdAt,
    recipient: { ...raw.recipient, name: raw.recipient.name },
    sender: { ...raw.sender, name: raw.sender.name },
    theme: normalizeTheme(raw.theme),
    blocks: Array.isArray(raw.blocks) ? raw.blocks.map(normalizeBlock).filter(Boolean) : []
  };
  if (hasOwn(raw, 'packaging')) {
    if (isObject(raw.packaging) && isNonEmptyString(raw.packaging.type)) gift.packaging = { ...raw.packaging };
    else delete gift.packaging; // เสีย → ไม่มี field = box
  }
  if (hasOwn(raw, 'schedule')) {
    // S22: เวลาเปิดอ่านไม่ได้ → ไม่มี field (เปิดได้ทันที) / field ที่ไม่รู้จักคงไว้
    if (isObject(raw.schedule) && isOffsetIso(raw.schedule.openAt)) gift.schedule = { ...raw.schedule };
    else delete gift.schedule;
  }
  return gift;
}

/**
 * บรรจุภัณฑ์ที่ใช้แสดงผล: ซองที่มีอยู่ในแคตตาล็อก → envelope / อย่างอื่นทั้งหมด (ไม่มี field, ชนิดไม่รู้จัก, ซองที่ไม่มีแล้ว) → box
 * @param {Gift} gift
 * @returns {Packaging}
 */
export function packagingOf(gift) {
  const packaging = gift && gift.packaging;
  if (isObject(packaging) && packaging.type === PackagingType.Envelope && hasPart('envelope', packaging.envelopeId)) {
    return { type: PackagingType.Envelope, envelopeId: packaging.envelopeId };
  }
  return { type: PackagingType.Box };
}

/**
 * หน้าของการ์ดข้อความ: pages ถ้ามี ไม่เช่นนั้นคือ text หน้าเดียว
 * @param {MessageBlock} block
 * @returns {string[]}
 */
export function messagePages(block) {
  return Array.isArray(block.pages) && block.pages.length > 0 ? [...block.pages] : [block.text];
}

/**
 * @typedef {Object} UnreadableGift รายการใน storage ที่ normalizeGift อ่านไม่ได้ — ซ่อนจากรายการปกติ แต่ไม่ลบเอง
 * @property {string} id
 * @property {'newer' | 'damaged'} reason newer = schemaVersion สูงกว่าที่โค้ดนี้รู้จัก / damaged = ข้อมูลเสีย
 * @property {string | null} recipientName ชื่อผู้รับ ถ้ายังอ่านได้ (ให้ผู้ใช้จำได้ว่าเป็นชิ้นไหน)
 */

/**
 * @param {unknown} raw record ดิบจาก storage
 * @param {unknown} key primary key ของ record ใน storage (ใช้ลบ) — ไม่ใช่ string ที่ไม่ว่าง = ลบผ่าน API ไม่ได้ → ข้าม
 * @returns {UnreadableGift | null} null = อ่านได้ปกติ หรือไม่มี key ที่ใช้ลบได้
 */
export function describeUnreadable(raw, key) {
  if (normalizeGift(raw) || !isNonEmptyString(key)) return null;
  const newer = isObject(raw) && typeof raw.schemaVersion === 'number' && raw.schemaVersion > SCHEMA_VERSION;
  const name = isObject(raw) && isObject(raw.recipient) && typeof raw.recipient.name === 'string' && raw.recipient.name.trim()
    ? raw.recipient.name.trim()
    : null;
  return { id: key, reason: newer ? 'newer' : 'damaged', recipientName: name };
}

/**
 * @param {Gift} gift
 * @returns {GiftSummary}
 */
export function summarizeGift(gift) {
  const message = gift.blocks.find((b) => b.type === BlockType.Message);
  const photo = gift.blocks.find((b) => b.type === BlockType.Photo);
  const product = gift.blocks.find((b) => b.type === BlockType.Product);
  return {
    id: gift.id,
    createdAt: gift.createdAt,
    recipientName: gift.recipient.name,
    senderName: gift.sender.name,
    theme: gift.theme,
    messageText: message ? message.text : '',
    photoAssetId: photo ? photo.assetId : null,
    thumbAssetId: photo && photo.thumbAssetId ? photo.thumbAssetId : null,
    photoCount: gift.blocks.filter((b) => b.type === BlockType.Photo).length,
    balloonCount: (() => { const block = gift.blocks.find((b) => b.type === BlockType.Balloons); return block && Array.isArray(block.colors) ? block.colors.length : 0; })(),
    balloonColors: (() => { const block = gift.blocks.find((b) => b.type === BlockType.Balloons); return block && Array.isArray(block.colors) ? [...block.colors] : []; })(),
    productId: product ? product.productId : null,
    hero: (() => { const block = heroOf(gift); return block ? structuredClone(block) : null; })(),
    envelopeId: (() => { const packaging = packagingOf(gift); return packaging.type === PackagingType.Envelope ? packaging.envelopeId : null; })(),
    openAt: isObject(gift.schedule) && isOffsetIso(gift.schedule.openAt) ? gift.schedule.openAt : null
  };
}

/** เรียงใหม่สุดก่อน — รายการที่ไม่มีวันที่ไปอยู่ท้าย */
export function compareNewestFirst(a, b) {
  if (a.createdAt === b.createdAt) return 0;
  if (!a.createdAt) return 1;
  if (!b.createdAt) return -1;
  return a.createdAt < b.createdAt ? 1 : -1;
}
