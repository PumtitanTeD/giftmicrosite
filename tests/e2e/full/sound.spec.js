/* ชุดเต็ม: เสียง (S23) — ทุก cue ผูกกับจังหวะจริง / ปิดเสียงแล้วเงียบ / ออกจากหน้าแล้วหยุดทันที
 * (ค่าเริ่มต้น + จำค่าหลัง reload อยู่ในชุดเร็ว quick/flows.spec.js) */
import { t } from '../../../src/i18n/th.js';
import { expect, openApp, openGift, seed, spy, tapVisible, test, unwrap } from '../fixtures.js';

/** เปิดเสียงไว้ก่อน (ค่าที่จำใน localStorage) แล้วแตะหน้าเพื่อ unlock AudioContext */
async function soundOn(page) {
  await page.locator('.gift-view .sound-chip').click();
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-label', t('sound.off'));
}

/** หลังทำ act แล้ว: cue ทุกตัวใน names ถูกส่ง และมีเสียงเริ่มเล่นเพิ่มขึ้น */
async function expectCues(page, act, names) {
  const before = await spy(page);
  await act();
  await expect.poll(async () => {
    const now = await spy(page);
    const fresh = now.cues.slice(before.cues.length);
    return names.every((n) => fresh.includes(n)) && now.starts > before.starts;
  }, { message: names.join(', ') }).toBe(true);
}

test('ปิดเสียงอยู่ (ค่าเริ่มต้น): แกะแล้วไม่มี AudioContext ไม่มีเสียง แต่ cue ยังถูกส่ง', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red', theme: 'playful' }]);
  await openGift(page, id);
  await unwrap(page);
  await expect.poll(async () => (await spy(page)).cues).toEqual(expect.arrayContaining(['box-open', 'effect:sparkle']));
  const a = await spy(page);
  expect(a.ctx).toBe(0);
  expect(a.starts).toBe(0);
});

test('เปิดเสียง: แกะกล่อง (box-open) / ช่อหยุด (sparkle) / ธีม playful (confetti) / เปลี่ยนหน้า (page-turn)', async ({ page }) => {
  await openApp(page);
  const [id] = await seed(page, [{ productId: 'rose-red', theme: 'playful', messagePages: ['หน้า 1', 'หน้า 2'] }]);
  await openGift(page, id);
  await soundOn(page);
  expect((await spy(page)).state).toBe('running');
  await expectCues(page, () => unwrap(page), ['box-open', 'effect:sparkle', 'effect:confetti']);
  await expect(page.locator('.gift-view .sound-chip')).toHaveCount(0);
  const corner = await page.locator('.sound-toggle').boundingBox();
  expect(corner.height).toBeGreaterThanOrEqual(44);
  expect(corner.x + corner.width).toBeLessThanOrEqual(375);
  await expectCues(page, () => page.locator('.gift-pager:not(.gift-album-nav) .gift-page-btn').last().click(), ['page-turn']);
});

const INTERACTIONS = [
  { name: 'ซอง: เปิดซอง + คลี่จดหมาย (paper)', input: { productId: 'valentine-heart', envelope: 'env-valentine', theme: 'valentine' }, act: (page) => page.locator('.env-btn').click(), cues: ['envelope-open', 'letter-unfold'] },
  { name: 'เค้ก: เป่าเทียน (blow) + confetti (party)', input: { cake: { productId: 'cake-rainbow', candleColor: 'pink', candleCount: 5 } }, open: true, act: (page) => page.locator('.gift-cake-btn').click(), cues: ['cake-blow', 'effect:confetti'] },
  { name: 'ตุ๊กตา: กอด (hug)', input: { productId: 'bear-pink' }, open: true, act: (page) => page.locator('.gift-item-btn').click(), cues: ['gift-item-tap'] },
  { name: 'ลูกโป่ง: ปล่อย (pop)', input: { balloons: ['red', 'heart', 'gold'] }, open: true, act: (page) => tapVisible(page, '.gift-view .gift-balloons .gift-balloon'), cues: ['balloons-release'] },
  { name: 'อัลบั้ม: เปลี่ยนรูป (page)', input: { photoCount: 5 }, open: true, act: (page) => page.locator(`.gift-album button[aria-label="${t('gift.albumNext')}"]`).click(), cues: ['photo-swap'] },
  { name: 'ล็อก: แตะก่อนถึงเวลา (knock)', input: { productId: 'sunflower', scheduleDays: 2 }, act: (page) => page.locator('.gift-box-btn').click(), cues: ['locked-tap'] }
];

for (const c of INTERACTIONS) {
  test('เสียงประกอบ — ' + c.name, async ({ page }) => {
    await openApp(page);
    const [id] = await seed(page, [c.input]);
    await openGift(page, id);
    await soundOn(page);
    if (c.open) await unwrap(page);
    await expectCues(page, () => c.act(page), c.cues);
  });
}

test('ออกจากหน้าระหว่างมีเสียง: หยุดทุกเสียงทันที / ปุ่มมุม "ปิดเสียง" แล้วแกะ = เงียบ', async ({ page }) => {
  await openApp(page);
  const [cakeId, boxId] = await seed(page, [{ cake: { productId: 'cake-strawberry', candleColor: 'gold', candleCount: 3 } }, { productId: 'rose-red' }]);
  await openGift(page, cakeId);
  await soundOn(page);
  await page.locator('.gift-box-btn').click();
  const stops = (await spy(page)).stopsNow;
  await page.evaluate(() => { location.hash = '#/'; });
  await expect.poll(async () => (await spy(page)).stopsNow).toBeGreaterThan(stops);

  await page.evaluate((id) => { location.hash = '#/view/' + id; }, boxId);
  await page.locator('.gift-box-btn').waitFor();
  await page.locator('.sound-toggle').click();
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-label', t('sound.on'));
  const starts = (await spy(page)).starts;
  await unwrap(page);
  await page.waitForTimeout(1200);
  expect((await spy(page)).starts).toBe(starts);
});
