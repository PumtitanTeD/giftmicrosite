/* D4 ลิงก์ลับ: core/share.js + router #/g/<token> + services/cloud/receiver.js (fetch จำลอง) + services/share-links.js
 * + cloud adapter (overview / ลิงก์เดียวต่อของขวัญ บน Supabase จำลอง)
 * ของจริงกับ Supabase dev: tests/integration/functions.int.js + tests/e2e/quick/share.spec.js
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CLOUD, SHARE } from '../src/config.js';
import { createGift } from '../src/core/gift.js';
import { activeShare, clockOffset, peekGift, scheduleEditable, shareBadges, shareLink } from '../src/core/share.js';
import { newShareToken } from '../src/core/share-token.js';
import { createReceiverApi } from '../src/services/cloud/receiver.js';
import { createPendingShare, createShareLinks } from '../src/services/share-links.js';
import { createCloudStorage } from '../src/services/storage/cloud.js';
import { createMemoryStore } from '../src/services/storage/preferences.js';
import { parseHash } from '../src/ui/router.js';
import { createFakeSupabase } from './shared/fake-supabase.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = Date.parse('2026-12-01T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const share = (over = {}) => ({ id: 's1', giftId: 'g1', createdAt: iso(NOW - 1000), expiresAt: iso(NOW + 86400000), revokedAt: null, firstOpenedAt: null, openCount: 0, ...over });

describe('core/share.js', () => {
  it('shareLink: <หน้าเว็บ>#/g/<token> (hash เดิมถูกตัด) / router อ่าน token กลับได้ตรงตัว', () => {
    const token = newShareToken();
    const link = shareLink('https://gift.example.app/#/view/abc', token);
    assert.equal(link, 'https://gift.example.app/#/g/' + token);
    assert.deepEqual(parseHash(new URL(link).hash), { name: 'receive', params: { token } });
    assert.deepEqual(parseHash('#/g/'), { name: 'home', params: {} });
    assert.deepEqual(parseHash('#/g/a/b'), { name: 'home', params: {} });
  });

  it('activeShare: ยังไม่ปิด + ยังไม่หมดอายุ (ใหม่สุดก่อน) / ไม่มี = null', () => {
    assert.equal(activeShare([], NOW), null);
    assert.equal(activeShare([share({ revokedAt: iso(NOW - 1) })], NOW), null);
    assert.equal(activeShare([share({ expiresAt: iso(NOW) })], NOW), null, 'หมดอายุพอดี = ใช้ไม่ได้');
    const older = share({ id: 'old', createdAt: iso(NOW - 5000) });
    assert.equal(activeShare([older, share({ id: 'new' })], NOW).id, 'new');
  });

  it('shareBadges: เปิดแล้ว (ลิงก์ใดก็ได้ แม้ปิดไปแล้ว) ชนะ "ส่งลิงก์แล้ว" / ลิงก์ปิดหมด = ไม่มีป้ายส่ง / คำตอบเรียงเก่าไปใหม่', () => {
    const badges = shareBadges([
      share({ giftId: 'sent' }),
      share({ giftId: 'opened', revokedAt: iso(NOW - 1), firstOpenedAt: iso(NOW - 5) }),
      share({ giftId: 'closed', revokedAt: iso(NOW - 1) })
    ], [
      { giftId: 'opened', reaction: 'love', text: null, createdAt: iso(NOW - 1) },
      { giftId: 'opened', reaction: 'thanks', text: 'ขอบคุณ', createdAt: iso(NOW - 9) }
    ], NOW);
    assert.deepEqual(badges.get('sent'), { sent: true, opened: false, replies: [] });
    assert.deepEqual(badges.get('opened').replies.map((r) => r.reaction), ['thanks', 'love']);
    assert.equal(badges.get('opened').opened, true);
    assert.equal(badges.get('opened').sent, false);
    assert.deepEqual(badges.get('closed'), { sent: false, opened: false, replies: [] });
    assert.equal(badges.get('none'), undefined);
  });

  it('scheduleEditable: แก้ได้จนถึง openAt / ถึงเวลาแล้ว หรือผู้รับเปิดลิงก์แล้ว = แก้ไม่ได้ (กติกาเดียวกับ DB schedule/passed)', () => {
    const at = (ms) => ({ schedule: { openAt: iso(ms), tz: 'Asia/Bangkok' } });
    assert.equal(scheduleEditable(at(NOW + 60000), [], NOW), true);
    assert.equal(scheduleEditable(at(NOW), [], NOW), false);
    assert.equal(scheduleEditable(at(NOW - 1), [], NOW), false);
    assert.equal(scheduleEditable({}, [], NOW), true);
    assert.equal(scheduleEditable({}, [share({ firstOpenedAt: iso(NOW - 1) })], NOW), false);
  });

  it('clockOffset: เวลา server เทียบกับจุดกึ่งกลางของการส่ง–รับ / อ่านไม่ได้ = 0', () => {
    assert.equal(clockOffset(iso(NOW + 86400000), NOW - 100, NOW + 100), 86400000, 'เครื่องช้าไป 1 วัน');
    assert.equal(clockOffset(iso(NOW - 86400000), NOW, NOW), -86400000, 'เครื่องเร็วไป 1 วัน');
    assert.equal(clockOffset('', NOW, NOW), 0);
    assert.equal(clockOffset(undefined, NOW, NOW), 0);
  });

  it('peekGift: ชื่อ + ธีม (ไม่รู้จัก = ธีมเริ่มต้น) + การห่อ — ไม่มีเนื้อหา', () => {
    const gift = peekGift({ locked: false, openAt: null, serverNow: iso(NOW), recipient: 'มายด์', sender: 'ปั๊ม', theme: 'default', packaging: { type: 'envelope', envelopeId: 'env-kraft' } });
    assert.deepEqual(gift, { recipient: { name: 'มายด์' }, sender: { name: 'ปั๊ม' }, theme: 'warm', blocks: [], packaging: { type: 'envelope', envelopeId: 'env-kraft' } });
    assert.equal(peekGift({ recipient: 1, sender: null, theme: 'nope', packaging: [] }).theme, 'warm');
    assert.equal('packaging' in peekGift({ packaging: null }), false);
  });
});

/** fetch จำลอง: จด request ทุกตัว แล้วตอบตาม handler */
function fakeFetch(handler) {
  const requests = [];
  const fn = async (url, init = {}) => {
    requests.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    const result = await handler(url, init);
    if (result instanceof Error) throw result;
    const { status = 200, json = {}, blob } = result;
    return { ok: status >= 200 && status < 300, status, json: async () => json, blob: async () => blob };
  };
  fn.requests = requests;
  return fn;
}

