/* D1/D2 Edge Function (open-gift / send-reply / cleanup-assets) — ตรรกะใน supabase/functions/_shared/ ด้วย DB จำลอง
 * (ของจริงบน Supabase dev: tests/integration/ — npm run test:integration)
 * - ค่าฝั่ง server ตรงกับฝั่งแอป / ล็อกเวลาเหมือนแอป + ไม่ล็อกกลับหลังเปิด
 * - ล็อกอยู่ = ไม่มีเนื้อหาหรือรูป / ไม่พบ หมดอายุ ปิดแล้ว = 404 เหมือนกันทุกกรณี / CORS เฉพาะ origin ที่ resolveOrigins คืน
 * - ตอบขอบคุณ 5 ครั้ง / 60 วินาที / ตรวจ input / token จริงไม่ลง log
 * - D2: origin จาก secret ALLOWED_ORIGINS หรือ SUPABASE_URL / secret key จาก SUPABASE_SECRET_KEYS / cleanup-assets ด้วยตั๋ว
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CLEANUP, CLOUD, LIMITS, SHARE } from '../src/config.js';
import { REACTIONS } from '../src/content/reactions.js';
import { isLocked } from '../src/core/schedule.js';
import { encodeBase64Url, hashShareToken, newShareToken } from '../src/core/share-token.js';
import { handleCleanupAssets } from '../supabase/functions/_shared/cleanup-assets.js';
import { SERVER_CONFIG } from '../supabase/functions/_shared/config.js';
import { serviceKey } from '../supabase/functions/_shared/db.js';
import { environmentOf, parseOriginList, resolveOrigins } from '../supabase/functions/_shared/http.js';
import { redact } from '../supabase/functions/_shared/log.js';
import { handleOpenGift } from '../supabase/functions/_shared/open-gift.js';
import { lockState } from '../supabase/functions/_shared/schedule.js';
import { charLength, cleanReply, handleSendReply, replyDecision } from '../supabase/functions/_shared/send-reply.js';
import { clientIp } from '../supabase/functions/_shared/rate-limit.js';

const ORIGIN = 'http://localhost:5173';
const DEV_ORIGINS = resolveOrigins({ supabaseUrl: SERVER_CONFIG.projectUrls.dev });
const NOW = Date.parse('2026-12-01T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString();

const GIFT = {
  schemaVersion: 2, id: 'g1', createdAt: iso(NOW - 86400000), updatedAt: iso(NOW - 86400000),
  recipient: { name: 'มายด์' }, sender: { name: 'ปั๊ม' }, theme: 'xmas',
  packaging: { type: 'envelope', envelopeId: 'env-xmas' },
  blocks: [{ id: 'p', type: 'photo', assetId: 'a1', thumbAssetId: 'a2' }, { id: 'm', type: 'message', text: 'ข้อความลับ' }]
};

/** DB จำลอง: shares + replies ในหน่วยความจำ / กติกาตอบใช้ replyDecision (สเปกเดียวกับ public.insert_reply) */
function fakeDb({ now = NOW } = {}) {
  const shares = new Map();
  const replies = [];
  const opens = [];
  const db = {
    clock: now,
    async add(token, { doc = GIFT, expiresAt = now + 30 * 86400000, revokedAt = null, firstOpenedAt = null } = {}) {
      const hash = await hashShareToken(token);
      const share = { shareId: 's' + (shares.size + 1), giftId: doc.id, doc, expiresAt, revokedAt, firstOpenedAt };
      shares.set(hash, share);
      return share;
    },
    async findShare(hash) {
      const s = shares.get(hash);
      if (!s || s.revokedAt || s.expiresAt <= db.clock) return null;
      return { shareId: s.shareId, giftId: s.giftId, firstOpenedAt: s.firstOpenedAt, doc: s.doc, serverNow: iso(db.clock) };
    },
    async listAssets(giftId) {
      return giftId === 'g1' ? [{ id: 'a1', kind: 'photo', storagePath: 'u1/g1/a1', width: 640, height: 480 }, { id: 'a2', kind: 'thumb', storagePath: 'u1/g1/a2', width: 240, height: 180 }] : [];
    },
    async signUrls(paths, seconds) {
      return Object.fromEntries(paths.map((p) => [p, `https://example.supabase.co/storage/v1/object/sign/gift-assets/${p}?token=signed&exp=${seconds}`]));
    },
    async recordOpen(shareId) {
      opens.push(shareId);
      for (const s of shares.values()) if (s.shareId === shareId && !s.firstOpenedAt) s.firstOpenedAt = iso(db.clock);
    },
    async insertReply(shareId, reaction, text) {
      const previous = replies.filter((r) => r.shareId === shareId).map((r) => r.createdAt);
      const decision = replyDecision(previous, db.clock);
      if (decision.status !== 'ok') return { ...decision, count: previous.length };
      replies.push({ shareId, reaction, text, createdAt: iso(db.clock) });
      return { status: 'ok', count: previous.length + 1 };
    },
    // D5 (0004): นับต่อ IP รายนาทีแบบเดียวกับ public.rate_limit_hit — rateFail = จำลอง DB พลาด
    hits: new Map(),
    rateFail: false,
    async rateLimitHit(bucket, ip, limit) {
      if (db.rateFail) throw new Error('rate_limit_hit: 08006');
      const key = bucket + '|' + ip + '|' + Math.floor(db.clock / 60000);
      const n = (db.hits.get(key) || 0) + 1;
      db.hits.set(key, n);
      return n <= limit ? { allowed: true } : { allowed: false, retryAfter: 60 - Math.floor((db.clock % 60000) / 1000) };
    },
    replies, opens
  };
  return db;
}

