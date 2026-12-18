import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createDevServer, cspForHost, hostnameOf, listenWithFallback, mimeFor, parseArgs, resolveSafePath, withCsp } from '../scripts/dev-server.mjs';
import { CLOUD } from '../src/config.js';
import { BASE_CSP } from '../src/core/csp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** ส่ง path ดิบ (ไม่ผ่านการ normalize ของ fetch/URL) */
function rawGet(port, rawPath, method = 'GET', headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('parseArgs', () => {
  it('ค่าเริ่มต้น / --lan / --port / --path', () => {
    assert.deepEqual(parseArgs([], {}), { lan: false, port: 5173, path: '' });
    assert.deepEqual(parseArgs(['--lan', '--port', '6000'], {}), { lan: true, port: 6000, path: '' });
    assert.deepEqual(parseArgs(['--path', 'tests/browser/'], {}), { lan: false, port: 5173, path: 'tests/browser/' });
    assert.deepEqual(parseArgs(['--path', '/tests\\browser/'], { PORT: '7000' }), { lan: false, port: 7000, path: 'tests/browser/' });
    assert.equal(parseArgs(['--port', 'abc'], {}).port, 5173);
  });

  it('npm run test:browser ชี้ไปที่ tests/browser/ ซึ่งมีหน้า test อยู่จริง', () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.match(pkg.scripts['test:browser'], /--path tests\/browser\//);
    assert.ok(readFileSync(path.join(ROOT, 'tests/browser/index.html'), 'utf8').includes('run.js'));
  });
});

describe('resolveSafePath', () => {
  it('path ปกติอยู่ใต้ root', () => {
    assert.equal(resolveSafePath(ROOT, '/'), ROOT);
    assert.equal(resolveSafePath(ROOT, '/src/main.js'), path.join(ROOT, 'src', 'main.js'));
    assert.equal(resolveSafePath(ROOT, '/styles/base.css'), path.join(ROOT, 'styles', 'base.css'));
  });

  it('กัน path traversal ทุกรูปแบบ', () => {
    const attacks = [
      '/../package.json', '/..', '/src/../../secret', '/%2e%2e/secret', '/%2E%2E%2Fsecret',
      '/..%2fsecret', '/..\\secret', '/%5c..%5csecret', '/src/..%5c..%5csecret', '/....//secret/../..'
    ];
    for (const attack of attacks) assert.equal(resolveSafePath(ROOT, attack), null, attack);
  });

  it('ไม่เสิร์ฟไฟล์/โฟลเดอร์ที่ขึ้นต้นด้วยจุด, null byte, encoding ผิด', () => {
    for (const bad of ['/.git/config', '/.env', '/src/.hidden', '/a%00b', '/%E0%A4%A', '/%']) {
      assert.equal(resolveSafePath(ROOT, bad), null, bad);
    }
  });
});

describe('mimeFor', () => {
  it('.js และ .mjs เป็น text/javascript', () => {
    assert.match(mimeFor('a/b/main.js'), /^text\/javascript/);
    assert.match(mimeFor('x.mjs'), /^text\/javascript/);
  });
  it('ชนิดอื่นที่ใช้ในโปรเจกต์', () => {
    assert.match(mimeFor('index.html'), /^text\/html; charset=utf-8/);
    assert.match(mimeFor('a.CSS'), /^text\/css/);
    assert.equal(mimeFor('a.svg'), 'image/svg+xml');
    assert.equal(mimeFor('a.unknown'), 'application/octet-stream');
  });
});

describe('dev server', () => {
  let server;
  let port;

  before(async () => {
    server = createDevServer({ root: ROOT });
    port = await listenWithFallback(server, { host: '127.0.0.1', port: 0 });
  });
  after(() => new Promise((resolve) => server.close(resolve)));

  it('/ → index.html พร้อม header ที่ถูกต้อง / D3: CSP ใน meta = นโยบายของ environment ตาม hostname (นอกนั้นเหมือนไฟล์ทุกตัวอักษร)', async () => {
    const file = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const res = await rawGet(port, '/');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /^text\/html; charset=utf-8/);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(Number(res.headers['content-length']), Buffer.byteLength(res.body));
    assert.equal(res.body, withCsp(file, cspForHost('127.0.0.1')));
    const origin = new URL(CLOUD.environments.dev.url).origin;
    assert.ok(res.body.includes(`connect-src 'self' ${origin};`), 'dev: connect-src โดเมนของ dev');
    assert.ok(res.body.includes(`img-src 'self' blob: data: ${origin};`), 'dev: img-src โดเมนของ dev');
    assert.equal((res.body.match(/supabase\.co/g) || []).length, 2, 'มีแค่โดเมนของ environment นี้');
  });

  it('D3: hostname ที่ไม่ใช่ environment ใด → นโยบายพื้นฐาน (= ไฟล์บนดิสก์) ไม่มีโดเมน Supabase', async () => {
    const file = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const res = await rawGet(port, '/', 'GET', { Host: 'gift.example.app' });
    assert.equal(res.body, file);
    assert.ok(file.includes(BASE_CSP), 'ไฟล์บนดิสก์ใช้นโยบายพื้นฐาน');
    assert.doesNotMatch(res.body, /supabase/);
  });

  it('hostnameOf: ตัด port / IPv6 ในวงเล็บ / ตัวพิมพ์', () => {
    assert.equal(hostnameOf('LocalHost:5173'), 'localhost');
    assert.equal(hostnameOf('[::1]:5173'), '::1');
    assert.equal(hostnameOf(''), '');
  });

  it('ES module เสิร์ฟเป็น text/javascript (browser จะไม่โหลด module ที่ MIME ผิด)', async () => {
    const res = await rawGet(port, '/src/main.js');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /^text\/javascript/);
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  it('ตัด query string ออกก่อนหาไฟล์', async () => {
    assert.equal((await rawGet(port, '/styles/base.css?v=1')).status, 200);
  });

  it('ไม่พบ / traversal / dotfile → 404 และไม่มีเนื้อหาไฟล์หลุด', async () => {
    for (const p of ['/nope.js', '/../package.json', '/%2e%2e/%2e%2e/etc/passwd', '/..%5c..%5cwindows', '/.git/HEAD', '/src/']) {
      const res = await rawGet(port, p);
      assert.equal(res.status, 404, p);
      assert.equal(res.body, 'Not Found', p);
    }
  });

  it('HEAD ได้ header ไม่มี body / method อื่น → 405', async () => {
    const head = await rawGet(port, '/index.html', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body, '');
    const post = await rawGet(port, '/index.html', 'POST');
    assert.equal(post.status, 405);
    assert.equal(post.headers.allow, 'GET, HEAD');
  });

  it('พอร์ตไม่ว่าง → ใช้พอร์ตถัดไป', async () => {
    const second = createDevServer({ root: ROOT });
    try {
      const secondPort = await listenWithFallback(second, { host: '127.0.0.1', port });
      assert.ok(secondPort > port && secondPort <= port + 20, `ได้ ${secondPort} จากที่ขอ ${port}`);
      assert.equal((await rawGet(secondPort, '/')).status, 200);
    } finally {
      await new Promise((resolve) => second.close(resolve));
    }
  });
});
