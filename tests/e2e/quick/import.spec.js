/* ชุดเร็ว (D3): นำของขวัญในเครื่องขึ้นบัญชี กับ Supabase dev จริง ที่ 375px
 * สำเร็จ (ทุกชนิดของขวัญ + รูป) / นำขึ้นซ้ำไม่เกิดของซ้ำ / ไม่ลบของในเครื่องเอง / ลบสำเนาเมื่อผู้ใช้สั่ง
 * ล้มบางชิ้น (จำลองเน็ตหลุดเฉพาะชิ้นเดียว) + ลองใหม่ / เพดาน 50 ชิ้น (ของจริง) / พื้นที่รูปเต็ม (จำลองคำตอบของ storage)
 */
import { t } from '../../../src/i18n/th.js';
import { QUOTA } from '../../../src/config.js';
import {
  adminClient, CLOUD_TIMEOUTS, countRows, createE2eUser, deleteE2eUser, fillGifts, hasCloudSecret, screenshotPath, signIn, useCloudTimeouts
} from '../cloud.js';
import { SIGN, allowResourceErrors, expect, expectNoOverflow, openApp, openGift, pngBuffer, rawGift, seed, test, unwrap, choose } from '../fixtures.js';

test.skip(!hasCloudSecret(), 'ไม่มี SUPABASE_DEV_SECRET_KEY ใน .env.local — ข้าม test ที่ต่อ Supabase dev');
useCloudTimeouts(test); // เวลารอของ test ที่ต่อ cloud — tests/e2e/cloud.js CLOUD_TIMEOUTS

let user = null;
test.afterEach(async () => {
  await deleteE2eUser(user);
  user = null;
});

const UPLOADS = '**/storage/v1/object/gift-assets/**';
const banner = (page) => page.locator('.import-banner');

/** ของขวัญหลักทุกชนิด (ชุดเดียวกับ gifts.spec.js) — ชื่อผู้รับไม่ซ้ำเพื่อหาการ์ด */
const ALL_KINDS = [
  { recipientName: 'ข้อความล้วน' },
  { recipientName: 'ช่อสำเร็จ', productId: 'rose-red', envelope: 'env-kraft', photoCount: 2 },
  { recipientName: 'ดอกเดียว', stem: { productId: 'tulip-pink', sleeve: 'pink-white' } },
  { recipientName: 'จัดช่อเอง', customBouquet: { stems: [{ productId: 'rose-red', count: 3 }, { productId: 'daisy', count: 2 }], fillers: [{ productId: 'babys-breath', count: 1 }], wrap: 'kraft', ribbon: 'red' }, envelope: 'acr-frost' },
  { recipientName: 'เค้ก', cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 5 } },
  { recipientName: 'ช็อกโกแลต', productId: 'choc-gold', envelope: 'env-xmas', theme: 'xmas' },
  { recipientName: 'ตุ๊กตา', productId: 'bear-white', balloons: ['red', 'gold'], stickers: ['cat', 'crown', 'heart-red'], signature: SIGN, messagePages: ['หน้า 1', 'หน้า 2'] },
  { recipientName: 'ลูกโป่ง', balloons: ['heart', 'blue'], envelope: 'env-cream', photoCount: 1, scheduleDays: 3 }
];

