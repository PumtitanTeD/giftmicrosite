/* content/catalog.js — แคตตาล็อกสินค้า (pure data)
 * ไฟล์นี้เป็นข้อมูลล้วน: ไม่ import อะไร ไม่แตะ DOM และไม่มีข้อความที่ผู้ใช้เห็น
 * - ชื่อ ความหมาย และ alt อยู่ใน i18n: product.<id>.name / .meaning / .alt
 * - สินค้าทุกอย่างเป็นดิจิทัลและฟรี: ไม่มี field ราคา (ดูกฎคอนเทนต์ใน CLAUDE.md)
 * - ที่มาและ license ของภาพ: assets/CREDITS.md / ไฟล์ที่นำเข้าจากชุด asset มี sha256 ใน assets/manifest.json
 * - พิกัดสำหรับประกอบภาพ (คอช่อ ตำแหน่งตรา ฯลฯ): src/content/asset-geometry.js
 *
 * เพิ่มสินค้า: เพิ่ม entry ที่นี่ + ไฟล์ภาพ + ข้อความใน i18n + บรรทัดใน CREDITS.md แล้วรัน npm test
 *   (tests/catalog.test.js และ tests/assets.test.js ตรวจให้ครบ รวมถึงขนาดภาพจริงต้องตรงกับ width/height)
 * เปลี่ยนภาพ: วางไฟล์ใหม่ แล้วแก้ image / width / height ของ entry นั้น ไม่ต้องแตะโค้ดอื่น
 *   และทำภาพย่อ <id>-thumb.webp ขนาด 280×350 (4:5, มี alpha) ใหม่ด้วย
 * เลิกใช้สินค้า: ห้ามลบ entry เพราะของขวัญที่บันทึกแล้วอ้าง id นี้อยู่ ให้ใส่ retired: true แทน
 *   (ตัวเลือกในหน้าสร้างจะไม่แสดง แต่ของขวัญเดิมยังแสดงได้)
 */

/**
 * @typedef {Object} Product
 * @property {string} id         ใช้เป็น productId ใน block — ห้ามเปลี่ยนหลังเผยแพร่
 * @property {'flower' | 'gift'} category ประเภทสินค้า — effect ตอนแกะผูกกับประเภท (config.PRODUCT_EFFECTS)
 *   gift (S20) = ของขวัญชิ้น: ภาพอยู่ใต้ assets/gifts/ / แยกแท็บด้วย kind
 * @property {'chocolate' | 'teddy'} [kind] ชนิดของ gift (แท็บในหน้าสร้าง + ท่าทางตอนแตะในหน้าผู้รับ)
 * @property {string} image      path ของภาพ เทียบกับ index.html (พื้นหลังต้องโปร่งใส)
 * @property {number} width      ขนาดจริงของไฟล์ภาพ (px) ใช้จองพื้นที่ก่อนภาพโหลด
 * @property {number} height
 * @property {string} thumb      ภาพย่อ 280×350 ของภาพเดียวกัน — ใช้ในตัวเลือก หน้ารายการ และหน้าแนะนำ (ภาพเต็มใช้เฉพาะหน้าผู้รับ)
 * @property {number} thumbWidth
 * @property {number} thumbHeight
 * @property {string} accent     สีประจำสินค้า (hex) ใช้กับแสงเรืองหลังช่อ กลีบดอกที่ร่วง ประกาย และขอบการ์ดที่เลือกในตัวเลือก
 * @property {readonly string[]} occasions id โอกาสที่เหมาะ — ชุดเดียวกับเทมเพลตข้อความ (src/content/templates.js) ใช้กรองในตัวเลือก
 * @property {boolean} [retired] true = ไม่ให้เลือกในของขวัญใหม่
 * @property {boolean} [hidden]  true = มีภาพแล้วแต่ยังไม่เปิดใช้: แอปมองเหมือนไม่มีสินค้านี้ (เลือกไม่ได้ validate ไม่ผ่าน)
 *                               และยังไม่ต้องมีข้อความใน i18n — เปิดใช้ = ลบ hidden + เพิ่มข้อความ
 */

