/* cloud.js — ตัวช่วยของ e2e ที่ต่อ Supabase dev จริง (D3)
 *
 * - ผู้ใช้ทดสอบ: อีเมล d3-e2e-<สุ่ม>@example.com + รหัสผ่านสุ่ม + ชื่อ (user_metadata.full_name) สร้างด้วย admin API (secret key จาก .env.local)
 *   ลบพร้อมไฟล์ทุกครั้งที่ test จบ / ตอนเริ่มกวาดผู้ใช้ทดสอบที่ค้างนานเกิน 15 นาที (รอบที่ล้มกลางทาง — ไม่ชนกับ worker อื่นที่กำลังรัน)
 * - เข้าสู่ระบบในหน้าเว็บผ่านทางเข้าของ e2e: window.giftmicrositeDev.signIn (มีเฉพาะ dev บน localhost / 127.0.0.1)
 * - ไม่มี .env.local (เครื่องที่ไม่มี secret) → test ของ cloud ถูกข้ามพร้อมเหตุผล
 * - ภาพหน้าจอที่แนบรายงานเก็บที่ screenshots/<sector>/ (git ไม่เก็บ — นอก test-results ที่ถูกล้างทุกรอบ)
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * เวลารอของ test ที่ต่อ Supabase dev จริง (D5 — ที่เดียว) — network จริง + หลาย worker พร้อมกัน (ผู้สร้าง/ผู้รับ 2 browser context ต่อ test)
 * ทำให้โหลดหน้า/รอปุ่มนานกว่าปกติได้หลายสิบวินาที / test ที่ทำหลายของขวัญในตัวเดียวใช้ long
 */
export const CLOUD_TIMEOUTS = Object.freeze({
  test: 240_000, long: 360_000, navigation: 45_000, action: 30_000,
  sync: 60_000, // รอบันทึก/นำขึ้นบัญชีที่มีหลายขั้น (import 1 ชิ้น, เพดาน)
  importAll: 120_000 // นำขึ้นบัญชีทั้งชุด (อัปโหลดหลายรูปช้าลงโดยตั้งใจ)
});

/** ตั้งเวลารอของทั้งไฟล์ (เรียกบนสุดของ spec ที่ต่อ cloud) + context ที่สร้างเองใช้ cloudContextTimeouts */
export function useCloudTimeouts(test) {
  test.describe.configure({ timeout: CLOUD_TIMEOUTS.test });
  test.use({ navigationTimeout: CLOUD_TIMEOUTS.navigation, actionTimeout: CLOUD_TIMEOUTS.action });
}

/** @param {import('@playwright/test').BrowserContext} context */
export function cloudContextTimeouts(context) {
  context.setDefaultNavigationTimeout(CLOUD_TIMEOUTS.navigation);
  context.setDefaultTimeout(CLOUD_TIMEOUTS.action);
}
const E2E_EMAIL = /^d3-e2e-[0-9a-f]{12}@example\.com$/;
const STALE_MS = 15 * 60 * 1000;

let helpers = null;
/** โมดูลของ integration test (admin client ฯลฯ) — โหลดเมื่อมี secret เท่านั้น */
async function load() {
  if (!helpers) helpers = await import('../integration/helpers.js');
  return helpers;
}

/** มี secret key ของ dev ให้ต่อจริงไหม (ไม่มี = ข้าม test ของ cloud) */
export function hasCloudSecret() {
  if (process.env.SUPABASE_DEV_SECRET_KEY) return true;
  const file = path.join(ROOT, '.env.local');
  return existsSync(file);
}

/** ผู้ใช้ทดสอบใหม่ → { id, email, password, name } */
export async function createE2eUser(fullName = 'ทดสอบ อีทูอี') {
  const { admin, must, deleteUser } = await load();
  // กวาดของค้างจากรอบก่อน
  const list = await must(admin().auth.admin.listUsers({ page: 1, perPage: 1000 }), 'listUsers');
  for (const user of list.users) {
    if (E2E_EMAIL.test(user.email || '') && Date.now() - Date.parse(user.created_at) > STALE_MS) await deleteUser(user.id);
  }
  const email = `d3-e2e-${randomUUID().replace(/-/g, '').slice(0, 12)}@example.com`;
  const password = randomBytes(24).toString('base64url');
  const created = await must(admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } }), 'createUser');
  return { id: created.user.id, email, password, name: fullName.split(' ')[0] };
}

