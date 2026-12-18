// cleanup-assets — Edge Function ที่ pg_cron เรียกวันละครั้ง ลบไฟล์ค้างใน storage (D2)
// ตรรกะทั้งหมดอยู่ใน ../_shared/cleanup-assets.js (test ด้วย node) — ไฟล์นี้แค่ต่อ Deno.serve + Supabase client
//
// ไม่ต้องตั้ง secret: key มาจาก SUPABASE_SECRET_KEYS ที่ระบบตั้งให้ / สิทธิ์ตัดสินจากตั๋วใช้ครั้งเดียวที่ DB ออก
// verify_jwt = false (supabase/config.toml) — pg_net ไม่ได้ส่ง JWT

import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { handleCleanupAssets } from '../_shared/cleanup-assets.js';
import { SERVER_CONFIG } from '../_shared/config.js';
import { createDb, serviceKey } from '../_shared/db.js';
import { log } from '../_shared/log.js';

const getEnv = (name: string) => Deno.env.get(name);
const client = createClient(getEnv('SUPABASE_URL') ?? '', serviceKey(getEnv), { auth: { persistSession: false, autoRefreshToken: false } });
const db = createDb(client, SERVER_CONFIG.bucket);

Deno.serve((request: Request) => handleCleanupAssets(request, { db, log }));