/** @type {readonly Product[]} */
export const CATALOG = Object.freeze([
  { id: 'rose-red', category: 'flower', image: 'assets/products/rose-red.webp', width: 1120, height: 1400, thumb: 'assets/products/rose-red-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#c8243c', occasions: ['anniversary', 'miss'] },
  { id: 'sunflower', category: 'flower', image: 'assets/products/sunflower.webp', width: 1120, height: 1400, thumb: 'assets/products/sunflower-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#f2b320', occasions: ['cheer', 'birthday', 'congrats'] },
  { id: 'tulip-mix', category: 'flower', image: 'assets/products/tulip-mix.webp', width: 1120, height: 1400, thumb: 'assets/products/tulip-mix-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#e8608c', occasions: ['birthday', 'thanks', 'congrats'] },
  { id: 'rose-pink', category: 'flower', image: 'assets/products/rose-pink.webp', width: 1120, height: 1400, thumb: 'assets/products/rose-pink-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#e0607e', occasions: ['thanks', 'birthday'] },
  { id: 'rose-white', category: 'flower', image: 'assets/products/rose-white.webp', width: 1120, height: 1400, thumb: 'assets/products/rose-white-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#d9c49a', occasions: ['anniversary', 'sorry'] },
  { id: 'lily-white', category: 'flower', image: 'assets/products/lily-white.webp', width: 1120, height: 1400, thumb: 'assets/products/lily-white-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#8fae6b', occasions: ['thanks', 'cheer'] },
  { id: 'peony-pink', category: 'flower', image: 'assets/products/peony-pink.webp', width: 1120, height: 1400, thumb: 'assets/products/peony-pink-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#e5738f', occasions: ['birthday', 'congrats', 'anniversary'] },
  { id: 'hydrangea-blue', category: 'flower', image: 'assets/products/hydrangea-blue.webp', width: 1120, height: 1400, thumb: 'assets/products/hydrangea-blue-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#6f86d6', occasions: ['sorry', 'thanks'] },
  { id: 'carnation', category: 'flower', image: 'assets/products/carnation.webp', width: 1120, height: 1400, thumb: 'assets/products/carnation-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#d9445a', occasions: ['mother', 'thanks'] },
  { id: 'orchid-purple', category: 'flower', image: 'assets/products/orchid-purple.webp', width: 1120, height: 1400, thumb: 'assets/products/orchid-purple-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#a64fc0', occasions: ['congrats'] },
  { id: 'daisy', category: 'flower', image: 'assets/products/daisy.webp', width: 1120, height: 1400, thumb: 'assets/products/daisy-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#e8b923', occasions: ['cheer', 'birthday', 'miss'] },
  { id: 'lavender', category: 'flower', image: 'assets/products/lavender.webp', width: 1120, height: 1400, thumb: 'assets/products/lavender-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#8c6bb1', occasions: ['miss', 'cheer'] },
  { id: 'jasmine', category: 'flower', image: 'assets/products/jasmine.webp', width: 1120, height: 1400, thumb: 'assets/products/jasmine-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#8fb06a', occasions: ['mother'] },
  // ช่อเทศกาล (ชุด v2 — นำเข้า S17, เปิดใช้ S18) ลำดับตามบรีฟ S18
  { id: 'xmas-rose', category: 'flower', image: 'assets/products/xmas-rose.webp', width: 1120, height: 1400, thumb: 'assets/products/xmas-rose-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#b3262d', occasions: ['christmas'] },
  { id: 'newyear-gold', category: 'flower', image: 'assets/products/newyear-gold.webp', width: 1120, height: 1400, thumb: 'assets/products/newyear-gold-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#d6a93e', occasions: ['newyear'] },
  { id: 'valentine-heart', category: 'flower', image: 'assets/products/valentine-heart.webp', width: 1120, height: 1400, thumb: 'assets/products/valentine-heart-thumb.webp', thumbWidth: 280, thumbHeight: 350, accent: '#d42a4c', occasions: ['valentine', 'anniversary'] },
  // ช็อกโกแลต + ตุ๊กตาหมี (ชุด v2 — เปิดใช้ S20) ลำดับตามบรีฟ S20 / ภาพย่อ 280×350 ทำจากภาพเต็มแบบเดียวกับช่อดอกไม้
  ...[
    ['choc-heart', 'chocolate', '#c8264f', ['valentine', 'anniversary']],
    ['choc-gold', 'chocolate', '#d6a93e', ['congrats', 'thanks', 'birthday']],
    ['choc-kraft', 'chocolate', '#a0703f', ['thanks', 'sorry']],
    ['bear-brown', 'teddy', '#a86b3c', ['miss', 'cheer', 'birthday']],
    ['bear-white', 'teddy', '#e8a0b4', ['sorry', 'cheer']],
    ['bear-pink', 'teddy', '#e06a8a', ['valentine', 'miss', 'anniversary']]
  ].map(([id, kind, accent, occasions]) => ({ id, category: 'gift', kind, image: `assets/gifts/${id}.webp`, width: 1120, height: 1400, thumb: `assets/gifts/${id}-thumb.webp`, thumbWidth: 280, thumbHeight: 350, accent, occasions }))
].map((product) => Object.freeze({ ...product, occasions: Object.freeze(product.occasions) })));

