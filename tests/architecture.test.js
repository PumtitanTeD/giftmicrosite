/* ตรวจกฎ layer ของโปรเจกต์โดยอัตโนมัติ (ดู CLAUDE.md และ docs/ARCHITECTURE.md)
 * ถ้า test ชุดนี้ไม่ผ่าน แปลว่ามีโค้ดข้ามชั้น — แก้ที่โค้ด ไม่ใช่ที่ test
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { MOTION } from '../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** ตัด comment ออก เพื่อไม่ให้คำอธิบายในคอมเมนต์ถูกนับเป็นการใช้งาน */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

function jsFiles(dir) {
  return walk(path.join(ROOT, dir)).filter((f) => f.endsWith('.js')).map((file) => ({
    file: rel(file),
    dir: path.dirname(file),
    code: stripComments(readFileSync(file, 'utf8'))
  }));
}

function importsOf({ code, dir }) {
  const specs = [...code.matchAll(/\bfrom\s+'([^']+)'/g), ...code.matchAll(/\bimport\s*\(\s*'([^']+)'/g), ...code.matchAll(/^\s*import\s+'([^']+)'/gm)]
    .map((m) => m[1]);
  return specs.map((spec) => (spec.startsWith('.') ? rel(path.resolve(dir, spec)) : spec));
}

function violations(files, pattern) {
  return files.flatMap(({ file, code }) =>
    code.split('\n')
      .map((line, i) => (pattern.test(line) ? `${file}:${i + 1}: ${line.trim()}` : null))
      .filter(Boolean));
}