describe('services/cloud/receiver.js (หน้าผู้รับ — fetch ล้วน)', () => {
  const URL_ = CLOUD.environments.dev.url;

  it('open: POST ไป open-gift — token อยู่ใน body เท่านั้น / no-referrer / ไม่ส่ง cookie / ไม่ cache / peek ต้องเป็น true จริง', async () => {
    const token = newShareToken();
    const fetchImpl = fakeFetch(() => ({ json: { locked: false, openAt: null, serverNow: iso(NOW) } }));
    const api = createReceiverApi({ url: URL_, fetchImpl, now: () => NOW });
    await api.open(token, { peek: true });
    await api.open(token);
    const [peek, full] = fetchImpl.requests;
    assert.equal(peek.url, URL_ + '/functions/v1/open-gift');
    assert.ok(!peek.url.includes(token));
    assert.deepEqual(peek.body, { token, peek: true });
    assert.deepEqual(full.body, { token });
    assert.equal(peek.init.method, 'POST');
    assert.equal(peek.init.referrerPolicy, 'no-referrer');
    assert.equal(peek.init.credentials, 'omit');
    assert.equal(peek.init.cache, 'no-store');
    assert.deepEqual(Object.keys(peek.init.headers), ['content-type'], 'ไม่มี key / JWT');
  });

  it('open: คืน clockOffset จาก serverNow (นาฬิกาเครื่องเพี้ยน +1 วัน → offset −1 วัน)', async () => {
    const api = createReceiverApi({ url: URL_, fetchImpl: fakeFetch(() => ({ json: { locked: true, openAt: iso(NOW + 3600000), serverNow: iso(NOW) } })), now: () => NOW + 86400000 });
    const result = await api.open(newShareToken(), { peek: true });
    assert.equal(result.clockOffset, -86400000);
    assert.equal(result.locked, true);
  });

  it('error: 404 = link/not-found (ทุกกรณี) / เน็ตหลุด + 5xx = cloud/offline / 429 = reply/limit | reply/too-soon / อื่น = cloud/failed', async () => {
    const cases = [
      [{ status: 404, json: { error: 'not_found' } }, 'link/not-found'],
      [new TypeError('Failed to fetch'), 'cloud/offline'],
      [{ status: 500, json: { error: 'server' } }, 'cloud/offline'],
      [{ status: 503, json: null }, 'cloud/offline'],
      [{ status: 429, json: { error: 'reply_limit' } }, 'reply/limit'],
      [{ status: 429, json: { error: 'too_soon', retryAfter: 30 } }, 'reply/too-soon'],
      [{ status: 429, json: { error: 'rate_limited', retryAfter: 30 } }, 'cloud/rate-limited'], // D5 ต่อ IP
      [{ status: 403, json: { error: 'not_opened' } }, 'cloud/failed'],
      [{ status: 400, json: { error: 'invalid' } }, 'cloud/failed']
    ];
    for (const [response, code] of cases) {
      const api = createReceiverApi({ url: URL_, fetchImpl: fakeFetch(() => response) });
      await assert.rejects(api.reply(newShareToken(), 'love', ''), (err) => err.code === code, code);
    }
  });

  it('reply: ส่ง text เมื่อมี / คืน remaining / รูป: โหลดไม่ได้ = cloud/offline', async () => {
    const token = newShareToken();
    const fetchImpl = fakeFetch((url) => (url.includes('send-reply') ? { status: 201, json: { ok: true, remaining: 3 } } : { status: 400, json: {} }));
    const api = createReceiverApi({ url: URL_, fetchImpl });
    assert.deepEqual(await api.reply(token, 'love', 'ขอบคุณ'), { remaining: 3 });
    await api.reply(token, 'thanks', '');
    assert.equal(fetchImpl.requests[0].url, URL_ + '/functions/v1/send-reply');
    assert.deepEqual(fetchImpl.requests[0].body, { token, reaction: 'love', text: 'ขอบคุณ' });
    assert.deepEqual(fetchImpl.requests[1].body, { token, reaction: 'thanks' });
    await assert.rejects(api.image('https://x.supabase.co/storage/v1/object/sign/a?token=t'), (err) => err.code === 'cloud/offline');
  });

  it('ไฟล์ของหน้าผู้รับไม่มี console.* (token ห้ามอยู่ใน log ฝั่ง client) และไม่ import supabase-js / storage', () => {
    for (const file of ['src/services/cloud/receiver.js', 'src/ui/views/receive.js']) {
      const code = readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      assert.doesNotMatch(code, /console\./, file);
      assert.doesNotMatch(code, /vendor\/supabase|services\/storage|indexedDB|localStorage/, file);
    }
  });
});