/* ---------- ชิ้นส่วน (PARTS) ----------
 * asset ที่ใช้ประกอบช่อดอกไม้และซองจดหมาย แยกตามชนิด — ยังไม่มี UI ใช้ (เริ่มใช้ S12–S15)
 * id ห้ามเปลี่ยนหลังเผยแพร่ (ข้อมูลของขวัญจะอ้าง id) / ไฟล์ทุกไฟล์ต้องอยู่ใน assets/manifest.json
 * ขนาด canvas และพิกัดของแต่ละชนิด: GEOMETRY ใน asset-geometry.js
 */

const STEM_SIZE = { width: 600, height: 1500 };
const BOUQUET_SIZE = { width: 1120, height: 1400 };

/**
 * @typedef {Object} ImagePart  ชิ้นที่มีภาพเดียว: stem, filler, ribbon, sleeve, seal และชุด v2 (cake, candle, fx, chocolate, teddy, balloon, sticker, tape)
 * @property {string} id
 * @property {string} image
 * @property {number} width
 * @property {number} height
 * @property {boolean} [hidden] true = มีภาพแล้วแต่ยังไม่เปิดใช้ (S17): hasPart / getPart / partsOf มองเหมือนไม่มี — ใช้กับ PARTS ทุกชนิด
 *
 * @typedef {Object} WrapPart   กระดาษห่อช่อ: ชั้นหลัง (อยู่หลังดอก) + ชั้นหน้า (อยู่หน้าก้าน)
 * @property {string} id
 * @property {string} back
 * @property {string} front
 * @property {number} width
 * @property {number} height
 *
 * @typedef {Object} EnvelopePart ซอง 4 ชั้น + แผ่นข้างใน + ตราประทับที่คู่กัน
 * @property {string} id
 * @property {'paper' | 'acrylic'} material  paper → แผ่นข้างในเป็น letter / acrylic → plate
 * @property {string} back
 * @property {string} front
 * @property {string} flapClosed
 * @property {string} flapOpen
 * @property {number} width
 * @property {number} height
 * @property {string} sheet
 * @property {number} sheetWidth
 * @property {number} sheetHeight
 * @property {string} seal  id ใน PARTS.seal
 * @property {boolean} [fixedTextSafe] true = ข้อความอยู่ใน GEOMETRY.sheet.textSafe ทุกความกว้างจอ (ไม่ใช้ textSafeNarrow) — S19:
 *   จดหมายเทศกาลมีลายรอบพื้นที่ x 180–820 / y 180–1220 พอดี ขอบ 11% ของจอแคบจะทับลาย
 * @property {'seasonal'} [section] หัวข้อในตัวเลือกซอง (ไม่มี = ตาม material) — S18: ซองเทศกาลอยู่หัวข้อ "เทศกาล"
 * @property {string} [ink]  สีหมึกของข้อความบนจดหมาย (กระดาษเท่านั้น — อะคริลิกใช้ตัวอักษรแบบสลักตามธีม) ค่าเริ่มต้น DEFAULT_INK
 *   ต้องผ่าน contrast ≥ 4.5 กับพื้นจดหมาย (e2e วัดจากพิกเซลจริงใน safe area)
 */

/** สีหมึกเริ่มต้นของจดหมายกระดาษ */
export const DEFAULT_INK = '#3a2a20';