test('นำขึ้นทุกชนิดพร้อมรูป → ตรวจครบ → ป้าย "นำขึ้นแล้ว" / ไม่ลบในเครื่อง / ดูตัวอย่างบน cloud ได้ / นำขึ้นซ้ำไม่ซ้ำ / ลบสำเนาเมื่อสั่ง', async ({ page }) => {
  user = await createE2eUser();
  await openApp(page);
  const ids = await seed(page, ALL_KINDS);
  await page.reload();
  await signIn(page, user);

  await expect(banner(page)).toContainText(t('import.prompt', { n: ALL_KINDS.length }));
  await expectNoOverflow(page, 'แถบนำขึ้นบัญชี');
  await page.screenshot({ path: screenshotPath('D3', '02-list-after-signin-import-banner') });

  // อัปโหลดช้าลงเพื่อเห็นความคืบหน้า
  await page.route(UPLOADS, async (route) => { await new Promise((r) => setTimeout(r, 700)); await route.continue().catch(() => {}); });
  await banner(page).getByRole('button', { name: t('import.start') }).click();
  await expect(banner(page).locator('.import-status')).toContainText(/กำลังนำขึ้น [2-8]\/8/);
  await page.screenshot({ path: screenshotPath('D3', '03-importing-progress') });
  await expect(banner(page)).toHaveCount(0, { timeout: CLOUD_TIMEOUTS.importAll });
  await page.unroute(UPLOADS);
  await expect(page.locator('#toast')).toContainText(t('import.done', { n: ALL_KINDS.length }));

  await expect(page.locator('.gift-card')).toHaveCount(ALL_KINDS.length);
  expect(await countRows('gifts', user.id)).toBe(ALL_KINDS.length);
  expect(await countRows('gift_assets', user.id), 'รูปทั้ง 3 รูป (seed ไม่สร้างรูปย่อ)').toBe(3);
  for (const id of ids) expect(await rawGift(page, id), 'ของในเครื่องไม่ถูกลบเอง').not.toBeNull();

  // ดูตัวอย่างทุกชิ้นจาก cloud
  for (const id of ids) {
    if (id === ids[7]) continue; // ตั้งเวลาเปิดอีก 3 วัน — หน้าล็อก (ตรวจด้านล่าง)
    await openGift(page, id);
    await unwrap(page);
    await expect(page.locator('.gift-view-card')).toBeVisible();
  }
  await page.goto('/#/view/' + ids[7]);
  await expect(page.locator('.gift-locked, .locked-gift, [data-state="locked"]').first()).toBeVisible();
  await page.goto('/#/view/' + ids[1]);
  await page.locator('.gift-box-btn, .env-btn').first().waitFor();
  await unwrap(page);
  await expect(page.locator('.gift-view-photo, .gift-polaroid').first()).toBeVisible();

  // นำขึ้นซ้ำ (ป้ายหาย) → ไม่เกิดของซ้ำ
  await page.goto('/#/');
  await page.evaluate(() => localStorage.removeItem('giftmicrosite.imported'));
  await page.reload();
  await expect(banner(page)).toContainText(t('import.prompt', { n: ALL_KINDS.length }));
  await banner(page).getByRole('button', { name: t('import.start') }).click();
  await expect(banner(page)).toHaveCount(0, { timeout: CLOUD_TIMEOUTS.importAll });
  expect(await countRows('gifts', user.id), 'ไม่มีของซ้ำ').toBe(ALL_KINDS.length);
  expect(await countRows('gift_assets', user.id)).toBe(3);

  // ลบสำเนาในเครื่องเมื่อผู้ใช้สั่ง (confirm ตามบรีฟ) — ของในบัญชีอยู่ครบ
  let confirmText = '';
  page.once('dialog', (dialog) => { confirmText = dialog.message(); dialog.accept(); });
  await page.getByRole('button', { name: t('import.removeCopies') }).click();
  await expect(page.getByRole('button', { name: t('import.removeCopies') })).toHaveCount(0);
  expect(confirmText).toBe(t('import.confirmRemove', { n: ALL_KINDS.length }));
  for (const id of ids) expect(await rawGift(page, id)).toBeNull();
  expect(await countRows('gifts', user.id)).toBe(ALL_KINDS.length);
});

test('ป้าย "นำขึ้นแล้ว" ตอนออกจากระบบ / ล้มบางชิ้น → รายการพร้อมเหตุผล → ลองใหม่สำเร็จ', async ({ page }) => {
  allowResourceErrors(page);
  user = await createE2eUser();
  await openApp(page);
  const [okId, badId, otherId] = await seed(page, [
    { recipientName: 'ชิ้นแรก', photoCount: 1 },
    { recipientName: 'ชิ้นที่พลาด', photoCount: 1 },
    { recipientName: 'ชิ้นที่สาม' }
  ]);
  await page.reload();
  await signIn(page, user);

  await page.route(UPLOADS, (route) => (route.request().url().includes(badId) ? route.abort('internetdisconnected') : route.continue()));
  await banner(page).getByRole('button', { name: t('import.start') }).click();
  const failed = banner(page).locator('.import-failed');
  await expect(failed).toBeVisible({ timeout: CLOUD_TIMEOUTS.sync });
  await expect(failed).toContainText(t('import.failedTitle', { n: 1 }));
  await expect(failed).toContainText(t('import.failedItem', { to: 'ชิ้นที่พลาด', reason: t('error.cloud/offline') }));
  await expect(banner(page).locator('.import-text')).toHaveText(t('import.prompt', { n: 1 }));
  expect(await countRows('gifts', user.id), 'ชิ้นอื่นขึ้นครบ ชิ้นที่พลาดไม่ค้างครึ่งๆ').toBe(2);

  await page.unroute(UPLOADS);
  await failed.getByRole('button', { name: t('common.retry') }).click();
  await expect(banner(page)).toHaveCount(0, { timeout: CLOUD_TIMEOUTS.sync });
  expect(await countRows('gifts', user.id)).toBe(3);
  expect(await countRows('gift_assets', user.id)).toBe(2);

  // ออกจากระบบ: ของในเครื่องยังอยู่ พร้อมป้าย "นำขึ้นแล้ว"
  await page.locator('.account-name').click();
  await page.getByRole('button', { name: t('account.signOut') }).click();
  await expect(page.locator('.gift-card')).toHaveCount(3);
  await expect(page.locator('.gift-imported')).toHaveCount(3);
  for (const id of [okId, badId, otherId]) expect(await rawGift(page, id)).not.toBeNull();
});

