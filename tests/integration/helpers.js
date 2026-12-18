/* helpers.js — ตัวช่วยของ integration test กับ Supabase dev จริง (D2) — npm run test:integration (ไม่รวมใน npm test)
 *
 * - ต่อเฉพาะโปรเจกต์ dev: URL + publishable key จาก src/config.js (CLOUD.environments.dev)
 *   secret key จาก .env.local (SUPABASE_DEV_SECRET_KEY) เท่านั้น — ไม่พิมพ์ ไม่ส่งต่อ ไม่เขียนลงไฟล์
 * - ผู้ใช้ทดสอบ: อีเมล d2-it-<ชื่อ>-<สุ่ม>@example.com สร้างด้วย admin API → ลบพร้อมไฟล์เมื่อจบไฟล์ test
 *   ตอนเริ่มกวาดของที่ค้างจากรอบก่อน (รอบที่ล้มกลางทาง) ทิ้งก่อน → รันซ้ำได้เสมอ
 * - ไฟล์ test รันทีละไฟล์ (--test-concurrency=1) เพราะการกวาดตอนเริ่มจะลบผู้ใช้ทดสอบของไฟล์อื่น
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CLOUD } from '../../src/config.js';
import { createGift } from '../../src/core/gift.js';
import { createCloudStorage } from '../../src/services/storage/cloud.js';
import { createClient } from '../../vendor/supabase/supabase.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DEV = CLOUD.environments.dev;
export const BUCKET = CLOUD.bucket;
export const ALLOWED_ORIGIN = 'http://127.0.0.1:5173';
const TEST_EMAIL = /^d2-it-[a-z0-9]+-[0-9a-f]{8}@example\.com$/;

if (!DEV.url || !DEV.publishableKey) throw new Error('CLOUD.environments.dev ยังไม่มี url / publishableKey');
if (!DEV.origins.includes(ALLOWED_ORIGIN)) throw new Error('origin ของ test ไม่อยู่ใน CLOUD.environments.dev.origins');

function secretKey() {
  let value = process.env.SUPABASE_DEV_SECRET_KEY || '';
  const file = path.join(ROOT, '.env.local');
  if (!value && existsSync(file)) {
    const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith('SUPABASE_DEV_SECRET_KEY='));
    value = line ? line.slice('SUPABASE_DEV_SECRET_KEY='.length).trim() : '';
  }
  if (!value.startsWith('sb_secret_')) throw new Error('ต้องมี SUPABASE_DEV_SECRET_KEY (sb_secret_...) ใน .env.local — ดู .env.example');
  return value;
}

const OPTIONS = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let adminClient = null;
/** client ของ secret key (ข้าม RLS) — ใช้เตรียม/ตรวจ/เก็บกวาดเท่านั้น ไม่ใช่ตัวที่ถูกทดสอบสิทธิ์ */
export const admin = () => (adminClient ||= createClient(DEV.url, secretKey(), OPTIONS));
/** client ของ publishable key ที่ไม่ได้ login = anon */
export const anonClient = () => createClient(DEV.url, DEV.publishableKey, OPTIONS);

/** ผล { data, error } → data / error → โยน (ข้อความสั้น ไม่มี key) */
export async function must(request, what = 'request') {
  const { data, error } = await request;
  if (error) throw new Error(`${what}: ${error.code || error.statusCode || ''} ${error.message || ''}`.trim());
  return data;
}

/** ผู้ใช้ทดสอบที่ login แล้ว: { id, email, client, storage (cloud adapter ของผู้ใช้นี้) } */
export async function createUser(label) {
  const email = `d2-it-${label}-${randomUUID().slice(0, 8)}@example.com`;
  const password = randomBytes(24).toString('base64url');
  const created = await must(admin().auth.admin.createUser({ email, password, email_confirm: true }), 'createUser');
  const client = anonClient();
  await must(client.auth.signInWithPassword({ email, password }), 'signIn');
  return { id: created.user.id, email, client, storage: createCloudStorage({ client }) };
}

/** path ของทุกไฟล์ใต้ folder ของผู้ใช้ ({uid}/{gift}/{asset}) */
export async function userFiles(uid) {
  const files = admin().storage.from(BUCKET);
  const out = [];
  for (const item of (await must(files.list(uid, { limit: 1000 }), 'list')) || []) {
    if (item.id) {
      out.push(`${uid}/${item.name}`);
      continue;
    }
    for (const file of (await must(files.list(`${uid}/${item.name}`, { limit: 1000 }), 'list')) || []) out.push(`${uid}/${item.name}/${file.name}`);
  }
  return out;
}

