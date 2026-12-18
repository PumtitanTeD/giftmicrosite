/* D3 บัญชี: core/account.js (ทางเข้า e2e / ชื่อจาก Google / กลับจาก Google / เทียบเนื้อหา / แผนนำขึ้น) + core/csp.js
 * + services/cloud/account.js กับ Supabase Auth จำลอง
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CLOUD, LIMITS } from '../src/config.js';
import {
  DEV_SIGN_IN_HOSTS, devSignInAllowed, importPlan, parseAuthReturn, profileFromUser, remapGiftIds, sameGiftContent, stripAuthParams
} from '../src/core/account.js';
import { BASE_CSP, contentSecurityPolicy } from '../src/core/csp.js';
import { selectEnvironment } from '../src/core/environment.js';
import { ErrorCode } from '../src/core/errors.js';
import { createAccount } from '../src/services/cloud/account.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('ทางเข้าของ e2e (email + password) เปิดเฉพาะ dev บน localhost / 127.0.0.1', () => {
  it('dev + localhost / 127.0.0.1 (ตัวพิมพ์ใดก็ได้) เท่านั้น', () => {
    assert.deepEqual([...DEV_SIGN_IN_HOSTS], ['localhost', '127.0.0.1']);
    assert.equal(devSignInAllowed('dev', 'localhost'), true);
    assert.equal(devSignInAllowed('dev', '127.0.0.1'), true);
    assert.equal(devSignInAllowed('dev', 'LocalHost'), true);
  });

  it('prod เปิดไม่ได้ทุก hostname / dev บน IP วงแลนหรือโดเมนอื่นก็ไม่ได้ / ไม่มี cloud ไม่ได้', () => {
    for (const host of ['localhost', '127.0.0.1', 'gift.netlify.app', '']) assert.equal(devSignInAllowed('prod', host), false, 'prod ' + host);
    for (const host of ['192.168.1.20', '10.0.0.5', 'gift.netlify.app', 'localhost.evil.example', '127.0.0.1.nip.io']) assert.equal(devSignInAllowed('dev', host), false, 'dev ' + host);
    assert.equal(devSignInAllowed(null, 'localhost'), false);
  });

  it('โดเมนจริงของ prod (เมื่อตั้งใน D5) ไม่มีทางเลือก environment dev ได้ → ไม่มีทางเข้า', () => {
    const cloud = { environments: { dev: { hosts: ['localhost', '127.0.0.1'], lan: true }, prod: { hosts: ['gift.example.app'], lan: false } } };
    assert.equal(devSignInAllowed(selectEnvironment('gift.example.app', cloud), 'gift.example.app'), false);
    // D5: โดเมนจริงใน config
    const host = CLOUD.environments.prod.hosts[0];
    assert.equal(selectEnvironment(host, CLOUD), 'prod');
    assert.equal(devSignInAllowed(selectEnvironment(host, CLOUD), host), false);
  });

  it('main.js ตั้ง window.giftmicrositeDev ภายใต้ devSignInAllowed เท่านั้น (ที่เดียวในโค้ด)', () => {
    const main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
    assert.match(main, /if \(target && devSignInAllowed\(target\.name, window\.location\.hostname\)\) \{\s*\n\s*window\.giftmicrositeDev = /);
    assert.equal((main.match(/giftmicrositeDev\s*=/g) || []).length, 1);
  });
});

describe('ชื่อจาก Google (ไม่มีอีเมลเด็ดขาด)', () => {
  const max = LIMITS.senderName;
  it('given_name > คำแรกของ full_name > คำแรกของ name / มีแค่ id + name', () => {
    assert.deepEqual(profileFromUser({ id: 'u1', user_metadata: { full_name: 'ปั๊ม ไททัน', given_name: 'ปั๊มมี่' } }, max), { id: 'u1', name: 'ปั๊มมี่' });
    assert.deepEqual(profileFromUser({ id: 'u1', user_metadata: { full_name: '  ปั๊ม   ไททัน ' } }, max), { id: 'u1', name: 'ปั๊ม' });
    assert.deepEqual(profileFromUser({ id: 'u1', user_metadata: { name: 'Mind K' } }, max), { id: 'u1', name: 'Mind' });
  });

  it('ไม่มีชื่อ / ชื่อหน้าตาเหมือนอีเมล → ชื่อว่าง (UI ใช้ข้อความกลาง) — อีเมลใน metadata ไม่ถูกใช้', () => {
    const withEmail = { id: 'u1', email: 'a@b.co', user_metadata: { email: 'a@b.co', full_name: 'someone@mail.com' } };
    const profile = profileFromUser(withEmail, max);
    assert.deepEqual(profile, { id: 'u1', name: '' });
    assert.ok(!JSON.stringify(profile).includes('@'));
    assert.deepEqual(profileFromUser({ id: 'u2' }, max), { id: 'u2', name: '' });
  });

  it('ตัดความยาวตามช่อง "จาก" (นับตัวอักษร) / ไม่มีผู้ใช้ = null', () => {
    assert.equal([...profileFromUser({ id: 'u1', user_metadata: { given_name: 'ก'.repeat(max + 10) } }, max).name].length, max);
    assert.equal(profileFromUser(null, max), null);
    assert.equal(profileFromUser({ id: '' }, max), null);
  });
});

describe('กลับจาก Google', () => {
  it('?code= → มี code / ?error= → code ของ AppError (ปิดสมัครใหม่ แยกจากพลาดอื่น) / ไม่มี = ไม่ใช่การกลับ', () => {
    assert.deepEqual(parseAuthReturn('?code=abc'), { code: 'abc', error: null, isReturn: true });
    assert.deepEqual(parseAuthReturn('?error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance'),
      { code: null, error: ErrorCode.AuthSignupClosed, isReturn: true });
    assert.deepEqual(parseAuthReturn('?error=access_denied&error_description=user+cancelled'), { code: null, error: ErrorCode.AuthFailed, isReturn: true });
    assert.deepEqual(parseAuthReturn(''), { code: null, error: null, isReturn: false });
  });

  it('ล้างเฉพาะ parameter ของ OAuth', () => {
    assert.equal(stripAuthParams('?code=abc'), '');
    assert.equal(stripAuthParams('?error=x&error_code=y&error_description=z&keep=1'), '?keep=1');
  });
});

describe('เทียบเนื้อหา / แผนนำขึ้น', () => {
  it('ไม่สนลำดับ key (jsonb เรียงใหม่) แต่ลำดับใน array สำคัญ / undefined = ไม่มี field', () => {
    assert.ok(sameGiftContent({ a: 1, b: { c: [1, 2], d: 'x' } }, { b: { d: 'x', c: [1, 2] }, a: 1 }));
    assert.ok(!sameGiftContent({ a: [1, 2] }, { a: [2, 1] }));
    assert.ok(sameGiftContent({ a: 1, b: undefined }, { a: 1 }));
    assert.ok(!sameGiftContent({ a: 1 }, { a: 1, b: 2 }));
    assert.ok(!sameGiftContent({ a: '1' }, { a: 1 }));
  });

  it('แยกต่อบัญชี (D4): ป้ายครบของบัญชีนี้ = นำขึ้นแล้ว / จองไว้แต่ยังไม่ครบ หรือไม่มีป้าย = รอนำขึ้น (ป้ายของบัญชีอื่นไม่ถูกส่งมา)', () => {
    const gifts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    assert.deepEqual(importPlan(gifts, { a: { id: 'a', done: true }, b: { id: 'x', done: false } }), { pending: [{ id: 'b' }, { id: 'c' }], imported: [{ id: 'a' }] });
    assert.deepEqual(importPlan(gifts, {}), { pending: gifts, imported: [] });
  });

  it('remapGiftIds (D4): เปลี่ยนเฉพาะ id ของขวัญ / asset ที่ photo block อ้าง — field และ block อื่นอยู่ครบ', () => {
    const gift = { id: 'g', theme: 'warm', future: { x: 1 }, blocks: [{ id: 'b1', type: 'photo', assetId: 'p', thumbAssetId: 't', caption: 'c' }, { id: 'b2', type: 'message', text: 'hi' }] };
    const assets = [{ id: 'p', giftId: 'g', bytes: 1 }, { id: 't', giftId: 'g', bytes: 2 }];
    const out = remapGiftIds(gift, assets, (id) => 'new-' + id);
    assert.deepEqual(out.gift, { id: 'new-g', theme: 'warm', future: { x: 1 }, blocks: [{ id: 'b1', type: 'photo', assetId: 'new-p', thumbAssetId: 'new-t', caption: 'c' }, { id: 'b2', type: 'message', text: 'hi' }] });
    assert.deepEqual(out.assets, [{ id: 'new-p', giftId: 'new-g', bytes: 1 }, { id: 'new-t', giftId: 'new-g', bytes: 2 }]);
    assert.equal(gift.id, 'g', 'ของเดิมไม่ถูกแก้');
  });
});

describe('CSP ตาม environment', () => {
  const origin = new URL(CLOUD.environments.dev.url).origin;
  it('มี URL ของ environment → โดเมนนั้นใน connect-src + img-src เท่านั้น ไม่มี wildcard', () => {
    const csp = contentSecurityPolicy(CLOUD.environments.dev.url);
    assert.match(csp, new RegExp(`connect-src 'self' ${origin}(;|$)`));
    assert.match(csp, new RegExp(`img-src 'self' blob: data: ${origin}(;|$)`));
    assert.equal(csp.split(origin).length - 1, 2);
    assert.doesNotMatch(csp, /\*/);
    assert.match(csp, /script-src 'self';/);
  });

  it('ไม่มี URL / ไม่ใช่ https / อ่านไม่ได้ → นโยบายพื้นฐาน (self อย่างเดียว)', () => {
    for (const url of [null, '', 'http://x.supabase.co', 'not a url']) assert.equal(contentSecurityPolicy(url), BASE_CSP, String(url));
  });
});

