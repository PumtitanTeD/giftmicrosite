// send-reply — Edge Function ที่ผู้รับเรียกเมื่อส่งคำตอบขอบคุณ (D1 เขียน / D2 deploy บน dev)
// ตรรกะทั้งหมดอยู่ใน ../_shared/send-reply.js (test ด้วย node) — ไฟล์นี้แค่ต่อ Deno.serve + Supabase client
//
// env: SUPABASE_URL + SUPABASE_SECRET_KEYS (ระบบตั้งให้) / ALLOWED_ORIGINS (secret ไม่บังคับ — ไม่ตั้ง = origin ตาม config.js)
// verify_jwt = false (supabase/config.toml) — ผู้รับไม่ได้ login / สิทธิ์ตัดสินจาก token ของลิงก์

import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { SERVER_CONFIG } from '../_shared/config.js';
import { createDb, serviceKey } from '../_shared/db.js';
import { resolveOrigins } from '../_shared/http.js';
import { log } from '../_shared/log.js';
import { handleSendReply } from '../_shared/send-reply.js';

const getEnv = (name: string) => Deno.env.get(name);
const origins = resolveOrigins({ allowedOrigins: getEnv('ALLOWED_ORIGINS'), supabaseUrl: getEnv('SUPABASE_URL') });
const client = createClient(getEnv('SUPABASE_URL') ?? '', serviceKey(getEnv), { auth: { persistSession: false, autoRefreshToken: false } });
const db = createDb(client, SERVER_CONFIG.bucket);

Deno.serve((request: Request) => handleSendReply(request, { origins, db, log }));
