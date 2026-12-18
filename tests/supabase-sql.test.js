/* supabase/migrations/ — ตรวจแบบอ่านไฟล์ (D1: 0001 / D2: 0002 + ล็อกไฟล์ที่รันแล้ว / D4: 0003)
 * ของจริงบน Supabase dev (RLS / เพดาน / ขนาดไฟล์ / function) test ใน tests/integration/ — npm run test:integration
 * ค่าใน SQL ต้องตรงกับ src/config.js / content (แหล่งเดียวของค่าคือ config — SQL เป็นสำเนาที่ test บังคับให้ตรง)
 * และโครงความปลอดภัยต้องครบ: RLS ทุกตาราง, anon ไม่มีสิทธิ์, RPC เฉพาะ service_role, bucket ส่วนตัว
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CLEANUP, CLOUD, LIMITS, QUOTA, SHARE } from '../src/config.js';
import { REACTIONS } from '../src/content/reactions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL_PATH = path.join(ROOT, 'supabase/migrations/0001_init.sql');
const raw = readFileSync(SQL_PATH, 'utf8');
/** ตัด comment (-- ...) ออกก่อนตรวจ เพื่อไม่ให้คำอธิบายนับเป็นโค้ด */
const sql = raw.replace(/--.*$/gm, '');
const sql2 = readFileSync(path.join(ROOT, 'supabase/migrations/0002_d2_assets.sql'), 'utf8').replace(/--.*$/gm, '');
const allSql = sql + '\n' + sql2;
const TABLES = ['gifts', 'gift_assets', 'shares', 'replies'];
const constant = (name) => {
  const match = new RegExp(`function app\\.${name}\\(\\)[\\s\\S]*?\\$\\$\\s*select\\s+(\\d+)`).exec(allSql);
  assert.ok(match, 'ไม่พบ app.' + name);
  return Number(match[1]);
};
const tableSql = (name) => {
  const match = new RegExp(`create table public\\.${name} \\(([\\s\\S]*?)\\n\\);`).exec(sql);
  assert.ok(match, 'ไม่พบตาราง ' + name);
  return match[1];
};

// ไฟล์ที่รันบน Supabase แล้ว (dev — D2) ห้ามแก้: เปลี่ยน schema = เพิ่มไฟล์ใหม่ต่อท้าย / sha256 ของเนื้อหา (LF)
const APPLIED = {
  '0001_init.sql': '04c32df4937a5f988be3f115de576054635cef70e6a0b657a7f3fb17c6c35cc4',
  '0002_d2_assets.sql': '42c12fa240e8bcd2aabe02306bbcdae49303f7182a8f2355e7b72d21b620b576',
  '0003_d4_shares.sql': 'faefed42db81fee2da44e360b29c39d2d86fcd50eaa4f440d5cc08eb884b011d', // D4 รันบน dev แล้ว
  '0004_d5_rate_limit.sql': '837c13fdf69eb7bb3670bf4a21927dba1d306c7efd7c8afb044a0df9a8da8832' // D5 รันบน dev แล้ว (ปั๊มรันใน SQL Editor)
};

describe('migration: ชื่อไฟล์ + ไฟล์ที่รันแล้วห้ามแก้', () => {
  it('ชื่อ NNNN_ชื่อ.sql เรียงต่อกัน / ไฟล์ที่รันแล้วอยู่ครบ', () => {
    const files = readdirSync(path.join(ROOT, 'supabase/migrations'));
    files.forEach((file, i) => assert.match(file, new RegExp(`^${String(i + 1).padStart(4, '0')}_[a-z0-9_]+\\.sql$`), file));
    for (const file of Object.keys(APPLIED)) assert.ok(files.includes(file), file);
  });

  it('เนื้อหาไฟล์ที่รันแล้วไม่ถูกแก้ (sha256)', () => {
    for (const [file, hash] of Object.entries(APPLIED)) {
      const text = readFileSync(path.join(ROOT, 'supabase/migrations', file), 'utf8').replace(/\r\n/g, '\n');
      assert.equal(createHash('sha256').update(text).digest('hex'), hash, file + ' ถูกแก้หลังรันแล้ว — เพิ่มไฟล์ใหม่แทน');
    }
  });
});

