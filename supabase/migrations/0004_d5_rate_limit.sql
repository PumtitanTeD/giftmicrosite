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
