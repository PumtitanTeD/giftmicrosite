/* prod-bootstrap.mjs — รวม migration ทั้งหมดเป็นไฟล์เดียวให้ปั๊มรันเองใน SQL Editor ของ prod (D5 ส่วน B)
 *
 *   node scripts/prod-bootstrap.mjs   → supabase/prod-bootstrap.sql
 *
 * - เหตุผล: apply_migration ผ่าน MCP ถูกปฏิเสธทุกครั้ง (DECISIONS ข้อ 47) — ปั๊มอนุมัติให้รันไฟล์รวมเองแทน
 * - เนื้อหา = supabase/migrations/*.sql ทุกไฟล์ตามลำดับ (ไม่แก้สักตัวอักษร) + บันทึกลง supabase_migrations.schema_migrations
 *   ด้วย version เดียวกับ dev → list_migrations ของ prod เห็นเหมือน dev / supabase db push ภายหลังไม่รันซ้ำ
 * - ครอบด้วย begin / commit: พลาดตรงไหน = ย้อนทั้งหมด (prod ว่างเหมือนเดิม) / รันซ้ำบนโปรเจกต์ที่มีตารางแล้ว = พลาดที่ create table แรก ไม่มีอะไรเปลี่ยน
 * - เพิ่ม migration ใหม่ = เพิ่ม version ใน MIGRATION_VERSIONS แล้วรันสคริปต์นี้ใหม่ (tests/supabase-sql.test.js ตรวจว่าไฟล์ตรงกับ migration ปัจจุบัน)
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** version ที่ dev บันทึกไว้ (list_migrations ของ devprojectref0000000) — prod ใช้ค่าเดียวกัน */
export const MIGRATION_VERSIONS = Object.freeze({
  '0001_init': '20261116184911',
  '0002_d2_assets': '20261116185440',
  '0003_d4_shares': '20261117180853',
  '0004_d5_rate_limit': '20261118110000'
});

const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";

/** @param {string} root โฟลเดอร์ของ repo @returns {string} SQL ทั้งไฟล์ (LF) */
export function bootstrapSql(root) {
  const dir = path.join(root, 'supabase/migrations');
  const files = readdirSync(dir).filter((file) => file.endsWith('.sql')).sort();
  const names = files.map((file) => file.replace(/\.sql$/, ''));
  const missing = names.filter((name) => !MIGRATION_VERSIONS[name]);
  if (missing.length) throw new Error('ไม่มี version ของ: ' + missing.join(', ') + ' — เพิ่มใน MIGRATION_VERSIONS');
  const parts = [
    '-- prod-bootstrap.sql — สร้างจาก scripts/prod-bootstrap.mjs (ห้ามแก้ด้วยมือ) / D5 ส่วน B',
    '-- รันครั้งเดียวใน SQL Editor ของ Supabase prod (giftmicrosite-prod) — migration ' + names.join(', '),
    '-- ทั้งไฟล์อยู่ใน transaction เดียว: พลาดตรงไหน = ย้อนทั้งหมด',
    '',
    'begin;',
    ''
  ];
  files.forEach((file, i) => {
    const text = readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
    parts.push('-- ===== ' + file + ' =====', '', text, '');
  });
  parts.push(
    '-- ===== บันทึกว่ารันแล้ว (version เดียวกับ dev) =====',
    '',
    'create schema if not exists supabase_migrations;',
    'create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);',
    'insert into supabase_migrations.schema_migrations (version, name) values',
    names.map((name) => '  (' + quote(MIGRATION_VERSIONS[name]) + ', ' + quote(name) + ')').join(',\n'),
    'on conflict (version) do nothing;',
    '',
    'commit;',
    ''
  );
  return parts.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const out = path.join(root, 'supabase/prod-bootstrap.sql');
  writeFileSync(out, bootstrapSql(root));
  console.log('เขียน ' + path.relative(root, out));
}
