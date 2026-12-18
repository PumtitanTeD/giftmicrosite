import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SCHEMA_VERSION } from '../src/config.js';
import { AppError } from '../src/core/errors.js';
import { validateGift } from '../src/core/gift.js';
import {
  MIGRATIONS, dataUrlToBlob, migrateLegacyList, migrateToCurrent, migrateV1ToV2, parseLegacyList, versionOf
} from '../src/core/migrate.js';
import { runLegacyMigration } from '../src/services/migrate-legacy.js';
import { createLegacyStore } from '../src/services/storage/legacy-localstorage.js';
import { createMemoryStorage } from '../src/services/storage/memory.js';

// JPEG ปลอม 4 byte (core ไม่ถอดรหัสรูป แค่แปลงเป็น Blob)
const PHOTO_DATA_URL = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
const CREATED_MS = Date.UTC(2025, 5, 15, 10, 30, 0);

function v1(overrides = {}) {
  return {
    v: 1, id: 'gift-1', to: 'มายด์', from: 'ปั๊ม', message: 'สุขสันต์วันเกิด\nนะ',
    photo: null, theme: 'default', createdAt: CREATED_MS, ...overrides
  };
}

/** localStorage ปลอม */
function fakeLocalStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    get size() { return map.size; },
    keys: () => Array.from(map.keys())
  };
}
const GIFTS_KEY = 'giftmicrosite.gifts';
const FLAG_KEY = 'giftmicrosite.migratedToV2';
const silent = { warn() {} };
const measure = async () => ({ width: 640, height: 480 });

describe('migrateV1ToV2', () => {
  it('v1 ปกติ (ไม่มีรูป) → v2 ที่ผ่าน validateGift', () => {
    const { gift, assets } = migrateV1ToV2(v1());
    assert.deepEqual(gift, {
      schemaVersion: 2,
      id: 'gift-1',
      createdAt: '2025-06-15T10:30:00.000Z',
      updatedAt: '2025-06-15T10:30:00.000Z',
      recipient: { name: 'มายด์' },
      sender: { name: 'ปั๊ม' },
      theme: 'warm', // v1 เก็บ "default" ซึ่งเป็น alias ของ warm
      blocks: [{ id: 'gift-1:block:message', type: 'message', text: 'สุขสันต์วันเกิด\nนะ' }]
    });
    assert.deepEqual(assets, []);
    assert.deepEqual(validateGift(gift), []);
  });

  it('v1 มีรูป → photo block มาก่อนข้อความ + asset เป็น Blob', async () => {
    const { gift, assets } = migrateV1ToV2(v1({ photo: PHOTO_DATA_URL }));
    assert.deepEqual(gift.blocks.map((b) => b.type), ['photo', 'message']);
    assert.equal(assets.length, 1);
    const [asset] = assets;
    assert.equal(asset.id, 'gift-1:asset:photo');
    assert.equal(gift.blocks[0].assetId, asset.id);
    assert.equal(asset.giftId, 'gift-1');
    assert.equal(asset.kind, 'image');
    assert.equal(asset.mime, 'image/jpeg');
    assert.equal(asset.bytes, 4);
    assert.ok(asset.blob instanceof Blob);
    assert.deepEqual(Array.from(new Uint8Array(await asset.blob.arrayBuffer())), [0xff, 0xd8, 0xff, 0xd9]);
  });

  it('รูปที่ไม่ใช่ data:image หรือ base64 เสีย → ย้ายแบบไม่มีรูป', () => {
    for (const photo of ['javascript:alert(1)', 'data:text/html;base64,PGI+', 'data:image/jpeg;base64,@@@', 42, {}]) {
      const { gift, assets } = migrateV1ToV2(v1({ photo }));
      assert.deepEqual(gift.blocks.map((b) => b.type), ['message'], String(photo));
      assert.deepEqual(assets, []);
    }
  });

  it('theme ไม่รู้จัก → ธีมเริ่มต้น / ตัดช่องว่างหัวท้าย / ไม่มี createdAt → ใช้เวลาปัจจุบัน', () => {
    const now = () => new Date('2026-03-04T05:06:07.000Z');
    const { gift } = migrateV1ToV2(v1({ theme: 'neon', to: ' ก ', createdAt: undefined }), { now });
    assert.equal(gift.theme, 'warm');
    assert.equal(gift.recipient.name, 'ก');
    assert.equal(gift.createdAt, '2026-03-04T05:06:07.000Z');
  });

  it('null / ไม่ใช่ object / ขาด field → AppError migrate/invalid', () => {
    const bad = [null, undefined, 'x', 7, [], v1({ id: '' }), v1({ id: 5 }), v1({ to: undefined }), v1({ from: null }), v1({ message: 9 })];
    for (const item of bad) {
      assert.throws(() => migrateV1ToV2(item), (err) => err instanceof AppError && err.code === 'migrate/invalid');
    }
  });

  it('รันซ้ำได้ผลเหมือนเดิมทุกครั้ง (id ตายตัว)', () => {
    const a = migrateV1ToV2(v1({ photo: PHOTO_DATA_URL }));
    const b = migrateV1ToV2(v1({ photo: PHOTO_DATA_URL }));
    assert.deepEqual(a.gift, b.gift);
    assert.equal(a.assets[0].id, b.assets[0].id);
  });
});