test(`เพดาน ${QUOTA.giftsPerUser} ชิ้น (ของจริงบน DB): ชิ้นที่ทำให้เกิน → หยุดตรงนั้นพร้อมข้อความเพดาน ชิ้นหลังจากนั้นไม่ถูกนำขึ้น`, async ({ page }) => {
  allowResourceErrors(page);
  user = await createE2eUser();
  await fillGifts(user.id, QUOTA.giftsPerUser - 1);
  await openApp(page);
  await seed(page, [{ recipientName: 'ก' }, { recipientName: 'ข' }, { recipientName: 'ค' }]);
  await page.reload();
  await signIn(page, user);
  await banner(page).getByRole('button', { name: t('import.start') }).click();
  const stopped = banner(page).locator('.import-stopped');
  await expect(stopped).toHaveText(t('error.quota/gifts', { maxGifts: QUOTA.giftsPerUser }), { timeout: CLOUD_TIMEOUTS.sync });
  await expect(banner(page).locator('.import-text')).toHaveText(t('import.prompt', { n: 2 }));
  expect(await countRows('gifts', user.id)).toBe(QUOTA.giftsPerUser);
});

test('พื้นที่รูปเต็ม (จำลองคำตอบของ storage): นำขึ้นหยุดพร้อมข้อความ / ฟอร์มสร้างบอกข้อความเดียวกัน — ไม่มีอังกฤษดิบ', async ({ page }) => {
  allowResourceErrors(page);
  user = await createE2eUser();
  await openApp(page);
  await seed(page, [{ recipientName: 'มีรูป', photoCount: 1 }]);
  await page.reload();
  await signIn(page, user);
  const full = { status: 403, contentType: 'application/json', body: JSON.stringify({ statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }) };
  await page.route(UPLOADS, (route) => route.fulfill(full));

  await banner(page).getByRole('button', { name: t('import.start') }).click();
  await expect(banner(page).locator('.import-stopped')).toHaveText(t('error.quota/bytes'), { timeout: CLOUD_TIMEOUTS.sync });
  await expectNoOverflow(page, 'แถบนำขึ้น — พื้นที่เต็ม');
  await page.screenshot({ path: screenshotPath('D3', '04-error-storage-full') });
  expect(await countRows('gifts', user.id), 'ของขวัญใหม่ที่ขึ้นไม่ครบถูกถอนออก').toBe(0);

  await page.goto('/#/create');
  await page.locator('#f-to').fill('มายด์');
  await page.locator('textarea[name="message"]').first().fill('สุขสันต์');
  await page.locator('input[name="photo"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: pngBuffer() });
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.getByRole('button', { name: t('create.submit') }).click();
  await expect(page.locator('#form-error')).toHaveText(t('error.quota/bytes'));
  await expect(page).toHaveURL(/#\/create$/);
});

test('D4: สองบัญชีบนเครื่องเดียว — นำขึ้นบัญชี A แล้ว บัญชี B ยังเห็นในแถบ (แยกสถานะต่อบัญชี) / id ชนกับของ A → B ได้สำเนา id ใหม่ (ของขวัญ + รูป)', async ({ page }) => {
  user = await createE2eUser('บัญชี เอ');
  const second = await createE2eUser('บัญชี บี');
  try {
    // 409 = id ชนกับของบัญชี A (ตั้งใจ — แอปทำสำเนา id ใหม่) / 400 = รูปย่อของบัญชีเดิมที่ยังโหลดค้างตอนสลับบัญชี (จับแล้ว ใช้ภาพแทน)
    allowResourceErrors(page);
    await openApp(page);
    const [localId] = await seed(page, [{ recipientName: 'สองบัญชี', photoCount: 1 }]);
    await page.reload();
    await signIn(page, user);
    await banner(page).getByRole('button', { name: t('import.start') }).click();
    await expect(banner(page)).toHaveCount(0, { timeout: CLOUD_TIMEOUTS.sync });
    expect(await countRows('gifts', user.id)).toBe(1);

    await page.locator('.account-name').click();
    await page.getByRole('button', { name: t('account.signOut') }).click();
    await expect(page.locator('.gift-imported')).toHaveCount(1);
    await signIn(page, second);
    await expect(banner(page), 'บัญชี B ยังไม่ได้นำขึ้น').toContainText(t('import.prompt', { n: 1 }));
    await banner(page).getByRole('button', { name: t('import.start') }).click();
    await expect(banner(page)).toHaveCount(0, { timeout: CLOUD_TIMEOUTS.sync });
    await expect(page.locator('.import-failed')).toHaveCount(0);
    expect(await countRows('gifts', second.id)).toBe(1);
    expect(await countRows('gift_assets', second.id)).toBe(1);
    const admin = await adminClient();
    const { data } = await admin.from('gifts').select('id, owner_id').in('owner_id', [user.id, second.id]);
    const ids = Object.fromEntries(data.map((row) => [row.owner_id, row.id]));
    expect(ids[user.id]).toBe(localId);
    expect(ids[second.id], 'สำเนาของ B ใช้ id ใหม่').not.toBe(localId);
    await expect(page.locator('.gift-card')).toHaveCount(1);
    await page.locator('.gift-card a', { hasText: t('home.view') }).click();
    await unwrap(page);
    await expect(page.locator('.gift-view-photo')).toBeVisible();
  } finally {
    await deleteE2eUser(second);
  }
});
