import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ErrorCode } from '../src/core/errors.js';
import { has, keys, t } from '../src/i18n/th.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe('i18n', () => {
  it('แทนค่าตัวแปร {ชื่อ}', () => {
    assert.equal(t('home.count', { count: 3 }), '3 ชิ้น');
    assert.equal(t('unwrap.buttonLabel', { to: 'มายด์', from: 'ปั๊ม' }), 'แกะของขวัญถึง มายด์ จาก ปั๊ม');
  });

  it('ค่าที่ผู้ใช้กรอกไม่ถูกตีความเป็นตัวแปรซ้ำ', () => {
    assert.equal(t('unwrap.buttonLabel', { to: '{from}', from: 'ปั๊ม' }), 'แกะของขวัญถึง {from} จาก ปั๊ม');
  });

  it('ไม่ส่งค่าตัวแปร → คงรูป {ชื่อ} / ไม่มี key → คืน key', () => {
    assert.equal(t('home.count'), '{count} ชิ้น');
    assert.equal(t('no.such.key'), 'no.such.key');
    assert.equal(has('no.such.key'), false);
  });

  it('error code ทุกตัวที่อาจถึงผู้ใช้ มีข้อความไทย', () => {
    const internalOnly = new Set([ErrorCode.MigrateInvalid]); // ไม่เคยแสดงใน UI
    for (const code of Object.values(ErrorCode)) {
      if (internalOnly.has(code)) continue;
      assert.ok(has('error.' + code), 'ขาดข้อความของ error.' + code);
    }
    assert.ok(has('error.unknown'));
  });

  it('ข้อความ error ไม่มีคำอังกฤษดิบ (ยกเว้นชื่อชนิดไฟล์ หน่วย และชื่อเบราว์เซอร์)', () => {
    for (const key of keys().filter((k) => k.startsWith('error.'))) {
      // ค่าตัวแปรชุดเดียวกับที่ errorText() ส่ง (D1: maxGifts / quotaMb ของเพดาน cloud / D4: maxReplies) — ต้องไม่เหลือ {ตัวแปร}
      const text = t(key, { maxMb: 25, maxGifts: 50, quotaMb: 50, maxReplies: 5 }).replace(/JPG|PNG|MB|Chrome/g, '');
      assert.doesNotMatch(text, /[A-Za-z]{3,}/, key);
      assert.doesNotMatch(text, /[{}]/, key);
    }
  });

  it('key ที่โค้ดเรียกด้วย t(\'...\') มีอยู่จริงทุกตัว', () => {
    const missing = [];
    for (const file of walk(SRC).filter((f) => f.endsWith('.js'))) {
      const source = readFileSync(file, 'utf8');
      // เฉพาะ key ที่เขียนเต็ม — key ที่ต่อ string (เช่น 'field.' + ...) ตรวจด้วย has() ในโค้ดอยู่แล้ว
      for (const match of source.matchAll(/\bt\(\s*'([^']+)'\s*[,)]/g)) {
        if (!has(match[1])) missing.push(path.relative(SRC, file) + ': ' + match[1]);
      }
    }
    assert.deepEqual(missing, []);
  });
});