export async function deleteE2eUser(user) {
  if (!user) return;
  const { deleteUser } = await load();
  await deleteUser(user.id);
}

/** admin client (secret key) — ใช้ตรวจผลบน server เท่านั้น */
export async function adminClient() {
  return (await load()).admin();
}

export async function filesOf(userId) {
  return (await load()).userFiles(userId);
}

/** เข้าสู่ระบบในหน้าเว็บ แล้วรอจนหัวหน้าแสดงชื่อ */
export async function signIn(page, user) {
  await page.evaluate(([email, password]) => window.giftmicrositeDev.signIn(email, password), [user.email, user.password]);
  await page.locator('.account-name').waitFor();
}

/** จำนวนแถวของผู้ใช้ในตาราง (ผ่าน secret key) */
export async function countRows(table, userId) {
  const { count, error } = await (await adminClient()).from(table).select('id', { count: 'exact', head: true }).eq('owner_id', userId);
  if (error) throw new Error(table + ': ' + error.message);
  return count;
}

/** path ของภาพหน้าจอที่แนบรายงาน: screenshots/<sector>/<name>.png */
export function screenshotPath(sector, name) {
  const dir = path.join(ROOT, 'screenshots', sector);
  mkdirSync(dir, { recursive: true });
  return path.join(dir, name + '.png');
}

/** ใส่ของขวัญ n ชิ้นลงบัญชีตรงๆ (secret key — ไม่มีรูป) เพื่อทดสอบเพดาน */
export async function fillGifts(userId, n) {
  const { newGift } = await load();
  const rows = Array.from({ length: n }, () => {
    const { gift } = newGift({ recipientName: 'เติมเพดาน' });
    return { id: gift.id, owner_id: userId, schema_version: gift.schemaVersion, doc: gift };
  });
  const { error } = await (await adminClient()).from('gifts').insert(rows);
  if (error) throw new Error('fillGifts: ' + error.message);
}

/* ---------- D4: ลิงก์ลับ ---------- */

const TOKENS_FILE = path.join(os.tmpdir(), 'giftmicrosite-d4-e2e-tokens.json');

/**
 * token ทุกตัวที่ e2e ใช้ จดลงไฟล์นอก repo (os.tmpdir) — หลังรันค้นใน log ของ Supabase ด้วย query_logs ว่าไม่มี token (SHARING.md "ตรวจ log")
 * หลาย worker เขียนพร้อมกันได้: อ่าน → รวม → เขียน (ค่าซ้ำไม่เป็นไร)
 */
export function recordToken(token) {
  let list = [];
  try { list = JSON.parse(readFileSync(TOKENS_FILE, 'utf8')); } catch { list = []; }
  if (!list.includes(token)) list.push(token);
  writeFileSync(TOKENS_FILE, JSON.stringify(list));
}

/**
 * Edge Function ของ dev ตอบ CORS เฉพาะ origin ใน secret ALLOWED_ORIGINS (:5173 — ตั้งไว้บน dev) แต่ e2e รันที่ :5291
 * → ส่งต่อ request ของหน้าเว็บไปที่ function จริงโดยเปลี่ยนแค่ header Origin เป็น origin ที่อนุญาต แล้วคืนคำตอบจริง (+ ACAO ของหน้า e2e)
 * ทุกอย่างอื่น (token / peek / ล็อกเวลา / 404 / กติกาตอบ) ตัดสินโดย function จริงบน dev เหมือนเดิม
 * @param {import('@playwright/test').Page | import('@playwright/test').BrowserContext} target
 */
