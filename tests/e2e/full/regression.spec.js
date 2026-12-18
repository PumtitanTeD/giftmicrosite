/* ชุดเต็ม: regression ชุดผสม (แบบ S23) + ของขวัญรูปร่างเดิมของแต่ละ sector + ของขวัญครบทุกอย่าง
 * 28 ชุด = กล่อง/ซอง 4 แบบ (กล่อง กระดาษ อะคริลิก เทศกาล) × ของขวัญหลัก 7 แบบ ครบทุกคู่
 *   ไล่ของเสริม 5 แบบ × รูป 0/1/5 × 1/3 หน้า × ตั้งเวลา × ธีม 6 × reduced motion × เสียงเปิด/ปิด แบบหมุนเวียน
 */
import { SIGN, expect, expectNoOverflow, openApp, openGift, putRaw, rawGift, seed, spy, stickerOverlaps, tapVisible, test, unwrap } from '../fixtures.js';

const PACKS = [null, 'env-cream', 'acr-frost', 'env-xmas'];
const HEROES = [
  {},
  { productId: 'rose-red' },
  { customBouquet: { stems: [{ productId: 'rose-red', count: 3 }, { productId: 'daisy', count: 2 }], fillers: [{ productId: 'babys-breath', count: 1 }], wrap: 'kraft', ribbon: 'red' } },
  { stem: { productId: 'tulip-pink', sleeve: 'pink-white' } },
  { cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 7 } },
  { productId: 'choc-gold' },
  { productId: 'bear-white' }
];
const HERO_NAMES = ['ไม่มี', 'ช่อสำเร็จ', 'จัดช่อเอง', 'ดอกเดียว', 'เค้ก', 'ช็อกโกแลต', 'ตุ๊กตา'];
const THEME_IDS = ['warm', 'elegant', 'playful', 'xmas', 'newyear', 'valentine'];
const ADDONS = [{}, { balloons: ['red', 'blue'] }, { stickers: ['cat', 'crown', 'heart-red', 'star-gold'] }, { signature: SIGN }, { balloons: ['gold'], stickers: ['duck', 'rose'], signature: SIGN }];

const CASES = [];
PACKS.forEach((envelope, p) => HEROES.forEach((hero, h) => {
  const i = p * HEROES.length + h;
  CASES.push({
    label: `#${i + 1} ${envelope || 'กล่อง'} · ${HERO_NAMES[h]}`,
    input: { envelope, ...hero, ...ADDONS[i % ADDONS.length], theme: THEME_IDS[i % THEME_IDS.length], photoCount: [0, 1, 5][i % 3], messagePages: i % 2 ? ['หน้า 1 ข้อความยาวพอสมควรเพื่อดูการตัดบรรทัด', 'หน้า 2', 'หน้า 3'] : ['ข้อความหน้าเดียว'], scheduleDays: i % 5 === 4 ? 3 : 0 },
    reduced: i % 4 === 3,
    sound: i % 3 === 1
  });
}));

