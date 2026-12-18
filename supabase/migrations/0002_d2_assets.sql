-- 0002_d2_assets.sql — D2: ปิดความเสี่ยงจาก D1 (dev รันผ่าน Supabase MCP / prod รันใน D5)
--
-- 1. ขนาดไฟล์จริง: แถว gift_assets ต้องมีไฟล์ใน storage.objects แล้ว และ bytes / mime ตรงกับของจริง (เดิม bytes มาจาก client อย่างเดียว)
--    → ลำดับของ cloud adapter กลับเป็น: อัปโหลดไฟล์ → เขียนแถว (แถวผ่าน trigger ขนาด แล้วจึงผ่านเพดาน quota/bytes)
-- 2. อัปโหลดได้เมื่อ path = {uid}/{gift ของตัวเอง}/{uuid} และไฟล์ทั้งหมดของผู้ใช้ใน bucket (ขนาดจริง) ยังไม่ถึงเพดาน
--    (แทน policy เดิมที่ต้องมีแถวก่อน — กลับลำดับแล้ว) / ไฟล์ที่อัปโหลดแล้วไม่มีแถวอ้าง = ไฟล์ค้าง → ข้อ 3
-- 3. เก็บกวาดรายวัน: pg_cron → app.request_cleanup() → pg_net POST Edge Function cleanup-assets { ticket }
--    ตั๋วใช้ครั้งเดียว อายุ app.cleanup_ticket_minutes() (ไม่มี secret คงที่) / function ลบไฟล์ที่ไม่มีแถวอ้างและเก่ากว่า 24 ชม.
--    URL ของโปรเจกต์อ่านจาก Vault ชื่อ 'project_url' (ตั้งแยกต่อโปรเจกต์ — SHARING.md) / ไม่ได้ตั้ง = ข้าม + warning
-- 4. index ของ shares.owner_id (advisor: unindexed foreign key / policy shares_owner_all กรองด้วยคอลัมน์นี้)
--
-- ค่าที่ต้องตรงกับ src/config.js (tests/supabase-sql.test.js ตรวจ):
--   app.cleanup_orphan_seconds() = CLEANUP.orphanHours × 3600 / app.cleanup_ticket_minutes() = CLEANUP.ticketMinutes
-- error ใหม่ (errcode P0001): asset/mismatch — แอปแปลงเป็น cloud/failed (ไม่ควรเกิดกับแอปปกติ)

-- ---------------------------------------------------------------- ค่าคงที่

create or replace function app.cleanup_orphan_seconds() returns integer
  language sql immutable set search_path = '' as $$ select 86400 $$;  -- 24 ชม.
create or replace function app.cleanup_ticket_minutes() returns integer
  language sql immutable set search_path = '' as $$ select 10 $$;

-- ---------------------------------------------------------------- 1. แถว gift_assets ต้องตรงกับไฟล์จริง

create or replace function app.check_asset_object() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  v_size bigint;
  v_mime text;
begin
  select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into v_size, v_mime
    from storage.objects o
   where o.bucket_id = 'gift-assets' and o.name = new.storage_path;
  if not found or v_size is distinct from new.bytes or v_mime is distinct from new.mime then
    raise exception using errcode = 'P0001', message = 'asset/mismatch';
  end if;
  return new;
end $$;
-- trigger ชนิดเดียวกันทำงานตามลำดับชื่อ: gift_assets_object ก่อน gift_assets_quota → เพดานนับจาก bytes ที่ตรวจแล้ว
create trigger gift_assets_object before insert or update of bytes, mime, storage_path on public.gift_assets
  for each row execute function app.check_asset_object();

-- ---------------------------------------------------------------- 2. สิทธิ์อัปโหลด

-- path {uid}/{gift}/{asset}: uid = ผู้เรียก / gift เป็นของผู้เรียก / asset เป็น uuid / ไฟล์ทั้งหมดของผู้เรียกยังไม่ถึงเพดาน
-- (ล้นได้สูงสุดเท่าไฟล์ที่อัปโหลดพร้อมกัน × 2MB ต่อไฟล์ — แถวที่ตามมายังต้องผ่าน quota/bytes อีกชั้น)
create or replace function app.can_upload_asset(p_name text) returns boolean
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_parts text[] := string_to_array(p_name, '/');
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if v_uid is null or coalesce(array_length(v_parts, 1), 0) <> 3 or v_parts[1] <> v_uid::text
     or v_parts[2] !~ v_uuid or v_parts[3] !~ v_uuid then
    return false;
  end if;
  if not exists (select 1 from public.gifts g where g.id = v_parts[2]::uuid and g.owner_id = v_uid) then
    return false;
  end if;
  return coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o
                    where o.bucket_id = 'gift-assets' and o.name like v_uid::text || '/%'), 0)
         < app.quota_asset_bytes_per_user();