export async function proxyFunctions(target) {
  const { DEV, ALLOWED_ORIGIN } = await load();
  await target.route(DEV.url + '/functions/v1/**', async (route) => {
    const request = route.request();
    const pageOrigin = request.headers().origin || '';
    const cors = { 'access-control-allow-origin': pageOrigin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'Origin' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const response = await route.fetch({ headers: { ...request.headers(), origin: ALLOWED_ORIGIN } });
    return route.fulfill({ response, headers: { ...response.headers(), ...cors } });
  });
}

/** client ของผู้ใช้ทดสอบฝั่ง node (supabase-js ที่ vendor) + cloud adapter ของแอป — เตรียมของขวัญ/ลิงก์บน server ตรงๆ (เร็วกว่าผ่านฟอร์ม) */
export async function cloudAs(user) {
  const { anonClient, must } = await load();
  const { createCloudStorage } = await import('../../src/services/storage/cloud.js');
  const client = anonClient();
  await must(client.auth.signInWithPassword({ email: user.email, password: user.password }), 'signIn');
  return { client, storage: createCloudStorage({ client }) };
}

/**
 * ของขวัญบน cloud ของผู้ใช้ทดสอบ (ผ่าน createGift + cloud adapter = validate เหมือนบันทึกจากฟอร์ม) + ลิงก์ลับ
 * input แบบเดียวกับ fixtures.seed: GiftInput + { envelope?, photoCount?, scheduleAt? (ISO) }
 * @returns {Promise<{ id: string, token: string, shareId: string }[]>}
 */
export async function seedCloud(cloud, inputs, { share = true } = {}) {
  const { createGift, envelopePackaging } = await import('../../src/core/gift.js');
  const { pngBuffer } = await import('./fixtures.js');
  const out = [];
  for (const input of inputs) {
    const photos = [];
    for (let i = 0; i < (input.photoCount || 0); i++) {
      const bytes = pngBuffer(64 + i * 8, 48, [200 - i * 30, 120 + i * 20, 140]);
      const blob = new Blob([bytes], { type: 'image/png' });
      photos.push({ image: { blob, mime: 'image/png', width: 64 + i * 8, height: 48, bytes: blob.size }, caption: i % 2 ? 'รูปที่ ' + (i + 1) : '' });
    }
    const schedule = input.scheduleAt ? { openAt: input.scheduleAt, tz: 'Asia/Bangkok' } : null;
    const { envelope, photoCount, scheduleAt, ...rest } = input;
    const { gift, assets } = createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['สุขสันต์นะ ขอให้มีแต่เรื่องดีๆ'], ...rest, photos, schedule, packaging: envelope ? envelopePackaging(envelope) : null });
    await cloud.storage.gifts.save(gift, assets);
    const link = share ? await cloud.storage.shares.create(gift.id) : null;
    if (link) recordToken(link.token);
    out.push({ id: gift.id, token: link ? link.token : '', shareId: link ? link.shareId : '' });
  }
  return out;
}

/** แถวของ share (secret key) */
export async function shareRow(shareId) {
  const { data, error } = await (await adminClient()).from('shares').select('*').eq('id', shareId).single();
  if (error) throw new Error('share: ' + error.message);
  return data;
}

/** แก้ doc ของของขวัญตรงๆ ด้วย secret key (เลื่อนเวลาเปิด) — trigger ของ DB ยังทำงาน */
export async function updateGiftDoc(giftId, change) {
  const admin = await adminClient();
  const { data, error } = await admin.from('gifts').select('doc').eq('id', giftId).single();
  if (error) throw new Error('gift: ' + error.message);
  const doc = change(structuredClone(data.doc));
  const res = await admin.from('gifts').update({ doc }).eq('id', giftId);
  if (res.error) throw new Error('update gift: ' + res.error.message);
}

/** เวลาของ DB (นาฬิกา server) */
export async function serverNow() {
  const { DEV } = await load();
  const res = await fetch(DEV.url + '/rest/v1/', { method: 'HEAD' }).catch(() => null);
  const date = res && res.headers.get('date');
  return date ? Date.parse(date) : Date.now();
}
