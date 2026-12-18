/* ชุดเร็ว (D4): ลิงก์ลับ + โหมดผู้รับ + ตอบขอบคุณ กับ Supabase dev จริง ที่ 375px — ผู้สร้าง/ผู้รับคนละ browser context
 * - ผู้สร้าง (ผู้ใช้ทดสอบ) ส่งลิงก์ → ผู้รับ (ไม่ login) peek → แกะ → ตอบ → ผู้สร้างเห็นคำตอบ + ป้าย / token เก็บแค่ hash
 * - ปิดลิงก์ / สร้างลิงก์ใหม่ / หมดอายุ → 404 ข้อความเดียว / ล็อกเวลาตามนาฬิกา server (เครื่องผู้รับเพี้ยน +1 วัน)
 * - แก้ไขหลังส่ง → ผู้รับเห็นเวอร์ชันใหม่ / แก้เวลาเปิดหลังปลดล็อกไม่ได้ / ส่งลิงก์ตอนยังไม่เข้าสู่ระบบ → เข้าสู่ระบบ → นำขึ้น → แผ่นส่งลิงก์
 * - ชุดผสม 8 ชุดจาก regression S23 เปิดผ่านลิงก์ได้ทุกชุด
 * ผู้รับไม่มีอะไรถูกเก็บในเครื่อง (IndexedDB / localStorage ว่าง) / ไม่โหลด supabase-js / token ทุกตัวจดไว้ตรวจ log (cloud.js recordToken)
 */
import { createHash } from 'node:crypto';

import { SHARE } from '../../../src/config.js';
import { t } from '../../../src/i18n/th.js';
import {
  adminClient, CLOUD_TIMEOUTS, cloudAs, cloudContextTimeouts, createE2eUser, deleteE2eUser, hasCloudSecret, proxyFunctions, recordToken, screenshotPath, seedCloud, serverNow, shareRow, signIn, updateGiftDoc, useCloudTimeouts
} from '../cloud.js';
import { SIGN, allowResourceErrors, choose, expect, expectNoOverflow, openApp, seed, test, watchPage } from '../fixtures.js';

test.skip(!hasCloudSecret(), 'ไม่มี SUPABASE_DEV_SECRET_KEY ใน .env.local — ข้าม test ที่ต่อ Supabase dev');
useCloudTimeouts(test); // เวลารอของ test ที่ต่อ cloud — tests/e2e/cloud.js CLOUD_TIMEOUTS

let user = null;
test.afterEach(async () => {
  await deleteE2eUser(user);
  user = null;
});

const DAY = 86400000;
/** นาฬิกาเครื่องผู้รับเร็วไป 1 วัน (Date ทั้งหมดในหน้า) */
const SKEW_ONE_DAY = `(() => { const R = Date; const off = ${DAY};
  class D extends R { constructor(...a) { if (a.length === 0) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } }
  globalThis.Date = D; })()`;

/** หน้าผู้รับใน browser context ใหม่ (ไม่ login ไม่มีอะไรในเครื่อง) — ตรวจ console/CSP เหมือนหน้าหลัก */
async function recipient(browser, { skew = false, reducedMotion } = {}) {
  const { baseURL, viewport, isMobile, hasTouch, locale, timezoneId, deviceScaleFactor } = test.info().project.use;
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch, locale, timezoneId, deviceScaleFactor, reducedMotion });
  cloudContextTimeouts(context);
  await proxyFunctions(context);
  if (skew) await context.addInitScript(SKEW_ONE_DAY);
  const page = await context.newPage();
  const check = await watchPage(page);
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  return { page, context, requests, done: async () => { await check(); await context.close(); } };
}

const linkPath = (token) => '/#/g/' + token;
/** เปิดลิงก์ในแท็บผู้รับเหมือนเปิดจากแอปแชท (โหลดหน้าใหม่ทุกครั้ง — ไม่ใช่เปลี่ยน hash ในหน้าเดิม) */
async function openLink(page, token) {
  await page.goto('about:blank');
  await page.goto(linkPath(token), { waitUntil: 'domcontentloaded' });
}
const closedGift = (page) => page.locator('.gift-box-btn, .env-btn').first();

