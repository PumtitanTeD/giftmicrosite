-- prod-bootstrap.sql — สร้างจาก scripts/prod-bootstrap.mjs (ห้ามแก้ด้วยมือ) / D5 ส่วน B
-- รันครั้งเดียวใน SQL Editor ของ Supabase prod (giftmicrosite-prod) — migration 0001_init, 0002_d2_assets, 0003_d4_shares, 0004_d5_rate_limit
-- ทั้งไฟล์อยู่ใน transaction เดียว: พลาดตรงไหน = ย้อนทั้งหมด

begin;

-- ===== 0001_init.sql =====

-- 0001_init.sql — ระบบแชร์ลิงก์ (D1: เขียนไว้ ยังไม่รัน — ปั๊มรันใน D2 ด้วย `supabase db push`)
--
-- ตาราง: gifts (Gift JSON ทั้งก้อน) · gift_assets (รูป + รูปย่อ) · shares (ลิงก์ลับ: เก็บแค่ SHA-256 ของ token) · replies (คำตอบขอบคุณ)
-- RLS เปิดทุกตาราง: เจ้าของเข้าถึงของตัวเอง / replies เจ้าของของขวัญอ่านได้อย่างเดียว เขียนผ่าน Edge Function (service role) เท่านั้น
-- anon ไม่มีสิทธิ์อะไรเลย — ผู้รับเข้าถึงได้ทาง Edge Function (open-gift / send-reply) เท่านั้น
--
-- ค่าที่ต้องตรงกับ src/config.js (tests/supabase-sql.test.js ตรวจ):
--   app.quota_gifts_per_user() = QUOTA.giftsPerUser / app.quota_asset_bytes_per_user() = QUOTA.assetBytesPerUser
--   app.reply_max_per_share() = SHARE.replyMax / app.reply_interval_seconds() = SHARE.replyIntervalSeconds
--   shares.expires_at default = SHARE.expiresDays / replies.reaction = src/content/reactions.js / replies.text = LIMITS.replyText
--   bucket 'gift-assets' = CLOUD.bucket
--
-- error ที่ trigger/ฟังก์ชันโยน (errcode P0001, message = code ของ AppError ฝั่งแอป):
--   quota/gifts · quota/bytes · gift/newer · schedule/passed

create schema if not exists app;
revoke all on schema app from public;

-- ---------------------------------------------------------------- ค่าคงที่ (แหล่งเดียวฝั่ง DB)

create or replace function app.quota_gifts_per_user() returns integer
  language sql immutable set search_path = '' as $$ select 50 $$;
create or replace function app.quota_asset_bytes_per_user() returns bigint
  language sql immutable set search_path = '' as $$ select 52428800::bigint $$;  -- 50 MB
create or replace function app.reply_max_per_share() returns integer
  language sql immutable set search_path = '' as $$ select 5 $$;
create or replace function app.reply_interval_seconds() returns integer
  language sql immutable set search_path = '' as $$ select 60 $$;

-- ISO 8601 → timestamptz / อ่านไม่ได้ = null (openAt ที่อ่านไม่ได้ = เปิดได้ทันที เหมือนฝั่งแอป)
create or replace function app.try_timestamptz(value text) returns timestamptz
  language plpgsql immutable set search_path = '' as $$
begin
  if value is null or value !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$' then
    return null;
  end if;
  return value::timestamptz;
exception when others then
  return null;
end $$;

-- ---------------------------------------------------------------- ตาราง

create table public.gifts (
  id             uuid primary key,                                   -- = Gift.id (UUID v4 สร้างฝั่ง client)
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  schema_version integer not null check (schema_version >= 1),
  doc            jsonb not null check (jsonb_typeof(doc) = 'object'), -- Gift ทั้งก้อน รวม field/block ที่ไม่รู้จัก (DECISIONS ข้อ 21)
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint gifts_doc_id check (doc ->> 'id' = id::text),
  constraint gifts_doc_schema check (doc -> 'schemaVersion' = to_jsonb(schema_version))
);
create index gifts_owner_created on public.gifts (owner_id, created_at desc);

create table public.gift_assets (
  id           uuid primary key,                                     -- = Asset.id
  gift_id      uuid not null references public.gifts (id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('photo', 'thumb')),
  storage_path text not null unique,
  bytes        bigint not null check (bytes > 0),
  mime         text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  width        integer check (width > 0),
  height       integer check (height > 0),
  created_at   timestamptz not null default now(),
  constraint gift_assets_path check (storage_path = owner_id::text || '/' || gift_id::text || '/' || id::text)
);
create index gift_assets_gift on public.gift_assets (gift_id);
create index gift_assets_owner on public.gift_assets (owner_id);