function request(body, { origin = ORIGIN, method = 'POST', raw } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  return new Request('https://example.supabase.co/functions/v1/x', { method, headers, body: method === 'POST' ? (raw ?? JSON.stringify(body)) : undefined });
}

function logger() {
  const lines = [];
  return { lines, log: (event, fields = {}) => lines.push(JSON.stringify({ event, ...fields })) };
}

const open = async (db, body, opts) => {
  const { lines, log } = logger();
  const res = await handleOpenGift(request(body, opts), { origins: DEV_ORIGINS, db, log });
  return { res, body: res.status === 204 ? null : await res.json(), lines };
};
const reply = async (db, body, opts) => {
  const { lines, log } = logger();
  const res = await handleSendReply(request(body, opts), { origins: DEV_ORIGINS, db, log });
  return { res, body: await res.json(), lines };
};

describe('ค่าฝั่ง server ตรงกับฝั่งแอป (แหล่งเดียวต่อค่า — Edge Function import src/ ไม่ได้)', () => {
  it('origins / bucket / token / signed URL / กติกาตอบ / ปฏิกิริยา / ความยาวข้อความ', () => {
    for (const [name, env] of Object.entries(CLOUD.environments)) assert.deepEqual([...SERVER_CONFIG.origins[name]], [...env.origins], name);
    assert.deepEqual(Object.keys(SERVER_CONFIG.origins).sort(), Object.keys(CLOUD.environments).sort());
    assert.equal(SERVER_CONFIG.bucket, CLOUD.bucket);
    assert.equal(SERVER_CONFIG.tokenBytes, SHARE.tokenBytes);
    assert.equal(SERVER_CONFIG.signedUrlSeconds, SHARE.signedUrlSeconds);
    assert.equal(SERVER_CONFIG.replyMax, SHARE.replyMax);
    assert.equal(SERVER_CONFIG.replyIntervalSeconds, SHARE.replyIntervalSeconds);
    assert.equal(SERVER_CONFIG.replyTextMax, LIMITS.replyText);
    assert.deepEqual([...SERVER_CONFIG.reactions], [...REACTIONS]);
  });

  it('D2: URL ของโปรเจกต์ต่อ environment = CLOUD.environments.<env>.url / cleanup = CLEANUP', () => {
    assert.deepEqual(Object.keys(SERVER_CONFIG.projectUrls).sort(), Object.keys(CLOUD.environments).sort());
    for (const [name, env] of Object.entries(CLOUD.environments)) assert.equal(SERVER_CONFIG.projectUrls[name], env.url, name);
    assert.equal(SERVER_CONFIG.cleanup.batch, CLEANUP.batch);
    assert.equal(SERVER_CONFIG.cleanup.maxRounds, CLEANUP.maxRounds);
  });
});

