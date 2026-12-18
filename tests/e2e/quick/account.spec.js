/* ชุดเร็ว (D3): บัญชี + เก็บของขวัญบน cloud กับ Supabase dev จริง ที่ 375px
 * ต้องมี SUPABASE_DEV_SECRET_KEY ใน .env.local (สร้าง/ลบผู้ใช้ทดสอบ) — ไม่มี = ข้าม
 * เข้าสู่ระบบด้วยทางเข้าของ e2e (email + password) — Google เองปั๊มทดสอบด้วยมือ (ตรวจแค่ว่าส่งไป Google แบบ PKCE)
 */
import { t } from '../../../src/i18n/th.js';
import {
  adminClient, countRows, createE2eUser, deleteE2eUser, filesOf, hasCloudSecret, screenshotPath, signIn, useCloudTimeouts
} from '../cloud.js';
import { allowResourceErrors, choose, expect, expectNoOverflow, openApp, pngBuffer, rawGift, seed, test, unwrap } from '../fixtures.js';

test.skip(!hasCloudSecret(), 'ไม่มี SUPABASE_DEV_SECRET_KEY ใน .env.local — ข้าม test ที่ต่อ Supabase dev');
useCloudTimeouts(test); // เวลารอของ test ที่ต่อ cloud — tests/e2e/cloud.js CLOUD_TIMEOUTS

let user = null;
test.afterEach(async () => {
  await deleteE2eUser(user);
  user = null;
});

test('ยังไม่เข้าสู่ระบบ: ปุ่ม "เข้าสู่ระบบ" → แผ่นอธิบาย → ไป Google แบบ PKCE กลับมาหน้าเดิม / ยังไม่แตะ = ไม่โหลด supabase-js', async ({ page, baseURL }) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await openApp(page);
  expect(requests.filter((u) => /vendor\/supabase|supabase\.co/.test(u)), 'ยังไม่แตะ = ไม่มี cloud').toEqual([]);
  expect(await page.evaluate(() => typeof window.giftmicrositeDev), 'ทางเข้า e2e มีบน 127.0.0.1 ของ dev').toBe('object');

  await page.getByRole('button', { name: t('account.signIn') }).click();
  const sheet = page.getByRole('dialog', { name: t('account.signIn') });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText(t('account.sheetText'));
  await expectNoOverflow(page, 'แผ่นเข้าสู่ระบบ');
  await page.screenshot({ path: screenshotPath('D3', '01-signin-sheet') });

  let authorize = null;
  await page.route('**/auth/v1/authorize**', (route) => {
    authorize = new URL(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'google' });
  });
  await sheet.getByRole('button', { name: t('account.google') }).click();
  await expect.poll(() => authorize && authorize.href).toBeTruthy();
  expect(authorize.searchParams.get('provider')).toBe('google');
  expect(authorize.searchParams.get('code_challenge'), 'PKCE').toBeTruthy();
  expect(authorize.searchParams.get('code_challenge_method')).toBe('s256');
  expect(authorize.searchParams.get('redirect_to')).toBe(new URL(baseURL).origin + '/');
});

