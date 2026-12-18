/* การ render เนื้อหาของขวัญ (src/ui/components/gift-content.js) ด้วย DOM จำลองขนาดเล็ก
 * ตรวจโครงของ card: ลำดับ block, การข้าม block ที่แสดงไม่ได้, และข้อมูลผู้ใช้เข้าทาง textContent เท่านั้น
 * (การแสดงผลจริงใน browser ทดสอบด้วยสคริปต์นอก repo)
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { createGift } from '../src/core/gift.js';

/** DOM จำลอง: เท่าที่ el() ใน src/ui/dom.js ใช้ */
class FakeNode {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.className = '';
    this.attributes = {};
    this.children = [];
    this.ownText = '';
    this.styleProps = {};
    this.style = { setProperty: (name, value) => { this.styleProps[name] = String(value); }, removeProperty: (name) => { delete this.styleProps[name]; } };
  }
  set textContent(value) { this.ownText = String(value); this.children = []; }
  get textContent() { return this.ownText + this.children.map((child) => child.textContent).join(''); }
  setAttribute(name, value) { if (name === 'class') this.className = String(value); else this.attributes[name] = String(value); } // class ↔ className เหมือน DOM จริง (SVG ตั้ง class ด้วย setAttribute)
  removeAttribute(name) { delete this.attributes[name]; }
  get classList() {
    const list = () => this.className.split(' ').filter(Boolean);
    return {
      contains: (name) => list().includes(name),
      add: (...names) => { this.className = [...new Set([...list(), ...names])].join(' '); },
      remove: (...names) => { this.className = list().filter((name) => !names.includes(name)).join(' '); },
      toggle: (name, force) => { const on = force === undefined ? !list().includes(name) : force; if (on) this.classList.add(name); else this.classList.remove(name); return on; }
    };
  }
  getAttribute(name) { if (name === 'class') return this.className; return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; }
  appendChild(child) { this.children.push(child); return child; }
  append(...nodes) { this.children.push(...nodes); }
  insertBefore(child, ref) { const at = this.children.indexOf(ref); this.children.splice(at < 0 ? this.children.length : at, 0, child); return child; }
  /** element ลูกหลานทั้งหมดที่มี class นี้ */
  byClass(name) {
    const found = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (!(child instanceof FakeNode)) continue;
        if (child.className.split(' ').includes(name)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }
}

let buildGiftContent;

before(async () => {
  globalThis.document = {
    createElement: (tag) => new FakeNode(tag),
    createTextNode: (text) => ({ textContent: String(text) }),
    createElementNS: (ns, tag) => Object.assign(new FakeNode(tag), { namespaceURI: ns }) // S21 ลายเซ็นมือ (SVG)
  };
  ({ buildGiftContent } = await import('../src/ui/components/gift-content.js'));
});