describe('migrateToCurrent / โครง vN → vN+1', () => {
  it('มีขั้นแปลงครบทุกเวอร์ชันก่อน SCHEMA_VERSION', () => {
    for (let version = 1; version < SCHEMA_VERSION; version++) {
      assert.equal(typeof MIGRATIONS[version], 'function', 'ขาด migration v' + version);
    }
  });

  it('versionOf: v1 ใช้ "v", v2+ ใช้ "schemaVersion", ไม่มีเลข = 1', () => {
    assert.equal(versionOf({ v: 1 }), 1);
    assert.equal(versionOf({ schemaVersion: 2 }), 2);
    assert.equal(versionOf({}), 1);
    assert.equal(versionOf(null), null);
  });

  it('v1 → ปัจจุบัน / v2 ที่ถูกต้องผ่านได้เลย', () => {
    const fromV1 = migrateToCurrent(v1());
    assert.equal(fromV1.gift.schemaVersion, SCHEMA_VERSION);
    const again = migrateToCurrent(fromV1.gift);
    assert.deepEqual(again.gift, fromV1.gift);
  });

  it('เวอร์ชันใหม่กว่าที่รู้จัก / แปลงแล้วไม่ผ่าน validate → migrate/invalid', () => {
    assert.throws(() => migrateToCurrent({ schemaVersion: SCHEMA_VERSION + 1, id: 'x' }), { code: 'migrate/invalid' });
    assert.throws(() => migrateToCurrent(v1({ to: '   ' })), { code: 'migrate/invalid' }, 'ชื่อผู้รับว่าง');
    assert.throws(() => migrateToCurrent(v1({ message: 'ก'.repeat(501) })), { code: 'migrate/invalid' }, 'ข้อความยาวเกิน');
  });
});

describe('parseLegacyList / migrateLegacyList', () => {
  it('JSON พัง / ไม่ใช่ array → corrupt, ว่าง → none', () => {
    assert.deepEqual(parseLegacyList('{not json'), { status: 'corrupt', items: [] });
    assert.deepEqual(parseLegacyList('{"a":1}'), { status: 'corrupt', items: [] });
    assert.deepEqual(parseLegacyList(null), { status: 'none', items: [] });
    assert.deepEqual(parseLegacyList(''), { status: 'none', items: [] });
    assert.deepEqual(parseLegacyList('[]'), { status: 'ok', items: [] });
  });

  it('รายการเสียถูกข้ามและนับ ไม่โยน error', () => {
    const items = [v1(), null, v1({ id: 'gift-2', photo: PHOTO_DATA_URL }), { id: 'gift-3', to: 'ก' }, 'ขยะ', v1({ id: 'gift-1' })];
    const { converted, skipped } = migrateLegacyList(items);
    assert.deepEqual(converted.map((c) => c.gift.id), ['gift-1', 'gift-2']);
    assert.equal(skipped, 4, 'null + ขาด field + string + id ซ้ำ');
  });

  it('dataUrlToBlob: base64 / percent-encoded / ของเสีย', async () => {
    assert.equal(await dataUrlToBlob('data:text/plain;base64,aGk=').text(), 'hi');
    assert.equal(await dataUrlToBlob('data:text/plain,a%20b').text(), 'a b');
    assert.equal(dataUrlToBlob('data:image/jpeg;base64,'), null, 'ไม่มีข้อมูล');
    assert.equal(dataUrlToBlob('data:image/jpeg;base64,@@@'), null, 'base64 เสีย');
    assert.equal(dataUrlToBlob('not a data url'), null);
    assert.equal(dataUrlToBlob(null), null);
  });
});

