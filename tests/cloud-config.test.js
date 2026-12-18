/* D1 config ตาม environment + version.json + ไม่มี secret ใน repo / D2 ค่าของ Supabase dev */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { APP_VERSION, CLOUD, FEATURES, SCHEMA_VERSION } from '../src/config.js';
import { cloudTarget, isPrivateIpv4, selectEnvironment } from '../src/core/environment.js';
import { compareVersions, evaluateVersion, parseVersion } from '../src/core/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

describe('environment จาก hostname', () => {
  it('localhost / 127.0.0.1 / IP วงแลน → dev / โดเมนอื่น → ไม่มี cloud (ไม่ตกไป dev)', () => {
    assert.equal(selectEnvironment('localhost', CLOUD), 'dev');
    assert.equal(selectEnvironment('127.0.0.1', CLOUD), 'dev');
    assert.equal(selectEnvironment('192.168.1.20', CLOUD), 'dev');
    assert.equal(selectEnvironment('10.0.0.5', CLOUD), 'dev');
    assert.equal(selectEnvironment('172.20.3.4', CLOUD), 'dev');
    assert.equal(selectEnvironment('172.32.3.4', CLOUD), null);
    assert.equal(selectEnvironment('8.8.8.8', CLOUD), null);
    assert.equal(selectEnvironment('giftmicrosite.netlify.app', CLOUD), null, 'ยังไม่ได้ใส่ host ของ prod');
    assert.equal(selectEnvironment('', CLOUD), null);
  });

  it('host ที่ระบุตรงตัว (เช่น prod ใน D5) ชนะ / ตัวพิมพ์ใหญ่เล็กไม่สำคัญ', () => {
    const cloud = { environments: { dev: { hosts: ['localhost'], lan: true }, prod: { hosts: ['gift.example.app'], lan: false } } };
    assert.equal(selectEnvironment('GIFT.example.app', cloud), 'prod');
    assert.equal(selectEnvironment('192.168.0.9', cloud), 'dev');
  });

  it('isPrivateIpv4 เฉพาะ RFC 1918', () => {
    for (const ip of ['10.1.2.3', '192.168.0.1', '172.16.0.1', '172.31.255.255']) assert.ok(isPrivateIpv4(ip), ip);
    for (const ip of ['11.0.0.1', '192.169.0.1', '172.15.0.1', '256.1.1.1', '10.0.0', 'localhost']) assert.ok(!isPrivateIpv4(ip), ip);
  });

  it('ยังไม่ได้ตั้ง url/key → cloudTarget = null / D2: dev ตั้งแล้ว → localhost ได้ dev / host อื่นยังไม่มี cloud', () => {
    const empty = { environments: { dev: { hosts: ['localhost'], lan: true, url: '', publishableKey: '' } } };
    assert.equal(cloudTarget('localhost', empty), null);
    assert.deepEqual(cloudTarget('localhost', CLOUD), { name: 'dev', url: CLOUD.environments.dev.url, publishableKey: CLOUD.environments.dev.publishableKey });
    assert.equal(cloudTarget('giftmicrosite.netlify.app', CLOUD), null);
    const filled = { environments: { dev: { hosts: ['localhost'], lan: true, url: 'https://abc.supabase.co', publishableKey: 'sb_publishable_x' } } };
    assert.deepEqual(cloudTarget('localhost', filled), { name: 'dev', url: 'https://abc.supabase.co', publishableKey: 'sb_publishable_x' });
  });

  it('D3: FEATURES.cloud = true (มีปุ่มเข้าสู่ระบบ) / FEATURES.reply = false (D4) / dev + prod = URL + publishable key (ค่าสาธารณะ) / D5: prod = โดเมน Netlify เท่านั้น', () => {
    assert.equal(FEATURES.cloud, true);
    assert.equal(FEATURES.reply, false);
    for (const env of [CLOUD.environments.dev, CLOUD.environments.prod]) {
      assert.match(env.url, /^https:\/\/[a-z0-9]{20}\.supabase\.co$/);
      assert.match(env.publishableKey, /^sb_publishable_[A-Za-z0-9_-]+$/, 'publishable key เท่านั้น (ไม่ใช่ secret / anon JWT)');
    }
    assert.notEqual(CLOUD.environments.prod.url, CLOUD.environments.dev.url, 'prod กับ dev คนละโปรเจกต์');
    assert.equal(CLOUD.environments.prod.url, 'https://prodprojectref000000.supabase.co');
    assert.deepEqual([...CLOUD.environments.prod.hosts], ['giftmicrosite.example.com']);
    assert.deepEqual([...CLOUD.environments.prod.origins], ['https://giftmicrosite.example.com']);
    assert.equal(CLOUD.environments.prod.lan, false);
    assert.equal(selectEnvironment('giftmicrosite.example.com', CLOUD), 'prod');
    assert.equal(selectEnvironment('other.netlify.app', CLOUD), null, 'โดเมนอื่นของ Netlify ไม่ได้ prod');
  });
});

