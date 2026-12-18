/* ชุดเร็ว: ของขวัญหลักทุกชนิดอย่างละ 1 (สลับกล่อง/ซอง — กล่อง/ซองอย่างน้อยอย่างละ 1) แกะได้ แสดงครบ ไม่ล้นจอ ที่ 375px */
import { SIGN, expect, expectNoOverflow, openApp, openGift, seed, stickerOverlaps, tapVisible, test, unwrap } from '../fixtures.js';

const CASES = [
  { name: 'ไม่มีของขวัญหลัก (ข้อความอย่างเดียว) · กล่อง', input: {} },
  { name: 'ช่อสำเร็จ · ซองกระดาษ', input: { productId: 'rose-red', envelope: 'env-kraft' } },
  { name: 'ดอกเดียว · กล่อง', input: { stem: { productId: 'tulip-pink', sleeve: 'pink-white' } } },
  { name: 'จัดช่อเอง · ซองอะคริลิก', input: { customBouquet: { stems: [{ productId: 'rose-red', count: 3 }, { productId: 'daisy', count: 2 }], fillers: [{ productId: 'babys-breath', count: 1 }], wrap: 'kraft', ribbon: 'red' }, envelope: 'acr-frost' } },
  { name: 'เค้กเป่าเทียน · กล่อง', input: { cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 5 } }, act: '.gift-cake-btn' },
  { name: 'ช็อกโกแลต · ซองเทศกาล', input: { productId: 'choc-gold', envelope: 'env-xmas', theme: 'xmas' }, act: '.gift-item-btn' },
  { name: 'ตุ๊กตา · กล่อง + ของเสริมครบ (ลูกโป่ง สติกเกอร์ ลายเซ็น) + หลายหน้า', input: { productId: 'bear-white', balloons: ['red', 'gold'], stickers: ['cat', 'crown', 'heart-red'], signature: SIGN, messagePages: ['หน้า 1', 'หน้า 2'] }, act: '.gift-item-btn' },
  { name: 'ลูกโป่งอย่างเดียว · ซอง + รูป 1', input: { balloons: ['heart', 'blue'], envelope: 'env-cream', photoCount: 1 }, act: '.gift-balloons .gift-balloon' }
];

for (const c of CASES) {
  test(c.name, async ({ page }) => {
    await openApp(page);
    const [id] = await seed(page, [c.input]);
    await openGift(page, id);
    await expect(page.locator(c.input.envelope ? '.env-btn' : '.gift-box-btn')).toBeVisible();
    await expectNoOverflow(page, 'ก่อนแกะ');
    await unwrap(page);
    const view = page.locator('.gift-view');
    await expect(view.locator('.gift-view-card')).toContainText('มายด์');
    const hasHero = !!(c.input.productId || c.input.stem || c.input.customBouquet || c.input.cake || c.input.balloons);
    await expect(view.locator('.gift-bouquet')).toHaveCount(hasHero ? 1 : 0);
    if (c.input.envelope) await expect(view.locator('.gift-view-card.is-letter')).toBeVisible();
    if (c.input.stickers) await expect(view.locator('.gift-sticker:not(.is-unplaced)')).toHaveCount(c.input.stickers.length);
    if (c.input.photoCount === 1) await expect(view.locator('.gift-view-photo')).toBeVisible();
    if (c.input.messagePages) {
      await view.locator('.gift-pager:not(.gift-album-nav) .gift-page-btn').last().click();
      if (c.input.signature) await expect(view.locator('.gift-signature')).toBeVisible();
    }
    if (c.act) await tapVisible(page, '.gift-view ' + c.act);
    await expectNoOverflow(page, 'หลังแกะ');
    expect(await stickerOverlaps(page), 'สติกเกอร์ทับตัวหนังสือ/ปุ่ม').toEqual([]);
  });
}