export async function removeFiles(paths) {
  for (let i = 0; i < paths.length; i += 100) await must(admin().storage.from(BUCKET).remove(paths.slice(i, i + 100)), 'remove');
}

/** ลบผู้ใช้ทดสอบ: ไฟล์ก่อน → บัญชี (แถวทั้งหมดหายตาม on delete cascade) */
export async function deleteUser(uid) {
  await removeFiles(await userFiles(uid));
  const { error } = await admin().auth.admin.deleteUser(uid);
  if (error && !/not.?found/i.test(error.message || '')) throw new Error('deleteUser: ' + error.message);
}

async function testUsers() {
  const data = await must(admin().auth.admin.listUsers({ page: 1, perPage: 1000 }), 'listUsers');
  return data.users.filter((u) => TEST_EMAIL.test(u.email || ''));
}

/** กวาดผู้ใช้ทดสอบที่ค้างจากรอบก่อน → จำนวนที่กวาด */
export async function sweepTestUsers() {
  const left = await testUsers();
  for (const user of left) await deleteUser(user.id);
  return left.length;
}

/** ของที่ยังค้างของผู้ใช้เหล่านี้ (ต้องว่างเมื่อจบ): บัญชีทดสอบ / แถวทุกตาราง / ไฟล์ */
export async function leftovers(uids) {
  const out = (await testUsers()).map((u) => 'user ' + u.email);
  for (const table of ['gifts', 'gift_assets', 'shares']) {
    const { count, error } = await admin().from(table).select('id', { count: 'exact', head: true }).in('owner_id', uids);
    if (error) throw new Error(table + ': ' + error.message);
    if (count) out.push(`${table}: ${count}`);
  }
  for (const uid of uids) {
    const files = await userFiles(uid);
    if (files.length) out.push(`files ${uid}: ${files.length}`);
  }
  return out;
}

/** เรียก Edge Function ตรงด้วย fetch (แบบเดียวกับหน้าผู้รับ — ไม่มี key ไม่มี JWT) */
export async function callFunction(name, body, { origin = ALLOWED_ORIGIN, method = 'POST', raw } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  const init = { method, headers };
  if (method === 'POST') init.body = raw !== undefined ? raw : JSON.stringify(body);
  const res = await fetch(`${DEV.url}/functions/v1/${name}`, init);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ไม่ใช่ JSON */
  }
  return { status: res.status, json, text, headers: res.headers };
}

/** รูปทดสอบขนาด size byte (ไม่ต้องเป็นภาพจริง — bucket ตรวจแค่ชนิดที่แจ้ง) */
export function imageBlob(size, mime = 'image/jpeg', fill = 7) {
  return new Blob([new Uint8Array(size).fill(fill)], { type: mime });
}

export function photoInput(size = 1200, thumbSize = 300) {
  const blob = imageBlob(size, 'image/jpeg', 1);
  const thumb = imageBlob(thumbSize, 'image/jpeg', 2);
  return {
    blob, mime: 'image/jpeg', width: 40, height: 30, bytes: blob.size,
    thumb: { blob: thumb, mime: 'image/jpeg', width: 8, height: 6, bytes: thumb.size }
  };
}

export const SECRET_MESSAGE = 'ข้อความลับของ D2 ห้ามหลุดก่อนเวลา';

/** ของขวัญจริงจาก core (ผ่าน validate ของแอป) */
export function newGift(input = {}) {
  return createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: SECRET_MESSAGE, ...input });
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * รอให้ถึงหน้าต่างนาทีใหม่ของ rate limit (0004 — D5: นับต่อ IP แบบ fixed window รายนาที)
 * เครื่อง test เรียก function จาก IP เดียวทั้งชุด — ชุดที่ยิงถี่ (เช่น send-reply เกิน SHARE.rateLimit.sendReply ครั้ง) เริ่มที่นาทีใหม่
 * เผื่อนาฬิกาเครื่องกับ DB ต่างกันได้ไม่เกิน marginMs
 */
export async function nextRateWindow(marginMs = 2_000) {
  const wait = 60_000 - (Date.now() % 60_000) + marginMs;
  await sleep(wait);
}