describe('services/share-links.js', () => {
  it('token ของลิงก์แยกต่อบัญชี / ลืมได้ / ค่าเสีย = ไม่มี', () => {
    const store = createMemoryStore();
    const links = createShareLinks(store);
    const token = newShareToken();
    links.remember('acc-a', 'g1', 's1', token);
    assert.deepEqual(links.get('acc-a', 'g1'), { shareId: 's1', token });
    assert.equal(links.get('acc-b', 'g1'), null, 'บัญชีอื่นไม่เห็น');
    links.forget('acc-a', 'g1');
    assert.equal(links.get('acc-a', 'g1'), null);
    store.setItem('giftmicrosite.shareLinks', '{broken');
    assert.equal(createShareLinks(store).get('acc-a', 'g1'), null);
    store.setItem('giftmicrosite.shareLinks', JSON.stringify({ v: 1, accounts: { a: { g: { shareId: 's', token: 'ไม่ใช่ token' } } } }));
    assert.equal(createShareLinks(store).get('a', 'g'), null);
  });

  it('เจตนา "ส่งลิงก์" ข้าม redirect: ใช้ครั้งเดียว / หมดอายุตาม SHARE.pendingMinutes / ค่าเสีย = null', () => {
    const store = createMemoryStore();
    let now = NOW;
    const pending = createPendingShare(store, () => now);
    pending.set('g1');
    assert.equal(pending.take(), 'g1');
    assert.equal(pending.take(), null, 'ใช้ครั้งเดียว');
    pending.set('g2');
    now += SHARE.pendingMinutes * 60000 + 1;
    assert.equal(pending.take(), null, 'หมดอายุ');
    store.setItem('giftmicrosite.pendingShare', '{bad');
    assert.equal(pending.take(), null);
  });
});