const NOW = () => new Date('2026-11-14T03:00:00.000Z');
const base = { recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สุขสันต์วันเกิด\nนะ' };
const photo = () => {
  const blob = new Blob([new Uint8Array([1])], { type: 'image/jpeg' });
  return { blob, mime: 'image/jpeg', width: 1, height: 1, bytes: 1 };
};
const render = (gift, urls = {}) => buildGiftContent(gift, { resolveAssetUrl: (id) => urls[id] || null });
const cardClasses = (result) => result.card.children.map((child) => child.className);

describe('ของขวัญเดิม (ไม่มี product) render เหมือนเดิม', () => {
  it('ข้อความอย่างเดียว: หัว → ข้อความ → ลายเซ็น', () => {
    const { gift } = createGift(base, { now: NOW });
    const result = render(gift);
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-message', 'gift-view-foot']);
    assert.equal(result.root.tagName, 'ARTICLE');
    assert.equal(result.root.className, 'gift-view');
    assert.equal(result.root.getAttribute('data-theme'), 'warm');
    assert.equal(result.title.tagName, 'H1');
    assert.equal(result.title.textContent, 'มายด์');
    assert.equal(result.card.byClass('gift-view-message')[0].textContent, 'สุขสันต์วันเกิด\nนะ');
    assert.ok(result.card.byClass('gift-view-sign')[0].textContent.endsWith('ปั๊ม'));
    assert.equal(result.card.byClass('gift-view-date')[0].getAttribute('datetime'), '2026-11-14T03:00:00.000Z');
    assert.deepEqual(result.images, []);
  });

  it('มีรูป: หัว → รูป → ข้อความ → ลายเซ็น', () => {
    const { gift, assets } = createGift({ ...base, photo: photo() }, { now: NOW });
    const result = render(gift, { [assets[0].id]: 'blob:test-photo' });
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-photo', 'gift-view-message', 'gift-view-foot']);
    const img = result.card.byClass('gift-view-photo')[0];
    assert.equal(img.tagName, 'IMG');
    assert.equal(img.getAttribute('src'), 'blob:test-photo');
    assert.equal(img.getAttribute('alt'), 'รูปจาก ปั๊ม');
    assert.deepEqual(result.images, [img]);
  });

  it('รูปที่ asset หาย → แสดงแบบไม่มีรูป', () => {
    const { gift } = createGift({ ...base, photo: photo() }, { now: NOW });
    assert.deepEqual(cardClasses(render(gift)), ['gift-view-head', 'gift-view-message', 'gift-view-foot']);
  });
});

describe('block product: ป้ายในการ์ด + ช่อดอกไม้นอกการ์ด', () => {
  it('ในการ์ด: ป้ายเล็ก "<ชื่อช่อ> · <ความหมาย>" อยู่ถัดจากหัว (eyebrow + ชื่อผู้รับ) ก่อนข้อความ', () => {
    const { gift } = createGift({ ...base, productId: 'rose-red' }, { now: NOW });
    const result = render(gift);
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-product-label', 'gift-view-message', 'gift-view-foot']);
    const label = result.card.byClass('gift-view-product-label')[0];
    assert.equal(label.tagName, 'P');
    assert.equal(label.textContent, 'กุหลาบแดง · บอกรักจากใจ');
    assert.equal(label.getAttribute('data-product'), 'rose-red');
    assert.deepEqual(result.card.byClass('gift-bouquet'), [], 'ภาพช่อไม่อยู่ในการ์ด');
  });

  it('นอกการ์ด: bouquet = ภาพจากแคตตาล็อก (alt จาก i18n, width/height จองพื้นที่) + แสงเรืองสี accent', () => {
    const { gift } = createGift({ ...base, productId: 'rose-red' }, { now: NOW });
    const { bouquet, root } = render(gift);
    assert.ok(bouquet);
    assert.equal(bouquet.product.id, 'rose-red');
    assert.equal(bouquet.root.className, 'gift-bouquet');
    assert.equal(bouquet.root.getAttribute('data-product'), 'rose-red');
    assert.equal(bouquet.root.styleProps['--bouquet-accent'], '#c8243c');
    assert.equal(bouquet.image.tagName, 'IMG');
    assert.equal(bouquet.image.getAttribute('src'), 'assets/products/rose-red.webp');
    assert.equal(bouquet.image.getAttribute('alt'), 'ช่อกุหลาบแดง');
    assert.equal(bouquet.image.getAttribute('width'), '1120');
    assert.equal(bouquet.image.getAttribute('height'), '1400');
    const glow = bouquet.root.byClass('gift-bouquet-glow')[0];
    assert.equal(glow.getAttribute('aria-hidden'), 'true');
    assert.deepEqual(root.byClass('gift-bouquet'), [], 'ยังไม่ถูกใส่ในหน้า — view เป็นคนวางตอนแกะ');
  });

  it('ทั้ง 3 ช่อ: ป้าย ภาพ และสี accent ของตัวเอง', () => {
    const expected = {
      'rose-red': ['กุหลาบแดง · บอกรักจากใจ', '#c8243c', 'ช่อกุหลาบแดง'],
      sunflower: ['ทานตะวัน · ส่งความสดใสและกำลังใจ', '#f2b320', 'ช่อทานตะวัน'],
      'tulip-mix': ['ทิวลิปคละสี · ส่งความสุขและความปรารถนาดี', '#e8608c', 'ช่อทิวลิปคละสี']
    };
    for (const [productId, [label, accent, alt]] of Object.entries(expected)) {
      const result = render(createGift({ ...base, productId }).gift);
      assert.equal(result.card.byClass('gift-view-product-label')[0].textContent, label);
      assert.equal(result.bouquet.root.styleProps['--bouquet-accent'], accent);
      assert.equal(result.bouquet.image.getAttribute('alt'), alt);
      assert.equal(result.bouquet.image.getAttribute('src'), `assets/products/${productId}.webp`);
    }
  });

  it('ดอกไม้ + รูป + ข้อความ: หัว → ป้ายชื่อช่อ → รูป → ข้อความ → ลายเซ็น', () => {
    const { gift, assets } = createGift({ ...base, productId: 'sunflower', photo: photo() }, { now: NOW });
    const result = render(gift, { [assets[0].id]: 'blob:p' });
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-product-label', 'gift-view-photo', 'gift-view-message', 'gift-view-foot']);
    assert.equal(result.images.length, 1, 'images = รูปของผู้ใช้ในการ์ด (ภาพช่ออยู่ใน bouquet)');
    assert.ok(result.bouquet);
  });

  it('ไม่มีดอกไม้ → bouquet เป็น null และไม่มีป้าย', () => {
    const result = render(createGift(base, { now: NOW }).gift);
    assert.equal(result.bouquet, null);
    assert.deepEqual(result.card.byClass('gift-view-product-label'), []);
  });

  it('productId ที่ไม่มีในแคตตาล็อก → ข้าม block นั้น ไม่ crash: ไม่มีป้าย ไม่มีช่อ ส่วนที่เหลือแสดงครบ', () => {
    const { gift } = createGift(base, { now: NOW });
    const odd = { ...gift, blocks: [{ id: 'p', type: 'product', productId: 'orchid-9000' }, ...gift.blocks] };
    const result = render(odd);
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-message', 'gift-view-foot']);
    assert.equal(result.bouquet, null);
    assert.equal(result.card.byClass('gift-view-message')[0].textContent, 'สุขสันต์วันเกิด\nนะ');
  });

  it('block ชนิดที่ไม่รู้จัก → ข้ามเงียบๆ เช่นเดิม', () => {
    const { gift } = createGift({ ...base, productId: 'tulip-mix' }, { now: NOW });
    const future = { ...gift, blocks: [{ id: 'v', type: 'video', assetId: 'x' }, ...gift.blocks, { id: 'f', type: 'sticker' }] };
    assert.deepEqual(cardClasses(render(future)), ['gift-view-head', 'gift-view-product-label', 'gift-view-message', 'gift-view-foot']);
  });
});

describe('ข้อมูลผู้ใช้เข้าทาง textContent เท่านั้น', () => {
  it('HTML ในชื่อและข้อความถูกเก็บเป็นตัวหนังสือ ไม่มี element ถูกสร้างจากมัน', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const { gift } = createGift({ recipientName: '<b>x</b>', senderName: '<i>y</i>', messageText: evil, productId: 'rose-red' }, { now: NOW });
    const result = render(gift);
    assert.equal(result.title.textContent, '<b>x</b>');
    assert.equal(result.card.byClass('gift-view-message')[0].textContent, evil);
    assert.deepEqual(result.card.byClass('gift-view-message')[0].children, []);
    const tags = [];
    const walk = (node) => { for (const c of node.children) if (c instanceof FakeNode) { tags.push(c.tagName); walk(c); } };
    walk(result.card);
    assert.deepEqual(tags.filter((tag) => ['B', 'I', 'SCRIPT', 'IMG'].includes(tag)), [], 'ไม่มี element ใดถูกสร้างจากข้อความของผู้ใช้');
  });
});

