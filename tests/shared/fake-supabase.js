/* fake-supabase.js — Supabase client จำลอง (D1) สำหรับ test cloud adapter โดยไม่ต่อ network
 * ทำเฉพาะส่วนที่ src/services/storage/cloud.js ใช้: from().select/insert/update/delete + eq/in/order + single/maybeSingle
 * และ storage.from().upload/download/remove — คืน { data, error } เหมือน supabase-js
 * ค่าเริ่มต้นของคอลัมน์ตาม supabase/migrations/0001_init.sql: owner_id = ผู้ใช้ที่ login / created_at = ตอนนี้ / shares.id + expires_at
 * failOn(op, error): จำลอง error ครั้งถัดไปของ op ('insert:gift_assets', 'upload', 'update:gifts' ...) — ทดสอบการเก็บกวาดและการแปลง error
 * กติกาของ DB ที่จำลอง (0002 — D2): insert gift_assets ต้องมีไฟล์ที่ storage_path แล้ว และ bytes / mime ตรงกับไฟล์จริง ไม่เช่นนั้น asset/mismatch
 * D4: RLS — แถวที่ owner_id เป็นของผู้ใช้อื่น select/update/delete ไม่เห็น แต่ id ยังชน unique (23505) ตอน insert
 *     shares (0003) — insert ลิงก์ใหม่ = ปิดลิงก์เดิมของของขวัญนั้น (revoked_at) / ปิดซ้ำ = คงเวลาเดิม
 */

const clone = (value) => (value === undefined ? undefined : structuredClone(value));