describe('cloud adapter: ลิงก์ลับ (D4)', () => {
  const make = () => createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messageText: 'สวัสดี' });

  it('สร้างลิงก์ใหม่ = ลิงก์เดิมของของขวัญนั้นถูกปิด (ลิงก์ที่ใช้ได้ครั้งละ 1) / ปิดซ้ำไม่เปลี่ยนเวลาเดิม', async () => {
    let now = NOW;
    const client = createFakeSupabase({ now: () => new Date(now) });
    const storage = createCloudStorage({ client });
    const { gift } = make();
    await storage.gifts.save(gift);
    const first = await storage.shares.create(gift.id);
    now += 1000;
    const second = await storage.shares.create(gift.id);
    const list = await storage.shares.list(gift.id);
    assert.equal(activeShare(list, now).id, second.shareId);
    const old = list.find((s) => s.id === first.shareId);
    assert.ok(old.revokedAt);
    now += 1000;
    await storage.shares.revoke(first.shareId);
    assert.equal((await storage.shares.list(gift.id)).find((s) => s.id === first.shareId).revokedAt, old.revokedAt);
  });

  it('overview: ลิงก์ + คำตอบของทุกชิ้นในบัญชี (ไม่มี token) → shareBadges', async () => {
    const client = createFakeSupabase();
    const storage = createCloudStorage({ client });
    const a = make(); const b = make();
    await storage.gifts.save(a.gift);
    await storage.gifts.save(b.gift);
    const created = await storage.shares.create(a.gift.id);
    client.tables.shares[0].first_opened_at = iso(NOW);
    client.tables.replies.push({ id: 'r1', share_id: created.shareId, gift_id: a.gift.id, reaction: 'love', text: null, created_at: iso(NOW) });
    const overview = await storage.shares.overview();
    assert.ok(!JSON.stringify(overview).includes(created.token));
    assert.deepEqual(overview.shares.map((s) => s.giftId), [a.gift.id]);
    const badges = shareBadges(overview.shares, overview.replies, NOW);
    assert.equal(badges.get(a.gift.id).opened, true);
    assert.equal(badges.get(a.gift.id).replies.length, 1);
    assert.equal(badges.get(b.gift.id), undefined);
  });
});

describe('พรีวิวลิงก์ในแอปแชท (index.html og / twitter)', () => {
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const meta = (attr, name) => {
    const match = new RegExp(`<meta ${attr}="${name}" content="([^"]*)">`).exec(html);
    assert.ok(match, name);
    return match[1];
  };

  it('ข้อความกลางตามบรีฟ D4 เท่านั้น (ไม่มีตัวแปร / ชื่อ / ข้อความของผู้ใช้)', () => {
    assert.equal(meta('property', 'og:title'), 'มีของขวัญถึงคุณ 🎁');
    assert.equal(meta('property', 'og:description'), 'แตะเพื่อเปิดของขวัญ');
    assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
    assert.equal(meta('name', 'twitter:title'), meta('property', 'og:title'));
    assert.equal(meta('name', 'twitter:description'), meta('property', 'og:description'));
    assert.equal(meta('name', 'twitter:image'), meta('property', 'og:image'));
    assert.doesNotMatch(html, /[{}]/, 'ไม่มีช่องให้แทนค่า');
  });

  it('og:image = JPEG 1200×630 ที่มีอยู่จริง', () => {
    // D5: URL เต็มของ prod (แอปแชทไม่อ่าน path สัมพัทธ์) → ไฟล์เดียวกันใน repo
    const site = 'https://' + CLOUD.environments.prod.hosts[0] + '/';
    assert.equal(meta('property', 'og:url'), site);
    const image = meta('property', 'og:image');
    assert.ok(image.startsWith(site), image);
    const file = readFileSync(path.join(ROOT, image.slice(site.length)));
    assert.deepEqual([...file.subarray(0, 2)], [0xff, 0xd8], 'JPEG');
    let size = null;
    for (let i = 2; i < file.length - 9 && !size; ) {
      if (file[i] !== 0xff) { i++; continue; }
      const marker = file[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) size = [file.readUInt16BE(i + 7), file.readUInt16BE(i + 5)];
      else i += 2 + file.readUInt16BE(i + 2);
    }
    assert.deepEqual(size, [1200, 630]);
    assert.deepEqual([meta('property', 'og:image:width'), meta('property', 'og:image:height')], ['1200', '630']);
  });
});

describe('ไฟล์ของ D4 อยู่ในกฎ layer', () => {
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

  it('ไม่มีไฟล์ใน src ที่ log token หรือ hash ของ token (console.* ที่มีคำว่า token)', () => {
    const bad = walk(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'))
      .filter((f) => /console\.\w+\([^)]*token/i.test(readFileSync(f, 'utf8')));
    assert.deepEqual(bad, []);
  });
});