/** Supabase Auth จำลอง (ส่วนที่ services/cloud/account.js ใช้) */
function fakeAuth({ session = null, signOutError = null } = {}) {
  const listeners = [];
  const calls = [];
  const emit = (s) => listeners.forEach((fn) => fn(s ? 'SIGNED_IN' : 'SIGNED_OUT', s));
  return {
    calls,
    emit,
    auth: {
      onAuthStateChange(fn) { listeners.push(fn); return { data: { subscription: { unsubscribe() {} } } }; },
      async getSession() { return { data: { session }, error: null }; },
      async signInWithOAuth(options) { calls.push(['oauth', options]); return { data: {}, error: null }; },
      async signInWithPassword(creds) { calls.push(['password', creds.email]); return { data: { user: { id: 'u9', user_metadata: { full_name: 'เทส ระบบ' } } }, error: null }; },
      async signOut(options) { calls.push(['signOut', options]); return { error: signOutError }; }
    }
  };
}

describe('services/cloud/account.js', () => {
  it('init อ่าน session ที่เก็บไว้ → profile / ไม่มี = null', async () => {
    const withSession = createAccount({ client: fakeAuth({ session: { user: { id: 'u1', user_metadata: { full_name: 'ปั๊ม ไททัน' } } } }), redirectTo: 'http://127.0.0.1:5173/' });
    assert.deepEqual(await withSession.init(), { id: 'u1', name: 'ปั๊ม' });
    const none = createAccount({ client: fakeAuth(), redirectTo: 'x' });
    assert.equal(await none.init(), null);
  });

  it('Google: provider google + redirectTo หน้าเดิม (PKCE ตั้งที่ client)', async () => {
    const client = fakeAuth();
    const account = createAccount({ client, redirectTo: 'http://127.0.0.1:5173/' });
    await account.signInWithGoogle();
    assert.deepEqual(client.calls[0], ['oauth', { provider: 'google', options: { redirectTo: 'http://127.0.0.1:5173/' } }]);
  });

  it('สถานะเปลี่ยน (แท็บอื่น / หมดอายุ) → แจ้งผู้ติดตามเมื่อบัญชีเปลี่ยนเท่านั้น', async () => {
    const client = fakeAuth();
    const account = createAccount({ client, redirectTo: 'x' });
    const seen = [];
    account.subscribe((p) => seen.push(p && p.id));
    client.emit({ user: { id: 'u1' } });
    client.emit({ user: { id: 'u1' } }); // TOKEN_REFRESHED — บัญชีเดิม
    client.emit(null);
    assert.deepEqual(seen, ['u1', null]);
  });

  it('ออกจากระบบ: scope local / server ตอบ error = ยังเข้าสู่ระบบอยู่ + AppError', async () => {
    const ok = fakeAuth({ session: { user: { id: 'u1' } } });
    const account = createAccount({ client: ok, redirectTo: 'x' });
    await account.init();
    await account.signOut();
    assert.deepEqual(ok.calls[0], ['signOut', { scope: 'local' }]);
    assert.equal(account.profile, null);

    const failing = fakeAuth({ session: { user: { id: 'u1' } }, signOutError: { name: 'AuthApiError', message: 'boom', status: 500 } });
    const stuck = createAccount({ client: failing, redirectTo: 'x' });
    await stuck.init();
    await assert.rejects(stuck.signOut(), { name: 'AppError', code: ErrorCode.AuthFailed });
    assert.equal(stuck.profile.id, 'u1');
  });
});
