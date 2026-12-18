/* ชุดเร็ว (D1 / D3): ยังไม่เข้าสู่ระบบ → แอปทำงานในเครื่องเหมือนเดิมทุกอย่าง (D3: มีปุ่มเข้าสู่ระบบ แต่ไม่โหลดอะไรของ cloud จนกว่าจะแตะ)
 * ไม่มี request ไป vendor/ / version.json / origin อื่น ตลอด flow หลัก + แถบเวอร์ชันใหม่ (component) วาดถูกต้องเมื่อถูกเรียก */
import { t } from '../../../src/i18n/th.js';
import { expect, expectNoOverflow, openApp, openGift, seed, test, unwrap } from '../fixtures.js';

test('ยังไม่เข้าสู่ระบบ: ไม่มี request ออกนอกเครื่อง / ไม่โหลด supabase-js / ไม่ตรวจ version.json', async ({ page, baseURL }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red', photoCount: 1 }]);
  await page.reload(); // อยู่ที่ #/ อยู่แล้ว — goto URL เดิมไม่โหลดใหม่
  await page.locator('.gift-card').waitFor();
  await page.goto('/#/create');
  await page.locator('#f-to').waitFor();
  await page.goto('/#/edit/' + id);
  await page.locator('.photo-item').waitFor();
  await openGift(page, id);
  await unwrap(page);
  const origin = new URL(baseURL).origin;
  const foreign = requests.filter((url) => !url.startsWith(origin) && !url.startsWith('blob:') && !url.startsWith('data:'));
  expect(foreign, 'request ออกนอก origin').toEqual([]);
  // โมดูลของ cloud โหลดด้วย dynamic import เท่านั้น — ยังไม่เข้าสู่ระบบ = ไม่โหลด (ขนาดโหลดเท่า S23)
  expect(requests.filter((url) => /\/vendor\/|version\.json|services\/cloud\/|storage\/cloud\.js|share-token\.js|version-check\.js|update-banner\.js/.test(url)), 'โหลดส่วนของ cloud').toEqual([]);
  expect(await page.locator('.update-banner').count()).toBe(0);
});

test('แถบ "มีเว็บเวอร์ชันใหม่": ข้อความจากบรีฟ / เต็มความกว้าง เป้าแตะ ≥ 44px / ไม่ล้นจอ 320px / แตะแล้วโหลดใหม่', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page);
  await page.evaluate(async () => {
    const { buildUpdateBanner } = await import('/src/ui/components/update-banner.js');
    window.__reloads = 0;
    document.body.prepend(buildUpdateBanner({ onReload: () => { window.__reloads++; } }));
  });
  const banner = page.locator('.update-banner');
  await expect(banner).toHaveAttribute('role', 'status');
  const button = banner.getByRole('button', { name: t('update.banner') });
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.width)).toBe(320);
  await expectNoOverflow(page, 'แถบเวอร์ชันใหม่ 320px');
  await button.click();
  expect(await page.evaluate(() => window.__reloads)).toBe(1);
});
