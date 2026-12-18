/* D2 integration: storage contract ชุดเดียวกับ memory / IndexedDB / Supabase จำลอง — รันกับ cloud adapter + Supabase dev จริง
 * ผู้ใช้ทดสอบ 1 คน / ทุก case เริ่มจากที่เก็บว่าง (ลบไฟล์ + แถวของผู้ใช้นี้ด้วย secret key) / record ดิบใส่ด้วย secret key (ข้าม validate ของแอป)
 * ข้าม case ที่ localOnly (id ดิบไม่ใช่ uuid — บน server มีไม่ได้) / case คู่แบบ uuid อยู่ในชุดเดียวกัน
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createCloudStorage } from '../../src/services/storage/cloud.js';
import { storageContractCases } from '../shared/storage-contract.js';
import { BUCKET, admin, createUser, deleteUser, leftovers, must, removeFiles, sweepTestUsers, userFiles } from './helpers.js';

let A;

before(async () => {
  await sweepTestUsers();
  A = await createUser('contract');
});

after(async () => {
  if (A) await deleteUser(A.id);
  assert.deepEqual(await leftovers(A ? [A.id] : []), []);
});

async function wipe() {
  await removeFiles(await userFiles(A.id));
  await must(admin().from('gifts').delete().eq('owner_id', A.id), 'wipe');
}

async function seed({ gifts = [], assets = [] }) {
  for (const doc of gifts) {
    await must(admin().from('gifts').insert({ id: doc.id, owner_id: A.id, schema_version: doc.schemaVersion, doc }), 'seed gift');
  }
  for (const asset of assets) {
    const path = `${A.id}/${asset.giftId}/${asset.id}`;
    await must(admin().storage.from(BUCKET).upload(path, asset.blob, { contentType: asset.mime }), 'seed file');
    await must(admin().from('gift_assets').insert({
      id: asset.id, gift_id: asset.giftId, owner_id: A.id, kind: 'photo', storage_path: path, bytes: asset.bytes, mime: asset.mime, width: asset.width, height: asset.height
    }), 'seed asset');
  }
}

const adapter = {
  create: async () => {
    await wipe();
    return createCloudStorage({ client: A.client });
  },
  createWithRaw: async (raw) => {
    await wipe();
    await seed(raw);
    return createCloudStorage({ client: A.client });
  }
};

describe('storage contract: cloud adapter + Supabase dev จริง', () => {
  for (const testCase of storageContractCases) {
    it(testCase.name, { skip: testCase.localOnly ? 'id ไม่ใช่ uuid — มีบน server ไม่ได้' : false }, () => testCase.run({ assert, ...adapter }));
  }
});
