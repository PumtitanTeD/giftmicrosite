/* S11: การ์ดหลายหน้า + ตอบขอบคุณ — ค่าใน config ข้อความตามบรีฟ และขอบเขตของ reply (ยังไม่บันทึกอะไร) */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { FEATURES, LIMITS, MOTION } from '../src/config.js';
import { REACTIONS } from '../src/content/reactions.js';
import { t } from '../src/i18n/th.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

describe('config', () => {
  it('FEATURES.reply ปิดอยู่จนถึงเฟส D4 และแก้ตอนรันไม่ได้', () => {
    assert.equal(FEATURES.reply, false);
    assert.ok(Object.isFrozen(FEATURES));
  });

  it('เปลี่ยนหน้า 320ms / การ์ดสูงสุด 5 หน้า หน้าละ 500 / ข้อความตอบกลับ ≤ 200', () => {
    assert.equal(MOTION.pageTurnMs, 320);
    assert.deepEqual(LIMITS.messagePages, { min: 1, max: 5 });
    assert.equal(LIMITS.messageText, 500);
    assert.equal(LIMITS.replyText, 200);
  });
});

describe('ข้อความตามบรีฟ S11', () => {
  it('ฝั่งผู้สร้าง', () => {
    assert.equal(t('create.addPage'), '+ เพิ่มหน้า');
    assert.equal(t('create.pageLabel', { n: 2 }), 'หน้า 2');
    assert.equal(t('create.removePage'), 'ลบหน้านี้');
    assert.equal(t('create.confirmRemovePage'), 'ลบหน้านี้พร้อมข้อความใช่ไหม');
    assert.equal(t('create.pagesMax', { max: 5 }), 'การ์ดมีได้สูงสุด 5 หน้า');
  });

  it('ฝั่งผู้รับ', () => {
    assert.equal(t('gift.pagePrev'), 'หน้าก่อนหน้า');
    assert.equal(t('gift.pageNext'), 'หน้าถัดไป');
    assert.equal(t('gift.pageStatus', { n: 2, total: 3 }), 'หน้า 2 จาก 3');
    assert.equal(t('gift.pagePosition', { n: 2, total: 3 }), '2/3');
    assert.equal(t('gift.swipeHint'), 'ปัดเพื่ออ่านหน้าถัดไป');
  });

  it('ตอบขอบคุณ: chip 4 อันตามลำดับ + ข้อความ sheet', () => {
    assert.deepEqual(REACTIONS.map((id) => t(`reply.reaction.${id}`)), ['❤️ ขอบคุณมาก', '🥹 ซึ้งใจมาก', '😊 ชอบมาก', '🤗 คิดถึงเหมือนกัน']);
    assert.ok(Object.isFrozen(REACTIONS));
    assert.equal(t('reply.open'), 'ส่งคำขอบคุณกลับ');
    assert.equal(t('reply.soon'), 'เร็วๆ นี้');
    assert.equal(t('reply.title', { from: 'ปั๊ม' }), 'ตอบกลับ ปั๊ม');
    assert.equal(t('reply.textPlaceholder'), 'อยากบอกอะไรเพิ่มไหม (ไม่ใส่ก็ได้)');
    assert.equal(t('reply.send'), 'ส่งคำตอบ');
    assert.equal(t('reply.disabledNote'), 'ปุ่มนี้จะใช้ได้จริงเมื่อเปิดระบบส่งลิงก์');
  });
});

describe('ขอบเขต', () => {
  it('reply-sheet ไม่แตะ storage (ยังไม่บันทึกอะไรลงเครื่อง) และส่งได้เฉพาะเมื่อเปิดฟีเจอร์', () => {
    const code = source('src/ui/components/reply-sheet.js');
    assert.doesNotMatch(code, /storage|indexedDB|localStorage|\.save\(/);
    assert.match(code, /enabled = FEATURES\.reply/);
  });

  it('หน้าสร้างบันทึกข้อความผ่าน createGift({ messagePages }) / หน้าผู้รับอ่านผ่าน messagePages()', () => {
    assert.match(source('src/ui/components/gift-form.js'), /messagePages: pageValues/); // ฟอร์มของหน้าสร้าง/แก้ไข (S16)
    assert.doesNotMatch(source('src/ui/components/gift-form.js'), /messageText:/);
    const content = source('src/ui/components/gift-content.js');
    assert.match(content, /messagePages\(/);
    assert.doesNotMatch(content, /block\.(text|pages)\b/);
  });
});
