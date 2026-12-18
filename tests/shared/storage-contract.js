/* สัญญาของ storage adapter — adapter ใหม่ (เช่น backend) ต้องผ่านชุดนี้ทั้งหมด
 *
 * ไฟล์นี้ไม่ผูกกับ test runner: เป็นรายการ case ที่รับ ctx เข้ามา จึงรันได้ 2 ที่
 *   - node:    tests/storage-contract.test.js  (memory adapter)
 *   - browser: tests/browser/                   (IndexedDB adapter จริง — npm run test:browser)
 *
 * ctx = {
 *   assert:  { equal, deepEqual, ok, rejects(promise, { name, code }) }  (ชุดย่อยของ node:assert/strict)
 *   create(): Promise<StorageService>                     storage ว่างตัวใหม่
 *   createWithRaw(records): Promise<StorageService>       storage ที่มี record ดิบอยู่แล้ว (ข้าม validate — จำลองข้อมูลเสีย/เวอร์ชันใหม่กว่า)
 * }
 *
 * case ที่มี localOnly: true ใช้ id ที่ไม่ใช่ uuid ซึ่งมีได้เฉพาะที่เก็บในเครื่อง — adapter ของ server (cloud) ข้าม (D2)
 * และมี case คู่กันที่ใช้ uuid ให้ทุก adapter รัน
 */
import { SCHEMA_VERSION } from '../../src/config.js';
import { createGift, editGift, giftToInput } from '../../src/core/gift.js';

export function photoInput(byte = 1, { thumb = false } = {}) {
  const blob = new Blob([new Uint8Array([byte, byte, byte])], { type: 'image/jpeg' });
  const photo = { blob, mime: 'image/jpeg', width: 4, height: 3, bytes: blob.size };
  if (thumb) {
    const thumbBlob = new Blob([new Uint8Array([byte])], { type: 'image/jpeg' });
    photo.thumb = { blob: thumbBlob, mime: 'image/jpeg', width: 2, height: 1, bytes: thumbBlob.size };
  }
  return photo;
}

let clock = Date.UTC(2026, 0, 1);
export function make(overrides = {}) {
  clock += 1000; // ทุกชิ้นสร้างห่างกัน 1 วินาที → ลำดับชัดเจน
  const at = new Date(clock);
  return createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี', ...overrides }, { now: () => at });
}

const bytesOf = async (blob) => Array.from(new Uint8Array(await blob.arrayBuffer()));