describe('S17 อัลบั้มรูป', () => {
  const photos = (n, captions = []) => Array.from({ length: n }, (_, i) => ({ image: photo(), caption: captions[i] || '' }));
  const urlsFor = (gift) => Object.fromEntries(gift.blocks.filter((b) => b.type === 'photo').map((b, i) => [b.assetId, 'blob:p' + i]));

  it('2 รูปขึ้นไป: อัลบั้มเดียวที่ตำแหน่งของรูป (หัวการ์ดส่วนที่นิ่ง) — กรอบโพลารอยด์ตามลำดับ + เทปภาพจริงวน 3 สี', () => {
    const { gift } = createGift({ ...base, photos: photos(4, ['ทะเล', '', 'ภูเขา']) }, { now: NOW });
    const result = render(gift, urlsFor(gift));
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-album', 'gift-view-message', 'gift-view-foot']);
    const cards = result.card.byClass('gift-polaroid');
    assert.equal(cards.length, 4);
    assert.deepEqual(cards.map((card) => card.getAttribute('data-pos')), ['0', '1', '2', 'hidden'], 'ใบบนสุด + เห็นด้านหลัง 2 ใบ');
    assert.deepEqual(cards.map((card) => card.inert), [false, true, true, true]);
    const imgs = result.card.byClass('gift-polaroid-img');
    assert.deepEqual(imgs.map((img) => img.getAttribute('src')), ['blob:p0', 'blob:p1', 'blob:p2', 'blob:p3']);
    assert.deepEqual(imgs.map((img) => img.getAttribute('alt')), ['ทะเล', 'รูปที่ 2 จาก ปั๊ม', 'ภูเขา', 'รูปที่ 4 จาก ปั๊ม'], 'alt = คำบรรยาย ไม่มีใช้ "รูปที่ n จาก ผู้ส่ง"');
    assert.deepEqual(result.card.byClass('gift-polaroid-caption').map((node) => node.textContent), ['ทะเล', '', 'ภูเขา', '']);
    assert.deepEqual(result.card.byClass('gift-polaroid-tape').map((node) => node.getAttribute('src')),
      ['assets/stickers/tape-pink-dots.webp', 'assets/stickers/tape-mint-stripes.webp', 'assets/stickers/tape-gold-kraft.webp', 'assets/stickers/tape-pink-dots.webp']);
    assert.deepEqual(result.card.byClass('gift-polaroid-photo').map((node) => node.getAttribute('aria-label')), Array(4).fill('ดูรูปใหญ่'));
    assert.equal(result.card.byClass('gift-page-pos')[0].textContent, '1/4');
    assert.deepEqual(result.images, imgs, 'ถอดรหัสล่วงหน้าทุกรูป');
    assert.ok(result.album);
  });

  it('เอียงตายตัวต่อรูป −4° ถึง 4° (คำนวณจาก id ไม่สุ่ม)', async () => {
    const { tiltFor } = await import('../src/ui/components/photo-album.js');
    const ids = Array.from({ length: 200 }, (_, i) => 'block-' + i);
    for (const id of ids) {
      const tilt = tiltFor(id);
      assert.ok(tilt >= -4 && tilt <= 4, `${id}: ${tilt}`);
      assert.equal(tiltFor(id), tilt);
    }
    assert.ok(new Set(ids.map(tiltFor)).size > 20, 'รูปต่างกันได้มุมต่างกัน');
    const { gift } = createGift({ ...base, photos: photos(2) }, { now: NOW });
    const card = render(gift, urlsFor(gift)).card.byClass('gift-polaroid')[0];
    assert.equal(card.styleProps['--tilt'], tiltFor(gift.blocks[0].id) + 'deg');
  });

  it('1 รูป: แบบเดิม / มีคำบรรยาย = figure + figcaption / รูปที่ asset หายไม่นับ (เหลือ 1 = ไม่ใช้อัลบั้ม)', () => {
    const one = createGift({ ...base, photos: photos(1, ['วันแรกที่เจอ']) }, { now: NOW }).gift;
    const result = render(one, urlsFor(one));
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-figure', 'gift-view-message', 'gift-view-foot']);
    assert.equal(result.card.byClass('gift-view-figcaption')[0].textContent, 'วันแรกที่เจอ');
    assert.equal(result.album, null);
    const two = createGift({ ...base, photos: photos(2) }, { now: NOW }).gift;
    const firstOnly = { [two.blocks[0].assetId]: 'blob:only' };
    assert.deepEqual(cardClasses(render(two, firstOnly)), ['gift-view-head', 'gift-view-photo', 'gift-view-message', 'gift-view-foot']);
  });
});

