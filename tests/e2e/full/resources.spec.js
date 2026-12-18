/* ชุดเต็ม: ทรัพยากร — object URL ไม่ค้างหลังออกจากหน้า / ขนาดโหลด (ไม่มี cache) ของหน้าหลัก
 * ขนาดโหลดบันทึกเป็น annotation ของ test (ดูใน output ของ list reporter) เพื่อเทียบข้ามรอบ — ไม่ได้ตั้งเพดาน
 * (เพดานจริงตัดสินใน D5 ด้วยตัวเลขหลัง deploy + gzip/brotli — DECISIONS ข้อ 39) */
import { SIGN, expect, openApp, openGift, seed, test, unwrap } from '../fixtures.js';

test('object URL: ออกจากหน้าผู้รับ / หน้ารายการ / หน้าแก้ไข แล้วไม่มีค้าง', async ({ page }) => {
  await openApp(page);
  const [albumId, photoId] = await seed(page, [{ photoCount: 5 }, { productId: 'rose-red', photoCount: 1 }]);
  const live = () => page.evaluate(() => window.__urls.size);
  const leave = (hash) => page.evaluate((h) => { location.hash = h; }, hash);

  await openGift(page, albumId);
  await unwrap(page);
  await page.locator('.gift-polaroid[data-pos="0"] .gift-polaroid-photo').click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await live()).toBeGreaterThan(0);
  await leave('#/flowers');
  await expect.poll(live, { message: 'ออกจากหน้าผู้รับ' }).toBe(0);

  await leave('#/');
  await expect(page.locator('.gift-card img.thumb[src^="blob:"]')).toHaveCount(2);
  await leave('#/flowers');
  await expect.poll(live, { message: 'ออกจากหน้ารายการ (รูปย่อ)' }).toBe(0);

  await leave('#/edit/' + photoId);
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await leave('#/flowers');
  await expect.poll(live, { message: 'ออกจากหน้าแก้ไข (รูปในฟอร์ม)' }).toBe(0);
});

test('ขนาดโหลด (ไม่มี cache): หน้าแรก / หน้าสร้าง / หน้าผู้รับที่หนักที่สุด', async ({ page, context }, testInfo) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const types = new Map(); let sizes = {}; let counts = {};
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => { const tp = types.get(e.requestId) || 'Other'; sizes[tp] = (sizes[tp] || 0) + e.encodedDataLength; counts[tp] = (counts[tp] || 0) + 1; });
  const kb = (tp) => Math.round((sizes[tp] || 0) / 1024);
  const measure = async (label, go) => {
    await page.goto('about:blank'); // เริ่มจากศูนย์ทุกหน้า (เปลี่ยนแค่ hash = ไม่โหลดอะไรใหม่)
    sizes = {}; counts = {};
    await go();
    await page.waitForLoadState('networkidle');
    const total = Object.values(sizes).reduce((a, b) => a + b, 0);
    const line = `${label}: รวม ${Math.round(total / 1024)}KB · JS ${kb('Script')}KB/${counts.Script || 0} ไฟล์ · CSS ${kb('Stylesheet')}KB/${counts.Stylesheet || 0} · รูป ${kb('Image')}KB/${counts.Image || 0}`;
    testInfo.annotations.push({ type: 'ขนาดโหลด', description: line });
    console.log(line);
    return total;
  };

  await measure('หน้าแรก (แนะนำ)', () => page.goto('/#/'));
  await measure('หน้าสร้าง', () => page.goto('/#/create'));
  await openApp(page);
  const [id] = await seed(page, [{ envelope: 'env-xmas', theme: 'xmas', cake: { productId: 'cake-strawberry', candleColor: 'pink', candleCount: 5 }, balloons: ['red', 'gold', 'heart'], stickers: ['xmas-tree', 'snowman', 'santa-hat', 'star-gold'], signature: SIGN, photoCount: 5 }]);
  const view = await measure('หน้าผู้รับ (ของขวัญครบทุกอย่าง หลังแกะ)', async () => { await openGift(page, id); await unwrap(page); await page.waitForTimeout(1500); });
  expect(view).toBeGreaterThan(0);
});
