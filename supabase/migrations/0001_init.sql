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