/** ผู้รับไม่มีอะไรถูกเก็บในเครื่อง + ไม่โหลด supabase-js */
async function expectNothingStored(page, requests) {
  const stored = await page.evaluate(async () => ({
    idb: (await indexedDB.databases()).map((db) => db.name),
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage)
  }));
  expect(stored, 'ผู้รับไม่มีอะไรถูกเก็บในเครื่อง').toEqual({ idb: [], local: [], session: [] });
  expect(requests.filter((url) => /vendor\/supabase|\/auth\/v1\/|\/rest\/v1\//.test(url)), 'ไม่โหลด supabase-js / ไม่เรียก REST').toEqual([]);
}

/** แตะกล่อง/ซอง แล้วรอจนแกะเสร็จ */
async function unwrapLink(page) {
  await expect(closedGift(page)).toBeVisible();
  await closedGift(page).click({ force: true });
  await expect(page.locator('.gift-view')).toHaveAttribute('data-state', 'open', { timeout: CLOUD_TIMEOUTS.action });
}

/** อ่านถึงหน้าสุดท้ายของการ์ด (ส่วนตอบกลับขึ้นเมื่ออ่านจบ) — แบบ regression S23 */
async function readToEnd(page, pages) {
  const pager = page.locator('.gift-view .gift-pager:not(.gift-album-nav)');
  for (let n = 1; n < pages; n++) await pager.locator('.gift-page-btn').last().click();
}

/** แผ่นส่งลิงก์ของการ์ดชิ้นแรก → ลิงก์ (token) */
async function linkFromSheet(page) {
  const field = page.locator('.share-sheet .share-link');
  await expect(field).toBeVisible({ timeout: CLOUD_TIMEOUTS.action });
  const url = await field.inputValue();
  const token = url.split('#/g/')[1];
  recordToken(token);
  return { url, token };
}

test('ส่งลิงก์ → ผู้รับ peek (ไม่นับ) → แกะ → ตอบ → ผู้สร้างเห็นป้าย + 💌 / token เก็บแค่ hash / ผู้รับไม่มีอะไรในเครื่อง', async ({ page, browser, context }) => {
  user = await createE2eUser();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page);
  await signIn(page, user);

  // ผู้สร้างสร้างของขวัญผ่านฟอร์ม → หน้าตัวอย่าง → "ส่งลิงก์ให้ผู้รับ"
  await page.getByRole('link', { name: t('home.emptyAction') }).click();
  await page.locator('#f-to').fill('มายด์');
  await page.locator('textarea[name="message"]').first().fill('สุขสันต์วันเกิดนะ ขอให้มีแต่เรื่องดีๆ');
  await choose(page, 'hero-kind', 'flower');
  await choose(page, 'product', 'rose-red');
  await page.getByRole('button', { name: t('create.submit') }).click();
  await expect(page).toHaveURL(/#\/view\//);
  const giftId = decodeURIComponent(page.url().split('#/view/')[1]);
  await page.locator('.preview-bar-share').click();
  const { url, token } = await linkFromSheet(page);
  expect(url).toBe('http://127.0.0.1:5291/#/g/' + token);
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const sheet = page.locator('.share-sheet');
  await expect(sheet.locator('.share-expires')).toContainText('ลิงก์ใช้ได้ถึง');
  await expect(sheet).toContainText(t('share.keep'));
  await expect(sheet.getByRole('button', { name: t('share.revoke') })).toBeVisible();
  await expect(sheet.getByRole('button', { name: t('share.renew') })).toBeVisible();
  await expectNoOverflow(page, 'แผ่นส่งลิงก์');
  await page.screenshot({ path: screenshotPath('D4', '01-share-sheet') });
  await sheet.getByRole('button', { name: t('share.copy') }).click();
  await expect(page.locator('#toast')).toHaveText(t('share.copied'));
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);

  // DB เก็บแค่ hash: token_hash = SHA-256(byte ของ token) และไม่มีคอลัมน์ไหนมี token
  const { data: rows } = await (await adminClient()).from('shares').select('*').eq('gift_id', giftId);
  expect(rows).toHaveLength(1);
  const bytes = Buffer.from(token.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  expect(rows[0].token_hash).toBe('\\x' + createHash('sha256').update(bytes).digest('hex'));
  expect(JSON.stringify(rows)).not.toContain(token);

  // เปิดแผ่นซ้ำบนเครื่องนี้ → ลิงก์เดิม (ไม่สร้างใหม่)
  await sheet.getByRole('button', { name: t('common.close'), exact: true }).click();
  await page.locator('.preview-bar-share').click();
  await expect(page.locator('.share-sheet .share-link')).toHaveValue(url);
  await page.locator('.share-sheet').getByRole('button', { name: t('common.close'), exact: true }).click();

  // ผู้รับ: peek
  const r = await recipient(browser);
  await r.page.goto(linkPath(token));
  await expect(closedGift(r.page)).toBeVisible({ timeout: CLOUD_TIMEOUTS.action });
  await expect(r.page.locator('.gift-box-label')).toContainText('มายด์');
  await expect(r.page.locator('.topbar')).toBeHidden();
  await expect(r.page.locator('.preview-bar')).toHaveCount(0);
  await expect(r.page).toHaveTitle(t('title.view'));
  await r.page.waitForTimeout(500);
  await r.page.screenshot({ path: screenshotPath('D4', '03-recipient-peek') });
  const before = await shareRow(rows[0].id);
  expect({ open_count: before.open_count, first_opened_at: before.first_opened_at }, 'peek ไม่นับว่าเปิด').toEqual({ open_count: 0, first_opened_at: null });
  expect(await r.page.locator('.gift-view-card').count(), 'ก่อนแตะไม่มีเนื้อหา').toBe(0);

  // แกะ → นับว่าเปิด → ตอบ
  await unwrapLink(r.page);
  await expect(r.page.locator('.gift-view-card')).toContainText('สุขสันต์วันเกิดนะ');
  await expect(r.page.locator('.gift-bouquet')).toHaveCount(1);
  await expect(r.page.locator('.receive-footer')).toContainText(t('receive.cta'));
  await expect(r.page.locator('.receive-footer').getByRole('link', { name: t('receive.create') })).toBeVisible();
  await expect(r.page).toHaveTitle(t('title.view'));
  const opened = await shareRow(rows[0].id);
  expect(opened.open_count).toBe(1);
  expect(opened.first_opened_at).not.toBeNull();
  const replyBtn = r.page.getByRole('button', { name: t('reply.open') });
  await expect(replyBtn).toBeVisible();
  await r.page.waitForTimeout(800);
  await expectNoOverflow(r.page, 'ผู้รับหลังแกะ');
  await r.page.screenshot({ path: screenshotPath('D4', '04-recipient-opened-reply'), fullPage: true });

  await replyBtn.click();
  await choose(r.page, 'reply-reaction', 'touched');
  await r.page.locator('#reply-text').fill('ขอบคุณมากเลย ชอบที่สุด');
  await r.page.getByRole('button', { name: t('reply.send') }).click();
  await expect(r.page.locator('.gift-reply-sent')).toHaveText(t('reply.sent'));
  await expect(r.page.locator('.gift-reply-left')).toHaveText(t('reply.remaining', { n: SHARE.replyMax - 1 }));
  // ส่งซ้ำทันที → ถี่เกินไป (ข้อความไทย sheet ไม่ปิด)
  allowResourceErrors(r.page);
  await replyBtn.click();
  await choose(r.page, 'reply-reaction', 'love');
  await r.page.getByRole('button', { name: t('reply.send') }).click();
  await expect(r.page.locator('.reply-error')).toHaveText(t('error.reply/too-soon'));
  await expect(r.page.locator('.reply-sheet')).toBeVisible();
  await r.page.getByRole('button', { name: t('common.close'), exact: true }).click();
  // เครือข่ายหลุด → ข้อความเครือข่าย
  await r.page.route('**/functions/v1/send-reply', (route) => route.abort('internetdisconnected')); // (proxy ฝั่ง node ไม่สนโหมด offline ของ browser)
  await replyBtn.click();
  await choose(r.page, 'reply-reaction', 'love');
  await r.page.getByRole('button', { name: t('reply.send') }).click();
  await expect(r.page.locator('.reply-error')).toHaveText(t('error.cloud/offline'));
  await r.page.unroute('**/functions/v1/send-reply');
  await expectNothingStored(r.page, r.requests);

  // "สร้างของขวัญ" → หน้าแรกของแอปเต็ม
  await r.page.getByRole('button', { name: t('common.close'), exact: true }).click();
  await r.page.locator('.receive-footer').getByRole('link', { name: t('receive.create') }).click();
  await expect(r.page.locator('.onboard, .gift-list').first()).toBeVisible();
  await r.done();

  // ผู้สร้าง: หน้ารายการเห็น "ผู้รับเปิดแล้ว" + "💌 1" → รายการคำตอบ
  await page.goto('/#/');
  const card = page.locator('.gift-card').first();
  await expect(card.locator('.gift-opened')).toHaveText(t('home.shareOpened'));
  await expect(card.locator('.gift-replies')).toHaveText(t('home.replies', { n: 1 }));
  await expectNoOverflow(page, 'หน้ารายการที่มีป้าย');
  await page.screenshot({ path: screenshotPath('D4', '02-list-badges-replies') });
  await card.locator('.gift-replies').click();
  const replies = page.locator('.replies-sheet');
  await expect(replies).toContainText(t('reply.reaction.touched'));
  await expect(replies).toContainText('ขอบคุณมากเลย ชอบที่สุด');
  await expect(replies.locator('.replies-time')).toContainText('เวลา');
  await replies.getByRole('button', { name: t('common.close'), exact: true }).click();

  // หน้าแก้ไขของของขวัญที่มีลิงก์: แถบเตือน
  await page.goto('/#/edit/' + giftId);
  await expect(page.locator('.form-notice')).toHaveText(t('edit.sharedWarning'));
});

test('ปิดลิงก์ / สร้างลิงก์ใหม่ / หมดอายุ → ลิงก์เก่าได้ข้อความเดียวกันทุกกรณี + ปุ่ม "ไปหน้าแรก"', async ({ page, browser }) => {
  user = await createE2eUser();
  const cloud = await cloudAs(user);
  const [gift] = await seedCloud(cloud, [{ recipientName: 'ปิดลิงก์' }], { share: false });
  await openApp(page);
  await signIn(page, user);
  const card = page.locator('.gift-card').first();
  await expect(card.locator('.gift-shared')).toHaveCount(0);

  // ลิงก์ 1 → สร้างลิงก์ใหม่ (confirm) → ลิงก์ 2
  await card.locator('.gift-share').click();
  const first = await linkFromSheet(page);
  const confirms = [];
  page.on('dialog', (dialog) => { confirms.push(dialog.message()); dialog.accept(); });
  await page.locator('.share-sheet').getByRole('button', { name: t('share.renew') }).click();
  await expect(page.locator('.share-sheet .share-link')).not.toHaveValue(first.url, { timeout: CLOUD_TIMEOUTS.action });
  const second = await linkFromSheet(page);
  expect(confirms).toEqual([t('share.confirmRenew')]);
  const { data: active } = await (await adminClient()).from('shares').select('id').eq('gift_id', gift.id).is('revoked_at', null);
  expect(active, 'ลิงก์ที่ใช้ได้ครั้งละ 1 ลิงก์').toHaveLength(1);

  const r = await recipient(browser);
  allowResourceErrors(r.page);
  const expectDead = async (token, label) => {
    await openLink(r.page, token);
    await expect(r.page.locator('.receive-panel-title'), label).toHaveText(t('receive.notFound'), { timeout: CLOUD_TIMEOUTS.action });
    await expect(r.page.getByRole('link', { name: t('receive.home') })).toBeVisible();
    await expect(r.page).toHaveTitle(t('title.view'));
  };
  await expectDead(first.token, 'ลิงก์เก่าหลังสร้างลิงก์ใหม่');
  await expectNoOverflow(r.page, 'ลิงก์เปิดไม่ได้');
  await r.page.screenshot({ path: screenshotPath('D4', '05-link-not-found') });
  await openLink(r.page, second.token);
  await expect(closedGift(r.page)).toBeVisible({ timeout: CLOUD_TIMEOUTS.action });

  // ป้าย "ส่งลิงก์แล้ว" บนหน้ารายการ
  await page.locator('.share-sheet').getByRole('button', { name: t('common.close'), exact: true }).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.gift-card').first().locator('.gift-shared')).toHaveText(t('home.shareSent'));

  // ปิดลิงก์ (confirm) → ลิงก์ 2 ได้ 404 / แผ่นบอกว่าไม่มีลิงก์ + สร้างใหม่ได้
  await page.locator('.gift-card').first().locator('.gift-share').click();
  await expect(page.locator('.share-sheet .share-link')).toHaveValue(second.url, { timeout: CLOUD_TIMEOUTS.action });
  await page.locator('.share-sheet').getByRole('button', { name: t('share.revoke') }).click();
  await expect(page.locator('.share-sheet .share-status')).toHaveText(t('share.none'), { timeout: CLOUD_TIMEOUTS.action });
  expect(confirms.at(-1)).toBe(t('share.confirmRevoke'));
  await expect(page.locator('#toast')).toHaveText(t('share.revoked'));
  await expectDead(second.token, 'ลิงก์ที่ปิดแล้ว');

  // หมดอายุ (secret key เลื่อน expires_at) → 404 ข้อความเดียวกัน
  await page.locator('.share-sheet').getByRole('button', { name: t('share.renew') }).click();
  const third = await linkFromSheet(page);
  const { data: row } = await (await adminClient()).from('shares').select('id').eq('gift_id', gift.id).is('revoked_at', null).single();
  const expire = await (await adminClient()).from('shares').update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq('id', row.id);
  expect(expire.error).toBeNull();
  await expectDead(third.token, 'ลิงก์หมดอายุ');
  await expectDead('A'.repeat(43), 'token ที่ไม่มีอยู่');
  await openLink(r.page, 'ผิดรูปแบบ');
  await expect(r.page.locator('.receive-panel-title')).toHaveText(t('receive.notFound'));
  await expectNothingStored(r.page, r.requests);
  await r.done();
});

test('ล็อกเวลาตามนาฬิกา server (เครื่องผู้รับเร็วไป 1 วัน) → นับถอยหลังถึง 0 → ถาม server ใหม่ → แกะได้ / แก้เวลาเปิดหลังปลดล็อกไม่ได้', async ({ page, browser }) => {
  user = await createE2eUser();
  const cloud = await cloudAs(user);
  const now = await serverNow();
  const [gift] = await seedCloud(cloud, [{ recipientName: 'ตั้งเวลา', theme: 'xmas', scheduleAt: new Date(now + 2 * 3600000).toISOString() }]);

  const r = await recipient(browser, { skew: true });
  expect(await r.page.evaluate(() => Date.now()) - Date.now()).toBeGreaterThan(DAY - 60_000);
  await r.page.goto(linkPath(gift.token));
  await expect(r.page.locator('.gift-view.is-locked')).toBeVisible({ timeout: CLOUD_TIMEOUTS.action });
  await expect(r.page.locator('.gift-countdown')).toHaveText(/^01:5\d:\d\d$/, { timeout: 5_000 }); // ตามเวลา server ไม่ใช่เครื่อง (+1 วัน = ผ่านไปแล้ว)
  await closedGift(r.page).click();
  await expect(r.page.locator('.gift-view-card')).toHaveCount(0);

  // เลื่อนเวลาเปิดเป็นอีก 25 วินาที (เวลา server — เผื่อหน้าโหลดช้าตอนหลาย worker) → นับถึง 0 → ถาม server → ปลดล็อก → แตะแกะ
  const soon = new Date((await serverNow()) + 25_000).toISOString();
  await updateGiftDoc(gift.id, (doc) => ({ ...doc, schedule: { ...doc.schedule, openAt: soon } }));
  await r.page.reload({ waitUntil: 'domcontentloaded' });
  await expect(r.page.locator('.gift-countdown')).toHaveText(/^00:00:[0-2]\d$/, { timeout: 25_000 });
  await expect(r.page.locator('.gift-view.is-locked')).toHaveCount(0, { timeout: CLOUD_TIMEOUTS.navigation });
  await expect(r.page.locator('.gift-box-hint')).toHaveText(t('gift.unlocked'));
  expect((await shareRow(gift.shareId)).open_count, 'ปลดล็อกแล้วแต่ยังไม่แตะ = ยังไม่นับ').toBe(0);
  await unwrapLink(r.page);
  await expect(r.page.locator('.gift-view-card')).toContainText('ตั้งเวลา');
  await r.done();

  // ผู้สร้าง: หน้าแก้ไข — ส่วนตั้งเวลากดไม่ได้ + "ปลดล็อกแล้ว แก้เวลาไม่ได้"
  await openApp(page);
  await signIn(page, user);
  await page.goto('/#/edit/' + gift.id);
  const picker = page.locator('.schedule-picker');
  await expect(picker).toHaveAttribute('disabled', '');
  await expect(picker.getByRole('switch')).toBeDisabled();
  await expect(picker).toContainText(t('create.scheduleLocked'));
  await page.locator('textarea[name="message"]').first().fill('แก้ข้อความหลังปลดล็อก');
  await page.getByRole('button', { name: t('edit.submit') }).click();
  await expect(page).toHaveURL(/#\/view\//, { timeout: CLOUD_TIMEOUTS.action });
});

test('เวลาเปิดผ่านไปแล้ว (เลื่อนด้วย secret key) → แกะได้ทันที / แก้ไขหลังส่ง → ผู้รับเห็นเวอร์ชันใหม่', async ({ page, browser }) => {
  user = await createE2eUser();
  const cloud = await cloudAs(user);
  const now = await serverNow();
  const [gift] = await seedCloud(cloud, [{ recipientName: 'ผ่านไปแล้ว', scheduleAt: new Date(now + 3 * DAY).toISOString(), photoCount: 2 }]);
  const r = await recipient(browser);
  await r.page.goto(linkPath(gift.token));
  await expect(r.page.locator('.gift-view.is-locked')).toBeVisible({ timeout: CLOUD_TIMEOUTS.action });
  await updateGiftDoc(gift.id, (doc) => ({ ...doc, schedule: { ...doc.schedule, openAt: new Date(now - 60_000).toISOString() } }));
  await r.page.reload({ waitUntil: 'domcontentloaded' });
  await unwrapLink(r.page);
  await expect(r.page.locator('.gift-polaroid')).toHaveCount(2);
  await expect(r.page.locator('.gift-polaroid img').first()).toHaveJSProperty('complete', true);

  // ผู้สร้างแก้ข้อความ → ผู้รับเปิดลิงก์เดิมเห็นข้อความใหม่
  await openApp(page);
  await signIn(page, user);
  await page.goto('/#/edit/' + gift.id);
  await expect(page.locator('.form-notice')).toHaveText(t('edit.sharedWarning'));
  await page.locator('textarea[name="message"]').first().fill('ข้อความเวอร์ชันใหม่หลังส่งลิงก์');
  await page.getByRole('button', { name: t('edit.submit') }).click();
  await expect(page).toHaveURL(/#\/view\//, { timeout: CLOUD_TIMEOUTS.action });
  await r.page.reload({ waitUntil: 'domcontentloaded' });
  await unwrapLink(r.page);
  await expect(r.page.locator('.gift-view-card')).toContainText('ข้อความเวอร์ชันใหม่หลังส่งลิงก์');
  await r.done();
});

test('ยังไม่เข้าสู่ระบบ: ส่งลิงก์ของของในเครื่อง → แผ่นเข้าสู่ระบบ → เข้าสู่ระบบ → นำชิ้นนั้นขึ้นบัญชี → แผ่นส่งลิงก์ต่อทันที', async ({ page, browser }) => {
  user = await createE2eUser();
  await openApp(page);
  await seed(page, [{ recipientName: 'ของในเครื่อง', photoCount: 1 }]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.gift-card .gift-share').click();
  await expect(page.locator('.signin-sheet')).toBeVisible();
  await expect(page.locator('.signin-sheet')).toContainText(t('account.sheetText'));
  await page.evaluate(([email, password]) => window.giftmicrositeDev.signIn(email, password), [user.email, user.password]);
  const { token } = await linkFromSheet(page);
  await expect(page.locator('.gift-card')).toHaveCount(1);
  const r = await recipient(browser);
  await r.page.goto(linkPath(token));
  await unwrapLink(r.page);
  await expect(r.page.locator('.gift-view-card')).toContainText('ของในเครื่อง');
  await expect(r.page.locator('.gift-view-photo')).toHaveCount(1);
  await r.done();
});

/* ชุดผสม 8 ชุดจาก regression S23 (tests/e2e/full/regression.spec.js: กล่อง/ซอง 4 แบบ × ของขวัญหลัก 7 แบบ × ของเสริม × รูป 0/1/5 × 1/3 หน้า × ธีม)
 * เลือก #1 #9 #17 #25 #5 #13 #21 #28 = ของขวัญหลักครบ 7 แบบ + กล่อง/ซองครบ 4 แบบ + ของเสริมครบ 5 แบบ + รูป 0/1/5 (ตั้งเวลาตัดออก — test ล็อกเวลาแยกไว้ด้านบน) */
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
const THEME_IDS = ['warm', 'elegant', 'playful', 'xmas', 'newyear', 'valentine'];
const ADDONS = [{}, { balloons: ['red', 'blue'] }, { stickers: ['cat', 'crown', 'heart-red', 'star-gold'] }, { signature: SIGN }, { balloons: ['gold'], stickers: ['duck', 'rose'], signature: SIGN }];
const MIXES = [0, 8, 16, 24, 4, 12, 20, 27].map((i) => ({
  i,
  input: {
    recipientName: 'ชุด' + (i + 1), envelope: PACKS[Math.floor(i / 7)], ...HEROES[i % 7], ...ADDONS[i % 5], theme: THEME_IDS[i % 6], photoCount: [0, 1, 5][i % 3],
    messagePages: i % 2 ? ['หน้า 1 ข้อความยาวพอสมควรเพื่อดูการตัดบรรทัด', 'หน้า 2', 'หน้า 3'] : ['ข้อความหน้าเดียว']
  }
}));

test(`ชุดผสม ${MIXES.length} ชุดจาก regression S23 เปิดผ่านลิงก์ได้ทุกชุด (ของขวัญหลัก ของเสริม อัลบั้ม หลายหน้า ซอง)`, async ({ browser }) => {
  test.setTimeout(CLOUD_TIMEOUTS.long);
  user = await createE2eUser();
  const cloud = await cloudAs(user);
  const links = await seedCloud(cloud, MIXES.map((m) => m.input));
  const r = await recipient(browser, { reducedMotion: 'reduce' });
  for (const [n, { i, input }] of MIXES.entries()) {
    const label = `#${i + 1}`;
    await openLink(r.page, links[n].token);
    await unwrapLink(r.page);
    const view = r.page.locator('.gift-view');
    const hasHero = !!(input.productId || input.customBouquet || input.stem || input.cake || input.balloons);
    await expect(view.locator('.gift-view-card'), label).toContainText(input.recipientName);
    await expect(view.locator('.gift-bouquet'), label).toHaveCount(hasHero ? 1 : 0);
    await expect(view.locator('.gift-polaroid'), label).toHaveCount(input.photoCount === 5 ? 5 : 0);
    await expect(view.locator('.gift-view-photo'), label).toHaveCount(input.photoCount === 1 ? 1 : 0);
    await expect(view.locator('.gift-view-card.is-letter'), label).toHaveCount(input.envelope ? 1 : 0);
    await expect(view.locator('.gift-pager:not(.gift-album-nav)'), label).toHaveCount(input.messagePages.length > 1 ? 1 : 0);
    await expect(view.locator('.gift-sticker:not(.is-unplaced)'), label).toHaveCount((input.stickers || []).length);
    if (input.balloons) await expect(view.locator('.gift-balloons .gift-balloon'), label).toHaveCount(input.balloons.length);
    await readToEnd(r.page, input.messagePages.length);
    if (input.signature) await expect(view.locator('.gift-signature'), label).toBeVisible();
    await expect(r.page.getByRole('button', { name: t('reply.open') }), label).toBeVisible();
    await expectNoOverflow(r.page, label);
  }
  await expectNothingStored(r.page, r.requests);
  await r.done();
});