test.describe('regression 28 ชุด', () => {
  for (const c of CASES) {
    test(`${c.label} · ธีม ${c.input.theme} · รูป ${c.input.photoCount} · ${c.input.messagePages.length} หน้า${c.input.scheduleDays ? ' · ตั้งเวลา' : ''}${c.reduced ? ' · reduced motion' : ''} · เสียง${c.sound ? 'เปิด' : 'ปิด'}`, async ({ page }) => {
      if (c.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
      await openApp(page);
      const [id] = await seed(page, [c.input]);
      await openGift(page, id);
      const view = page.locator('.gift-view');
      if (c.input.scheduleDays) {
        await expect(page.locator('.gift-view.is-locked')).toBeVisible();
        await expect(view.locator('.gift-view-card')).toHaveCount(0);
        await page.locator('.preview-bar-skip').click();
        await expect(page.locator('.gift-view.is-locked')).toHaveCount(0);
      }
      if (c.sound) await page.locator('.gift-view .sound-chip').click();
      const before = (await spy(page)).starts;
      await unwrap(page);
      await page.waitForTimeout(c.reduced ? 300 : 1200);

      const exp = c.input;
      const hasHero = !!(exp.productId || exp.customBouquet || exp.stem || exp.cake || exp.balloons);
      await expect(view.locator('.gift-view-card')).toBeVisible();
      await expect(view.locator('.gift-bouquet')).toHaveCount(hasHero ? 1 : 0);
      await expect(view.locator('.gift-sticker:not(.is-unplaced)')).toHaveCount((exp.stickers || []).length);
      await expect(view.locator('.gift-polaroid')).toHaveCount(exp.photoCount === 5 ? 5 : 0);
      await expect(view.locator('.gift-view-photo')).toHaveCount(exp.photoCount === 1 ? 1 : 0);
      await expect(view.locator('.gift-view-card.is-letter')).toHaveCount(exp.envelope ? 1 : 0);
      const pager = view.locator('.gift-pager:not(.gift-album-nav)');
      await expect(pager).toHaveCount(exp.messagePages.length > 1 ? 1 : 0);
      await expect(view).toHaveAttribute('data-theme', exp.theme);

      // โต้ตอบ: เปลี่ยนหน้าไปจนสุด (ลายเซ็นขึ้นหน้าสุดท้าย) / รูป / เป่าเทียน / ตุ๊กตา-ช็อกโกแลต / ลูกโป่ง
      if (exp.messagePages.length > 1) for (let n = 1; n < exp.messagePages.length; n++) await pager.locator('.gift-page-btn').last().click();
      if (exp.signature) await expect(view.locator('.gift-signature')).toBeVisible();
      if (exp.photoCount === 5) await view.locator('.gift-album .gift-album-nav .gift-page-btn').last().click();
      if (exp.cake) await view.locator('.gift-cake-btn').click();
      if (exp.productId && /^(choc|bear)/.test(exp.productId)) await view.locator('.gift-item-btn').click();
      if (exp.balloons) await tapVisible(page, '.gift-view .gift-balloons .gift-balloon');
      await page.waitForTimeout(c.reduced ? 100 : 500);

      await expectNoOverflow(page, 'หลังแกะ + โต้ตอบ');
      expect(await stickerOverlaps(page), 'สติกเกอร์ทับตัวหนังสือ/ปุ่ม').toEqual([]);
      const after = (await spy(page)).starts;
      if (c.sound) expect(after, 'เสียงเปิดแต่ไม่มีเสียง').toBeGreaterThan(before);
      else expect(after, 'เสียงปิดแต่มีเสียง').toBe(before);
    });
  }
});

test('ของขวัญรูปร่างเดิมทุก sector (S4 ธีมชื่อเก่า / S6 / S13 ซอง+หลายหน้า / S20 / block และ schedule ที่อ่านไม่ได้) เปิดได้ทันที + อยู่ในหน้ารายการ', async ({ page }) => {
  await openApp(page);
  const [baseId] = await seed(page, [{}]);
  const base = await rawGift(page, baseId);
  const shapes = {
    S4: { ...base, theme: 'default', blocks: [{ id: 'm', type: 'message', text: 'ของขวัญยุคแรก' }] },
    S6: { ...base, blocks: [{ id: 'p', type: 'product', productId: 'sunflower' }, { id: 'm', type: 'message', text: 'มีดอกไม้' }] },
    S13: { ...base, packaging: { type: 'envelope', envelopeId: 'env-kraft' }, blocks: [{ id: 'm', type: 'message', text: 'ก\n\nข', pages: ['ก', 'ข'] }] },
    S20: { ...base, blocks: [{ id: 'b', type: 'balloons', colors: ['red'] }, { id: 'm', type: 'message', text: 'ลูกโป่ง' }] },
    future: { ...base, blocks: [{ id: 'v', type: 'video', src: 'x' }, { id: 'm', type: 'message', text: 'มีของจากอนาคต' }], schedule: { openAt: 'ไม่ใช่วันที่' } }
  };
  for (const [name, record] of Object.entries(shapes)) {
    const id = 'legacy-' + name;
    await putRaw(page, { ...record, id });
    await openGift(page, id);
    await unwrap(page);
    await expect(page.locator('.gift-view-card'), name).toBeVisible();
    await expect(page.locator('.gift-view.is-locked'), name).toHaveCount(0);
  }
  await page.goto('/#/');
  await expect(page.locator('.gift-card')).toHaveCount(Object.keys(shapes).length + 1);
});

test('ของขวัญครบทุกอย่าง (ซองเทศกาล + เค้ก + ลูกโป่ง + สติกเกอร์ 4 + ลายเซ็น + อัลบั้ม 5 รูป) แสดงครบ ไม่ทับกัน + ภาพหน้าจอ', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);
  const [id] = await seed(page, [{ envelope: 'env-xmas', theme: 'xmas', cake: { productId: 'cake-strawberry', candleColor: 'pink', candleCount: 5 }, balloons: ['red', 'gold', 'heart'], stickers: ['xmas-tree', 'snowman', 'santa-hat', 'star-gold'], signature: SIGN, photoCount: 5, messagePages: ['สุขสันต์วันคริสต์มาสนะ ขอให้ปีนี้อบอุ่นที่สุด'] }]);
  await openGift(page, id);
  await unwrap(page);
  const view = page.locator('.gift-view');
  await expect(view.locator('.gift-view-card.is-letter')).toBeVisible();
  await expect(view.locator('.gift-cake-btn')).toBeVisible();
  await expect(view.locator('.gift-balloon')).toHaveCount(3);
  await expect(view.locator('.gift-sticker:not(.is-unplaced)')).toHaveCount(4);
  await expect(view.locator('.gift-signature')).toBeVisible();
  await expect(view.locator('.gift-polaroid')).toHaveCount(5);
  expect(await stickerOverlaps(page)).toEqual([]);
  await expectNoOverflow(page, 'ของขวัญครบทุกอย่าง');
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); scrollTo(0, 0); });
  await testInfo.attach('375-full-gift', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});
