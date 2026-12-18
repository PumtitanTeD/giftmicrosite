/* run.js — test ที่ต้องใช้ browser จริง
 * 1) storage contract (tests/shared/storage-contract.js) กับ IndexedDB adapter จริง
 * 2) พิกเซลของภาพใต้ assets/ (asset-cases.js)
 * ไม่ใช้ library: assert ชุดย่อยเขียนเองด้านล่าง (เฉพาะที่ contract ใช้)
 * ผลแสดงบนหน้า + body[data-status] = running | pass | fail + window.__testResults (ให้สคริปต์อัตโนมัติอ่านได้)
 */
import { STORAGE } from '../../src/config.js';
import { createStorage } from '../../src/services/storage/index.js';
import { make, photoInput, storageContractCases } from '../shared/storage-contract.js';
import { assetCases } from './asset-cases.js';

// ---------- assert ชุดย่อย (ความหมายเดียวกับ node:assert/strict) ----------

class AssertionError extends Error {}

function fail(message, detail) {
  throw new AssertionError(message + (detail ? '\n' + detail : ''));
}

const show = (value) => {
  try { return JSON.stringify(value); } catch { return String(value); }
};

function isDeepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Blob) return false; // Blob เทียบด้วย reference เท่านั้น (เหมือน node)
  if (Array.isArray(a) && a.length !== b.length) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.prototype.hasOwnProperty.call(b, key) && isDeepEqual(a[key], b[key]));
}

const assert = {
  equal(actual, expected, message) {
    if (!Object.is(actual, expected)) fail(message || 'equal', `actual:   ${show(actual)}\nexpected: ${show(expected)}`);
  },
  deepEqual(actual, expected, message) {
    if (!isDeepEqual(actual, expected)) fail(message || 'deepEqual', `actual:   ${show(actual)}\nexpected: ${show(expected)}`);
  },
  ok(value, message) {
    if (!value) fail(message || 'ok', `value: ${show(value)}`);
  },
  async rejects(promise, expected) {
    let error = null;
    try { await promise; } catch (err) { error = err; }
    if (!error) fail('rejects: ไม่ได้ throw');
    for (const [key, value] of Object.entries(expected || {})) {
      if (!Object.is(error[key], value)) fail(`rejects: ${key}`, `actual: ${show(error[key])}\nexpected: ${show(value)}`);
    }
  }
};

// ---------- IndexedDB: ฐานข้อมูลแยกต่อ case ----------

const PREFIX = 'giftmicrosite-test-';
let dbCount = 0;
const opened = []; // ชื่อฐานข้อมูลของ case ปัจจุบัน — ลบทิ้งหลังจบ case

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function newName() {
  const name = `${PREFIX}${Date.now()}-${++dbCount}`;
  opened.push(name);
  return name;
}

async function create(name = newName()) {
  return createStorage({ adapter: 'indexeddb', name });
}

/** ใส่ record ดิบตรงๆ (ข้าม validate) หลังให้ adapter สร้าง schema แล้ว */
async function createWithRaw(raw) {
  const name = newName();
  const storage = await create(name);
  await storage.gifts.list(); // ให้ adapter เปิดและสร้าง object store
  const db = await request(indexedDB.open(name, STORAGE.dbVersion));
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['gifts', 'assets'], 'readwrite');
    for (const record of raw.gifts || []) tx.objectStore('gifts').put(record);
    for (const record of raw.assets || []) tx.objectStore('assets').put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return storage;
}

/** adapter ที่ยังเปิดอยู่จะปิดตัวเองเมื่อได้ versionchange (ดู indexeddb.js) จึงลบได้ */
async function dropOpened() {
  for (const name of opened.splice(0)) {
    await request(indexedDB.deleteDatabase(name)).catch(() => {});
  }
}

/** เศษจากรอบที่ปิดหน้าไปกลางทาง */
async function dropLeftovers() {
  if (typeof indexedDB.databases !== 'function') return;
  for (const { name } of await indexedDB.databases()) {
    if (name && name.startsWith(PREFIX)) await request(indexedDB.deleteDatabase(name)).catch(() => {});
  }
}

// ---------- case เฉพาะ IndexedDB (นอกเหนือจาก contract) ----------

const indexedDbCases = [
  {
    name: '[IndexedDB] ข้อมูลอยู่ถาวร: adapter ตัวใหม่ที่เปิดฐานข้อมูลเดิม อ่านของขวัญ รูป และรูปย่อได้',
    async run() {
      const name = newName();
      const { gift, assets } = make({ photo: photoInput(3, { thumb: true }) });
      await (await create(name)).gifts.save(gift, assets);
      const fresh = await create(name);
      assert.deepEqual(await fresh.gifts.get(gift.id), gift);
      const thumb = await fresh.assets.get(assets[1].id);
      assert.ok(thumb.blob instanceof Blob, 'รูปย่อเป็น Blob');
      assert.deepEqual(Array.from(new Uint8Array(await thumb.blob.arrayBuffer())), [3]);
    }
  },
  {
    name: '[IndexedDB] save ที่ asset clone ไม่ได้ → storage error และไม่มีอะไรถูกเขียน (transaction เดียว)',
    async run() {
      const storage = await create();
      const { gift, assets } = make({ photo: photoInput(1) });
      const broken = [{ ...assets[0], blob: new Blob([new Uint8Array([1])]), extra: () => {} }]; // function clone ไม่ได้
      let error = null;
      try { await storage.gifts.save(gift, broken); } catch (err) { error = err; }
      assert.ok(error && error.name === 'AppError', 'ต้องเป็น AppError ไม่ใช่ DOMException ดิบ');
      assert.equal(await storage.gifts.get(gift.id), null);
      assert.equal(await storage.assets.get(assets[0].id), null);
    }
  }
];

// ---------- runner ----------

const list = document.getElementById('results');
const summary = document.getElementById('summary');

async function main() {
  await dropLeftovers();
  const ctx = { assert, create, createWithRaw };
  const cases = [...storageContractCases, ...indexedDbCases, ...await assetCases()];
  const results = [];
  for (const testCase of cases) {
    const item = document.createElement('li');
    let ok = true;
    let detail = '';
    try {
      await testCase.run(ctx);
    } catch (err) {
      ok = false;
      detail = (err && (err.stack || err.message)) || String(err);
    } finally {
      await dropOpened();
    }
    item.dataset.ok = String(ok);
    item.textContent = (ok ? '✓ ' : '✗ ') + testCase.name;
    if (detail) {
      const pre = document.createElement('span');
      pre.className = 'detail';
      pre.textContent = detail;
      item.appendChild(pre);
    }
    list.appendChild(item);
    results.push({ name: testCase.name, ok, detail });
  }
  const passed = results.filter((r) => r.ok).length;
  summary.textContent = `ผ่าน ${passed}/${results.length}` + (passed === results.length ? ' ✓' : ` — ไม่ผ่าน ${results.length - passed}`);
  document.body.dataset.status = passed === results.length ? 'pass' : 'fail';
  window.__testResults = results;
}

main().catch((err) => {
  summary.textContent = 'รัน test ไม่สำเร็จ: ' + ((err && err.message) || err);
  document.body.dataset.status = 'fail';
  window.__testResults = [{ name: 'runner', ok: false, detail: String(err && err.stack) }];
});