/** @type {{ name: string, run: (ctx: any) => Promise<void> }[]} */
export const storageContractCases = [
  {
    name: 'เริ่มต้นว่าง',
    async run({ assert, create }) {
      const storage = await create();
      assert.deepEqual(await storage.gifts.list(), []);
      assert.deepEqual(await storage.gifts.listUnreadable(), []);
      assert.equal(await storage.gifts.get('nope'), null);
      assert.equal(await storage.assets.get('nope'), null);
    }
  },
  {
    name: 'save → get ได้ของเดิม และเป็นสำเนา (แก้แล้วไม่กระทบที่เก็บ)',
    async run({ assert, create }) {
      const storage = await create();
      const { gift } = make();
      const saved = await storage.gifts.save(gift);
      assert.deepEqual(saved, gift);

      const loaded = await storage.gifts.get(gift.id);
      assert.deepEqual(loaded, gift);
      loaded.recipient.name = 'แก้แล้ว';
      gift.sender.name = 'แก้ต้นทาง';
      const again = await storage.gifts.get(gift.id);
      assert.equal(again.recipient.name, 'มายด์');
      assert.equal(again.sender.name, 'ปั๊ม');
    }
  },
  {
    name: 'list คืนสรุป เรียงใหม่สุดก่อน',
    async run({ assert, create }) {
      const storage = await create();
      const first = make({ recipientName: 'หนึ่ง' });
      const second = make({ recipientName: 'สอง', photo: photoInput() });
      const third = make({ recipientName: 'สาม' });
      await storage.gifts.save(second.gift, second.assets);
      await storage.gifts.save(first.gift);
      await storage.gifts.save(third.gift);

      const list = await storage.gifts.list();
      assert.deepEqual(list.map((g) => g.recipientName), ['สาม', 'สอง', 'หนึ่ง']);
      assert.deepEqual(Object.keys(list[1]).sort(), ['balloonColors', 'balloonCount', 'createdAt', 'envelopeId', 'hero', 'id', 'messageText', 'openAt', 'photoAssetId', 'photoCount', 'productId', 'recipientName', 'senderName', 'theme', 'thumbAssetId']);
      assert.equal(list[1].photoAssetId, second.assets[0].id);
      assert.equal(list[1].thumbAssetId, null);
      assert.equal(list[0].photoAssetId, null);
      assert.equal(list[0].messageText, 'สวัสดี');
    }
  },
  {
    name: 'save พร้อม asset → assets.get ได้ Blob เดิม',
    async run({ assert, create }) {
      const storage = await create();
      const { gift, assets } = make({ photo: photoInput(7) });
      await storage.gifts.save(gift, assets);
      const asset = await storage.assets.get(assets[0].id);
      assert.equal(asset.giftId, gift.id);
      assert.equal(asset.width, 4);
      assert.ok(asset.blob instanceof Blob);
      assert.deepEqual(await bytesOf(asset.blob), [7, 7, 7]);
    }
  },
  {
    name: 'รูปย่อ: เก็บเป็น asset แยก + summary ชี้รูปย่อ',
    async run({ assert, create }) {
      const storage = await create();
      const { gift, assets } = make({ photo: photoInput(5, { thumb: true }) });
      assert.equal(assets.length, 2);
      await storage.gifts.save(gift, assets);
      const [summary] = await storage.gifts.list();
      const block = gift.blocks.find((b) => b.type === 'photo');
      assert.equal(summary.photoAssetId, block.assetId);
      assert.equal(summary.thumbAssetId, block.thumbAssetId);
      const thumb = await storage.assets.get(block.thumbAssetId);
      assert.equal(thumb.giftId, gift.id);
      assert.equal(thumb.width, 2);
      assert.deepEqual(await bytesOf(thumb.blob), [5]);
      assert.equal((await storage.gifts.get(gift.id)).blocks.find((b) => b.type === 'photo').thumbAssetId, block.thumbAssetId);
    }
  },
  {
    name: 'รูปย่อที่ block อ้างแต่ไม่ได้ส่งมา → gift/invalid และไม่มีอะไรถูกเขียน',
    async run({ assert, create }) {
      const storage = await create();
      const { gift, assets } = make({ photo: photoInput(1, { thumb: true }) });
      await assert.rejects(storage.gifts.save(gift, [assets[0]]), { name: 'AppError', code: 'gift/invalid' });
      assert.equal(await storage.gifts.get(gift.id), null);
      assert.equal(await storage.assets.get(assets[0].id), null);
    }
  },
  {
    name: 'remove ลบของขวัญและ asset ทั้งหมดของมัน (รวมรูปย่อ) โดยไม่แตะของชิ้นอื่น',
    async run({ assert, create }) {
      const storage = await create();
      const a = make({ photo: photoInput(1, { thumb: true }) });
      const b = make({ photo: photoInput(2, { thumb: true }) });
      await storage.gifts.save(a.gift, a.assets);
      await storage.gifts.save(b.gift, b.assets);

      await storage.gifts.remove(a.gift.id);
      assert.equal(await storage.gifts.get(a.gift.id), null);
      assert.equal(await storage.assets.get(a.assets[0].id), null, 'รูปเต็มต้องหายตามของขวัญ');
      assert.equal(await storage.assets.get(a.assets[1].id), null, 'รูปย่อต้องหายตามของขวัญ');
      assert.ok(await storage.gifts.get(b.gift.id));
      assert.ok(await storage.assets.get(b.assets[0].id));
      assert.ok(await storage.assets.get(b.assets[1].id));
      assert.deepEqual((await storage.gifts.list()).map((g) => g.id), [b.gift.id]);
    }
  },
  {
    name: 'remove id ที่ไม่มี → ไม่ error',
    async run({ create }) {
      const storage = await create();
      await storage.gifts.remove('nope');
      await storage.gifts.remove(undefined);
    }
  },
  {
    name: 'save ของที่ไม่ผ่าน validate → AppError gift/invalid และไม่มีอะไรถูกเขียน',
    async run({ assert, create }) {
      const storage = await create();
      const { gift } = make();
      await assert.rejects(storage.gifts.save({ ...gift, sender: { name: '' } }), { name: 'AppError', code: 'gift/invalid' });
      await assert.rejects(storage.gifts.save(null), { name: 'AppError', code: 'gift/invalid' });
      assert.deepEqual(await storage.gifts.list(), []);
    }
  },
  {
    name: 'photo block ที่ไม่มี asset → gift/invalid และไม่มีอะไรถูกเขียน',
    async run({ assert, create }) {
      const storage = await create();
      const { gift } = make({ photo: photoInput() });
      await assert.rejects(storage.gifts.save(gift, []), { name: 'AppError', code: 'gift/invalid' });
      assert.equal(await storage.gifts.get(gift.id), null);
    }
  },
  {
    name: 'asset ของของขวัญอื่น หรือไม่มี block อ้างถึง → gift/invalid',
    async run({ assert, create }) {
      const storage = await create();
      const withPhoto = make({ photo: photoInput() });
      const plain = make();
      await assert.rejects(storage.gifts.save(plain.gift, withPhoto.assets), { name: 'AppError', code: 'gift/invalid' });
      assert.equal(await storage.assets.get(withPhoto.assets[0].id), null);
    }
  },
  {
    name: 'save ทับ: ใช้ asset เดิมต่อได้ และ asset ที่ไม่มี block อ้างถึงแล้วถูกลบ (รวมรูปย่อ)',
    async run({ assert, create }) {
      const storage = await create();
      const { gift, assets } = make({ photo: photoInput(1, { thumb: true }) });
      await storage.gifts.save(gift, assets);

      // แก้ข้อความ ไม่ส่ง asset ซ้ำ → รูปเดิมและรูปย่อยังอยู่
      const edited = { ...gift, blocks: gift.blocks.map((b) => (b.type === 'message' ? { ...b, text: 'แก้แล้ว' } : b)) };
      await storage.gifts.save(edited);
      assert.ok(await storage.assets.get(assets[0].id));
      assert.ok(await storage.assets.get(assets[1].id));
      assert.equal((await storage.gifts.list())[0].messageText, 'แก้แล้ว');
      assert.equal((await storage.gifts.list()).length, 1, 'เขียนทับ ไม่เพิ่มรายการ');

      // เอารูปออก → asset ทั้งสองถูกลบ
      const noPhoto = { ...edited, blocks: edited.blocks.filter((b) => b.type !== 'photo') };
      await storage.gifts.save(noPhoto);
      assert.equal(await storage.assets.get(assets[0].id), null);
      assert.equal(await storage.assets.get(assets[1].id), null);
    }
  },
  {
    name: 'S16 แก้ไข: คง id/createdAt, เปลี่ยนรูป → asset เดิม (รวมรูปย่อ) หาย, เอารูปออก → หาย, field ที่ไม่รู้จักยังอยู่',
    async run({ assert, create }) {
      const storage = await create();
      const other = make({ photo: photoInput(8, { thumb: true }) });
      const created = make({ photo: photoInput(1, { thumb: true }) });
      await storage.gifts.save(other.gift, other.assets);
      await storage.gifts.save({ ...created.gift, futureTop: { keep: true } }, created.assets);

      const loaded = await storage.gifts.get(created.gift.id);
      const later = () => new Date(Date.parse(loaded.updatedAt) + 60000);
      const replaced = editGift(loaded, { ...giftToInput(loaded), recipientName: 'แม่', photos: [{ image: photoInput(2, { thumb: true }) }] }, { now: later });
      await storage.gifts.save(replaced.gift, replaced.assets);
      for (const old of created.assets) assert.equal(await storage.assets.get(old.id), null, 'asset เดิมต้องหาย: ' + old.id);
      for (const next of replaced.assets) assert.deepEqual(await bytesOf((await storage.assets.get(next.id)).blob), next.blob.size === 3 ? [2, 2, 2] : [2]);

      const again = await storage.gifts.get(created.gift.id);
      assert.equal(again.id, created.gift.id);
      assert.equal(again.createdAt, created.gift.createdAt);
      assert.ok(again.updatedAt !== created.gift.updatedAt, 'updatedAt ต้องเปลี่ยน');
      assert.equal(again.recipient.name, 'แม่');
      assert.deepEqual(again.futureTop, { keep: true });
      assert.equal((await storage.gifts.list()).length, 2, 'เขียนทับ ไม่เพิ่มรายการ');

      const removed = editGift(again, { ...giftToInput(again), photos: [] }, { now: later });
      await storage.gifts.save(removed.gift, removed.assets);
      for (const next of replaced.assets) assert.equal(await storage.assets.get(next.id), null);
      for (const keep of other.assets) assert.ok(await storage.assets.get(keep.id), 'asset ของชิ้นอื่นไม่ถูกแตะ');
    }
  },
  {
    name: 'S17 ของที่ไม่มีในแคตตาล็อกนี้ (ดอกไม้ / ซอง): แก้ส่วนอื่นแล้วบันทึก → ค่าเดิมยังอยู่ทุกตัวอักษร / ค่าใหม่ที่ไม่รู้จักยังถูกปฏิเสธ',
    async run({ assert, createWithRaw }) {
      const base = make();
      const flower = { id: 'f1', type: 'product', productId: 'galaxy-rose', futureGlow: true };
      const raw = { ...base.gift, packaging: { type: 'envelope', envelopeId: 'env-galaxy', foil: 'gold' }, blocks: [flower, ...base.gift.blocks] };
      const storage = await createWithRaw({ gifts: [raw] });
      const loaded = await storage.gifts.get(raw.id);
      const { gift } = editGift(loaded, { ...giftToInput(loaded), recipientName: 'แม่' }, { now: () => new Date(Date.parse(raw.updatedAt) + 60000) });
      await storage.gifts.save(gift);
      const again = await storage.gifts.get(raw.id);
      assert.equal(again.recipient.name, 'แม่');
      assert.deepEqual(again.blocks[0], flower);
      assert.deepEqual(again.packaging, raw.packaging);
      const changed = { ...gift, blocks: [{ ...flower, productId: 'galaxy-rose-2' }, ...gift.blocks.slice(1)] };
      await assert.rejects(storage.gifts.save(changed), { name: 'AppError', code: 'gift/invalid' });
      assert.deepEqual((await storage.gifts.get(raw.id)).blocks[0], flower, 'บันทึกไม่ผ่าน = ไม่มีอะไรถูกเขียน');
    }
  },  {
    name: 'D1 record ที่เก็บอยู่มาจาก schema ใหม่กว่า → เขียนทับไม่ได้ (gift/newer) และไม่มีอะไรถูกเขียน (เช่น แท็บเก่าหลังอัปเดตเว็บ)',
    async run({ assert, createWithRaw }) {
      const { gift } = make({ recipientName: 'เดิม' });
      const newer = { ...gift, schemaVersion: SCHEMA_VERSION + 1, futureOnly: { keep: true } };
      const storage = await createWithRaw({ gifts: [newer] });
      await assert.rejects(storage.gifts.save({ ...gift, recipient: { name: 'แท็บเก่า' } }), { name: 'AppError', code: 'gift/newer' });
      const [left] = await storage.gifts.listUnreadable();
      assert.equal(left.reason, 'newer');
      assert.equal(left.recipientName, 'เดิม', 'record ใหม่กว่ายังอยู่ครบ');
    }
  },
  {
    name: 'get คืนข้อมูลที่ normalize แล้ว: theme ไม่รู้จัก → ธีมเริ่มต้น, block ไม่รู้จักยังอยู่',
    async run({ assert, create }) {
      const storage = await create();
      const { gift } = make();
      const future = { ...gift, theme: 'neon', blocks: [...gift.blocks, { id: 'f1', type: 'flower', kind: 'rose' }] };
      await storage.gifts.save(future);
      const loaded = await storage.gifts.get(gift.id);
      assert.equal(loaded.theme, 'warm');
      assert.deepEqual(loaded.blocks.map((b) => b.type), ['message', 'flower']);
    }
  },
  {
    name: 'รายการที่อ่านไม่ได้: ไม่อยู่ใน list แต่อยู่ใน listUnreadable พร้อมเหตุผล และลบได้ (asset หายตาม)',
    localOnly: true,
    async run({ assert, createWithRaw }) {
      const good = make({ recipientName: 'ปกติ' });
      const newer = { ...make({ recipientName: 'อนาคต' }).gift, schemaVersion: SCHEMA_VERSION + 1, id: 'raw-newer' };
      const broken = { schemaVersion: SCHEMA_VERSION, id: 'raw-broken', recipient: 'ไม่ใช่ object' };
      const brokenAsset = {
        id: 'raw-broken:asset', giftId: 'raw-broken', kind: 'image', mime: 'image/jpeg',
        width: 1, height: 1, bytes: 1, createdAt: new Date(0).toISOString(), blob: new Blob([new Uint8Array([9])], { type: 'image/jpeg' })
      };
      const storage = await createWithRaw({ gifts: [good.gift, newer, broken], assets: [brokenAsset] });

      assert.deepEqual((await storage.gifts.list()).map((g) => g.recipientName), ['ปกติ']);
      const unreadable = (await storage.gifts.listUnreadable()).sort((a, b) => (a.id < b.id ? -1 : 1));
      assert.deepEqual(unreadable, [
        { id: 'raw-broken', reason: 'damaged', recipientName: null },
        { id: 'raw-newer', reason: 'newer', recipientName: 'อนาคต' }
      ]);
      assert.equal(await storage.gifts.get('raw-newer'), null);

      await storage.gifts.remove('raw-broken');
      assert.deepEqual((await storage.gifts.listUnreadable()).map((r) => r.id), ['raw-newer']);
      assert.equal(await storage.assets.get('raw-broken:asset'), null, 'asset ของรายการที่ลบต้องหายตาม');
      assert.equal((await storage.gifts.list()).length, 1, 'ของขวัญปกติไม่ถูกแตะ');
    }
  },
  {
    name: 'D2 รายการที่อ่านไม่ได้ (id แบบ uuid เหมือนบน server): ไม่อยู่ใน list แต่อยู่ใน listUnreadable และลบได้ (asset หายตาม)',
    async run({ assert, createWithRaw }) {
      const good = make({ recipientName: 'ปกติ' });
      const newer = { ...make({ recipientName: 'อนาคต' }).gift, schemaVersion: SCHEMA_VERSION + 1 };
      const broken = { schemaVersion: SCHEMA_VERSION, id: make().gift.id, recipient: 'ไม่ใช่ object' };
      const blob = new Blob([new Uint8Array([9])], { type: 'image/jpeg' });
      const brokenAsset = {
        id: make().gift.id, giftId: broken.id, kind: 'image', mime: 'image/jpeg',
        width: 1, height: 1, bytes: blob.size, createdAt: new Date(0).toISOString(), blob
      };
      const storage = await createWithRaw({ gifts: [good.gift, newer, broken], assets: [brokenAsset] });

      assert.deepEqual((await storage.gifts.list()).map((g) => g.recipientName), ['ปกติ']);
      const unreadable = (await storage.gifts.listUnreadable()).sort((a, b) => (a.reason < b.reason ? -1 : 1));
      assert.deepEqual(unreadable, [
        { id: broken.id, reason: 'damaged', recipientName: null },
        { id: newer.id, reason: 'newer', recipientName: 'อนาคต' }
      ]);
      assert.equal(await storage.gifts.get(newer.id), null);

      await storage.gifts.remove(broken.id);
      assert.deepEqual((await storage.gifts.listUnreadable()).map((r) => r.id), [newer.id]);
      assert.equal(await storage.assets.get(brokenAsset.id), null, 'asset ของรายการที่ลบต้องหายตาม');
      assert.equal((await storage.gifts.list()).length, 1, 'ของขวัญปกติไม่ถูกแตะ');
    }
  }
];
