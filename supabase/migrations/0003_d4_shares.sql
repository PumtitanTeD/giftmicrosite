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