describe('S19 เค้กเป่าเทียน (ของขวัญหลัก)', () => {
  it('ป้ายในการ์ด "<ชื่อเค้ก> · เทียน n เล่ม" / เค้กอยู่นอกการ์ดเป็นปุ่ม "เป่าเทียน" + คำใบ้ / เทียน ไฟ ควัน ครบตามจำนวน', () => {
    const { gift } = createGift({ ...base, cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 6 } }, { now: NOW });
    const result = render(gift);
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-product-label', 'gift-view-message', 'gift-view-foot']);
    assert.equal(result.card.byClass('gift-view-product-label')[0].textContent, 'เค้กชาเขียว · เทียน 6 เล่ม');
    const hero = result.bouquet;
    assert.equal(hero.root.getAttribute('data-kind'), 'cake');
    assert.equal(hero.image.tagName, 'BUTTON');
    assert.equal(hero.image.getAttribute('aria-label'), 'เป่าเทียน');
    assert.equal(hero.root.byClass('gift-cake-hint')[0].textContent, 'อธิษฐานในใจ แล้วแตะที่เค้กเพื่อเป่าเทียน');
    assert.equal(hero.product.category, 'cake');
    assert.equal(hero.product.accent, '#7fa650');
    const layers = (kind) => hero.root.byClass('composer-' + kind).length;
    assert.deepEqual([layers('cake'), layers('candle'), layers('flame'), layers('smoke')], [1, 6, 6, 6]);
    assert.ok(hero.root.byClass('composer')[0].className.includes('is-flicker'));
  });

  it('เค้กที่ไม่รู้จัก → ไม่มีป้ายและไม่มีของขวัญหลัก (ส่วนอื่นแสดงครบ)', () => {
    const { gift } = createGift(base, { now: NOW });
    const unknown = { ...gift, blocks: [{ id: 'c', type: 'cake', productId: 'cake-durian', candleColor: 'pink', candleCount: 3 }, ...gift.blocks] };
    const result = render(unknown);
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-message', 'gift-view-foot']);
    assert.equal(result.bouquet, null);
  });
});

