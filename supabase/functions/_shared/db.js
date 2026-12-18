// db.js — ต่อ deps.db ของ handler เข้ากับ Supabase จริง (secret key — ข้าม RLS ได้ จึงใช้ใน Edge Function เท่านั้น) (D1 / D2)
// ตรรกะของ handler test ด้วย DB จำลองใน tests/supabase-functions.test.js / กับ Supabase dev จริงใน tests/integration/ (D2)
//
// RPC ที่เรียก (supabase/migrations/ — execute ได้เฉพาะ service_role):
//   open_share(p_token_hash text)                 → share ที่ยังใช้ได้ + doc + now() ของ DB (นาฬิกา server)
//   record_share_open(p_share_id uuid)            → first_opened_at / open_count
//   insert_reply(p_share_id, p_reaction, p_text)  → { status, reply_count, retry_after }
//   claim_cleanup_ticket(p_ticket uuid)           → { min_age_seconds, owner_id } ครั้งเดียวต่อตั๋ว (0002)
//   list_orphan_assets(p_min_age_seconds, p_owner, p_limit) → ชื่อไฟล์ที่ไม่มีแถว gift_assets อ้าง (0002)
//   rate_limit_hit(p_bucket, p_ip, p_limit)       → { allowed, retry_after } นับต่อ hash ของ IP รายนาที (0004 — D5)

/**
 * secret key ของ function: SUPABASE_SECRET_KEYS (JSON { default: 'sb_secret_...' } — ระบบตั้งให้เอง ไม่ต้องตั้ง secret)
 * → SUPABASE_SERVICE_ROLE_KEY (key แบบเดิม) / ไม่มีทั้งคู่ = '' (ทุก request ได้ 500)
 * @param {(name: string) => string | undefined} getEnv Deno.env.get
 */
export function serviceKey(getEnv) {
  try {
    const keys = JSON.parse(getEnv('SUPABASE_SECRET_KEYS') || '{}');
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default;
  } catch {
    /* ค่าเสีย → ใช้ key แบบเดิม */
  }
  return getEnv('SUPABASE_SERVICE_ROLE_KEY') || '';
}

/**
 * @param {import('npm:@supabase/supabase-js').SupabaseClient} client createClient(url, secretKey)
 * @param {string} bucket
 */
export function createDb(client, bucket) {
  const call = async (fn, args) => {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new Error(fn + ': ' + error.code);
    return Array.isArray(data) ? data[0] || null : data;
  };
  return {
    async findShare(hashHex) {
      const row = await call('open_share', { p_token_hash: hashHex });
      return row ? { shareId: row.share_id, giftId: row.gift_id, firstOpenedAt: row.first_opened_at, doc: row.doc, serverNow: row.server_now } : null;
    },
    async listAssets(giftId) {
      const { data, error } = await client.from('gift_assets').select('id, kind, storage_path, width, height').eq('gift_id', giftId);
      if (error) throw new Error('gift_assets: ' + error.code);
      return (data || []).map((row) => ({ id: row.id, kind: row.kind, storagePath: row.storage_path, width: row.width, height: row.height }));
    },
    async signUrls(paths, seconds) {
      const { data, error } = await client.storage.from(bucket).createSignedUrls(paths, seconds);
      if (error) throw new Error('signed urls: ' + (error.statusCode || 'error'));
      return Object.fromEntries((data || []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]));
    },
    async recordOpen(shareId) {
      await call('record_share_open', { p_share_id: shareId });
    },
    async insertReply(shareId, reaction, text) {
      const row = await call('insert_reply', { p_share_id: shareId, p_reaction: reaction, p_text: text });
      return { status: row.status, count: row.reply_count, retryAfter: row.retry_after ?? undefined };
    },
    async rateLimitHit(bucket, ip, limit) {
      const row = await call('rate_limit_hit', { p_bucket: bucket, p_ip: ip, p_limit: limit });
      return { allowed: !row || row.allowed !== false, retryAfter: row && row.retry_after ? row.retry_after : undefined };
    },
    async claimCleanupTicket(ticket) {
      const row = await call('claim_cleanup_ticket', { p_ticket: ticket });
      return row ? { minAgeSeconds: row.min_age_seconds, ownerId: row.owner_id } : null;
    },
    async listOrphans(minAgeSeconds, ownerId, limit) {
      const { data, error } = await client.rpc('list_orphan_assets', { p_min_age_seconds: minAgeSeconds, p_owner: ownerId, p_limit: limit });
      if (error) throw new Error('list_orphan_assets: ' + error.code);
      return (data || []).map((row) => (typeof row === 'string' ? row : row.name));
    },
    async removeFiles(paths) {
      const { error } = await client.storage.from(bucket).remove(paths);
      if (error) throw new Error('remove: ' + (error.statusCode || 'error'));
    }
  };
}
