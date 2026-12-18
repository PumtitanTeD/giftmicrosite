/* ชุดเต็ม: 5 ขนาดจอ (320 / 375 / 768 / 1280 / แนวนอน 667×375) × ทุกหน้า + ทุก dialog
 * ไม่มี horizontal scroll / ไม่มี element หรือตัวหนังสือล้น / เป้าแตะหลักของหน้าผู้รับ ≥ 44px / reduced motion */
import { t } from '../../../src/i18n/th.js';
import { SIGN, choose, expect, expectNoOverflow, openApp, openGift, seed, smallTargets, test, unwrap } from '../fixtures.js';

const SIZES = [[320, 640], [375, 812], [768, 1024], [1280, 800], [667, 375]];
const FULL = { envelope: 'env-xmas', theme: 'xmas', cake: { productId: 'cake-strawberry', candleColor: 'pink', candleCount: 5 }, balloons: ['red', 'gold', 'heart'], stickers: ['xmas-tree', 'snowman', 'santa-hat', 'star-gold'], signature: SIGN, photoCount: 5, messagePages: ['สุขสันต์วันคริสต์มาสนะ ขอให้ปีนี้อบอุ่นที่สุด', 'หน้า 2'] };
/** เป้าแตะหลักของหน้าผู้รับ (ปุ่มเล็กอย่าง btn-sm ในฟอร์มไม่อยู่ในรายการนี้) */
const VIEW_TARGETS = '.gift-box-btn, .env-btn, .sound-toggle, .sound-chip, .gift-page-btn, .gift-reply-btn, .gift-cake-btn, .gift-item-btn, .preview-bar-skip, .preview-bar-back';

test.describe.configure({ timeout: 240_000 }); // หน้าละหลายขั้น × ทุก dialog

for (const [width, height] of SIZES) {
  test(`${width}×${height}: ทุกหน้า + ทุก dialog ไม่ล้นจอ / เป้าแตะหน้าผู้รับ ≥ 44px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 600, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'th-TH', timezoneId: 'Asia/Bangkok' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

    await openApp(page);
    await expectNoOverflow(page, 'หน้าแนะนำ');
    const [fullId, lockedId, editId] = await seed(page, [FULL, { productId: 'sunflower', scheduleDays: 2 }, { customBouquet: { stems: [{ productId: 'rose-red', count: 6 }], fillers: [], wrap: 'kraft', ribbon: 'red' }, photoCount: 1 }]);

    await page.reload(); // อยู่ที่ #/ อยู่แล้ว — goto URL เดิมไม่โหลดใหม่
    await page.locator('.gift-list').waitFor();
    await expectNoOverflow(page, 'หน้ารายการ');
    await page.goto('/#/flowers');
    await expectNoOverflow(page, 'หน้าภาษาดอกไม้');

    await page.goto('/#/create');
    await page.locator('.schedule-picker').waitFor();
    for (const kind of ['flower', 'cake', 'chocolate', 'teddy']) {
      await choose(page, 'hero-kind', kind);
      await expectNoOverflow(page, 'หน้าสร้าง แท็บ ' + kind);
    }
    await choose(page, 'hero-kind', 'flower');
    await page.getByRole('button', { name: t('create.flowersGuide') }).click();
    await expect(page.locator('dialog.flower-dialog[open]')).toBeVisible();
    await expectNoOverflow(page, 'dialog ภาษาดอกไม้');
    await page.keyboard.press('Escape');
    await page.locator('.schedule-switch').click();
    await page.locator('.schedule-chip[data-when="custom"]').click();
    await expect(page.locator('.schedule-chip[data-when="custom"] input')).toBeChecked();
    await expectNoOverflow(page, 'หน้าสร้าง ส่วนตั้งเวลา');

    page.on('dialog', (dialog) => dialog.accept()); // ออกจากฟอร์มที่แก้แล้ว
    await page.goto('/#/edit/' + editId);
    await page.locator('.schedule-picker').waitFor();
    await expectNoOverflow(page, 'หน้าแก้ไข');

    await openGift(page, fullId);
    await expectNoOverflow(page, 'หน้าผู้รับ (ปิด)');
    expect(await smallTargets(page, VIEW_TARGETS), 'เป้าแตะ < 44px (ปิด)').toEqual([]);
    await unwrap(page);
    await expectNoOverflow(page, 'หน้าผู้รับ (เปิด)');
    expect(await smallTargets(page, VIEW_TARGETS), 'เป้าแตะ < 44px (เปิด)').toEqual([]);
    await page.locator('.gift-pager:not(.gift-album-nav) .gift-page-btn').last().click(); // ตอบขอบคุณอยู่หน้าสุดท้าย
    await page.locator('.gift-reply-btn').click();
    await expect(page.locator('dialog[open]')).toBeVisible();
    await expectNoOverflow(page, 'dialog ตอบขอบคุณ');
    await page.keyboard.press('Escape');
    await page.locator('.gift-polaroid[data-pos="0"] .gift-polaroid-photo').click();
    await expect(page.locator('dialog[open]')).toBeVisible();
    await expectNoOverflow(page, 'dialog ดูรูปใหญ่');
    await page.keyboard.press('Escape');

    await openGift(page, lockedId);
    await expect(page.locator('.gift-view.is-locked')).toBeVisible();
    await expectNoOverflow(page, 'หน้าผู้รับ (ล็อก)');
    expect(await smallTargets(page, VIEW_TARGETS), 'เป้าแตะ < 44px (ล็อก)').toEqual([]);

    await page.goto('/#/view/ไม่มีอยู่จริง');
    await expect(page.locator('.not-found')).toBeVisible();
    await expectNoOverflow(page, 'ไม่พบ');

    expect(errors).toEqual([]);
    await context.close();
  });
}