create table public.shares (
  id              uuid primary key default gen_random_uuid(),
  gift_id         uuid not null references public.gifts (id) on delete cascade,
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash      bytea not null unique check (octet_length(token_hash) = 32), -- SHA-256 ของ token (token จริงไม่เคยถึง DB)
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default (now() + interval '30 days'),
  revoked_at      timestamptz,
  first_opened_at timestamptz,
  open_count      integer not null default 0 check (open_count >= 0)
);
create index shares_gift on public.shares (gift_id);

create table public.replies (
  id         uuid primary key default gen_random_uuid(),
  share_id   uuid not null references public.shares (id) on delete cascade,
  gift_id    uuid not null references public.gifts (id) on delete cascade,
  reaction   text not null check (reaction in ('thanks', 'touched', 'love', 'miss')),
  text       varchar(200) check (text is null or char_length(btrim(text)) between 1 and 200),
  created_at timestamptz not null default now()
);
create index replies_share_created on public.replies (share_id, created_at);
create index replies_gift on public.replies (gift_id);

-- ---------------------------------------------------------------- trigger: ป้องกันข้อมูลหาย / เวลาเปิด / เพดาน

-- แก้ของขวัญ: id/เจ้าของเปลี่ยนไม่ได้ / client ที่ schema เก่ากว่าเขียนทับ record ที่ใหม่กว่าไม่ได้ (gift/newer)
-- เวลาเปิด: แก้ได้จนกว่าจะถึงเวลา / หลังปลดล็อก (ถึงเวลาแล้ว หรือมีลิงก์ที่ผู้รับเปิดแล้ว) ตั้งเวลาให้ล็อกกลับไม่ได้ (schedule/passed)
create or replace function app.guard_gift_update() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  old_at timestamptz := app.try_timestamptz(old.doc #>> '{schedule,openAt}');
  new_at timestamptz := app.try_timestamptz(new.doc #>> '{schedule,openAt}');
begin
  if new.id <> old.id or new.owner_id <> old.owner_id then
    raise exception using errcode = 'P0001', message = 'gift/invalid';
  end if;
  if new.schema_version < old.schema_version then
    raise exception using errcode = 'P0001', message = 'gift/newer';
  end if;
  if new_at is not null and new_at > now() and new_at is distinct from old_at and (
       (old_at is not null and old_at <= now())
       or exists (select 1 from public.shares s where s.gift_id = old.id and s.first_opened_at is not null)
     ) then
    raise exception using errcode = 'P0001', message = 'schedule/passed';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger gifts_guard_update before update on public.gifts
  for each row execute function app.guard_gift_update();

-- เพดานต่อผู้ใช้ (pilot): ล็อกต่อผู้ใช้ก่อนนับ — บันทึกพร้อมกันหลายแท็บก็ไม่เกิน
create or replace function app.enforce_gift_quota() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('quota:' || new.owner_id::text, 0));
  if (select count(*) from public.gifts where owner_id = new.owner_id) >= app.quota_gifts_per_user() then
    raise exception using errcode = 'P0001', message = 'quota/gifts';
  end if;
  return new;
end $$;
create trigger gifts_quota before insert on public.gifts
  for each row execute function app.enforce_gift_quota();

create or replace function app.enforce_asset_quota() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('quota:' || new.owner_id::text, 0));
  if coalesce((select sum(bytes) from public.gift_assets where owner_id = new.owner_id and id <> new.id), 0) + new.bytes
     > app.quota_asset_bytes_per_user() then
    raise exception using errcode = 'P0001', message = 'quota/bytes';
  end if;
  return new;
end $$;
create trigger gift_assets_quota before insert or update of bytes, owner_id on public.gift_assets
  for each row execute function app.enforce_asset_quota();

revoke execute on all functions in schema app from public;

-- ---------------------------------------------------------------- RLS

alter table public.gifts enable row level security;
alter table public.gift_assets enable row level security;
alter table public.shares enable row level security;
alter table public.replies enable row level security;

-- (select auth.uid()) = เรียกครั้งเดียวต่อ query (คำแนะนำด้านประสิทธิภาพของ Supabase)
create policy gifts_owner_all on public.gifts for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy gift_assets_owner_all on public.gift_assets for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.gifts g where g.id = gift_id and g.owner_id = (select auth.uid()))
  );