describe('D2 origin ที่ function ยอมตอบ (resolveOrigins) / secret key (serviceKey)', () => {
  const DEV_URL = SERVER_CONFIG.projectUrls.dev;

  it('ไม่ได้ตั้ง ALLOWED_ORIGINS → origin ของ environment ที่ SUPABASE_URL ตรง (มี / ท้ายก็ได้)', () => {
    assert.equal(environmentOf(DEV_URL), 'dev');
    assert.equal(environmentOf(DEV_URL + '/'), 'dev');
    assert.deepEqual([...resolveOrigins({ supabaseUrl: DEV_URL })], [...CLOUD.environments.dev.origins]);
    assert.deepEqual([...resolveOrigins({ allowedOrigins: '', supabaseUrl: DEV_URL })], [...CLOUD.environments.dev.origins]);
  });

  it('URL ที่ไม่รู้จัก / ว่าง / prod ที่ยังไม่ตั้ง → ไม่ตอบใคร (ไม่ตกไป dev)', () => {
    for (const url of ['https://other.supabase.co', '', undefined, null]) {
      assert.equal(environmentOf(url), null, String(url));
      assert.deepEqual([...resolveOrigins({ supabaseUrl: url })], [], String(url));
    }
  });

  it('ALLOWED_ORIGINS ชนะ / ค่าที่ไม่ใช่ origin เต็มรูป (path, wildcard, ไม่มี scheme) ถูกตัด / ตั้งแต่ไม่มีค่าที่ใช้ได้ = ไม่ตอบใคร', () => {
    assert.deepEqual([...resolveOrigins({ allowedOrigins: 'http://127.0.0.1:5173, http://localhost:5173', supabaseUrl: 'https://other.supabase.co' })],
      ['http://127.0.0.1:5173', 'http://localhost:5173']);
    assert.deepEqual(parseOriginList('https://gift.example.app\n*, http://x.example/path, localhost:5173, https://ok.example'), ['https://gift.example.app', 'https://ok.example']);
    assert.deepEqual([...resolveOrigins({ allowedOrigins: '*', supabaseUrl: DEV_URL })], [], 'ตั้งผิด = ไม่ตอบใคร ไม่ตกไปค่าใน config');
  });

  it('handler ตอบเฉพาะ origin ในรายการที่ได้รับ', async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token);
    for (const origins of [[], SERVER_CONFIG.origins.prod, ['https://gift.example.app']]) {
      const res = await handleOpenGift(request({ token }), { origins, db, log: () => {} });
      assert.equal(res.status, 403, JSON.stringify(origins));
    }
    const ok = await handleOpenGift(request({ token }, { origin: 'https://gift.example.app' }), { origins: ['https://gift.example.app'], db, log: () => {} });
    assert.equal(ok.status, 200);
  });

  it('serviceKey: SUPABASE_SECRET_KEYS.default → SUPABASE_SERVICE_ROLE_KEY → ว่าง', () => {
    const env = (values) => (name) => values[name];
    assert.equal(serviceKey(env({ SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'k-new' }), SUPABASE_SERVICE_ROLE_KEY: 'k-old' })), 'k-new');
    assert.equal(serviceKey(env({ SUPABASE_SECRET_KEYS: '{broken', SUPABASE_SERVICE_ROLE_KEY: 'k-old' })), 'k-old');
    assert.equal(serviceKey(env({ SUPABASE_SECRET_KEYS: JSON.stringify({ other: 'x' }), SUPABASE_SERVICE_ROLE_KEY: 'k-old' })), 'k-old');
    assert.equal(serviceKey(env({})), '');
  });

  it('ล็อกเวลาเหมือน isLocked ของแอปทุกรูปแบบของ openAt / เคยเปิดแล้วไม่ล็อกกลับ', () => {
    const openAts = [undefined, 'ไม่ใช่วันที่', '2026-12-01', '2026-12-01T07:00:00+07:00', '2026-12-01T07:00:01+07:00', '2026-12-25T00:00:00+07:00', '2026-11-30T23:59:59.999Z', '2026-12-01T00:00:00.001Z', '2026-13-45T99:00:00Z'];
    for (const openAt of openAts) {
      const doc = openAt === undefined ? GIFT : { ...GIFT, schedule: { openAt, tz: 'Asia/Bangkok' } };
      assert.equal(lockState(doc, NOW, null).locked, isLocked(doc, NOW), String(openAt));
      assert.equal(lockState(doc, NOW, iso(NOW - 1000)).locked, false, 'เปิดแล้ว: ' + openAt);
    }
  });
});