// thumb = หัวดอกครอปตาม STEM_HEADS 240×240 (S15) ใช้ในตัวเลือก รายการจัดช่อ หน้ารายการ และหน้าภาษาดอกไม้ — ภาพก้านเต็มโหลดเฉพาะตอนประกอบช่อ
const stem = (id, prefix = 'stem', accent) => ({ id, image: `assets/stems/${prefix}-${id}.webp`, ...STEM_SIZE, thumb: `assets/stems/${prefix}-${id}-thumb.webp`, thumbSize: 240, ...(accent ? { accent } : {}) });
const wrap = (id, swatch) => ({ id, back: `assets/wrapping/wrap-${id}-back.webp`, front: `assets/wrapping/wrap-${id}-front.webp`, ...BOUQUET_SIZE, swatch });
const ribbon = (id, swatch) => ({ id, image: `assets/wrapping/ribbon-${id}.webp`, ...BOUQUET_SIZE, swatch });
const sleeve = (id, swatch) => ({ id, image: `assets/wrapping/sleeve-${id}.webp`, ...STEM_SIZE, swatch });
const envelope = (id, material, ink) => ({
  id,
  material,
  back: `assets/envelopes/${id}-back.webp`,
  front: `assets/envelopes/${id}-front.webp`,
  flapClosed: `assets/envelopes/${id}-flap-closed.webp`,
  flapOpen: `assets/envelopes/${id}-flap-open.webp`,
  width: 1400,
  height: 1000,
  sheet: `assets/envelopes/${id}-${material === 'acrylic' ? 'plate' : 'letter'}.webp`,
  sheetWidth: 1000,
  sheetHeight: 1400,
  seal: id,
  ...(material === 'paper' ? { ink: ink || DEFAULT_INK } : {})
});
const seal = (id, hidden) => ({ id, image: `assets/seals/${id}-seal.webp`, width: 300, height: 300, ...(hidden ? { hidden: true } : {}) });
/** ชิ้นภาพเดียวของชุด v2 (S17) — ขนาด canvas ตาม GEOMETRY ใน asset-geometry.js */
const single = (dir, size, hidden = true) => (id) => ({ id, image: `assets/${dir}/${id}.webp`, ...size, ...(hidden ? { hidden: true } : {}) });

/** ลำดับ = ลำดับในตัวเลือก (บรีฟ S13) / หมึก: โทนเข้มเข้ากับซอง ผ่าน contrast ทุกแบบ (พื้นจดหมายสว่างสุด L .97 เข้มสุด L .38) */
const ENVELOPE_IDS = [
  ['env-cream', 'paper'], ['env-kraft', 'paper', '#3b2414'], ['env-floral', 'paper', '#3d2b2b'], ['env-pink-heart', 'paper', '#4a2230'],
  ['env-navy-gold', 'paper', '#141b2e'], ['env-vintage', 'paper'], ['env-watercolor', 'paper', '#3a2f45'],
  ['acr-clear', 'acrylic'], ['acr-frost', 'acrylic'], ['acr-rose-gold', 'acrylic']
];
/** ซองเทศกาล (ชุด v2 — นำเข้า S17, เปิดใช้ S18) ลำดับตามบรีฟ S18
 *  หมึก: วัดจากพิกเซลจริงของแผ่นจดหมาย — แย่ที่สุดในพื้นที่ข้อความจอแคบ (ขอบลาย) xmas 5.70 / newyear 5.26 / valentine 6.74 */
const SEASONAL_ENVELOPE_IDS = [['env-xmas', '#3b1a1c'], ['env-newyear', '#2a2418'], ['env-valentine', '#4a2230']];

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

/**
 * @type {Readonly<{ stem: readonly ImagePart[], filler: readonly ImagePart[], wrap: readonly WrapPart[],
 *   ribbon: readonly ImagePart[], sleeve: readonly ImagePart[], envelope: readonly EnvelopePart[], seal: readonly ImagePart[] }>}
 */
