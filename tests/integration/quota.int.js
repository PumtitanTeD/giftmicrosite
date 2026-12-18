/* D2 integration: เพดานต่อผู้ใช้ + ขนาดไฟล์จริง บน Supabase dev
 * - ของขวัญชิ้นที่ 51 ถูกปฏิเสธ (ทั้งทีละชิ้นและ insert ทีเดียว 51 ชิ้น)
 * - รูปที่ทำให้รวมเกิน 50MB ถูกปฏิเสธ — ทั้งชั้นแถว (quota/bytes) และชั้นอัปโหลด (policy นับขนาดจริงใน storage)
 *   bytes ในแถวต้องตรงกับไฟล์จริงแล้ว (D2) จึงต้องอัปโหลดจริง ~52MB ต่อรอบ
 * - แถวที่แจ้งขนาด/ชนิดไม่ตรงไฟล์ หรือไม่มีไฟล์ → asset/mismatch / ผ่าน adapter = cloud/failed และไม่มีอะไรค้าง
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import { QUOTA } from '../../src/config.js';
import {
  BUCKET, admin, createUser, deleteUser, imageBlob, leftovers, must, newGift, photoInput, removeFiles, sweepTestUsers, userFiles
} from './helpers.js';

let A;
let B;

before(async () => {
  await sweepTestUsers();
  A = await createUser('quotaa');
  B = await createUser('quotab');
});

after(async () => {
  for (const user of [A, B]) if (user) await deleteUser(user.id);
  assert.deepEqual(await leftovers([A, B].filter(Boolean).map((u) => u.id)), []);
});

const giftRow = (gift) => ({ id: gift.id, schema_version: gift.schemaVersion, doc: gift });
const countGifts = async (user) => (await must(admin().from('gifts').select('id').eq('owner_id', user.id), 'count')).length;

/** อัปโหลดไฟล์ size byte แล้วเขียนแถว asset ด้วย client ของผู้ใช้ → { path, upload, row } (error ของแต่ละขั้น) */
async function addAsset(user, giftId, size, { bytes = size, mime = 'image/jpeg', fileMime = mime } = {}) {
  const id = randomUUID();
  const path = `${user.id}/${giftId}/${id}`;
  const upload = await user.client.storage.from(BUCKET).upload(path, imageBlob(size, fileMime), { contentType: fileMime, upsert: false });
  const row = upload.error ? null : await user.client.from('gift_assets').insert({ id, gift_id: giftId, kind: 'photo', storage_path: path, bytes, mime });
  return { path, upload: upload.error, row: row ? row.error : null };
}

describe('เพดานจำนวนของขวัญ', () => {
  it(`insert ทีเดียว ${QUOTA.giftsPerUser + 1} ชิ้น → ถูกปฏิเสธทั้งก้อน (quota/gifts)`, async () => {
    const rows = Array.from({ length: QUOTA.giftsPerUser + 1 }, () => giftRow(newGift().gift));
    const { error } = await B.client.from('gifts').insert(rows);
    assert.ok(error);
    assert.match(error.message, /quota\/gifts/);
    assert.equal(await countGifts(B), 0);
  });

  it(`ครบ ${QUOTA.giftsPerUser} ชิ้นแล้ว ชิ้นที่ ${QUOTA.giftsPerUser + 1} ถูกปฏิเสธ — ผ่าน adapter ได้ AppError quota/gifts`, async () => {
    const rows = Array.from({ length: QUOTA.giftsPerUser - 1 }, () => giftRow(newGift().gift));
    await must(B.client.from('gifts').insert(rows), 'insert 49');
    await B.storage.gifts.save(newGift().gift); // ชิ้นที่ 50 ผ่าน adapter
    assert.equal(await countGifts(B), QUOTA.giftsPerUser);
    await assert.rejects(B.storage.gifts.save(newGift().gift), { name: 'AppError', code: 'quota/gifts' });
    const direct = await B.client.from('gifts').insert(giftRow(newGift().gift));
    assert.match(direct.error.message, /quota\/gifts/);
    assert.equal(await countGifts(B), QUOTA.giftsPerUser);
  });
});