describe('ค่าใน SQL = ค่าใน config', () => {
  it('เพดานต่อผู้ใช้ / กติกาตอบขอบคุณ', () => {
    assert.equal(constant('quota_gifts_per_user'), QUOTA.giftsPerUser);
    assert.equal(constant('quota_asset_bytes_per_user'), QUOTA.assetBytesPerUser);
    assert.equal(constant('reply_max_per_share'), SHARE.replyMax);
    assert.equal(constant('reply_interval_seconds'), SHARE.replyIntervalSeconds);
  });

  it('ลิงก์หมดอายุ / ขนาด hash / ปฏิกิริยา / ความยาวข้อความตอบ / bucket', () => {
    assert.match(tableSql('shares'), new RegExp(`expires_at\\s+timestamptz not null default \\(now\\(\\) \\+ interval '${SHARE.expiresDays} days'\\)`));
    assert.match(tableSql('shares'), new RegExp(`octet_length\\(token_hash\\) = ${SHARE.tokenBytes}`));
    const reactions = /reaction\s+text not null check \(reaction in \(([^)]*)\)\)/.exec(tableSql('replies'));
    assert.deepEqual(reactions[1].split(',').map((s) => s.trim().replace(/'/g, '')), [...REACTIONS]);
    assert.match(tableSql('replies'), new RegExp(`text\\s+varchar\\(${LIMITS.replyText}\\) check \\(text is null or char_length\\(btrim\\(text\\)\\) between 1 and ${LIMITS.replyText}\\)`));
    assert.match(sql, new RegExp(`values \\('${CLOUD.bucket}', '${CLOUD.bucket}', false,`));
  });
});

describe('โครงตาราง (ตามบรีฟ D1)', () => {
  it('gifts / gift_assets / shares / replies มีคอลัมน์และ cascade ตามบรีฟ', () => {
    const gifts = tableSql('gifts');
    for (const col of ['id\\s+uuid primary key', 'owner_id\\s+uuid not null default auth.uid\\(\\) references auth.users \\(id\\) on delete cascade', 'schema_version integer not null', 'doc\\s+jsonb not null', 'created_at', 'updated_at']) assert.match(gifts, new RegExp(col));
    const assets = tableSql('gift_assets');
    for (const col of ['gift_id\\s+uuid not null references public.gifts \\(id\\) on delete cascade', 'owner_id', "kind\\s+text not null check \\(kind in \\('photo', 'thumb'\\)\\)", 'storage_path text not null unique', 'bytes\\s+bigint not null']) assert.match(assets, new RegExp(col));
    const shares = tableSql('shares');
    for (const col of ['gift_id\\s+uuid not null references public.gifts \\(id\\) on delete cascade', 'token_hash\\s+bytea not null unique', 'revoked_at\\s+timestamptz', 'first_opened_at timestamptz', 'open_count\\s+integer not null default 0']) assert.match(shares, new RegExp(col));
    const replies = tableSql('replies');
    for (const col of ['share_id\\s+uuid not null references public.shares \\(id\\) on delete cascade', 'gift_id\\s+uuid not null']) assert.match(replies, new RegExp(col));
    assert.doesNotMatch(sql, /\btoken\s+text\b/, 'ห้ามมีคอลัมน์เก็บ token จริง');
  });

  it('doc ต้องเป็น Gift ของแถวนั้น (id + schemaVersion ตรงกับคอลัมน์) / storage_path = {owner}/{gift}/{asset}', () => {
    assert.match(sql, /constraint gifts_doc_id check \(doc ->> 'id' = id::text\)/);
    assert.match(sql, /constraint gifts_doc_schema check \(doc -> 'schemaVersion' = to_jsonb\(schema_version\)\)/);
    assert.match(sql, /constraint gift_assets_path check \(storage_path = owner_id::text \|\| '\/' \|\| gift_id::text \|\| '\/' \|\| id::text\)/);
  });
});

describe('ความปลอดภัย', () => {
  it('RLS เปิดทุกตาราง', () => {
    for (const table of TABLES) assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security;`), table);
  });

  it('เจ้าของทำได้ทุกอย่างกับ gifts / gift_assets / shares ของตัวเอง (using + with check)', () => {
    for (const table of ['gifts', 'gift_assets', 'shares']) {
      const policy = new RegExp(`create policy \\w+ on public\\.${table} for all to authenticated\\s+using \\(owner_id = \\(select auth\\.uid\\(\\)\\)\\)\\s+with check \\(\\s*owner_id = \\(select auth\\.uid\\(\\)\\)`);
      assert.match(sql, policy, table);
    }
  });

  it('replies: เจ้าของของขวัญอ่านได้อย่างเดียว — ไม่มี policy insert/update/delete และไม่มีสิทธิ์เขียน', () => {
    const policies = [...sql.matchAll(/create policy \w+ on public\.replies for (\w+)/g)].map((m) => m[1]);
    assert.deepEqual(policies, ['select']);
    assert.match(sql, /grant select on public\.replies to authenticated;/);
    assert.doesNotMatch(sql, /grant [^;]*(insert|update|delete)[^;]* on [^;]*public\.replies/);
  });

  it('anon ไม่มีสิทธิ์อะไรเลย: revoke ทุกตาราง / ไม่มี policy หรือ grant ให้ anon', () => {
    assert.match(sql, /revoke all on public\.gifts, public\.gift_assets, public\.shares, public\.replies from anon, authenticated;/);
    assert.doesNotMatch(sql, /\bto anon\b/);
    assert.doesNotMatch(sql, /grant [^;]* to [^;]*\banon\b/);
  });

  it('RPC ของ Edge Function: execute ได้เฉพาะ service_role', () => {
    for (const fn of ['open_share\\(text\\)', 'record_share_open\\(uuid\\)', 'insert_reply\\(uuid, text, text\\)']) {
      assert.match(sql, new RegExp(`revoke execute on function public\\.${fn} from public, anon, authenticated;`), fn);
      assert.match(sql, new RegExp(`grant execute on function public\\.${fn} to service_role;`), fn);
    }
  });

  it('ฟังก์ชัน security definer ทุกตัวตั้ง search_path ว่าง (กัน search_path hijack)', () => {
    const definers = [...allSql.matchAll(/create or replace function ([\w.]+)\([^)]*\)[^$]*?security definer([^$]*?)as \$\$/g)];
    assert.ok(definers.length >= 3);
    for (const [, name, rest] of definers) assert.match(rest, /set search_path = ''/, name);
  });

  it('เพดาน + กัน client เก่าเขียนทับ + เวลาเปิดล็อกกลับไม่ได้ อยู่ใน trigger (ไม่พึ่ง client)', () => {
    assert.match(sql, /create trigger gifts_quota before insert on public\.gifts/);
    assert.match(sql, /create trigger gift_assets_quota before insert or update of bytes, owner_id on public\.gift_assets/);
    assert.match(sql, /create trigger gifts_guard_update before update on public\.gifts/);
    for (const code of ['quota/gifts', 'quota/bytes', 'gift/newer', 'schedule/passed']) assert.match(sql, new RegExp(`message = '${code}'`), code);
  });

  it('storage: bucket ส่วนตัว / policy ตาม folder แรก = auth.uid() / อัปโหลดได้เฉพาะไฟล์ที่มีแถว gift_assets / ไม่มี update', () => {
    assert.match(sql, /insert into storage\.buckets \(id, name, public, file_size_limit, allowed_mime_types\)\s+values \('gift-assets', 'gift-assets', false,/);
    const storagePolicies = [...sql.matchAll(/create policy \w+ on storage\.objects for (\w+) to authenticated/g)].map((m) => m[1]);
    assert.deepEqual(storagePolicies.sort(), ['delete', 'insert', 'select']);
    assert.equal((sql.match(/\(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/g) || []).length, 3);
    assert.match(sql, /exists \(select 1 from public\.gift_assets a where a\.storage_path = storage\.objects\.name/);
  });
});

describe('0002 (D2): ขนาดไฟล์จริง / สิทธิ์อัปโหลด / เก็บกวาด', () => {
  it('ค่าคงที่ = CLEANUP ใน config', () => {
    assert.equal(constant('cleanup_orphan_seconds'), CLEANUP.orphanHours * 3600);
    assert.equal(constant('cleanup_ticket_minutes'), CLEANUP.ticketMinutes);
  });

  it('แถว gift_assets ต้องตรงกับไฟล์จริง: trigger ทำงานก่อนเพดาน (ชื่อเรียงก่อน) และเทียบ size + mimetype ใน storage.objects', () => {
    assert.match(sql2, /create trigger gift_assets_object before insert or update of bytes, mime, storage_path on public\.gift_assets/);
    assert.ok('gift_assets_object' < 'gift_assets_quota', 'Postgres เรียก trigger ชนิดเดียวกันตามลำดับชื่อ');
    assert.match(sql2, /from storage\.objects o\s+where o\.bucket_id = 'gift-assets' and o\.name = new\.storage_path/);
    assert.match(sql2, /v_size is distinct from new\.bytes or v_mime is distinct from new\.mime/);
    assert.match(sql2, /message = 'asset\/mismatch'/);
  });

  it('อัปโหลด: policy เดิมถูกแก้ด้วย alter (ไม่ drop) ให้เรียก app.can_upload_asset ซึ่งนับขนาดจริงเทียบเพดาน / authenticated เท่านั้น', () => {
    assert.match(sql2, /alter policy gift_assets_files_insert on storage\.objects\s+with check \(\s*bucket_id = 'gift-assets'\s+and \(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text\s+and app\.can_upload_asset\(name\)/);
    assert.match(sql2, /< app\.quota_asset_bytes_per_user\(\)/);
    assert.match(sql2, /grant execute on function app\.can_upload_asset\(text\) to authenticated;/);
    assert.doesNotMatch(sql2, /\bdrop\b/i);
    assert.doesNotMatch(sql2, /\bto anon\b/);
  });

  it('RPC ของ cleanup-assets: execute ได้เฉพาะ service_role / ตั๋วใช้ครั้งเดียว (delete ... returning) และมีอายุ', () => {
    for (const fn of ['issue_cleanup_ticket\\(integer, uuid\\)', 'claim_cleanup_ticket\\(uuid\\)', 'list_orphan_assets\\(integer, uuid, integer\\)']) {
      assert.match(sql2, new RegExp(`revoke execute on function public\\.${fn} from public, anon, authenticated;`), fn);
      assert.match(sql2, new RegExp(`grant execute on function public\\.${fn} to service_role;`), fn);
    }
    assert.match(sql2, /delete from app\.cleanup_tickets t\s+where t\.id = p_ticket and t\.created_at > now\(\) - make_interval\(mins => app\.cleanup_ticket_minutes\(\)\)\s+returning/);
    assert.match(sql2, /not exists \(select 1 from public\.gift_assets a where a\.storage_path = o\.name\)/);
  });

  it('cron วันละครั้ง → app.request_cleanup() (URL จาก Vault project_url ไม่ฝังในไฟล์) / index shares.owner_id', () => {
    assert.match(sql2, /select cron\.schedule\('cleanup-assets-daily', '30 19 \* \* \*', 'select app\.request_cleanup\(\)'\);/);
    assert.match(sql2, /from vault\.decrypted_secrets s where s\.name = 'project_url'/);
    assert.doesNotMatch(sql2, /supabase\.co/, 'URL ของโปรเจกต์ต้องไม่อยู่ใน migration (ใช้ได้ทั้ง dev/prod)');
    assert.match(sql2, /create index if not exists shares_owner on public\.shares \(owner_id\);/);
  });
});

describe('0003 (D4): ลิงก์ที่ใช้ได้ครั้งละ 1 ลิงก์ต่อของขวัญ / สิทธิ์ของผู้ส่งต่อแถว share', () => {
  const sql3 = readFileSync(path.join(ROOT, 'supabase/migrations/0003_d4_shares.sql'), 'utf8').replace(/--.*$/gm, '');

  it('ก่อน insert ปิดลิงก์เดิมของของขวัญนั้น (ล็อกต่อของขวัญก่อน) + unique index บางส่วน', () => {
    assert.match(sql3, /create trigger shares_one_active before insert on public\.shares\s+for each row execute function app\.revoke_previous_shares\(\);/);
    assert.match(sql3, /pg_advisory_xact_lock\(hashtextextended\('share:' \|\| new\.gift_id::text, 0\)\)/);
    assert.match(sql3, /set revoked_at = now\(\)\s+where gift_id = new\.gift_id and revoked_at is null;/);
    assert.match(sql3, /create unique index shares_one_active_per_gift on public\.shares \(gift_id\) where revoked_at is null;/);
  });

  it('ปิดแล้วเปิดกลับไม่ได้ / อายุลิงก์ยืดเกิน SHARE.expiresDays วันนับจากสร้างไม่ได้', () => {
    assert.match(sql3, /if old\.revoked_at is not null then\s+new\.revoked_at := old\.revoked_at;/);
    assert.match(sql3, new RegExp(`new\\.expires_at > old\\.created_at \\+ interval '${SHARE.expiresDays} days'`));
  });

  it('ผู้ส่ง insert ได้แค่ gift_id + token_hash / update ได้แค่ revoked_at + expires_at / ไม่มีอะไรให้ anon', () => {
    assert.match(sql3, /revoke insert, update on public\.shares from authenticated;/);
    assert.match(sql3, /grant insert \(gift_id, token_hash\) on public\.shares to authenticated;/);
    assert.match(sql3, /grant update \(revoked_at, expires_at\) on public\.shares to authenticated;/);
    assert.doesNotMatch(sql3, /\bto anon\b|\bdrop\b/i);
    assert.match(sql3, /revoke execute on function app\.revoke_previous_shares\(\), app\.guard_share_update\(\) from public;/);
  });
});

describe('0004 (D5): rate limit ต่อ IP แบบ hash', () => {
  const sql4 = readFileSync(path.join(ROOT, 'supabase/migrations/0004_d5_rate_limit.sql'), 'utf8').replace(/--.*$/gm, '');

  it('เก็บแค่ hash (sha256 ของ IP + salt รายวัน) — ไม่มีคอลัมน์ IP ดิบ / salt สุ่ม 32 byte ต่อวัน / ลบของเก่า', () => {
    assert.match(sql4, /ip_hash\s+bytea not null check \(octet_length\(ip_hash\) = 32\)/);
    assert.doesNotMatch(sql4, /\bip\s+(text|inet)\b/i, 'ไม่มีคอลัมน์ IP ดิบ');
    assert.match(sql4, /extensions\.digest\(convert_to\(coalesce\(p_ip, ''\), 'UTF8'\) \|\| v_salt, 'sha256'\)/);
    assert.match(sql4, /extensions\.gen_random_bytes\(32\)/);
    assert.match(sql4, /delete from app\.rate_hits where window_start < now\(\) - interval '10 minutes';/);
    assert.match(sql4, /delete from app\.rate_salts where day < v_day - 1;/);
  });

  it('execute ได้เฉพาะ service_role / ตารางใน schema app ไม่มีสิทธิ์ให้ anon / authenticated', () => {
    assert.match(sql4, /revoke execute on function public\.rate_limit_hit\(text, text, integer\) from public, anon, authenticated;/);
    assert.match(sql4, /grant execute on function public\.rate_limit_hit\(text, text, integer\) to service_role;/);
    assert.match(sql4, /revoke all on app\.rate_salts, app\.rate_hits from public, anon, authenticated;/);
    assert.doesNotMatch(sql4, /\bto anon\b|\bdrop\b/i);
  });

  it('bucket = ชื่อ function ที่จำกัด (เพดานส่งมาจาก function = SHARE.rateLimit)', () => {
    assert.match(sql4, /bucket in \('open-gift', 'send-reply'\)/);
    assert.deepEqual(Object.keys(SHARE.rateLimit).sort(), ['openGift', 'sendReply']);
  });
});

describe('prod-bootstrap.sql (D5 ส่วน B — ปั๊มรันเองใน SQL Editor ของ prod)', () => {
  it('ตรงกับ migration ปัจจุบันทุกตัวอักษร (สร้างใหม่ด้วย node scripts/prod-bootstrap.mjs) + บันทึก version ครบทุกไฟล์', async () => {
    const { bootstrapSql, MIGRATION_VERSIONS } = await import('../scripts/prod-bootstrap.mjs');
    const onDisk = readFileSync(path.join(ROOT, 'supabase/prod-bootstrap.sql'), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(onDisk, bootstrapSql(ROOT), 'prod-bootstrap.sql ตกรุ่น — รัน node scripts/prod-bootstrap.mjs');
    const names = readdirSync(path.join(ROOT, 'supabase/migrations')).map((file) => file.replace(/\.sql$/, ''));
    assert.deepEqual(Object.keys(MIGRATION_VERSIONS), names);
    for (const name of names) assert.ok(onDisk.includes(`('${MIGRATION_VERSIONS[name]}', '${name}')`), name);
    assert.match(onDisk, /^begin;$/m);
    assert.match(onDisk.trimEnd(), /commit;$/);
  });
});