describe('runLegacyMigration (ทั้งเส้นทาง กับ memory adapter)', () => {
  function setup(items, extra = {}) {
    const local = fakeLocalStorage({ [GIFTS_KEY]: typeof items === 'string' ? items : JSON.stringify(items), ...extra });
    return { local, legacy: createLegacyStore({ storage: local }), storage: createMemoryStorage() };
  }

  it('ย้ายรายการที่ถูกต้อง ข้ามรายการเสีย วัดขนาดรูป ตั้ง flag และไม่ลบ key เดิม', async () => {
    const items = [v1(), v1({ id: 'gift-2', photo: PHOTO_DATA_URL, createdAt: CREATED_MS + 1000 }), null, { id: 'x' }];
    const { local, legacy, storage } = setup(items);
    const before = local.getItem(GIFTS_KEY);

    const report = await runLegacyMigration({ storage, legacy, measureImage: measure, logger: silent });
    assert.deepEqual(report, { status: 'done', migrated: 2, existing: 0, skipped: 2, photosDropped: 0 });

    const list = await storage.gifts.list();
    assert.deepEqual(list.map((g) => g.id), ['gift-2', 'gift-1'], 'ใหม่สุดก่อน');
    const asset = await storage.assets.get('gift-2:asset:photo');
    assert.equal(asset.width, 640);
    assert.equal(asset.height, 480);
    assert.ok(asset.blob instanceof Blob);

    assert.equal(local.getItem(GIFTS_KEY), before, 'key เดิมต้องอยู่ครบ');
    assert.equal(legacy.isMigrated(), true);
    assert.deepEqual(JSON.parse(local.getItem(FLAG_KEY)).migrated, 2);
  });

  it('รันซ้ำ: มี flag แล้ว → ไม่ทำอะไร', async () => {
    const { legacy, storage } = setup([v1()]);
    await runLegacyMigration({ storage, legacy, measureImage: measure, logger: silent });
    const second = await runLegacyMigration({ storage, legacy, measureImage: measure, logger: silent });
    assert.equal(second.status, 'already');
    assert.equal((await storage.gifts.list()).length, 1);
  });

  it('รันซ้ำแม้ flag หาย: ไม่สร้างซ้ำ และไม่เขียนทับของที่ผู้ใช้มีอยู่', async () => {
    const { local, legacy, storage } = setup([v1({ photo: PHOTO_DATA_URL })]);
    await runLegacyMigration({ storage, legacy, measureImage: measure, logger: silent });
    local.removeItem(FLAG_KEY);

    const second = await runLegacyMigration({ storage, legacy, measureImage: measure, logger: silent });
    assert.deepEqual(second, { status: 'done', migrated: 0, existing: 1, skipped: 0, photosDropped: 0 });
    assert.equal((await storage.gifts.list()).length, 1);
    assert.ok(await storage.assets.get('gift-1:asset:photo'));
  });

  it('JSON พัง → ไม่พัง, ไม่มีอะไรถูกย้าย, key เดิมยังอยู่', async () => {
    const { local, legacy, storage } = setup('{not json');
    const report = await runLegacyMigration({ storage, legacy, measureImage: measure, logger: silent });
    assert.equal(report.status, 'corrupt');
    assert.equal((await storage.gifts.list()).length, 0);
    assert.equal(local.getItem(GIFTS_KEY), '{not json');
  });

  it('ไม่มี key เดิม → ไม่ทำอะไร และไม่ตั้ง flag', async () => {
    const local = fakeLocalStorage();
    const report = await runLegacyMigration({ storage: createMemoryStorage(), legacy: createLegacyStore({ storage: local }), measureImage: measure, logger: silent });
    assert.equal(report.status, 'none');
    assert.equal(local.size, 0);
  });

  it('รูปที่เปิดไม่ได้ → ตัดรูปออก ของขวัญยังย้ายได้', async () => {
    const { legacy, storage } = setup([v1({ photo: PHOTO_DATA_URL })]);
    const broken = async () => { throw new Error('decode failed'); };
    const report = await runLegacyMigration({ storage, legacy, measureImage: broken, logger: silent });
    assert.equal(report.migrated, 1);
    assert.equal(report.photosDropped, 1);
    const gift = await storage.gifts.get('gift-1');
    assert.deepEqual(gift.blocks.map((b) => b.type), ['message']);
    assert.equal(await storage.assets.get('gift-1:asset:photo'), null);
  });

  it('storage เขียนไม่ได้ → incomplete, ไม่ตั้ง flag (ครั้งหน้าลองใหม่)', async () => {
    const { legacy } = setup([v1()]);
    const failing = createMemoryStorage();
    failing.gifts.save = async () => { throw new AppError('storage/quota'); };
    const report = await runLegacyMigration({ storage: failing, legacy, measureImage: measure, logger: silent });
    assert.equal(report.status, 'incomplete');
    assert.equal(legacy.isMigrated(), false);
  });

  it('localStorage ใช้ไม่ได้ → unavailable ไม่โยน error', async () => {
    const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    const legacy = createLegacyStore({ storage: throwing });
    const report = await runLegacyMigration({ storage: createMemoryStorage(), legacy, measureImage: measure, logger: silent });
    assert.equal(report.status, 'unavailable');
    assert.equal(createLegacyStore({ storage: null }).read().status, 'unavailable');
  });
});
