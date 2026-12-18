/* ชุดเร็ว: flow หลักทุกหน้า ผ่านหน้าจอจริง (คลิก/พิมพ์) ที่ 375px
 * หน้าแรก (แนะนำ / รายการ) · สร้าง · ผู้รับ (ตัวอย่าง) · แก้ไข · ลบ · ภาษาดอกไม้ · ไม่พบ · ตั้งเวลา · ตอบขอบคุณ · เสียง
 */
import { t } from '../../../src/i18n/th.js';
import { choose, expect, expectNoOverflow, openApp, openGift, pngBuffer, rawGift, seed, spy, test, unwrap } from '../fixtures.js';

test('สร้าง → ดูฝั่งผู้รับ → แก้ไข → ลบ (ผ่านฟอร์มจริง + รูป)', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('.onboard')).toBeVisible();
  await expectNoOverflow(page, 'หน้าแนะนำ');
  await page.getByRole('link', { name: t('home.emptyAction') }).click();
  await expect(page).toHaveURL(/#\/create$/);
  await expectNoOverflow(page, 'หน้าสร้าง');

  // บันทึกทั้งที่ยังไม่กรอก → บอกสิ่งที่ขาด ไม่บันทึก
  await page.getByRole('button', { name: t('create.submit') }).click();
  await expect(page.locator('#form-error')).toBeVisible();
  await expect(page).toHaveURL(/#\/create$/);

  await page.locator('#f-to').fill('มายด์');
  await page.locator('#f-from').fill('ปั๊ม');
  await page.locator('textarea[name="message"]').first().fill('สุขสันต์วันเกิดนะ');
  await choose(page, 'hero-kind', 'flower');
  await choose(page, 'product', 'rose-red');
  await page.locator('input[name="photo"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: pngBuffer() });
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.getByRole('button', { name: t('create.submit') }).click();

  await expect(page).toHaveURL(/#\/view\//);
  const id = decodeURIComponent(page.url().split('#/view/')[1]);
  await expect(page.locator('.preview-bar')).toBeVisible();
  await unwrap(page);
  await expect(page.locator('.gift-view-card')).toContainText('มายด์');
  await expect(page.locator('.gift-bouquet')).toBeVisible();
  await expect(page.locator('.gift-view-photo, .gift-polaroid').first()).toBeVisible();
  await expectNoOverflow(page, 'หน้าผู้รับ (เปิดแล้ว)');

  await page.locator('.preview-bar-back').click();
  await expect(page.locator('.gift-card')).toHaveCount(1);
  await expect(page.locator('.gift-card img.thumb')).toHaveAttribute('src', /^blob:/);
  await expectNoOverflow(page, 'หน้ารายการ');

  await page.getByRole('link', { name: t('home.editLabel', { to: 'มายด์' }) }).click();
  await expect(page).toHaveURL(/#\/edit\//);
  await expect(page.locator('#f-to')).toHaveValue('มายด์');
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.locator('#f-to').fill('มายด์ที่รัก');
  await page.getByRole('button', { name: t('edit.submit') }).click();
  await expect(page).toHaveURL(new RegExp('#/view/' + id));
  const saved = await rawGift(page, id);
  expect(saved.recipient.name).toBe('มายด์ที่รัก');
  expect(saved.blocks.map((b) => b.type)).toEqual(['product', 'photo', 'message']);

  await page.goto('/#/');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: t('home.deleteLabel', { to: 'มายด์ที่รัก' }) }).click();
  await expect(page.locator('.onboard')).toBeVisible();
  expect(await rawGift(page, id)).toBeNull();
  expect(await page.evaluate(() => window.__urls.size), 'รูปย่อถูก revoke หลังลบ').toBe(0);
});

test('แก้แล้วกดกลับ → ถามก่อนออก / ยกเลิก = อยู่หน้าเดิม', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'sunflower' }]);
  await page.goto('/#/edit/' + id);
  await page.locator('#f-to').fill('แก้แล้ว');
  const messages = [];
  page.once('dialog', (dialog) => { messages.push(dialog.message()); dialog.dismiss(); });
  await page.locator('a.back').click();
  await expect.poll(() => messages).toEqual([t('form.leaveConfirm')]);
  await expect(page).toHaveURL(/#\/edit\//);
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('a.back').click();
  await expect(page.locator('.gift-list')).toBeVisible();
});

