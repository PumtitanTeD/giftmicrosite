/* D1 vendor/supabase: ไฟล์ตรงกับ sha256 ใน README / มี license / ผ่าน CSP (ไม่มี eval) / เวอร์ชันตรงกับ Edge Function */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'vendor/supabase');
const readme = readFileSync(path.join(DIR, 'README.md'), 'utf8');
const bundle = readFileSync(path.join(DIR, 'supabase.mjs'));

describe('vendor/supabase', () => {
  it('sha256 ของ supabase.mjs ตรงกับ README', () => {
    const documented = /sha256 \| `([0-9a-f]{64})`/.exec(readme);
    assert.ok(documented, 'README ต้องมีแถว sha256');
    assert.equal(createHash('sha256').update(bundle).digest('hex'), documented[1]);
  });

  it('README บอกเวอร์ชัน ที่มา และ license / มีไฟล์ license ครบ', () => {
    const version = /เวอร์ชัน \| \*\*(\d+\.\d+\.\d+)\*\*/.exec(readme);
    assert.ok(version);
    assert.match(readme, /npm registry/);
    const licenses = readdirSync(path.join(DIR, 'licenses'));
    assert.ok(licenses.includes('supabase-supabase-js.LICENSE'));
    assert.ok(licenses.length >= 6);
    for (const file of ['open-gift', 'send-reply']) {
      const source = readFileSync(path.join(ROOT, `supabase/functions/${file}/index.ts`), 'utf8');
      assert.match(source, new RegExp(`npm:@supabase/supabase-js@${version[1].replace(/\./g, '\\.')}'`), 'เวอร์ชันใน Edge Function = เวอร์ชันที่ vendor: ' + file);
    }
  });

  it('ผ่าน CSP script-src self: ไม่มี eval / new Function / import ภายนอก', () => {
    const text = bundle.toString('utf8');
    assert.doesNotMatch(text, /new Function\(|[^\w.]eval\(/);
    assert.doesNotMatch(text, /\bimport\s*\(\s*["'`]/);
    assert.doesNotMatch(text, /(^|[;}\s])import[^;]*?from\s*["'][^"']+["']/);
  });

  it('เป็น ES module ที่ export createClient และสร้าง client ได้ (ไม่ต่อ network)', async () => {
    const mod = await import(pathToFileURL(path.join(DIR, 'supabase.mjs')).href);
    assert.equal(typeof mod.createClient, 'function');
    const client = mod.createClient('https://example.supabase.co', 'sb_publishable_test', { auth: { persistSession: false, autoRefreshToken: false } });
    assert.equal(typeof client.from, 'function');
    assert.equal(typeof client.storage.from, 'function');
  });
});