end $$;

alter policy gift_assets_files_insert on storage.objects
  with check (
    bucket_id = 'gift-assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and app.can_upload_asset(name)
  );

-- ---------------------------------------------------------------- 3. เก็บกวาดไฟล์ค้าง

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- ตั๋วของ cleanup-assets: ออกโดย DB (cron) หรือ service_role (test) / ใช้ได้ครั้งเดียว / owner_id = จำกัดเฉพาะ folder ของผู้ใช้นั้น
create table app.cleanup_tickets (
  id              uuid primary key default gen_random_uuid(),
  min_age_seconds integer not null default app.cleanup_orphan_seconds() check (min_age_seconds >= 0),
  owner_id        uuid,
  created_at      timestamptz not null default now()
);
alter table app.cleanup_tickets enable row level security; -- ไม่มี policy: เข้าถึงผ่านฟังก์ชันด้านล่างเท่านั้น
revoke all on app.cleanup_tickets from public, anon, authenticated;

create or replace function public.issue_cleanup_ticket(p_min_age_seconds integer default null, p_owner uuid default null)
  returns uuid
  language sql volatile security definer set search_path = '' as $$
  insert into app.cleanup_tickets (min_age_seconds, owner_id)
  values (coalesce(p_min_age_seconds, app.cleanup_orphan_seconds()), p_owner)
  returning id;
$$;

create or replace function public.claim_cleanup_ticket(p_ticket uuid)
  returns table (min_age_seconds integer, owner_id uuid)
  language sql volatile security definer set search_path = '' as $$
  delete from app.cleanup_tickets t
   where t.id = p_ticket and t.created_at > now() - make_interval(mins => app.cleanup_ticket_minutes())
  returning t.min_age_seconds, t.owner_id;
$$;

-- ไฟล์ใน bucket ที่ไม่มีแถว gift_assets อ้าง และเก่ากว่า p_min_age_seconds — เก่าสุดก่อน
create or replace function public.list_orphan_assets(p_min_age_seconds integer, p_owner uuid, p_limit integer)
  returns table (name text)
  language sql stable security definer set search_path = '' as $$
  select o.name
    from storage.objects o
   where o.bucket_id = 'gift-assets'
     and o.created_at < now() - make_interval(secs => greatest(coalesce(p_min_age_seconds, 0), 0))
     and (p_owner is null or o.name like p_owner::text || '/%')
     and not exists (select 1 from public.gift_assets a where a.storage_path = o.name)
   order by o.created_at
   limit least(greatest(coalesce(p_limit, 1), 1), 1000);
$$;

-- cron เรียกทุกวัน: ล้างตั๋วเก่า → ออกตั๋ว → POST ไป function (pg_net ส่งแบบ async — ผลอยู่ใน net._http_response)
create or replace function app.request_cleanup() returns bigint
  language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
begin
  delete from app.cleanup_tickets where created_at < now() - interval '1 day';
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'project_url';
  if v_url is null or v_url !~ '^https://[a-z0-9.-]+$' then
    raise warning 'cleanup-assets: Vault project_url is not set — skipped';
    return null;
  end if;
  return net.http_post(
    url := v_url || '/functions/v1/cleanup-assets',
    body := jsonb_build_object('ticket', public.issue_cleanup_ticket(null, null)),
    headers := jsonb_build_object('content-type', 'application/json'),
    timeout_milliseconds := 60000
  );
end $$;

-- 02:30 เวลาไทย (19:30 UTC) / schedule ชื่อเดิมซ้ำ = แทนที่
select cron.schedule('cleanup-assets-daily', '30 19 * * *', 'select app.request_cleanup()');

-- ---------------------------------------------------------------- 4. index

create index if not exists shares_owner on public.shares (owner_id);

-- ---------------------------------------------------------------- สิทธิ์

revoke execute on all functions in schema app from public;
-- policy อัปโหลดเรียก app.can_upload_asset ในสิทธิ์ของผู้ใช้ (schema app ไม่เปิดใน API — เรียกตรงจาก client ไม่ได้)
grant usage on schema app to authenticated;
grant execute on function app.can_upload_asset(text) to authenticated;

revoke execute on function public.issue_cleanup_ticket(integer, uuid) from public, anon, authenticated;
revoke execute on function public.claim_cleanup_ticket(uuid) from public, anon, authenticated;
revoke execute on function public.list_orphan_assets(integer, uuid, integer) from public, anon, authenticated;
grant execute on function public.issue_cleanup_ticket(integer, uuid) to service_role;
grant execute on function public.claim_cleanup_ticket(uuid) to service_role;
grant execute on function public.list_orphan_assets(integer, uuid, integer) to service_role;
