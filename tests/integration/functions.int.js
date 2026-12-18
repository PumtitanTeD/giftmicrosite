/* D2 integration: Edge Function open-gift / send-reply บน Supabase dev จริง
 * - peek ไม่มีเนื้อหาและไม่นับว่าเปิด / ยังไม่ถึง openAt = ล็อก ไม่มีเนื้อหา / ถึงเวลา = doc + signed URL ที่โหลดได้จริง
 * - ปิดแล้ว / หมดอายุ / token มั่ว → 404 แบบเดียวกันทุกตัวอักษร / CORS จาก origin อื่นถูกปฏิเสธ
 * - send-reply: ก่อนเปิดตอบไม่ได้ / ห่างไม่ถึง 60 วินาทีไม่ได้ / ครั้งที่ 6 ไม่ได้ / เจ้าของอ่านคำตอบได้
 * token ที่ใช้ในรอบนี้เขียนลง os.tmpdir() (ไม่อยู่ใน repo) เพื่อตรวจว่าไม่มีใน log ของ function ด้วย query_logs (SHARING.md "ตรวจ log")
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { SHARE } from '../../src/config.js';
import { REACTIONS } from '../../src/content/reactions.js';
import { newShareToken } from '../../src/core/share-token.js';
import {
  SECRET_MESSAGE, admin, callFunction, createUser, deleteUser, leftovers, must, newGift, nextRateWindow, photoInput, sweepTestUsers
} from './helpers.js';

const TOKENS_FILE = path.join(os.tmpdir(), 'giftmicrosite-d2-integration-tokens.json');
const PEEK_KEYS = ['locked', 'openAt', 'packaging', 'recipient', 'sender', 'serverNow', 'theme']; // serverNow = D4 (นับถอยหลังตามเวลา server)
let A;
let B;
const usedTokens = [];
let open; // ของขวัญที่เปิดได้ทันที + รูป
let scheduled; // ของขวัญตั้งเวลาเปิดอีก 10 นาที

async function giftWithShare(input) {
  const { gift, assets } = newGift(input);
  await A.storage.gifts.save(gift, assets);
  const share = await A.storage.shares.create(gift.id);
  usedTokens.push(share.token);
  return { gift, assets, ...share };
}
const shareRow = (shareId) => must(admin().from('shares').select('open_count, first_opened_at').eq('id', shareId).single(), 'share');
const inMinutes = (min) => new Date(Date.now() + min * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z');

before(async () => {
  await sweepTestUsers();
  A = await createUser('fna');
  B = await createUser('fnb');
  open = await giftWithShare({ photo: photoInput(1500, 400) });
  scheduled = await giftWithShare({ schedule: { openAt: inMinutes(10), tz: 'Asia/Bangkok' } });
});

after(async () => {
  writeFileSync(TOKENS_FILE, JSON.stringify(usedTokens));
  console.log(`token ของรอบนี้ (${usedTokens.length} ตัว — ตรวจ log ด้วย query_logs): ${TOKENS_FILE}`);
  for (const user of [A, B]) if (user) await deleteUser(user.id);
  assert.deepEqual(await leftovers([A, B].filter(Boolean).map((u) => u.id)), []);
});

describe('open-gift', () => {
  it('peek: ข้อมูลหน้ากล่องเท่านั้น (ไม่มีข้อความ ของขวัญ รูป URL) และไม่นับว่าเปิด', async () => {
    const res = await callFunction('open-gift', { token: open.token, peek: true });
    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(res.json).sort(), PEEK_KEYS);
    assert.equal(res.json.locked, false);
    assert.equal(res.json.recipient, 'มายด์');
    assert.ok(Math.abs(Date.parse(res.json.serverNow) - Date.now()) < 60_000, 'serverNow = เวลา DB (เครื่อง test ไม่ควรเพี้ยนเกิน 1 นาที)');
    assert.ok(!res.text.includes(SECRET_MESSAGE) && !res.text.includes('http'), 'ไม่มีข้อความ / URL');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await shareRow(open.shareId), { open_count: 0, first_opened_at: null });
  });

  it('send-reply ก่อนผู้รับเปิดเห็นเนื้อหา → 403 not_opened (peek ไม่นับ)', async () => {
    const res = await callFunction('send-reply', { token: open.token, reaction: 'love' });
    assert.equal(res.status, 403);
    assert.deepEqual(res.json, { error: 'not_opened' });
  });

  it('ถึงเวลาแล้ว: doc เต็ม + signed URL ของรูปและรูปย่อที่โหลดได้จริง (ขนาดตรง) + นับการเปิด', async () => {
    const res = await callFunction('open-gift', { token: open.token });
    assert.equal(res.status, 200);
    assert.equal(res.json.locked, false);
    assert.equal(res.json.gift.id, open.gift.id);
    assert.deepEqual(res.json.gift, open.gift);
    assert.equal(res.json.expiresIn, SHARE.signedUrlSeconds);
    const byId = Object.fromEntries(open.assets.map((a) => [a.id, a]));
    assert.deepEqual(Object.keys(res.json.assets).sort(), Object.keys(byId).sort());
    assert.ok(res.json.serverNow);
    for (const [id, { kind, url, width, height }] of Object.entries(res.json.assets)) {
      assert.ok(['photo', 'thumb'].includes(kind));
      assert.deepEqual([width, height], [byId[id].width, byId[id].height], 'D4: ขนาดรูปให้หน้าผู้รับจองพื้นที่');
      const file = await fetch(url);
      assert.equal(file.status, 200, kind);
      assert.equal((await file.arrayBuffer()).byteLength, byId[id].bytes, kind);
    }
    const row = await shareRow(open.shareId);
    assert.equal(row.open_count, 1);
    assert.ok(row.first_opened_at);
  });

  it('ยังไม่ถึง openAt (นาฬิกา server): ทั้ง peek และ open ได้แค่หน้าล็อก ไม่มีเนื้อหา และไม่นับ', async () => {
    for (const peek of [true, false]) {
      const res = await callFunction('open-gift', { token: scheduled.token, ...(peek ? { peek } : {}) });
      assert.equal(res.status, 200);
      assert.deepEqual(Object.keys(res.json).sort(), PEEK_KEYS);
      assert.equal(res.json.locked, true);
      assert.equal(res.json.openAt, scheduled.gift.schedule.openAt);
      assert.ok(!res.text.includes(SECRET_MESSAGE));
    }
    assert.deepEqual(await shareRow(scheduled.shareId), { open_count: 0, first_opened_at: null });
  });

  it('openAt ผ่านไปแล้ว (เวลาใน DB) → เปิดได้ทันที', async () => {
    const doc = { ...scheduled.gift, schedule: { ...scheduled.gift.schedule, openAt: inMinutes(-1) } };
    await must(admin().from('gifts').update({ doc }).eq('id', scheduled.gift.id), 'move openAt');
    const res = await callFunction('open-gift', { token: scheduled.token });
    assert.equal(res.status, 200);
    assert.equal(res.json.locked, false);
    assert.equal(res.json.gift.blocks.find((b) => b.type === 'message').text, SECRET_MESSAGE);
  });

  it('ปิดแล้ว / หมดอายุ / token ไม่มีอยู่ / ผิดรูปแบบ / body เสีย → 404 แบบเดียวกันทุกตัวอักษร (ทั้งสอง function)', async () => {
    const revoked = await giftWithShare({});
    await A.storage.shares.revoke(revoked.shareId);
    const expired = await giftWithShare({});
    await must(A.client.from('shares').update({ expires_at: inMinutes(-1) }).eq('id', expired.shareId), 'expire');
    const unknown = newShareToken();
    usedTokens.push(unknown);
    const bodies = [
      { token: revoked.token }, { token: expired.token }, { token: unknown }, { token: 'abc' }, { token: unknown.slice(0, 42) + '=' }, {}
    ];
    const seen = new Set();
    for (const body of bodies) {
      for (const [name, extra] of [['open-gift', { peek: true }], ['open-gift', {}], ['send-reply', { reaction: 'love' }]]) {
        const res = await callFunction(name, { ...body, ...extra });
        assert.equal(res.status, 404, `${name} ${JSON.stringify(Object.keys(body))}`);
        seen.add(res.text);
      }
    }
    const broken = await callFunction('open-gift', null, { raw: '{not json' });
    assert.equal(broken.status, 404);
    seen.add(broken.text);
    assert.deepEqual([...seen], ['{"error":"not_found"}']);
  });

  it('CORS: origin อื่น / ไม่มี Origin → 403 ไม่มี header CORS / preflight ของ origin ที่อนุญาต → 204 / GET → 405', async () => {
    for (const name of ['open-gift', 'send-reply']) {
      for (const origin of ['https://evil.example', 'http://localhost:5174', null]) {
        for (const method of ['POST', 'OPTIONS']) {
          const res = await callFunction(name, { token: open.token }, { origin, method });
          assert.equal(res.status, 403, `${name} ${method} ${origin}`);
          assert.equal(res.headers.get('access-control-allow-origin'), null);
          assert.ok(!res.text.includes(SECRET_MESSAGE));
        }
      }
      const pre = await callFunction(name, null, { method: 'OPTIONS' });
      assert.equal(pre.status, 204);
      assert.equal(pre.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');
      const local = await callFunction(name, null, { method: 'OPTIONS', origin: 'http://localhost:5173' });
      assert.equal(local.headers.get('access-control-allow-origin'), 'http://localhost:5173');
      assert.equal((await callFunction(name, null, { method: 'GET' })).status, 405);
    }
  });
});

describe('send-reply', () => {
  // D5: send-reply จำกัด SHARE.rateLimit.sendReply ครั้ง/นาที/IP — test ก่อนหน้าเรียกไปแล้ว 7 ครั้ง ชุดนี้อีก 8 → เริ่มที่นาทีใหม่
  before(() => nextRateWindow());
  // กติกาห่างกัน 60 วินาทีตัดสินจาก created_at ใน DB — ย้อนเวลาคำตอบเดิมด้วย secret key แทนการรอจริง 4 นาที
  const backdate = async (shareId) => {
    const rows = await must(admin().from('replies').select('id, created_at').eq('share_id', shareId), 'replies');
    for (const row of rows) {
      const at = new Date(Date.parse(row.created_at) - (SHARE.replyIntervalSeconds + 1) * 1000).toISOString();
      await must(admin().from('replies').update({ created_at: at }).eq('id', row.id), 'backdate');
    }
  };

  it('input ผิด → 400 (ปฏิกิริยาที่ไม่มี / ข้อความเกิน 200 ตัวอักษร)', async () => {
    assert.equal((await callFunction('send-reply', { token: open.token, reaction: 'hate' })).status, 400);
    assert.equal((await callFunction('send-reply', { token: open.token, reaction: 'love', text: 'ก'.repeat(201) })).status, 400);
  });

  it('ครั้งแรกได้ / ห่างไม่ถึง 60 วินาที → 429 too_soon / ครบ 5 ครั้งแล้วครั้งที่ 6 → 429 reply_limit', async () => {
    const first = await callFunction('send-reply', { token: open.token, reaction: REACTIONS[0], text: '  ขอบคุณมาก  ' });
    assert.equal(first.status, 201);
    assert.deepEqual(first.json, { ok: true, remaining: SHARE.replyMax - 1 });

    const soon = await callFunction('send-reply', { token: open.token, reaction: REACTIONS[1] });
    assert.equal(soon.status, 429);
    assert.equal(soon.json.error, 'too_soon');
    assert.ok(soon.json.retryAfter >= 1 && soon.json.retryAfter <= SHARE.replyIntervalSeconds, String(soon.json.retryAfter));

    for (let n = 2; n <= SHARE.replyMax; n++) {
      await backdate(open.shareId);
      const res = await callFunction('send-reply', { token: open.token, reaction: REACTIONS[n % REACTIONS.length] });
      assert.equal(res.status, 201, 'ครั้งที่ ' + n);
      assert.equal(res.json.remaining, SHARE.replyMax - n);
    }
    await backdate(open.shareId);
    const sixth = await callFunction('send-reply', { token: open.token, reaction: 'love' });
    assert.equal(sixth.status, 429);
    assert.deepEqual(sixth.json, { error: 'reply_limit' });
    assert.equal((await must(admin().from('replies').select('id').eq('share_id', open.shareId), 'count')).length, SHARE.replyMax);
  });

  it('เจ้าของอ่านคำตอบได้ (ข้อความตัดช่องว่างแล้ว) / ผู้ใช้อื่นอ่านไม่ได้', async () => {
    const replies = await A.storage.shares.replies([open.gift.id]);
    assert.equal(replies.length, SHARE.replyMax);
    assert.equal(replies[0].text, 'ขอบคุณมาก');
    assert.equal(replies[0].reaction, REACTIONS[0]);
    assert.deepEqual(await B.storage.shares.replies([open.gift.id]), []);
  });
});