describe('ขนาดไฟล์ต้องตรงกับของจริง (asset/mismatch)', () => {
  let giftId;
  before(async () => {
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    giftId = gift.id;
  });

  it('แถวแจ้งขนาดเล็กกว่าไฟล์จริง / ใหญ่กว่า / ชนิดไม่ตรง / ไม่มีไฟล์ → ปฏิเสธ และไม่มีแถว', async () => {
    for (const [label, opts] of [['เล็กกว่า', { bytes: 10 }], ['ใหญ่กว่า', { bytes: 5000 }], ['ชนิดไม่ตรง', { mime: 'image/jpeg', fileMime: 'image/png' }]]) {
      const res = await addAsset(A, giftId, 1000, opts);
      assert.equal(res.upload, null, label);
      assert.ok(res.row, label);
      assert.match(res.row.message, /asset\/mismatch/, label);
    }
    const id = randomUUID();
    const ghost = await A.client.from('gift_assets').insert({ id, gift_id: giftId, kind: 'photo', storage_path: `${A.id}/${giftId}/${id}`, bytes: 1000, mime: 'image/jpeg' });
    assert.match(ghost.error.message, /asset\/mismatch/, 'ไม่มีไฟล์');
    assert.equal((await must(admin().from('gift_assets').select('id').eq('gift_id', giftId), 'rows')).length, 0);
    // ไฟล์ที่อัปโหลดแล้วแต่ไม่มีแถว = ไฟล์ค้าง (cleanup-assets เก็บ — tests/integration/cleanup.int.js) / ที่นี่ลบเอง
    await removeFiles(await userFiles(A.id));
  });

  it('ผ่าน adapter: รูปย่อแจ้งขนาดเกินจริง → cloud/failed / ของขวัญใหม่ แถว และไฟล์ที่อัปโหลดแล้วถูกลบหมด', async () => {
    const { gift, assets } = newGift({ photo: photoInput() });
    const lying = assets.map((a, i) => (i === 1 ? { ...a, bytes: a.bytes + 1000 } : a));
    await assert.rejects(A.storage.gifts.save(gift, lying), { name: 'AppError', code: 'cloud/failed' });
    assert.equal(await A.storage.gifts.get(gift.id), null);
    assert.deepEqual(await userFiles(A.id), []);
  });
});

describe('เพดานขนาดรูปรวม 50MB', () => {
  const FILE = 2_000_000; // < file_size_limit ของ bucket (2 MiB)
  const FULL = 26;        // 26 × 2,000,000 = 52,000,000 / เพดาน 52,428,800
  let giftId;

  before(async () => {
    await removeAll(A);
    const { gift } = newGift();
    await A.storage.gifts.save(gift);
    giftId = gift.id;
    for (let i = 0; i < FULL; i += 4) {
      const batch = await Promise.all(Array.from({ length: Math.min(4, FULL - i) }, () => addAsset(A, giftId, FILE)));
      for (const res of batch) assert.deepEqual([res.upload, res.row], [null, null]);
    }
  });

  it('รูปที่ทำให้รวมเกินเพดาน → แถวถูกปฏิเสธ quota/bytes (ไฟล์ขึ้นได้เพราะยังไม่เต็ม — เป็นไฟล์ค้าง)', async () => {
    const used = FULL * FILE;
    const fits = await addAsset(A, giftId, 400_000);
    assert.deepEqual([fits.upload, fits.row], [null, null], 'ยังไม่เกิน');
    const over = await addAsset(A, giftId, QUOTA.assetBytesPerUser - used - 400_000 + 1);
    assert.equal(over.upload, null);
    assert.match(over.row.message, /quota\/bytes/);
    await removeFiles([over.path]);
  });

  it('เต็มพอดีเพดาน → อัปโหลดไฟล์ถัดไปไม่ได้เลย (policy นับขนาดจริงใน storage)', async () => {
    const used = FULL * FILE + 400_000;
    const exact = await addAsset(A, giftId, QUOTA.assetBytesPerUser - used);
    assert.deepEqual([exact.upload, exact.row], [null, null], 'เต็มพอดี (ไม่เกิน) ยังได้');
    const next = await addAsset(A, giftId, 10);
    assert.ok(next.upload, 'อัปโหลดถูกปฏิเสธ');
    const { data } = await admin().from('gift_assets').select('bytes').eq('owner_id', A.id);
    assert.equal(data.reduce((sum, r) => sum + Number(r.bytes), 0), QUOTA.assetBytesPerUser);
  });

  it('ผ่าน adapter ตอนเต็ม → AppError quota/bytes และของขวัญใหม่ไม่ค้าง', async () => {
    const { gift, assets } = newGift({ photo: photoInput() });
    await assert.rejects(A.storage.gifts.save(gift, assets), { name: 'AppError', code: 'quota/bytes' });
    assert.equal(await A.storage.gifts.get(gift.id), null);
  });
});

async function removeAll(user) {
  await removeFiles(await userFiles(user.id));
  await must(admin().from('gifts').delete().eq('owner_id', user.id), 'delete gifts');
}