describe('open-gift', () => {
  it('ถึงเวลาแล้ว: ของขวัญเต็ม + signed URL อายุ 1 ชม. ต่อ asset + นับการเปิด', async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token);
    const { res, body } = await open(db, { token });
    assert.equal(res.status, 200);
    assert.equal(body.locked, false);
    assert.deepEqual(body.gift, GIFT);
    assert.deepEqual(Object.keys(body.assets).sort(), ['a1', 'a2']);
    assert.equal(body.assets.a1.kind, 'photo');
    assert.match(body.assets.a1.url, /exp=3600/);
    assert.deepEqual([body.assets.a1.width, body.assets.a1.height], [640, 480], 'D4: ขนาดรูปให้หน้าผู้รับจองพื้นที่');
    assert.equal(body.serverNow, iso(db.clock), 'D4: เวลา server สำหรับคำนวณ offset ของนาฬิกาเครื่อง');
    assert.equal(body.expiresIn, 3600);
    assert.deepEqual(db.opens, ['s1']);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  });

  it('ยังไม่ถึงเวลา (เวลา server): คืนแค่ locked/openAt/ชื่อ/ธีม/การห่อ — ไม่มีข้อความ รูป URL และไม่นับว่าเปิด', async () => {
    const db = fakeDb(); const token = newShareToken();
    const openAt = '2026-12-25T00:00:00+07:00';
    await db.add(token, { doc: { ...GIFT, schedule: { openAt, tz: 'Asia/Bangkok', future: 1 } } });
    const { res, body } = await open(db, { token });
    assert.equal(res.status, 200);
    assert.deepEqual(body, { locked: true, openAt, serverNow: iso(db.clock), recipient: 'มายด์', sender: 'ปั๊ม', theme: 'xmas', packaging: GIFT.packaging });
    assert.ok(!JSON.stringify(body).includes('ข้อความลับ'));
    assert.deepEqual(db.opens, []);
    db.clock = Date.parse(openAt);
    const later = await open(db, { token });
    assert.equal(later.body.locked, false, 'ถึงเวลาตามนาฬิกา server แล้วเปิดได้');
  });

  it('peek (ตอนโหลดหน้า ก่อนผู้รับแตะ): ข้อมูลหน้ากล่องเท่านั้น ไม่มีเนื้อหา/รูป และไม่นับว่าเปิด — ทั้งตอนล็อกและปลดล็อกแล้ว', async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token);
    const { res, body } = await open(db, { token, peek: true });
    assert.equal(res.status, 200);
    assert.deepEqual(body, { locked: false, openAt: null, serverNow: iso(db.clock), recipient: 'มายด์', sender: 'ปั๊ม', theme: 'xmas', packaging: GIFT.packaging });
    assert.deepEqual(db.opens, []);
    const full = await open(db, { token, peek: 'true' });
    assert.equal(full.body.locked, false);
    assert.ok(full.body.gift, 'peek ต้องเป็น true จริงเท่านั้น');
    assert.deepEqual(db.opens, ['s1']);
  });

  it('เคยเปิดแล้ว แล้วผู้ส่งแก้เวลาเปิดเป็นอนาคต → ไม่ล็อกกลับ', async () => {
    const db = fakeDb(); const token = newShareToken();
    const share = await db.add(token);
    await open(db, { token });
    share.doc = { ...GIFT, schedule: { openAt: '2027-01-01T00:00:00+07:00', tz: 'Asia/Bangkok' } };
    const { body } = await open(db, { token });
    assert.equal(body.locked, false);
  });

  it('ไม่พบ / หมดอายุ / ปิดแล้ว / token ผิดรูปแบบ / body เสีย → 404 แบบเดียวกันทุกกรณี', async () => {
    const db = fakeDb();
    const expired = newShareToken(); const revoked = newShareToken();
    await db.add(expired, { expiresAt: NOW });
    await db.add(revoked, { revokedAt: NOW - 1 });
    const results = [];
    for (const body of [{ token: newShareToken() }, { token: expired }, { token: revoked }, { token: 'สั้นเกิน' }, {}, { token: 42 }]) results.push(await open(db, body));
    results.push(await open(db, null, { raw: 'not json' }));
    results.push(await open(db, null, { raw: JSON.stringify({ token: 'x'.repeat(5000) }) }));
    for (const r of results) {
      assert.equal(r.res.status, 404);
      assert.deepEqual(r.body, { error: 'not_found' });
    }
  });

  it('CORS: origin ใน config เท่านั้น / preflight / method อื่น', async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token);
    const foreign = await open(db, { token }, { origin: 'https://evil.example' });
    assert.equal(foreign.res.status, 403);
    assert.equal(foreign.res.headers.get('access-control-allow-origin'), null);
    const none = await open(db, { token }, { origin: null });
    assert.equal(none.res.status, 403);
    const pre = await open(db, null, { method: 'OPTIONS' });
    assert.equal(pre.res.status, 204);
    assert.equal(pre.res.headers.get('access-control-allow-origin'), ORIGIN);
    const get = await open(db, null, { method: 'GET' });
    assert.equal(get.res.status, 405);
    const prodOrigins = await handleOpenGift(request({ token }), { origins: SERVER_CONFIG.origins.prod, db, log: () => {} });
    assert.equal(prodOrigins.status, 403, 'origin ของ dev ใช้กับ prod ไม่ได้');
    const noOrigins = await handleOpenGift(request({ token }), { origins: resolveOrigins({}), db, log: () => {} });
    assert.equal(noOrigins.status, 403, 'หา environment ไม่ได้ = ไม่ตอบใคร');
  });

  it('DB ล้ม → 500 ข้อความกลางๆ ไม่มีรายละเอียด', async () => {
    const db = { ...fakeDb(), findShare: async () => { throw new Error('connection refused at 10.0.0.1'); } };
    const { res, body } = await open(db, { token: newShareToken() });
    assert.equal(res.status, 500);
    assert.deepEqual(body, { error: 'server' });
  });
});