describe('version.json', () => {
  it('app = APP_VERSION = package.json version / minSchema ≤ SCHEMA_VERSION', () => {
    const remote = JSON.parse(read('version.json'));
    assert.deepEqual(Object.keys(remote).sort(), ['app', 'minSchema']);
    assert.equal(remote.app, APP_VERSION);
    assert.equal(JSON.parse(read('package.json')).version, APP_VERSION);
    assert.ok(Number.isInteger(remote.minSchema) && remote.minSchema <= SCHEMA_VERSION);
  });

  it('เทียบเวอร์ชัน', () => {
    assert.deepEqual(parseVersion('1.10.2'), [1, 10, 2]);
    assert.equal(parseVersion('1.2'), null);
    assert.ok(compareVersions('0.5.0', '0.10.0') < 0);
    assert.ok(compareVersions('1.0.0', '0.9.9') > 0);
    assert.equal(compareVersions('0.5.0', '0.5.0'), 0);
    assert.equal(compareVersions('x', '0.5.0'), 0);
  });

  it('client เก่ากว่า → แถบโหลดใหม่ / schema ไม่ถึง minSchema → บันทึกไม่ได้ / อ่านไม่ได้ → ไม่ขวาง', () => {
    const me = { app: '0.5.0', schema: 2 };
    assert.deepEqual(evaluateVersion(me, { app: '0.5.0', minSchema: 2 }), { outdated: false, canWrite: true, remoteApp: '0.5.0' });
    assert.deepEqual(evaluateVersion(me, { app: '0.6.0', minSchema: 2 }), { outdated: true, canWrite: true, remoteApp: '0.6.0' });
    assert.deepEqual(evaluateVersion(me, { app: '0.6.0', minSchema: 3 }), { outdated: true, canWrite: false, remoteApp: '0.6.0' });
    assert.deepEqual(evaluateVersion(me, { app: '0.4.0', minSchema: 2 }), { outdated: false, canWrite: true, remoteApp: '0.4.0' }, 'เว็บที่ deploy เก่ากว่า (cache) ไม่เตือน');
    for (const bad of [null, 'x', {}, { app: 'latest', minSchema: 2 }, { app: '1.0.0', minSchema: '2' }]) {
      assert.deepEqual(evaluateVersion(me, bad), { outdated: false, canWrite: true, remoteApp: null });
    }
  });
});

describe('ไม่มี secret ใน repo', () => {
  // ไฟล์ทั้งหมดที่ git ติดตาม (รวมที่ add แล้วยังไม่ commit) — ไม่รวม node_modules / .env.local ที่ ignore อยู่
  const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter((f) => f && /\.(js|mjs|ts|json|sql|toml|md|html|css|txt|example)$/.test(f) && !f.startsWith('vendor/'));

  it('.env.local อยู่ใน .gitignore และไม่ถูกติดตาม / มี .env.example', () => {
    const ignore = read('.gitignore').split(/\r?\n/);
    assert.ok(ignore.includes('.env.local'));
    assert.ok(!tracked.includes('.env.local'));
    assert.ok(read('.env.example').includes('SUPABASE_DEV_SECRET_KEY='));
  });

  it('ไม่มี secret key / service role JWT / private key ในไฟล์ใดของ repo', () => {
    const patterns = [
      /sb_secret_[A-Za-z0-9_-]{10,}/,                                 // Supabase secret key (รูปแบบใหม่)
      /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // JWT (service_role / anon แบบเก่า)
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /\b(SUPABASE_\w*SECRET_KEYS?|SUPABASE_SERVICE_ROLE_KEY)[ \t]*=[ \t]*[^\s#'"`)]{8,}/ // ค่าจริงต่อท้าย = บนบรรทัดเดียวกัน (ใน .env.example ต้องว่าง)
    ];
    const found = [];
    for (const file of tracked) {
      const text = read(file);
      for (const pattern of patterns) if (pattern.test(text)) found.push(file + ' ~ ' + pattern.source.slice(0, 24));
    }
    assert.deepEqual(found, []);
  });
});
