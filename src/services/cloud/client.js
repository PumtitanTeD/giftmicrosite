/* cloud/client.js — สร้าง Supabase client จาก vendor/supabase (D1 — ยังไม่ถูกเรียก: main.js เรียกเมื่อ FEATURES.cloud = true เท่านั้น)
 * - โหลดไฟล์ vendored ด้วย dynamic import: ตอนปิด cloud แอปไม่โหลดไฟล์นี้เลย (ขนาดโหลดไม่เพิ่ม)
 * - environment เลือกจาก hostname (core/environment.js) / ยังไม่ได้ตั้ง url + publishable key = null (ไม่มี cloud)
 * - session ของผู้ส่งเก็บโดย supabase-js เอง (localStorage ของ origin นี้ — D3 ทบทวน) / ผู้รับไม่ใช้ client นี้ (เรียก Edge Function ผ่าน fetch ใน D4)
 */
import { CLOUD } from '../../config.js';
import { cloudTarget } from '../../core/environment.js';

/**
 * @param {string} hostname location.hostname
 * @returns {Promise<{ client: object, environment: string } | null>}
 */
export async function createCloudClient(hostname) {
  const target = cloudTarget(hostname, CLOUD);
  if (!target) return null;
  const { createClient } = await import('../../../vendor/supabase/supabase.mjs');
  const client = createClient(target.url, target.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });
  return { client, environment: target.name };
}