describe('send-reply', () => {
  const opened = async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token, { firstOpenedAt: iso(NOW - 1000) });
    return { db, token };
  };

  it('ตอบได้ 5 ครั้งต่อลิงก์ ห่างกันอย่างน้อย 60 วินาที', async () => {
    const { db, token } = await opened();
    const first = await reply(db, { token, reaction: 'thanks', text: '  ขอบคุณมากนะ  ' });
    assert.equal(first.res.status, 201);
    assert.deepEqual(first.body, { ok: true, remaining: 4 });
    assert.equal(db.replies[0].text, 'ขอบคุณมากนะ');
    db.clock += 59_000;
    const soon = await reply(db, { token, reaction: 'love' });
    assert.equal(soon.res.status, 429);
    assert.deepEqual(soon.body, { error: 'too_soon', retryAfter: 1 });
    for (let i = 0; i < 4; i++) {
      db.clock += 60_000;
      assert.equal((await reply(db, { token, reaction: 'love' })).res.status, 201);
    }
    db.clock += 3600_000;
    const sixth = await reply(db, { token, reaction: 'miss' });
    assert.equal(sixth.res.status, 429);
    assert.deepEqual(sixth.body, { error: 'reply_limit' });
    assert.equal(db.replies.length, 5);
  });

  it('ตรวจ input: ปฏิกิริยาที่ไม่มี / ข้อความเกิน 200 ตัวอักษร / ไม่ใช่ string → 400 / ข้อความว่าง = ไม่มีข้อความ', async () => {
    const { db, token } = await opened();
    for (const body of [{ token, reaction: 'hate' }, { token }, { token, reaction: 'thanks', text: 'ก'.repeat(201) }, { token, reaction: 'thanks', text: 5 }]) {
      const r = await reply(db, body);
      assert.equal(r.res.status, 400, JSON.stringify(body).slice(0, 80));
      assert.deepEqual(r.body, { error: 'invalid' });
    }
    assert.deepEqual(cleanReply('thanks', '   '), { reaction: 'thanks', text: null });
    assert.deepEqual(cleanReply('thanks', 'ก'.repeat(200)), { reaction: 'thanks', text: 'ก'.repeat(200) });
    assert.equal(charLength('🎁'.repeat(200)), 200, 'นับ code point เหมือน char_length ของ Postgres');
    assert.ok(cleanReply('love', '🎁'.repeat(200)));
    assert.equal(db.replies.length, 0);
  });

  it('ผู้รับยังไม่เคยเปิดเห็นของขวัญ → 403 / ลิงก์ใช้ไม่ได้ → 404 แบบเดียวกับ open-gift', async () => {
    const db = fakeDb(); const fresh = newShareToken(); const revoked = newShareToken();
    await db.add(fresh);
    await db.add(revoked, { revokedAt: NOW - 1, firstOpenedAt: iso(NOW - 5000) });
    assert.equal((await reply(db, { token: fresh, reaction: 'thanks' })).res.status, 403);
    for (const token of [revoked, newShareToken(), 'xx']) {
      const r = await reply(db, { token, reaction: 'thanks' });
      assert.equal(r.res.status, 404);
      assert.deepEqual(r.body, { error: 'not_found' });
    }
  });

  it('replyDecision = สเปกของ SQL insert_reply', () => {
    const at = (s) => iso(NOW - s * 1000);
    assert.deepEqual(replyDecision([], NOW), { status: 'ok' });
    assert.deepEqual(replyDecision([at(60)], NOW), { status: 'ok' });
    assert.deepEqual(replyDecision([at(59.5)], NOW), { status: 'too_soon', retryAfter: 1 });
    assert.deepEqual(replyDecision([at(600), at(10)], NOW), { status: 'too_soon', retryAfter: 50 });
    assert.deepEqual(replyDecision([at(500), at(400), at(300), at(200), at(100)], NOW), { status: 'limit' });
  });
});