describe('S20 ช็อกโกแลต / ตุ๊กตา / ลูกโป่ง', () => {
  const kinds = (node) => node.children.map((child) => child.className);

  it('ช็อกโกแลต: ป้าย "<ชื่อ> · <ความหมาย>" ในการ์ด / นอกการ์ดเป็นปุ่ม "ชิมช็อกโกแลต" + คำใบ้ / ภาพเต็มจากแคตตาล็อก / สี accent', () => {
    const { gift } = createGift({ ...base, productId: 'choc-heart' }, { now: NOW });
    const result = render(gift);
    assert.equal(result.card.byClass('gift-view-product-label')[0].textContent, 'กล่องช็อกโกแลตหัวใจ · หวานๆ แทนคำว่ารัก');
    const hero = result.bouquet;
    assert.equal(hero.root.getAttribute('data-kind'), 'chocolate');
    assert.equal(hero.image.tagName, 'BUTTON');
    assert.equal(hero.image.getAttribute('aria-label'), 'ชิมช็อกโกแลต');
    assert.equal(hero.root.byClass('gift-hero-hint')[0].textContent, 'แตะเพื่อชิมความหวาน');
    assert.equal(hero.image.getAttribute('aria-describedby'), hero.root.byClass('gift-hero-hint')[0].getAttribute('id'));
    assert.equal(hero.root.byClass('gift-hero-done')[0].textContent, 'ความหวานส่งถึงแล้ว');
    assert.equal(hero.images[0].getAttribute('src'), 'assets/gifts/choc-heart.webp');
    assert.equal(hero.product.category, 'gift');
    assert.equal(hero.root.styleProps['--bouquet-accent'], '#c8264f');
  });

  it('ตุ๊กตา: ปุ่ม "กอดตุ๊กตา" + คำใบ้ "แตะเพื่อกอดตุ๊กตา" / ข้อความหลังแตะ', () => {
    const { gift } = createGift({ ...base, productId: 'bear-white' }, { now: NOW });
    const hero = render(gift).bouquet;
    assert.equal(hero.root.getAttribute('data-kind'), 'teddy');
    assert.equal(hero.image.getAttribute('data-kind'), 'teddy');
    assert.equal(hero.image.getAttribute('aria-label'), 'กอดตุ๊กตา');
    assert.equal(hero.root.byClass('gift-hero-hint')[0].textContent, 'แตะเพื่อกอดตุ๊กตา');
    assert.equal(hero.root.byClass('gift-hero-done')[0].textContent, 'กอดแน่นๆ ส่งไปแล้ว');
  });

  it('ลูกโป่ง + ของขวัญหลัก: อยู่ใน stage เดียวกัน ก่อนตัวของขวัญ (อยู่หลัง) / ปุ่ม "ปล่อยลูกโป่ง" / ส่วนท้ายมีข้อความและปุ่มเรียกกลับ (ซ่อนไว้)', () => {
    for (const hero of [{ productId: 'rose-red' }, { productId: 'bear-pink' }, { cake: { productId: 'cake-matcha', candleColor: 'pink', candleCount: 3 } }, { stem: { productId: 'daisy', sleeve: 'kraft-red' } }]) {
      const { gift } = createGift({ ...base, ...hero, balloons: ['red', 'heart', 'blue'] }, { now: NOW });
      const result = render(gift);
      const bouquet = result.bouquet;
      assert.ok(bouquet.root.className.includes('has-balloons'), JSON.stringify(hero));
      const stage = bouquet.stage;
      const order = kinds(stage);
      assert.ok(order.indexOf('gift-balloons') >= 0 && order.indexOf('gift-balloons') < stage.children.indexOf(bouquet.image), JSON.stringify(order));
      const group = stage.byClass('gift-balloons')[0];
      assert.equal(group.tagName, 'BUTTON');
      assert.equal(group.getAttribute('aria-label'), 'ปล่อยลูกโป่ง');
      // ลำดับวาด: ลูกนอก (ซ้าย ขวา) ก่อน ลูกกลางทีหลังสุด (อยู่หน้า)
      assert.deepEqual(group.byClass('gift-balloon').map((node) => node.getAttribute('data-color')), ['red', 'blue', 'heart']);
      assert.deepEqual(group.byClass('gift-balloon-img').map((img) => img.getAttribute('src')), ['assets/gifts/balloon-red.webp', 'assets/gifts/balloon-blue.webp', 'assets/gifts/balloon-heart.webp']);
      const foot = bouquet.root.byClass('gift-balloons-foot')[0];
      assert.equal(foot.byClass('gift-balloons-done')[0].textContent, 'ปล่อยลูกโป่งแล้ว');
      assert.equal(foot.byClass('gift-balloons-recall')[0].textContent, 'เรียกลูกโป่งกลับ');
      assert.equal(foot.byClass('gift-balloons-recall')[0].getAttribute('hidden'), '');
      // ลูกโป่งไม่มีป้ายในการ์ด (ของเสริม)
      assert.ok(!result.card.textContent.includes('ลูกโป่ง'));
    }
  });

  it('ลูกโป่งอย่างเดียว (ไม่มีของขวัญหลัก): กลุ่มลูกโป่งเป็นตัวหลัก / สีที่ไม่รู้จักถูกข้าม / ไม่มีสีที่รู้จักเลย = ไม่มีตัวหลัก', () => {
    const { gift } = createGift({ ...base, balloons: ['pink', 'gold'] }, { now: NOW });
    const hero = render(gift).bouquet;
    assert.equal(hero.root.getAttribute('data-kind'), 'balloons');
    assert.ok(hero.root.className.includes('gift-bouquet'));
    assert.equal(hero.product.category, 'balloons');
    assert.equal(hero.images.length, 2);
    const odd = { ...gift, blocks: gift.blocks.map((block) => (block.type === 'balloons' ? { ...block, colors: ['green', 'blue'] } : block)) };
    assert.deepEqual(render(odd).bouquet.root.byClass('gift-balloon').map((node) => node.getAttribute('data-color')), ['blue']);
    const none = { ...gift, blocks: gift.blocks.map((block) => (block.type === 'balloons' ? { ...block, colors: ['green'] } : block)) };
    assert.equal(render(none).bouquet, null);
  });
});