create policy shares_owner_all on public.shares for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.gifts g where g.id = gift_id and g.owner_id = (select auth.uid()))
  );

-- replies: เจ้าของของขวัญอ่านได้อย่างเดียว (ไม่มี policy insert/update/delete = ทำไม่ได้ / insert ผ่าน public.insert_reply โดย service role)
create policy replies_owner_select on public.replies for select to authenticated
  using (exists (select 1 from public.gifts g where g.id = gift_id and g.owner_id = (select auth.uid())));

-- สิทธิ์ระดับตาราง: anon ไม่มีอะไรเลย / authenticated ตามที่ policy อนุญาต
revoke all on public.gifts, public.gift_assets, public.shares, public.replies from anon, authenticated;
grant select, insert, update, delete on public.gifts, public.gift_assets, public.shares to authenticated;
grant select on public.replies to authenticated;

-- ---------------------------------------------------------------- RPC ของ Edge Function (service_role เท่านั้น)

-- ลิงก์ที่ยังใช้ได้ (ยังไม่ปิด + ยังไม่หมดอายุ) + ของขวัญ + เวลาของ DB (นาฬิกา server ตัดสินเวลาเปิด)
create or replace function public.open_share(p_token_hash text)
  returns table (share_id uuid, gift_id uuid, first_opened_at timestamptz, doc jsonb, server_now timestamptz)
  language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return;
  end if;
  return query
    select s.id, s.gift_id, s.first_opened_at, g.doc, now()
    from public.shares s
    join public.gifts g on g.id = s.gift_id
    where s.token_hash = decode(p_token_hash, 'hex')
      and s.revoked_at is null
      and s.expires_at > now();
end $$;

-- ผู้รับได้เนื้อหาแล้ว: ครั้งแรก = first_opened_at / ทุกครั้ง +1
create or replace function public.record_share_open(p_share_id uuid) returns void
  language sql security invoker set search_path = '' as $$
  update public.shares
     set first_opened_at = coalesce(first_opened_at, now()), open_count = open_count + 1
   where id = p_share_id and revoked_at is null and expires_at > now();
$$;

-- คำตอบขอบคุณ: สูงสุด app.reply_max_per_share() ครั้งต่อลิงก์ ห่างกันอย่างน้อย app.reply_interval_seconds() วินาที
-- ล็อกแถว share ก่อนนับ (select ... for update) — ส่งพร้อมกันกี่ครั้งก็ไม่เกินเพดาน
-- สเปกเดียวกับ replyDecision() ใน supabase/functions/_shared/send-reply.js
create or replace function public.insert_reply(p_share_id uuid, p_reaction text, p_text text)
  returns table (status text, reply_count integer, retry_after integer)
  language plpgsql security invoker set search_path = '' as $$
declare
  v_gift uuid;
  v_count integer;
  v_last timestamptz;
  v_next timestamptz;
begin
  select s.gift_id into v_gift
    from public.shares s
   where s.id = p_share_id and s.revoked_at is null and s.expires_at > now()
   for update;
  if not found then
    return query select 'not_found'::text, 0, null::integer;
    return;
  end if;
  select count(*)::integer, max(r.created_at) into v_count, v_last from public.replies r where r.share_id = p_share_id;
  if v_count >= app.reply_max_per_share() then
    return query select 'limit'::text, v_count, null::integer;
    return;
  end if;
  v_next := v_last + make_interval(secs => app.reply_interval_seconds());
  if v_last is not null and v_next > now() then
    return query select 'too_soon'::text, v_count, ceil(extract(epoch from (v_next - now())))::integer;
    return;
  end if;
  insert into public.replies (share_id, gift_id, reaction, text)
  values (p_share_id, v_gift, p_reaction, nullif(btrim(p_text), ''));
  return query select 'ok'::text, v_count + 1, null::integer;
end $$;

revoke execute on function public.open_share(text) from public, anon, authenticated;
revoke execute on function public.record_share_open(uuid) from public, anon, authenticated;
revoke execute on function public.insert_reply(uuid, text, text) from public, anon, authenticated;
grant execute on function public.open_share(text) to service_role;
grant execute on function public.record_share_open(uuid) to service_role;
grant execute on function public.insert_reply(uuid, text, text) to service_role;
-- trigger function ใน app ใช้ฟังก์ชันค่าคงที่ — service_role (Edge Function) ต้องเรียกได้ผ่าน insert_reply
grant usage on schema app to service_role;
grant execute on function app.reply_max_per_share(), app.reply_interval_seconds() to service_role;