describe('log ไม่มี token จริง / ข้อความ / URL', () => {
  it('ทุกเส้นทางของทั้งสอง function: log ไม่มี token, hash เต็ม, ข้อความของขวัญ หรือ signed URL', async () => {
    const db = fakeDb();
    const token = newShareToken();
    const locked = newShareToken();
    await db.add(token, { firstOpenedAt: iso(NOW - 1) });
    await db.add(locked, { doc: { ...GIFT, schedule: { openAt: '2027-01-01T00:00:00+07:00', tz: 'Asia/Bangkok' } } });
    const lines = [];
    for (const r of [await open(db, { token }), await open(db, { token: locked }), await open(db, { token: newShareToken() }), await open(db, { token: 'bad' }),
      await reply(db, { token, reaction: 'thanks', text: 'ข้อความตอบลับ' }), await reply(db, { token, reaction: 'thanks' }), await reply(db, { token, reaction: 'nope' })]) lines.push(...r.lines);
    const all = lines.join('\n');
    assert.ok(lines.length >= 7);
    for (const secret of [token, locked, await hashShareToken(token), 'ข้อความลับ', 'ข้อความตอบลับ', 'signed']) assert.ok(!all.includes(secret), 'log มี ' + secret.slice(0, 12));
  });

  it('redact() ด่านสุดท้าย: ค่าที่หน้าตาเหมือน token หรือ URL ถูกแทน', () => {
    const token = encodeBase64Url(new Uint8Array(32).fill(7));
    assert.equal(redact('token=' + token), 'token=[redacted]');
    assert.equal(redact('see https://x.supabase.co/a?b=c done'), 'see [redacted-url] done');
  });
});