describe('S21 สติกเกอร์ + ลายเซ็นมือ', () => {
  const SIGN = [[100, 200, 300, 120, 500, 260], [620, 180]];

  it('สติกเกอร์: ชั้นบนการ์ด (aria-hidden) ตามลำดับที่เลือก / ชื่อที่ไม่รู้จักถูกข้าม / ไม่มีป้ายในการ์ด / ถอดรหัสล่วงหน้า', () => {
    const { gift } = createGift({ ...base, stickers: ['crown', 'cat', 'heart-red'] }, { now: NOW });
    const result = render(gift);
    assert.ok(result.card.className.includes('has-stickers'));
    const layer = result.card.byClass('gift-stickers')[0];
    assert.equal(layer.getAttribute('aria-hidden'), 'true');
    assert.ok(layer.className.includes('is-waiting'), 'ยังไม่แสดงจนการ์ดขึ้น');
    const imgs = layer.byClass('gift-sticker');
    assert.deepEqual(imgs.map((img) => img.getAttribute('src')), ['assets/stickers/sticker-crown.webp', 'assets/stickers/sticker-cat.webp', 'assets/stickers/sticker-heart-red.webp']);
    assert.ok(imgs.every((img) => img.getAttribute('alt') === ''));
    assert.deepEqual(imgs.map((img) => img.styleProps['--sticker-i']), ['0', '1', '2']);
    for (const img of imgs) assert.ok(result.images.includes(img));
    assert.deepEqual(cardClasses(result), ['gift-view-head', 'gift-view-message', 'gift-view-foot', 'gift-stickers is-waiting']);
    const odd = { ...gift, blocks: gift.blocks.map((b) => (b.type === 'stickers' ? { ...b, items: [{ id: 'unicorn' }, { id: 'duck' }] } : b)) };
    assert.deepEqual(render(odd).card.byClass('gift-sticker').map((img) => img.getAttribute('data-sticker')), ['sticker-duck']);
    const none = { ...gift, blocks: gift.blocks.map((b) => (b.type === 'stickers' ? { ...b, items: [{ id: 'unicorn' }] } : b)) };
    assert.equal(render(none).stickers, null);
    assert.deepEqual(render(none).card.byClass('gift-stickers'), []);
  });

  it('ลายเซ็น: SVG role="img" "ลายเซ็นของ {from}" เหนือบรรทัด "— {from}" / เส้นละ path ตามลำดับ / สี currentColor / รอเขียนตอนถึงหน้าสุดท้าย', () => {
    const { gift } = createGift({ ...base, signature: SIGN }, { now: NOW });
    const result = render(gift);
    const foot = result.card.byClass('gift-view-foot')[0];
    const svg = foot.children[0];
    assert.equal(svg.tagName, 'SVG');
    assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(foot.children[1].className, 'gift-view-sign');
    assert.equal(svg.getAttribute('role'), 'img');
    assert.equal(svg.getAttribute('aria-label'), 'ลายเซ็นของ ปั๊ม');
    assert.equal(svg.getAttribute('stroke'), 'currentColor');
    assert.ok(svg.className.includes('gift-signature') && svg.className.includes('is-waiting'));
    assert.ok(parseFloat(svg.getAttribute('width')) <= 180);
    // S22: เส้นโค้ง (Catmull-Rom → cubic Bézier) ผ่านทุกจุด
    assert.deepEqual(svg.children.map((path) => path.getAttribute('d')), ['M100 200C133.33 186.67 233.33 110 300 120C366.67 130 466.67 236.67 500 260', 'M620 180l0 0']);
    assert.deepEqual(svg.children.map((path) => path.getAttribute('class')), ['', 'is-dot']);
    assert.equal(result.signature.root, svg);
    result.signature.play();
    assert.ok(svg.className.includes('is-writing') && !svg.className.includes('is-waiting'));
    result.signature.reset();
    assert.ok(svg.className.includes('is-waiting'));
    // reduced motion: แสดงทันที ไม่มีรอ
    const reduced = buildGiftContent(gift, { resolveAssetUrl: () => null, reducedMotion: () => true });
    assert.ok(!reduced.signature.root.className.includes('is-waiting'));
    reduced.signature.play();
    assert.ok(!reduced.signature.root.className.includes('is-writing'));
  });

  it('ลายเซ็นในการ์ดหลายหน้า: อยู่ท้ายหน้าสุดท้าย / ไม่มีเส้นที่อ่านได้ = ไม่มีลายเซ็น / ผู้ใช้ใส่ชื่อแปลกๆ เข้าทาง aria-label ไม่ใช่ HTML', () => {
    const { gift } = createGift({ ...base, senderName: '<b>ปั๊ม</b>', messagePages: ['หน้า 1', 'หน้า 2'], signature: SIGN }, { now: NOW });
    const result = render(gift);
    const last = result.paged.pages[1];
    assert.equal(last.byClass('gift-signature').length, 1);
    assert.equal(result.paged.pages[0].byClass('gift-signature').length, 0);
    assert.equal(result.signature.root.getAttribute('aria-label'), 'ลายเซ็นของ <b>ปั๊ม</b>');
    const odd = { ...gift, blocks: gift.blocks.map((b) => (b.type === 'signature' ? { ...b, strokes: [] } : b)) };
    assert.equal(render(odd).signature, null);
  });
});