test('เข้าสู่ระบบ → สร้าง / ดูตัวอย่าง / แก้ไข บน cloud → ออกจากระบบ (ของในเครื่องกลับมา) → เข้าอีกครั้ง → ลบ', async ({ page }) => {
  user = await createE2eUser('ทดสอบ อีทูอี');
  await openApp(page);
  await seed(page, [{ recipientName: 'ในเครื่อง' }]);
  await page.reload();
  await signIn(page, user);

  // ชื่อจาก Google (ชื่อแรก) / ไม่มีอีเมลบนหน้าจอ / รายการของบัญชี (ว่าง) ไม่ใช่ของในเครื่อง
  await expect(page.locator('.account-name')).toHaveText(user.name);
  expect(await page.locator('body').innerText()).not.toContain(user.email);
  await expect(page.locator('.gift-card')).toHaveCount(0);
  await page.getByRole('button', { name: t('import.later') }).click();
  await expect(page.locator('.import-banner')).toHaveCount(0);

  // สร้างผ่านฟอร์มจริง + รูป — ช่อง "จาก" เติมชื่อแรกจาก Google ให้แล้ว
  await page.getByRole('link', { name: t('home.emptyAction') }).click();
  await expect(page.locator('#f-from')).toHaveValue(user.name);
  await page.locator('#f-to').fill('มายด์');
  await page.locator('textarea[name="message"]').first().fill('สุขสันต์วันเกิดนะ');
  await choose(page, 'hero-kind', 'flower');
  await choose(page, 'product', 'rose-red');
  await page.locator('input[name="photo"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: pngBuffer() });
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.getByRole('button', { name: t('create.submit') }).click();
  await expect(page).toHaveURL(/#\/view\//);
  const id = decodeURIComponent(page.url().split('#/view/')[1]);
  expect(await rawGift(page, id), 'บันทึกในบัญชี ไม่ใช่ในเครื่อง').toBeNull();
  expect(await countRows('gifts', user.id)).toBe(1);
  expect(await countRows('gift_assets', user.id), 'รูป + รูปย่อ').toBe(2);
  await unwrap(page);
  await expect(page.locator('.gift-view-card')).toContainText('มายด์');
  await expect(page.locator('.gift-view-photo, .gift-polaroid').first()).toBeVisible();

  // รายการ → แก้ไข
  await page.locator('.preview-bar-back').click();
  await expect(page.locator('.gift-card')).toHaveCount(1);
  await expect(page.locator('.gift-card img.thumb')).toHaveAttribute('src', /^blob:/);
  await page.getByRole('link', { name: t('home.editLabel', { to: 'มายด์' }) }).click();
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.locator('#f-to').fill('มายด์ที่รัก');
  await page.getByRole('button', { name: t('edit.submit') }).click();
  await expect(page).toHaveURL(new RegExp('#/view/' + id));
  const { data: row } = await (await adminClient()).from('gifts').select('doc').eq('id', id).single();
  expect(row.doc.recipient.name).toBe('มายด์ที่รัก');

  // ออกจากระบบ: ของในบัญชีหายจากหน้าจอ (ไม่ถูกลบ) / ของในเครื่องกลับมา
  await page.goto('/#/');
  await page.locator('.account-name').click();
  await page.getByRole('button', { name: t('account.signOut') }).click();
  await expect(page.getByRole('button', { name: t('account.signIn') })).toBeVisible();
  await expect(page.locator('.gift-card')).toHaveCount(1);
  await expect(page.locator('.gift-card')).toContainText('ในเครื่อง');
  expect(await countRows('gifts', user.id), 'ของในบัญชียังอยู่').toBe(1);

  // เข้าอีกครั้ง → ลบ (ไฟล์บน storage หายด้วย)
  await signIn(page, user);
  await expect(page.locator('.gift-card')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: t('home.deleteLabel', { to: 'มายด์ที่รัก' }) }).click();
  await expect(page.locator('.gift-card')).toHaveCount(0);
  expect(await countRows('gifts', user.id)).toBe(0);
  expect(await filesOf(user.id)).toEqual([]);
  await page.goto('/#/flowers');
  await page.locator('#app > *').first().waitFor();
  expect(await page.evaluate(() => window.__urls.size), 'object URL ถูก revoke หมด').toBe(0);
});

test('ออฟไลน์ → "เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง" + ลองใหม่ / session หมดอายุ → "กรุณาเข้าสู่ระบบอีกครั้ง" + ปุ่มเข้าสู่ระบบ / ออกจากระบบตอนออฟไลน์ = ออกจริงในเครื่องนี้', async ({ page, context }) => {
  allowResourceErrors(page);
  user = await createE2eUser();
  await openApp(page);
  await signIn(page, user);
  const goHome = async () => {
    await page.evaluate(() => { location.hash = '#/flowers'; });
    await page.locator('#app > *').first().waitFor();
    await page.evaluate(() => { location.hash = '#/'; });
  };

  await context.setOffline(true);
  await goHome();
  const panel = page.locator('.panel');
  await expect(panel).toContainText(t('error.cloud/offline'));
  await expectNoOverflow(page, 'ออฟไลน์');
  await context.setOffline(false);
  await panel.getByRole('button', { name: t('common.retry') }).click();
  await expect(page.locator('.onboard')).toBeVisible();

  // ออกจากระบบตอนออฟไลน์: supabase-js ล้าง session ในเครื่องได้แม้ต่อ server ไม่ได้ → ออกจริง (โหลดหน้าใหม่ก็ยังออก)
  await context.setOffline(true);
  await page.locator('.account-name').click();
  await page.getByRole('button', { name: t('account.signOut') }).click();
  await expect(page.getByRole('button', { name: t('account.signIn') })).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await page.locator('#app > *').first().waitFor();
  await expect(page.getByRole('button', { name: t('account.signIn') })).toBeVisible();
  await expect(page.locator('.account-name')).toHaveCount(0);
  await signIn(page, user);

  await page.route('**/rest/v1/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST301', message: 'JWT expired' }) }));
  await goHome();
  await expect(panel).toContainText(t('error.cloud/auth'));
  await panel.getByRole('button', { name: t('account.signIn') }).click();
  await expect(page.getByRole('dialog', { name: t('account.signIn') })).toBeVisible();
});