describe('กฎ layer', () => {
  it('core ไม่แตะ DOM และ storage', () => {
    const found = violations(jsFiles('src/core'), /\b(document|window|navigator|localStorage|sessionStorage|indexedDB)\b/);
    assert.deepEqual(found, []);
  });

  it('core import ได้เฉพาะ core, config และ content', () => {
    const bad = jsFiles('src/core').flatMap((f) =>
      importsOf(f).filter((spec) => !(spec.startsWith('src/core/') || spec.startsWith('src/content/') || spec === 'src/config.js')).map((spec) => `${f.file} → ${spec}`));
    assert.deepEqual(bad, []);
  });

  it('content เป็น pure data: ไม่ import อะไร และไม่แตะ DOM / storage', () => {
    const files = jsFiles('src/content');
    assert.ok(files.length > 0);
    assert.deepEqual(files.flatMap((f) => importsOf(f).map((spec) => `${f.file} → ${spec}`)), []);
    assert.deepEqual(violations(files, /\b(document|window|navigator|localStorage|sessionStorage|indexedDB)\b/), []);
  });

  it('config ไม่ import อะไร และไม่แตะ DOM', () => {
    const config = { file: 'src/config.js', dir: path.join(ROOT, 'src'), code: stripComments(readFileSync(path.join(ROOT, 'src/config.js'), 'utf8')) };
    assert.deepEqual(importsOf(config), []);
    assert.deepEqual(violations([config], /\b(document|window|localStorage|indexedDB)\b/), []);
  });

  it('ui ไม่เรียก indexedDB / localStorage ตรง', () => {
    const found = violations(jsFiles('src/ui'), /\b(indexedDB|localStorage|sessionStorage|IDBKeyRange)\b/);
    assert.deepEqual(found, []);
  });

  it('ui เข้าถึงข้อมูลผ่าน storage service: ไม่ import adapter ตรง', () => {
    const bad = jsFiles('src/ui').flatMap((f) =>
      importsOf(f).filter((spec) => /^src\/services\/storage\/(indexeddb|memory|legacy-localstorage|cloud)\.js$/.test(spec) || spec.startsWith('src/services/cloud/') || spec.startsWith('vendor/')).map((spec) => `${f.file} → ${spec}`));
    assert.deepEqual(bad, []);
  });

  it('ui อ่านชิ้นส่วนผ่าน core/parts.js (partsOf / getPart) เท่านั้น — ไม่วน PARTS ตรง ของที่ hidden จึงไม่โผล่ (S17)', () => {
    const found = violations(jsFiles('src/ui'), /\bPARTS\b/);
    assert.deepEqual(found, []);
  });

  it('services ไม่ import จาก ui', () => {
    const bad = jsFiles('src/services').flatMap((f) =>
      importsOf(f).filter((spec) => spec.startsWith('src/ui/')).map((spec) => `${f.file} → ${spec}`));
    assert.deepEqual(bad, []);
  });

  it('localStorage ถูกแตะจาก 2 ไฟล์เท่านั้น: legacy reader (ข้อมูล v1) + preferences (ค่าตั้งของผู้ดู — D1 ปั๊มอนุมัติ)', () => {
    const users = jsFiles('src').filter(({ code }) => /\blocalStorage\b/.test(code)).map((f) => f.file).sort();
    assert.deepEqual(users, ['src/services/storage/legacy-localstorage.js', 'src/services/storage/preferences.js']);
  });

  it('ไม่มี innerHTML / outerHTML / insertAdjacentHTML / document.write ใน src', () => {
    const found = violations(jsFiles('src'), /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/);
    assert.deepEqual(found, []);
  });

  it('ข้อความไทยอยู่ใน i18n เท่านั้น (ไฟล์อื่นใน src ไม่มีตัวอักษรไทยนอก comment)', () => {
    const files = jsFiles('src').filter((f) => !f.file.startsWith('src/i18n/'));
    const found = violations(files, /[฀-๿]/)
      .filter((line) => !/\b(console|logger)\.(warn|error)\(/.test(line)); // ข้อความ log สำหรับนักพัฒนา ไม่ใช่ UI
    assert.deepEqual(found, []);
  });
});

describe('เวลา animation มีแหล่งเดียวคือ config.MOTION', () => {
  const css = (name) => stripComments(readFileSync(path.join(ROOT, 'styles', name), 'utf8'));

  it('unwrap.css และ reader.css ไม่มีตัวเลขเวลาเลย (ใช้ var(--motion-*) ทั้งหมด)', () => {
    for (const file of ['unwrap.css', 'reader.css', 'envelope.css']) {
      const found = css(file).split('\n').filter((line) => /(^|[^\w.#-])\.?\d+(\.\d+)?m?s\b/.test(line));
      assert.deepEqual(found, [], file);
    }
  });

  it('ตัวแปร --motion-* ที่ CSS ใช้ ถูกตั้งใน main.js ครบทุกตัว และค่ามาจาก MOTION', () => {
    const used = new Set();
    for (const file of readdirSync(path.join(ROOT, 'styles'))) {
      for (const match of css(file).matchAll(/var\((--motion-[\w-]+)/g)) used.add(match[1]);
    }
    const main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
    const defined = new Map([...main.matchAll(/'(--motion-[\w-]+)':\s*MOTION\.(\w+)/g)].map((m) => [m[1], m[2]]));
    assert.ok(used.size > 0);
    for (const name of used) assert.ok(defined.has(name), `${name} ถูกใช้ใน CSS แต่ main.js ไม่ได้ตั้งค่า`);
    for (const [name, key] of defined) assert.equal(typeof MOTION[key], 'number', `${name} → MOTION.${key}`);
  });

  it('ไม่มีไฟล์ CSS ไหนกำหนด --motion-* เอง', () => {
    for (const file of readdirSync(path.join(ROOT, 'styles'))) {
      assert.doesNotMatch(css(file), /--motion-[\w-]+\s*:/, file);
    }
  });
});

describe('index.html', () => {
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  it('มี CSP, referrer policy, noindex', () => {
    assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' blob: data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'"/);
    assert.match(html, /<meta name="referrer" content="no-referrer">/);
    assert.match(html, /<meta name="robots" content="noindex">/);
  });

  it('ไม่มี inline script / inline style / event handler (ขัด CSP)', () => {
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
    assert.doesNotMatch(html, /<style[\s>]/i);
    assert.doesNotMatch(html, /\sstyle\s*=/i);
    assert.doesNotMatch(html, /\son\w+\s*=/i);
  });

  it('โหลด main.js เป็น ES module และไฟล์ที่อ้างถึงมีอยู่จริง', () => {
    assert.match(html, /<script type="module" src="src\/main\.js"><\/script>/);
    for (const match of html.matchAll(/(?:href|src)="((?:styles|src)\/[^"]+)"/g)) {
      assert.ok(statSync(path.join(ROOT, match[1])).isFile(), match[1]);
    }
  });
});

describe('package.json', () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

  it('ตัวแอปไม่มี dependency / devDependency มีแค่ @playwright/test ล็อกเวอร์ชันตรง (D1 ปั๊มอนุมัติ — e2e เท่านั้น)', () => {
    for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      assert.equal(pkg[key], undefined, key);
    }
    assert.deepEqual(Object.keys(pkg.devDependencies), ['@playwright/test']);
    assert.match(pkg.devDependencies['@playwright/test'], /^\d+\.\d+\.\d+$/, 'ต้องเป็นเวอร์ชันตรง ไม่มี ^ ~');
  });

  it('src/ และ index.html ไม่ import อะไรจาก node_modules (แอปไม่มี build step — library ภายนอกอยู่ใน vendor/ เท่านั้น)', () => {
    const bare = jsFiles('src').flatMap((f) => importsOf(f).filter((spec) => !spec.startsWith('src/') && !spec.startsWith('vendor/')).map((spec) => `${f.file} → ${spec}`));
    assert.deepEqual(bare, []);
  });

  it('เป็น private ES module พร้อม scripts dev / dev:lan / test / test:browser / test:integration / test:e2e / test:e2e:full', () => {
    assert.equal(pkg.private, true);
    assert.equal(pkg.type, 'module');
    assert.deepEqual(Object.keys(pkg.scripts).sort(), ['dev', 'dev:lan', 'test', 'test:browser', 'test:e2e', 'test:e2e:full', 'test:integration']);
  });
});