-- ---------------------------------------------------------------- Storage: bucket ส่วนตัว + policy เจ้าของ folder

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-assets', 'gift-assets', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])  -- ไฟล์ละ ≤ 2 MB (รูปถูกย่อเหลือ ~300KB ก่อนเก็บ)
on conflict (id) do nothing;

-- path = {owner_id}/{gift_id}/{asset_id} — folder แรกต้องเป็นของผู้ใช้เอง
create policy gift_assets_files_select on storage.objects for select to authenticated
  using (bucket_id = 'gift-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- อัปโหลดได้เฉพาะไฟล์ที่มีแถวใน gift_assets แล้ว (แถวผ่านเพดาน quota/bytes มาก่อน) — ไม่มีแถว = อัปโหลดไม่ได้
create policy gift_assets_files_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gift-assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.gift_assets a where a.storage_path = storage.objects.name and a.owner_id = (select auth.uid()))
  );

create policy gift_assets_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'gift-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- ไม่มี policy update: ไฟล์เขียนครั้งเดียว (asset id ใหม่ทุกครั้งที่เปลี่ยนรูป)

-- ===== 0002_d2_assets.sql =====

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

-- ===== 0003_d4_shares.sql =====

-- 0003_d4_shares.sql — ลิงก์ลับใช้งานจริง (D4)
--
-- 1. ลิงก์ที่ใช้ได้มีครั้งละ 1 ลิงก์ต่อของขวัญ: สร้างลิงก์ใหม่ = ลิงก์เดิมของของขวัญนั้นถูกปิด (revoked_at) ใน transaction เดียวกัน
--    trigger ก่อน insert ปิดลิงก์เดิม (ล็อกต่อของขวัญก่อน — สร้างพร้อมกันหลายแท็บไม่เกิน 1) + unique index บางส่วนเป็นด่านสุดท้าย
--    ลิงก์ที่หมดอายุแล้วแต่ยังไม่ปิดก็ถูกปิดไปด้วย (ผลต่อผู้รับเท่าเดิม — 404 แบบเดียวกัน)
--    insert ที่ RLS ปฏิเสธ (ของขวัญของคนอื่น) ล้มทั้งคำสั่ง → การปิดลิงก์ใน trigger ถูกย้อนกลับด้วย
-- 2. ผู้ส่งแก้แถว share ได้เฉพาะ revoked_at (ปิดลิงก์) และ expires_at (ให้หมดอายุเร็วขึ้น) / ตอนสร้างส่งได้แค่ gift_id + token_hash
--    ลิงก์ที่ปิดแล้วเปิดกลับไม่ได้ (ปิดซ้ำ = คงเวลาเดิม) / อายุลิงก์ยืดเกิน 30 วันนับจากสร้างไม่ได้ (shares.expires_at default = SHARE.expiresDays)
--    first_opened_at / open_count เขียนได้เฉพาะ Edge Function (service role ผ่าน record_share_open)
--
-- error (errcode P0001): gift/invalid

create or replace function app.revoke_previous_shares() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('share:' || new.gift_id::text, 0));
  update public.shares
     set revoked_at = now()
   where gift_id = new.gift_id and revoked_at is null;
  return new;
end $$;
create trigger shares_one_active before insert on public.shares
  for each row execute function app.revoke_previous_shares();

create unique index shares_one_active_per_gift on public.shares (gift_id) where revoked_at is null;

create or replace function app.guard_share_update() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.gift_id <> old.gift_id or new.owner_id <> old.owner_id or new.token_hash <> old.token_hash or new.created_at <> old.created_at then
    raise exception using errcode = 'P0001', message = 'gift/invalid';
  end if;
  if old.revoked_at is not null then
    new.revoked_at := old.revoked_at; -- ปิดซ้ำ = ไม่เปลี่ยนอะไร / เปิดกลับไม่ได้
  end if;
  if new.expires_at > old.created_at + interval '30 days' then
    raise exception using errcode = 'P0001', message = 'gift/invalid';
  end if;
  return new;
end $$;
create trigger shares_guard_update before update on public.shares
  for each row execute function app.guard_share_update();

revoke execute on function app.revoke_previous_shares(), app.guard_share_update() from public;