describe('D2 cleanup-assets', () => {
  const UUID_TICKET = '5b0b6a52-9d7c-4f1e-8a3b-2f6d1c0e9a77';
  function cleanupDb({ orphans = [], ticket = UUID_TICKET, claim = { minAgeSeconds: 86400, ownerId: null } } = {}) {
    const files = [...orphans];
    const calls = [];
    return {
      files, calls,
      async claimCleanupTicket(t) { calls.push('claim'); return t === ticket ? claim : null; },
      async listOrphans(minAge, owner, limit) { calls.push(`list:${minAge}:${owner}:${limit}`); return files.slice(0, limit); },
      async removeFiles(paths) { calls.push('remove:' + paths.length); for (const p of paths) files.splice(files.indexOf(p), 1); }
    };
  }
  const run = async (db, body, opts) => {
    const { lines, log } = logger();
    const res = await handleCleanupAssets(request(body, { origin: null, ...opts }), { db, log });
    return { res, body: await res.json(), lines };
  };

  it('ไม่มีตั๋ว / ไม่ใช่ uuid / ตั๋วที่ DB ไม่รับ → 404 เดียวกัน / GET → 405 / ไม่มี header CORS', async () => {
    const db = cleanupDb({ orphans: ['u/g/a'] });
    for (const body of [{}, { ticket: 'x' }, { ticket: 'not-a-uuid-at-all' }, { ticket: '00000000-0000-4000-8000-000000000000' }]) {
      const { res, body: out } = await run(db, body);
      assert.equal(res.status, 404);
      assert.deepEqual(out, { error: 'not_found' });
      assert.equal(res.headers.get('access-control-allow-origin'), null);
    }
    assert.equal((await handleCleanupAssets(request(null, { method: 'GET', origin: null }), { db, log: () => {} })).status, 405);
    assert.deepEqual(db.files, ['u/g/a'], 'ไม่ลบอะไร');
  });

  it('ตั๋วถูก → ลบไฟล์ค้างทีละ batch จนหมด ตามอายุ/folder ในตั๋ว / log มีแค่จำนวน (ไม่มี path)', async () => {
    const orphans = Array.from({ length: CLEANUP.batch + 7 }, (_, i) => `user-x/g/${i}`);
    const db = cleanupDb({ orphans, claim: { minAgeSeconds: 0, ownerId: 'user-x' } });
    const { res, body, lines } = await run(db, { ticket: UUID_TICKET });
    assert.equal(res.status, 200);
    assert.deepEqual(body, { removed: CLEANUP.batch + 7, more: false });
    assert.deepEqual(db.files, []);
    assert.deepEqual(db.calls, ['claim', `list:0:user-x:${CLEANUP.batch}`, `remove:${CLEANUP.batch}`, `list:0:user-x:${CLEANUP.batch}`, 'remove:7']);
    assert.ok(!lines.join('\n').includes('user-x'));
  });

  it('ไฟล์ค้างเกินที่ลบได้ในครั้งเดียว → หยุดที่ maxRounds และบอก more: true (รอบหน้าลบต่อ)', async () => {
    const db = cleanupDb({ orphans: Array.from({ length: CLEANUP.batch * CLEANUP.maxRounds + 1 }, (_, i) => 'f' + i) });
    const { body } = await run(db, { ticket: UUID_TICKET });
    assert.deepEqual(body, { removed: CLEANUP.batch * CLEANUP.maxRounds, more: true });
    assert.equal(db.files.length, 1);
  });

  it('ลบไฟล์พลาด → 500 ข้อความกลางๆ (log จริงผ่าน redact() — test ด้านบน)', async () => {
    const db = { ...cleanupDb({ orphans: ['a'] }), removeFiles: async () => { throw new Error('remove: 500 at https://x.supabase.co'); } };
    const { res, body } = await run(db, { ticket: UUID_TICKET });
    assert.equal(res.status, 500);
    assert.deepEqual(body, { error: 'server' });
  });
});

