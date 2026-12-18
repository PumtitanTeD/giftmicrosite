/* สัญญาของ storage adapter ใน node — รันกับ memory adapter
 * case ทั้งหมดอยู่ใน tests/shared/storage-contract.js (ชุดเดียวกันรันกับ IndexedDB จริงใน npm run test:browser)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createStorage } from '../src/services/storage/index.js';
import { make, storageContractCases } from './shared/storage-contract.js';

const ADAPTERS = {
  memory: {
    create: async () => createStorage({ adapter: 'memory' }),
    createWithRaw: async (raw) => createStorage({ adapter: 'memory', raw })
  }
};

for (const [name, adapter] of Object.entries(ADAPTERS)) {
  describe(`storage contract: ${name}`, () => {
    for (const testCase of storageContractCases) {
      it(testCase.name, () => testCase.run({ assert, ...adapter }));
    }
  });
}

describe('createStorage', () => {
  it('adapter ที่ไม่รู้จัก → AppError storage/unavailable', () => {
    assert.throws(() => createStorage({ adapter: 'floppy' }), { name: 'AppError', code: 'storage/unavailable' });
  });

  it('indexeddb adapter เมื่อไม่มี IndexedDB → ทุกคำสั่งได้ AppError storage/unavailable (ไม่ใช่ error ดิบ)', async () => {
    const storage = createStorage({ adapter: 'indexeddb', factory: null });
    const { gift } = make();
    await assert.rejects(storage.gifts.list(), { name: 'AppError', code: 'storage/unavailable' });
    await assert.rejects(storage.gifts.listUnreadable(), { name: 'AppError', code: 'storage/unavailable' });
    await assert.rejects(storage.gifts.get('x'), { name: 'AppError', code: 'storage/unavailable' });
    await assert.rejects(storage.gifts.save(gift), { name: 'AppError', code: 'storage/unavailable' });
    await assert.rejects(storage.gifts.remove('x'), { name: 'AppError', code: 'storage/unavailable' });
    await assert.rejects(storage.assets.get('x'), { name: 'AppError', code: 'storage/unavailable' });
  });

  it('indexeddb adapter เมื่อ open โยน error → storage/unavailable', async () => {
    const factory = { open() { throw new Error('SecurityError'); } };
    const storage = createStorage({ adapter: 'indexeddb', factory });
    await assert.rejects(storage.gifts.list(), { name: 'AppError', code: 'storage/unavailable' });
  });
});