export const PARTS = deepFreeze({
  // accent = สีเดียวกับช่อสำเร็จชนิดเดียวกัน (ทิวลิปเดี่ยวกำหนดในบรีฟ S14) — ใช้กับแสงเรือง กลีบ และประกาย
  stem: [
    ['rose-red', '#c8243c'], ['rose-pink', '#e0607e'], ['rose-white', '#d9c49a'], ['sunflower', '#f2b320'],
    ['tulip-red', '#d23a3a'], ['tulip-yellow', '#e8b923'], ['tulip-pink', '#e8608c'], ['lily-white', '#8fae6b'],
    ['peony-pink', '#e5738f'], ['carnation', '#d9445a'], ['daisy', '#e8b923'], ['orchid-purple', '#a64fc0']
  ].map(([id, accent]) => stem(id, 'stem', accent)),
  filler: ['babys-breath', 'eucalyptus'].map((id) => stem(id, 'filler')),
  // ลำดับ = ลำดับในตัวเลือก (บรีฟ S14) / swatch = สีวงกลมในตัวเลือก (สีเด่นที่วัดจากภาพ)
  wrap: [['cream', '#f8e8d8'], ['pink', '#f8c8d8'], ['kraft', '#b88858'], ['black', '#383838']].map(([id, swatch]) => wrap(id, swatch)),
  ribbon: [['red', '#d83848'], ['pink', '#e888a8'], ['gold', '#e8a848'], ['white', '#f8e8e8']].map(([id, swatch]) => ribbon(id, swatch)),
  sleeve: [['cream-red', '#f8e8d8'], ['pink-white', '#f8c8d8'], ['kraft-red', '#d8a878'], ['black-gold', '#584848']].map(([id, swatch]) => sleeve(id, swatch)),
  envelope: [
    ...ENVELOPE_IDS.map(([id, material, ink]) => envelope(id, material, ink)),
    ...SEASONAL_ENVELOPE_IDS.map(([id, ink]) => ({ ...envelope(id, 'paper', ink), section: 'seasonal', fixedTextSafe: true }))
  ],
  seal: [...ENVELOPE_IDS.map(([id]) => seal(id)), ...SEASONAL_ENVELOPE_IDS.map(([id]) => seal(id))],

  // ---------- ชุด v2 (S17) — hidden จนถึง sector ที่ใช้ (เปิดแล้วทั้งหมด: เทป S17, ซอง/ช่อเทศกาล S18, เค้ก/เทียน/ไฟ S19, ลูกโป่ง S20, สติกเกอร์ S21) ----------
  // เค้กเป่าเทียน (เปิดใช้ S19) — ลำดับ = ลำดับในตัวเลือก (บรีฟ S19) / accent = แสงเรืองหลังเค้ก + ขอบการ์ดที่เลือก
  //   occasions = โอกาสชุดเดียวกับเทมเพลต (กรองในอนาคต) / เทียนเลือกด้วยสี (block.candleColor → candle-<สี>)
  cake: [
    ['cake-strawberry', '#e0607e', ['birthday']],
    ['cake-chocolate', '#7a4a2e', ['birthday', 'congrats']],
    ['cake-thai-tea', '#e8862f', ['birthday']],
    ['cake-matcha', '#7fa650', ['birthday']],
    ['cake-rainbow', '#b48be0', ['birthday', 'congrats']]
  ].map(([id, accent, occasions]) => ({ ...single('cakes', { width: 1120, height: 1400 }, false)(id), accent, occasions })),
  candle: [['candle-pink', '#f2a0b8'], ['candle-blue', '#7fb3e8'], ['candle-gold', '#e2b857']].map(([id, swatch]) => ({ ...single('cakes', { width: 120, height: 420 }, false)(id), swatch })),
  fx: [single('cakes', { width: 120, height: 200 }, false)('flame'), single('cakes', { width: 200, height: 300 }, false)('smoke')],
  // ลูกโป่ง (เปิดใช้ S20 — ของเสริม ไม่นับในของขวัญหลัก) ช็อกโกแลต/ตุ๊กตาย้ายไปอยู่ใน CATALOG (product block)
  //   ลำดับ = ลำดับในตัวเลือก / block balloons เก็บชื่อสี (red ฯลฯ) → id 'balloon-<สี>'
  balloon: ['balloon-red', 'balloon-pink', 'balloon-gold', 'balloon-blue', 'balloon-heart'].map(single('gifts', { width: 400, height: 1000 }, false)),
  // สติกเกอร์ (เปิดใช้ S21) — แปะบนการ์ดหน้าผู้รับ / block stickers เก็บชื่อ (heart-red ฯลฯ) → id 'sticker-<ชื่อ>'
  //   category = หมวดในตัวเลือก / ลำดับ = ลำดับในตัวเลือก (บรีฟ S21)
  sticker: [
    ['love', ['heart-red', 'heart-pink', 'two-hearts', 'love-letter', 'heart-balloon', 'rose']],
    ['party', ['party-popper', 'star-gold', 'confetti', 'gift-box', 'trophy', 'crown']],
    ['cute', ['cat', 'bear', 'bunny', 'puppy', 'duck', 'cloud-smile']],
    ['festival', ['xmas-tree', 'snowman', 'santa-hat', 'firework', 'lantern', 'water-splash']]
  ].flatMap(([category, names]) => names.map((name) => ({ ...single('stickers', { width: 300, height: 300 }, false)('sticker-' + name), category }))),
  // เทปติดรูปในอัลบั้ม (S17) — เปิดใช้แล้ว / ลำดับ = ลำดับที่วนใช้ต่อรูป
  tape: ['tape-pink-dots', 'tape-mint-stripes', 'tape-gold-kraft'].map(single('stickers', { width: 400, height: 120 }, false))
});
