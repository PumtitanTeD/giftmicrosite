/* S18 เทศกาล: ธีม 3 ธีม + effect / ชุดเทศกาลแตะเดียว / ช่อและซองเทศกาล
 * contrast ของธีม = tests/themes.test.js / ข้อความเทมเพลต = tests/templates.test.js / ภาษาดอกไม้ = tests/flower-language.test.js
 * ink ของซองเทศกาลวัดจากพิกเซลจริงใต้ตัวอักษรใน e2e (สคริปต์นอก repo — ค่าที่วัดได้อยู่ในคอมเมนต์ของ catalog.js)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { FESTIVE_FX, MOTION } from '../src/config.js';
import { FESTIVALS } from '../src/content/festivals.js';
import { OCCASIONS } from '../src/content/templates.js';
import { getPart } from '../src/core/parts.js';
import { getProduct } from '../src/core/products.js';
import { THEME_IDS, getTheme } from '../src/core/themes.js';
import { t } from '../src/i18n/th.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => readFileSync(path.join(ROOT, file), 'utf8');

describe('ธีมเทศกาล (บรีฟ S18)', () => {
  it('ชื่อและคำอธิบายตรงบรีฟ', () => {
    const expected = { xmas: ['คริสต์มาส', 'อบอุ่น มีหิมะโปรยเบาๆ'], newyear: ['ปีใหม่', 'ดำทอง มีพลุตอนแกะ'], valentine: ['วาเลนไทน์', 'ชมพูหวาน มีหัวใจลอย'] };
    for (const [id, [name, desc]] of Object.entries(expected)) {
      assert.ok(THEME_IDS.includes(id), id);
      assert.equal(t(`theme.${id}.name`), name);
      assert.equal(t(`theme.${id}.desc`), desc);
    }
  });

  it('ค่าหลักใน themes.css ตรงบรีฟทุกตัว', () => {
    const css = source('styles/themes.css');
    const block = (id) => new Map([...new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`).exec(css)[1].matchAll(/(--gift-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    const spec = {
      xmas: { bg: '#fbf3e6', surface: '#ffffff', text: '#2b2a24', muted: '#5f5a4f', accent: '#b3262d', box: '#b3262d', ribbon: '#d9a93e', radius: '18px', 'card-border': '2px solid #2f6b3f', 'card-shadow': '0 8px 28px rgba(43, 42, 36, .12)', 'name-weight': '700' },
      newyear: { bg: '#121016', surface: '#1d1a22', text: '#f4efe6', muted: '#b3aa9c', accent: '#e2b857', box: '#2a2433', ribbon: '#e2b857', radius: '6px', 'card-border': '1px solid rgba(226, 184, 87, .5)', 'card-shadow': '0 12px 40px rgba(0, 0, 0, .5)', 'name-weight': '500' },
      valentine: { bg: '#fde8ee', surface: '#ffffff', text: '#3d1f2a', muted: '#74505d', accent: '#c8264f', box: '#f07c9a', ribbon: '#c8264f', radius: '26px', 'card-border': '0', 'card-shadow': '0 10px 30px rgba(200, 38, 79, .15)', 'name-weight': '700' }
    };
    for (const [id, tokens] of Object.entries(spec)) {
      const declared = block(id);
      for (const [name, value] of Object.entries(tokens)) assert.equal(declared.get('--gift-' + name), value, `${id} --gift-${name}`);
    }
    assert.match(/\[data-theme="newyear"\]\s*\{([^}]*)\}/.exec(css)[1], /color-scheme:\s*dark/);
  });

  it('effect: หิมะตลอดเวลา (xmas) / พลุ 3 ลูก (newyear) / หัวใจ 16 ดวง (valentine) — จำนวนตามบรีฟ', () => {
    assert.deepEqual(getTheme('xmas').ambient, ['snow']);
    assert.deepEqual(getTheme('newyear').effects, ['fireworks']);
    assert.deepEqual(getTheme('valentine').effects, ['hearts']);
    assert.equal(FESTIVE_FX.snowflakes, 12);
    assert.equal(FESTIVE_FX.fireworks.bursts, 3);
    assert.equal(FESTIVE_FX.hearts, 16);
    for (const key of ['snowMs', 'fireworksMs', 'heartsMs']) assert.ok(MOTION[key] > 0, key);
  });

  it('effect ทุกตัว: reduced motion = ไม่สร้างอะไร / มี cleanup / ไม่รับเมาส์ (pointer-events: none)', async () => {
    const { snow } = await import('../src/ui/effects/snow.js');
    const { fireworks } = await import('../src/ui/effects/fireworks.js');
    const { hearts } = await import('../src/ui/effects/hearts.js');
    const stage = { appendChild() { throw new Error('reduced motion ต้องไม่วางอะไรลง stage'); } };
    for (const effect of [snow, fireworks, hearts]) {
      const cleanup = effect(stage, { reducedMotion: true });
      assert.equal(typeof cleanup, 'function');
      cleanup();
    }
    const css = source('styles/unwrap.css');
    assert.match(css, /\.snow, \.fireworks, \.hearts \{[^}]*pointer-events: none/);
    assert.match(css, /prefers-reduced-motion[\s\S]*\.snow,\s*\.fireworks,\s*\.hearts \{ display: none; \}/);
  });

  it('หน้าผู้รับ: ambient เริ่มตั้งแต่เปิดหน้า เริ่มใหม่หลัง "แกะอีกครั้ง" และหยุดตอน unmount', () => {
    const view = source('src/ui/views/view.js');
    assert.match(view, /view\.replaceChildren\(closedEl\);\s*startAmbient\(\);/);
    assert.match(view, /scope\.onDispose\(\(\) => stopAmbient\(\)\)/);
  });
});

describe('ชุดเทศกาลแตะเดียว (S18)', () => {
  it('3 ชุดตามลำดับ: ธีม + ช่อ + ซอง + โอกาส อ้างของที่มีและเปิดใช้แล้ว', () => {
    assert.deepEqual(FESTIVALS.map((f) => [f.id, f.theme, f.product, f.envelope]), [
      ['christmas', 'xmas', 'xmas-rose', 'env-xmas'],
      ['newyear', 'newyear', 'newyear-gold', 'env-newyear'],
      ['valentine', 'valentine', 'valentine-heart', 'env-valentine']
    ]);
    for (const festival of FESTIVALS) {
      assert.ok(THEME_IDS.includes(festival.theme), festival.id);
      assert.ok(getProduct(festival.product), festival.product);
      assert.ok(getProduct(festival.product).occasions.includes(festival.id), `${festival.product} อยู่ในโอกาส ${festival.id}`);
      assert.ok(getPart('envelope', festival.envelope), festival.envelope);
      assert.ok(OCCASIONS.some((occasion) => occasion.id === festival.id), festival.id);
      assert.ok(Object.isFrozen(festival));
    }
  });

  it('ข้อความตามบรีฟ', () => {
    assert.equal(t('create.festivalTitle'), 'เริ่มจากชุดเทศกาล');
    assert.equal(t('create.festivalConfirm'), 'ใช้ชุดเทศกาลแทนตัวเลือกเดิมใช่ไหม');
    assert.equal(t('create.festivalApplied', { name: t('occasion.christmas.name') }), 'ใช้ชุดคริสต์มาสแล้ว');
  });

  it('แสดงเฉพาะหน้าสร้าง (หน้าแก้ไขไม่ส่ง festivals) / ไม่แตะข้อความ: ไม่เรียก apply ของเทมเพลต แค่เปิด panel', () => {
    const create = source('src/ui/views/create.js');
    const createView = create.slice(create.indexOf('export function createCreateView'), create.indexOf('export function createEditView'));
    const editView = create.slice(create.indexOf('export function createEditView'));
    assert.match(createView, /festivals: true/);
    assert.doesNotMatch(editView, /festivals/);
    const form = source('src/ui/components/gift-form.js');
    const apply = form.slice(form.indexOf('function applyFestival'), form.indexOf('const festivalKits'));
    assert.match(apply, /templatePicker\.openAt\(festival\.id\)/);
    assert.doesNotMatch(apply, /messagePages|\.value\s*=/);
    assert.match(apply, /confirm\(t\('create\.festivalConfirm'\)\)/);
  });
});