-- สิทธิ์ระดับคอลัมน์ของผู้ส่ง (RLS ยังคุมว่าเป็นแถวของตัวเอง)
revoke insert, update on public.shares from authenticated;
grant insert (gift_id, token_hash) on public.shares to authenticated;
grant update (revoked_at, expires_at) on public.shares to authenticated;

-- ===== 0004_d5_rate_limit.sql =====

-- 0004_d5_rate_limit.sql — จำกัดจำนวนครั้งที่เรียก Edge Function ต่อ IP (D5 — กันค่าใช้จ่าย / กันยิงรัว)
--
-- นับต่อ IP แบบ hash: sha256(IP + salt รายวัน) — ไม่เก็บ IP ดิบที่ไหนเลย / salt สุ่มใหม่ทุกวัน (UTC) และลบของเก่ากว่า 1 วัน
--   → ข้ามวันแล้ว hash ของ IP เดิมเปลี่ยน ย้อนจับคู่ข้ามวันไม่ได้ / ตาราง hits เก็บแค่ 10 นาทีล่าสุด
-- หน้าต่างคงที่รายนาที (fixed window): ครั้งที่เกิน p_limit ในนาทีเดียวกัน → allowed = false + retry_after = วินาทีที่เหลือของนาทีนั้น
-- ค่าเพดาน (= SHARE.rateLimit ใน src/config.js / SERVER_CONFIG.rateLimit) ส่งมาจาก function — test ตรวจว่าตรงกัน
--   open-gift 60 ครั้ง/นาที · send-reply 10 ครั้ง/นาที
-- execute ได้เฉพาะ service_role (Edge Function) / ตารางอยู่ใน schema app (ไม่เปิดผ่าน API) + RLS ไม่มี policy = ไม่มีใครอ่านผ่าน API

create table app.rate_salts (
  day  date primary key,
  salt bytea not null check (octet_length(salt) = 32)
);

create table app.rate_hits (
  bucket       text not null check (bucket in ('open-gift', 'send-reply')),
  ip_hash      bytea not null check (octet_length(ip_hash) = 32),
  window_start timestamptz not null,
  hits         integer not null default 1 check (hits > 0),
  primary key (bucket, ip_hash, window_start)
);
create index rate_hits_window on app.rate_hits (window_start);

alter table app.rate_salts enable row level security;
alter table app.rate_hits enable row level security;
revoke all on app.rate_salts, app.rate_hits from public, anon, authenticated;

create or replace function public.rate_limit_hit(p_bucket text, p_ip text, p_limit integer)
  returns table (allowed boolean, retry_after integer)
  language plpgsql security definer set search_path = '' as $$
declare
  v_day    date := (now() at time zone 'utc')::date;
  v_window timestamptz := date_trunc('minute', now());
  v_salt   bytea;
  v_hits   integer;
begin
  if p_bucket is null or p_bucket not in ('open-gift', 'send-reply') or p_limit is null or p_limit < 1 then
    raise exception using errcode = 'P0001', message = 'rate/invalid';
  end if;
  insert into app.rate_salts (day, salt) values (v_day, extensions.gen_random_bytes(32)) on conflict (day) do nothing;
  select s.salt into v_salt from app.rate_salts s where s.day = v_day;

  insert into app.rate_hits as h (bucket, ip_hash, window_start)
  values (p_bucket, extensions.digest(convert_to(coalesce(p_ip, ''), 'UTF8') || v_salt, 'sha256'), v_window)
  on conflict (bucket, ip_hash, window_start) do update set hits = h.hits + 1
  returning h.hits into v_hits;

  -- เก็บกวาดเป็นครั้งคราว (ราว 1 ใน 20 ครั้ง): นับย้อนหลังแค่นาทีปัจจุบัน ของเก่ากว่า 10 นาทีไม่ต้องใช้
  if random() < 0.05 then
    delete from app.rate_hits where window_start < now() - interval '10 minutes';
    delete from app.rate_salts where day < v_day - 1;
  end if;

  if v_hits <= p_limit then
    return query select true, null::integer;
  else
    return query select false, greatest(1, ceil(extract(epoch from (v_window + interval '1 minute' - now()))))::integer;
  end if;
end $$;

revoke execute on function public.rate_limit_hit(text, text, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer) to service_role;

-- ===== บันทึกว่ารันแล้ว (version เดียวกับ dev) =====

create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261116184911', '0001_init'),
  ('20261116185440', '0002_d2_assets'),
  ('20261117180853', '0003_d4_shares'),
  ('20261118110000', '0004_d5_rate_limit')
on conflict (version) do nothing;

commit;