export function createFakeSupabase({ ownerId = 'user-1', now = () => new Date(), server = null } = {}) {
  // server = state ของ client อื่น (D4: ผู้ใช้หลายคนบน server เดียว — RLS มองไม่เห็นของกัน แต่ id ชนกันได้)
  const tables = server ? server.tables : { gifts: [], gift_assets: [], shares: [], replies: [] };
  const files = server ? server.files : new Map();
  const fileMeta = server ? server.fileMeta : new Map(); // path → { size, mimetype } (= storage.objects.metadata)
  const failures = new Map();
  const calls = [];
  let seq = 0;

  const takeFailure = (op) => {
    if (!failures.has(op)) return null;
    const error = failures.get(op);
    failures.delete(op);
    return error;
  };

  const defaults = {
    gifts: () => ({ owner_id: ownerId, created_at: now().toISOString(), updated_at: now().toISOString() }),
    gift_assets: () => ({ owner_id: ownerId, created_at: now().toISOString() }),
    shares: () => ({ id: 'share-' + (++seq), owner_id: ownerId, created_at: now().toISOString(), expires_at: new Date(now().getTime() + 30 * 86400000).toISOString(), revoked_at: null, first_opened_at: null, open_count: 0 }),
    replies: () => ({ id: 'reply-' + (++seq), created_at: now().toISOString() })
  };

  function query(table) {
    const state = { op: 'select', columns: null, values: null, filters: [], order: null, single: null, returning: null };
    const pick = (row, columns) => {
      if (!columns || columns === '*') return clone(row);
      return Object.fromEntries(columns.split(',').map((c) => c.trim()).map((c) => [c, clone(row[c])]));
    };
    const visible = (row) => row.owner_id === undefined || row.owner_id === ownerId; // RLS (D4)
    const matches = (row) => visible(row) && state.filters.every(([kind, col, value]) => (kind === 'eq' ? row[col] === value : value.includes(row[col])));

    function execute() {
      calls.push(state.op + ':' + table);
      const failure = takeFailure(state.op + ':' + table);
      if (failure) return { data: null, error: failure };
      const rows = tables[table];
      let out;
      if (state.op === 'insert') {
        const list = (Array.isArray(state.values) ? state.values : [state.values]).map((v) => ({ ...defaults[table](), ...clone(v) }));
        for (const row of list) {
          if (row.id !== undefined && rows.some((r) => r.id === row.id)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
          if (table === 'gift_assets') { // trigger gift_assets_object (0002)
            const meta = fileMeta.get(row.storage_path);
            if (!meta || meta.size !== row.bytes || meta.mimetype !== row.mime) return { data: null, error: { code: 'P0001', message: 'asset/mismatch' } };
          }
        }
        if (table === 'shares') { // trigger shares_one_active (0003)
          for (const row of list) for (const other of rows) if (other.gift_id === row.gift_id && !other.revoked_at) other.revoked_at = now().toISOString();
        }
        rows.push(...list);
        out = state.returning === null ? null : list.map((row) => pick(row, state.returning));
      } else if (state.op === 'update') {
        const hit = rows.filter(matches);
        for (const row of hit) {
          const keepRevoked = table === 'shares' && row.revoked_at ? row.revoked_at : null; // guard_share_update (0003)
          Object.assign(row, clone(state.values));
          if (keepRevoked) row.revoked_at = keepRevoked;
        }
        out = state.returning === null ? null : hit.map((row) => pick(row, state.returning));
      } else if (state.op === 'delete') {
        const keep = rows.filter((row) => !matches(row));
        const removed = rows.filter(matches);
        tables[table] = keep;
        if (table === 'gifts') { // on delete cascade
          const ids = new Set(removed.map((r) => r.id));
          for (const child of ['gift_assets', 'shares', 'replies']) tables[child] = tables[child].filter((r) => !ids.has(r.gift_id));
        }
        out = null;
      } else {
        out = rows.filter(matches).map((row) => pick(row, state.columns));
        if (state.order) {
          const [col, ascending] = state.order;
          out.sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (ascending ? 1 : -1));
        }
      }
      if (state.single !== null) {
        const list = out || [];
        if (state.single === 'single' && list.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'expected one row' } };
        return { data: list[0] || null, error: null };
      }
      return { data: out, error: null };
    }

    const builder = {
      select(columns = '*') {
        if (state.op === 'select') state.columns = columns;
        else state.returning = columns;
        return builder;
      },
      insert(values) { state.op = 'insert'; state.values = values; return builder; },
      update(values) { state.op = 'update'; state.values = values; return builder; },
      delete() { state.op = 'delete'; return builder; },
      eq(col, value) { state.filters.push(['eq', col, value]); return builder; },
      in(col, values) { state.filters.push(['in', col, values]); return builder; },
      order(col, { ascending = true } = {}) { state.order = [col, ascending]; return builder; },
      single() { state.single = 'single'; return builder; },
      maybeSingle() { state.single = 'maybe'; return builder; },
      then(resolve, reject) { return Promise.resolve().then(execute).then(resolve, reject); }
    };
    return builder;
  }

  const storage = {
    from() {
      return {
        async upload(path, blob, options = {}) {
          calls.push('upload');
          const failure = takeFailure('upload');
          if (failure) return { data: null, error: failure };
          if (files.has(path) && !options.upsert) return { data: null, error: { statusCode: '409', message: 'The resource already exists' } };
          files.set(path, blob);
          fileMeta.set(path, { size: blob.size, mimetype: options.contentType || blob.type });
          return { data: { path }, error: null };
        },
        async download(path) {
          calls.push('download');
          return files.has(path) ? { data: files.get(path), error: null } : { data: null, error: { statusCode: '404', message: 'Object not found' } };
        },
        async remove(paths) {
          calls.push('remove');
          const failure = takeFailure('remove');
          if (failure) return { data: null, error: failure };
          for (const path of paths) {
            files.delete(path);
            fileMeta.delete(path);
          }
          return { data: paths.map((name) => ({ name })), error: null };
        }
      };
    }
  };

  return {
    from: (table) => query(table),
    storage,
    // ---- สำหรับ test
    ownerId, tables, files, calls,
    /** client ของผู้ใช้อื่นบน server เดียวกัน (D4) */
    asUser(otherOwner) { return createFakeSupabase({ ownerId: otherOwner, now, server: { tables, files, fileMeta } }); },
    failOn(op, error) { failures.set(op, error); },
    /** ใส่ record ดิบ (ข้าม adapter — จำลองข้อมูลเสียหรือจาก client ที่ schema ใหม่กว่า) */
    seed({ gifts = [], assets = [] } = {}) {
      for (const doc of gifts) {
        tables.gifts.push({ id: doc.id, owner_id: ownerId, schema_version: typeof doc.schemaVersion === 'number' ? doc.schemaVersion : 0, doc: clone(doc), created_at: now().toISOString() });
      }
      for (const asset of assets) {
        const path = `${ownerId}/${asset.giftId}/${asset.id}`;
        tables.gift_assets.push({ id: asset.id, gift_id: asset.giftId, owner_id: ownerId, kind: 'photo', storage_path: path, bytes: asset.bytes, mime: asset.mime, width: asset.width, height: asset.height, created_at: asset.createdAt });
        files.set(path, asset.blob);
        fileMeta.set(path, { size: asset.blob.size, mimetype: asset.mime });
      }
    }
  };
}