describe('D5 rate limit ต่อ IP (0004)', () => {
  const withIp = (ip, body) => new Request('https://example.supabase.co/functions/v1/x', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': ip + ', 10.0.0.1' }, body: JSON.stringify(body)
  });

  it('ค่าเพดานตรงกับ config ของแอป (open-gift 60 / send-reply 10 ครั้งต่อนาที)', () => {
    assert.deepEqual({ ...SERVER_CONFIG.rateLimit }, { ...SHARE.rateLimit });
    assert.deepEqual({ ...SHARE.rateLimit }, { openGift: 60, sendReply: 10 });
  });

  it('clientIp: cf-connecting-ip → ตัวแรกของ x-forwarded-for → x-real-ip → unknown', () => {
    const at = (headers) => clientIp(new Request('https://x.test/', { headers }));
    assert.equal(at({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8' }), '1.2.3.4');
    assert.equal(at({ 'x-forwarded-for': ' 5.6.7.8 , 10.0.0.1' }), '5.6.7.8');
    assert.equal(at({ 'x-real-ip': '9.9.9.9' }), '9.9.9.9');
    assert.equal(at({}), 'unknown');
  });

  it('open-gift: ครั้งที่ 61 ในนาทีเดียวจาก IP เดียว → 429 rate_limited + CORS / IP อื่นยังได้ / นาทีถัดไปได้ใหม่ / นับก่อนตรวจ token (เดามั่วก็โดน)', async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token);
    for (let i = 0; i < SHARE.rateLimit.openGift; i++) {
      const res = await handleOpenGift(withIp('203.0.113.7', { token: i % 2 ? token : newShareToken(), peek: true }), { origins: DEV_ORIGINS, db, log: () => {} });
      assert.notEqual(res.status, 429, 'ครั้งที่ ' + (i + 1));
    }
    const { lines, log } = logger();
    const over = await handleOpenGift(withIp('203.0.113.7', { token, peek: true }), { origins: DEV_ORIGINS, db, log });
    assert.equal(over.status, 429);
    assert.equal(over.headers.get('access-control-allow-origin'), ORIGIN);
    const body = await over.json();
    assert.equal(body.error, 'rate_limited');
    assert.ok(body.retryAfter >= 1 && body.retryAfter <= 60);
    assert.ok(!lines.join('').includes('203.0.113.7'), 'ไม่ log IP');
    assert.equal((await handleOpenGift(withIp('198.51.100.1', { token, peek: true }), { origins: DEV_ORIGINS, db, log: () => {} })).status, 200);
    db.clock += 60000;
    assert.equal((await handleOpenGift(withIp('203.0.113.7', { token, peek: true }), { origins: DEV_ORIGINS, db, log: () => {} })).status, 200);
  });

  it('send-reply: ครั้งที่ 11 ต่อนาที → 429 rate_limited (แยกจาก reply_limit / too_soon) / preflight ไม่นับ', async () => {
    const db = fakeDb();
    for (let i = 0; i < 5; i++) {
      await handleSendReply(new Request('https://x.test/', { method: 'OPTIONS', headers: { origin: ORIGIN, 'x-forwarded-for': '203.0.113.9' } }), { origins: DEV_ORIGINS, db, log: () => {} });
    }
    for (let i = 0; i < SHARE.rateLimit.sendReply; i++) {
      const res = await handleSendReply(withIp('203.0.113.9', { token: newShareToken(), reaction: 'love' }), { origins: DEV_ORIGINS, db, log: () => {} });
      assert.equal(res.status, 404);
    }
    const over = await handleSendReply(withIp('203.0.113.9', { token: newShareToken(), reaction: 'love' }), { origins: DEV_ORIGINS, db, log: () => {} });
    assert.equal(over.status, 429);
    assert.equal((await over.json()).error, 'rate_limited');
  });

  it('ตรวจเพดานไม่ได้ (DB พลาด) → ปล่อยผ่าน + log rate.error (ไม่มี IP / token)', async () => {
    const db = fakeDb(); const token = newShareToken();
    await db.add(token);
    db.rateFail = true;
    const { lines, log } = logger();
    const res = await handleOpenGift(withIp('203.0.113.5', { token, peek: true }), { origins: DEV_ORIGINS, db, log });
    assert.equal(res.status, 200);
    assert.ok(lines.some((l) => l.includes('rate.error')));
    assert.ok(!lines.join('').includes('203.0.113.5') && !lines.join('').includes(token));
  });
});