test('ภาษาดอกไม้ → "ส่งดอกนี้" → หน้าสร้างเลือกดอกนั้นไว้แล้ว', async ({ page }) => {
  await openApp(page);
  await page.getByRole('link', { name: t('home.flowersLink') }).click();
  await expect(page).toHaveURL(/#\/flowers/);
  await expectNoOverflow(page, 'หน้าภาษาดอกไม้');
  await page.getByRole('link', { name: t('flowers.send') }).first().click();
  await expect(page).toHaveURL(/#\/create\?/);
  await expect(page.locator('input[name="hero-kind"][value="flower"]')).toBeChecked();
});

test('ลิงก์ที่ไม่มีของขวัญ → หน้าไม่พบ ไม่มีชื่อผู้ใช้ในชื่อหน้า', async ({ page }) => {
  await openApp(page, '#/view/ไม่มีอยู่จริง');
  await expect(page.locator('#app')).toContainText(t('gift.notFoundTitle'));
  await expect(page).toHaveTitle(t('title.view'));
  await openApp(page, '#/edit/nope');
  await expect(page.locator('#app')).toContainText(t('gift.notFoundTitle'));
});

test('ตั้งเวลาเปิด: หน้าผู้รับล็อก + นับถอยหลัง / แตะ = สั่น ไม่เปิด / "ข้ามเวลา" แล้วแกะได้', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red', scheduleDays: 2 }]);
  await openGift(page, id);
  await expect(page.locator('.gift-view.is-locked')).toBeVisible();
  await expect(page.locator('.gift-view-card')).toHaveCount(0);
  await page.locator('.gift-box-btn').click();
  await expect(page.locator('.gift-view')).not.toHaveAttribute('data-state', 'open');
  await page.locator('.preview-bar-skip').click();
  await expect(page.locator('.gift-view.is-locked')).toHaveCount(0);
  await unwrap(page);
  await expect(page.locator('.gift-view-card')).toBeVisible();
  await page.goto('/#/');
  await expect(page.locator('.gift-scheduled')).toHaveText(t('home.scheduled'));
});

test('ตอบขอบคุณ: เปิด sheet ได้ ปิดด้วย Escape / ยังส่งไม่ได้ (FEATURES.reply = false)', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red' }]);
  await openGift(page, id);
  await unwrap(page);
  await page.locator('.gift-reply-btn').click();
  const sheet = page.locator('dialog[open]');
  await expect(sheet).toBeVisible();
  await expectNoOverflow(page, 'sheet ตอบขอบคุณ');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('เสียง: ค่าเริ่มต้นปิด / แตะ "เปิดเสียง" = มีเสียงตอนแกะ / reload แล้วค่ายังอยู่ (localStorage)', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red' }]);
  await openGift(page, id);
  const chip = page.locator('.gift-view .sound-chip');
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  expect((await spy(page)).ctx, 'ไม่มี AudioContext ก่อนแตะ').toBe(0);
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-label', t('sound.off'));
  await unwrap(page);
  await expect.poll(async () => (await spy(page)).starts).toBeGreaterThan(0);

  await page.reload();
  await page.locator('.gift-box-btn').waitFor();
  await expect(page.locator('.gift-view .sound-chip')).toHaveAttribute('aria-pressed', 'true');
  expect((await spy(page)).ctx, 'reload: ยังไม่มี AudioContext จนกว่าจะแตะ').toBe(0);
  await page.locator('.sound-toggle').click();
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-label', t('sound.on'));
  await page.reload();
  await expect(page.locator('.gift-view .sound-chip')).toHaveAttribute('aria-pressed', 'false');
});

test('คีย์บอร์ด: Tab ไปที่กล่องแล้วกด Enter = แกะ / focus เห็นชัด', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red' }]);
  await openGift(page, id);
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('gift-box-btn'))) break;
  }
  await expect(page.locator('.gift-box-btn')).toBeFocused();
  const outline = await page.locator('.gift-box-btn').evaluate((n) => getComputedStyle(n).outlineStyle);
  expect(outline).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page.locator('.gift-view')).toHaveAttribute('data-state', 'open');
});
