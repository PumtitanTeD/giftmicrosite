/* กฎคอนเทนต์ของข้อความในเว็บ (ดู docs/CONTENT.md)
 * ถ้า test ชุดนี้จับข้อความใหม่ได้ ห้ามแก้คำเอง — รายงานปั๊มก่อน
 * (กฎเรื่องราคา/การซื้อ/การจัดส่ง อยู่ใน catalog.test.js)
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { THEMES } from '../src/config.js';
import { CATALOG, PARTS } from '../src/content/catalog.js';
import { FLOWERS } from '../src/content/flowers.js';
import { REACTIONS } from '../src/content/reactions.js';
import { OCCASIONS } from '../src/content/templates.js';
import { CANDLE_COLORS } from '../src/core/compose.js';
import { BALLOON_COLORS } from '../src/core/gift.js';
import { ErrorCode } from '../src/core/errors.js';
import { keys, t } from '../src/i18n/th.js';
import { createRouter } from '../src/ui/router.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** ตัด comment โดยข้าม string literal — กัน '/*' ใน string (เช่น accept: 'image/*') ถูกนับเป็นจุดเริ่ม comment (S17) */
const stripComments = (source) => source.replace(/('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (match, literal) => literal || '');

/** string literal ทุกตัวในโค้ด src (นอก i18n) — key ที่เขียนเต็มจะอยู่ในนี้ ไม่ว่าจะส่งเข้า t() ตรงหรือผ่าน map */
function sourceLiterals() {
  const literals = new Set();
  for (const file of walk(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js') && !f.includes(`${path.sep}i18n${path.sep}`))) {
    for (const match of stripComments(readFileSync(file, 'utf8')).matchAll(/'([^'\n]+)'/g)) literals.add(match[1]);
  }
  return literals;
}

/** key ที่โค้ดประกอบขึ้นตอนรัน ('theme.' + id + '.name' ฯลฯ) — ใช้จริงเมื่อ id มีอยู่ในแหล่งข้อมูลของมัน */
function isDynamicKeyUsed(key, literals) {
  let m;
  if ((m = /^theme\.([\w-]+)\.(name|desc)$/.exec(key))) return THEMES.some((theme) => theme.id === m[1]);
  if ((m = /^product\.([\w-]+)\.(name|meaning|alt|short)$/.exec(key))) return CATALOG.some((product) => product.id === m[1]); // short = ชื่อบนการ์ดตัวเลือก (S21)
  if ((m = /^occasion\.([\w-]+)\.name$/.exec(key))) return OCCASIONS.some((occasion) => occasion.id === m[1]);
  if ((m = /^template\.([\w-]+)\.([\w-]+)$/.exec(key))) return OCCASIONS.some((occasion) => occasion.id === m[1] && occasion.templates.includes(m[2]));
  if ((m = /^reply\.reaction\.([\w-]+)$/.exec(key))) return REACTIONS.includes(m[1]);
  if ((m = /^envelope\.([\w-]+)\.(name|wrap)$/.exec(key))) return PARTS.envelope.some((part) => part.id === m[1]);
  if ((m = /^stem\.([\w-]+)\.(name|meaning)$/.exec(key))) return PARTS.stem.some((part) => part.id === m[1]);
  if ((m = /^(filler|wrap|ribbon|sleeve)\.([\w-]+)\.name$/.exec(key))) return PARTS[m[1]].some((part) => part.id === m[2]);
  // S19 เค้ก: ชื่อเค้กตาม PARTS.cake / ชื่อสีเทียนตาม CANDLE_COLORS
  if ((m = /^cake\.([\w-]+)\.name$/.exec(key))) return PARTS.cake.some((part) => part.id === m[1]);
  if ((m = /^candle\.([\w-]+)\.name$/.exec(key))) return CANDLE_COLORS.includes(m[1]);
  // S20 ลูกโป่ง: ชื่อสีตาม BALLOON_COLORS
  if ((m = /^balloon\.([\w-]+)\.name$/.exec(key))) return BALLOON_COLORS.includes(m[1]);
  // S21 สติกเกอร์: ชื่อตาม PARTS.sticker ('sticker-<ชื่อ>')
  if ((m = /^sticker\.([\w-]+)\.(name|wrap)$/.exec(key))) return PARTS.sticker.some((part) => part.id === 'sticker-' + m[1]);
  // หน้าภาษาดอกไม้: คำอธิบายของทุกดอก / ความหมายสั้นเฉพาะดอกเสริม (ดอกอื่นใช้ข้อความเดิมของช่อหรือดอกเดี่ยว)
  if ((m = /^flower\.([\w-]+)\.desc$/.exec(key))) return FLOWERS.some((entry) => entry.id === m[1]);
  if ((m = /^flower\.([\w-]+)\.meaning$/.exec(key))) return FLOWERS.some((entry) => entry.id === m[1] && !!entry.filler);
  if ((m = /^error\.(.+)$/.exec(key))) return m[1] === 'unknown' || Object.values(ErrorCode).includes(m[1]);
  // field.<ชื่อ field ใน ValidationIssue> — ชื่อ field ต้องปรากฏในโค้ด core
  if ((m = /^field\.(.+)$/.exec(key))) return literals.has(m[1]);
  return false;
}

describe('ข้อความใน i18n', () => {
  it('ทุก key ถูกใช้จริงในโค้ด', () => {
    const literals = sourceLiterals();
    const unused = keys().filter((key) => !literals.has(key) && !isDynamicKeyUsed(key, literals));
    assert.deepEqual(unused, []);
  });

  it('emoji ไม่เกิน 1 ตัวต่อข้อความ และใช้ได้เฉพาะ toast กับหัวข้อ', () => {
    const EMOJI_ALLOWED = new Set(['create.saved', 'edit.saved', 'title.view', // toast / ชื่อหน้า
      'home.replies']); // D4: ปุ่ม "💌 {n}" — ถ้อยคำจากบรีฟ D4 (ไม่ใช่ toast/หัวข้อ — รายงานปั๊มแล้ว ไม่แก้คำ)
    // reply.reaction.* = chip ปฏิกิริยาในคำตอบขอบคุณ: emoji คือตัวปฏิกิริยาเอง (ปั๊มยืนยันใน S12 — เหตุผลใน docs/CONTENT.md)
    const isReaction = (key) => key.startsWith('reply.reaction.');
    const emoji = /\p{Extended_Pictographic}/gu;
    for (const key of keys()) {
      const count = (t(key).match(emoji) || []).length;
      assert.ok(count <= 1, `${key}: emoji ${count} ตัว`);
      if (count) assert.ok(EMOJI_ALLOWED.has(key) || isReaction(key), `${key}: emoji ใช้ได้เฉพาะ toast และหัวข้อ`);
    }
  });

  it('"นะ" ใช้ได้เฉพาะข้อความช่วยเหลือและ error', () => {
    const HELP = new Set(['home.confirmDelete', 'home.confirmDeleteUnreadable', 'create.photoFailed', 'create.waitPhoto', 'create.pageEmpty',
      'gift.lockedTap']); // S22: ข้อความช่วยเหลือเมื่อแตะก่อนถึงเวลาเปิด (ถ้อยคำจากบรีฟ)
    // template.* = ถ้อยคำของผู้ส่งถึงผู้รับ (ผู้ใช้เลือกไปใส่เป็นข้อความของตัวเอง) ไม่ใช่เว็บพูดกับผู้ใช้ กฎนี้จึงไม่ครอบ
    // (S10: ข้อความที่ปั๊มส่งมาติดกฎนี้ 16/24 ข้อความ — รายงานแล้ว ไม่แก้คำ) ข้อความ UI ของ panel ยังอยู่ใต้กฎตามเดิม
    const found = keys().filter((key) => /นะ(\s|$|[.!?])/.test(t(key)) && !key.startsWith('error.') && !key.startsWith('template.') && !HELP.has(key));
    assert.deepEqual(found, []);
  });

  it('ปุ่มไม่ลงท้ายด้วย "นะ"', () => {
    const BUTTONS = ['common.back', 'home.new', 'home.emptyAction', 'home.view', 'home.delete', 'create.submit',
      'create.photoAdd', 'create.photoRemoveOne', 'gift.notFoundAction', 'unwrap.again',
      'create.templateOpen', 'create.templateUse', 'common.close',
      'create.addPage', 'create.removePage', 'reply.open', 'reply.send',
      'home.flowersLink', 'create.flowersGuide', 'flowers.send', 'home.edit', 'edit.submit',
      'create.signatureUndo', 'create.signatureClear', 'preview.skipTime'];
    for (const key of BUTTONS) assert.doesNotMatch(t(key), /นะ\s*$/, key);
  });
});

describe('CSS กับภาษาไทย', () => {
  it('ชื่อในการ์ดตัวเลือก (.choice-title) ตัดบรรทัดที่ขอบคำ: ไม่ anywhere / ไม่ ellipsis / ไม่ nowrap / ไม่ clamp', () => {
    const css = readFileSync(path.join(ROOT, 'styles/components.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // เฉพาะกฎที่เลือกตัว .choice-title เอง (ไม่รวมลูกอย่าง .choice-title .nobr ซึ่งตั้งใจห้ามตัดภายในช่วง)
    const rules = [...css.matchAll(/([^{}]*\.choice-title[^{}]*)\{([^}]*)\}/g)]
      .filter((m) => m[1].split(',').some((sel) => /\.choice-title$/.test(sel.trim())))
      .map((m) => m[2]);
    assert.ok(rules.length > 0);
    const own = rules.join(';');
    assert.match(own, /overflow-wrap:\s*break-word/);
    assert.doesNotMatch(own, /overflow-wrap:\s*anywhere|word-break:\s*break-all|text-overflow|white-space:\s*nowrap|line-clamp/);
  });

  it('letter-spacing (รวม token --*-tracking) ไม่เกิน .05em', () => {
    const bad = [];
    for (const file of readdirSync(path.join(ROOT, 'styles')).filter((f) => f.endsWith('.css'))) {
      const css = readFileSync(path.join(ROOT, 'styles', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of css.matchAll(/(letter-spacing|--[\w-]*tracking)\s*:\s*([^;]+);/g)) {
        const value = m[2].trim();
        if (value.startsWith('var(') || value === 'normal' || value === '0') continue;
        const num = /^(-?\d*\.?\d+)em$/.exec(value);
        if (!num || Math.abs(parseFloat(num[1])) > 0.05) bad.push(`${file}: ${m[1]}: ${value}`);
      }
    }
    assert.deepEqual(bad, []);
  });
});

describe('document.title ตาม route', () => {
  function fakeWindow(hash) {
    return {
      location: { hash },
      document: { title: '' },
      addEventListener() {},
      removeEventListener() {},
      scrollTo() {}
    };
  }

  it('router ตั้งชื่อหน้าจากชื่อ route — หน้าผู้รับไม่มีชื่อผู้รับ/ผู้ส่ง', () => {
    // ตาม main.js: title(name) → t('title.<name>')
    const main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
    const keyOf = Object.fromEntries([...main.matchAll(/(\w+): '(title\.\w+)'/g)].map((m) => [m[1], m[2]]));
    assert.deepEqual(Object.keys(keyOf).sort(), ['create', 'edit', 'flowers', 'home', 'notFound', 'receive', 'view']);

    const stub = () => ({ mount() {}, unmount() {} });
    const routes = { home: stub, create: stub, flowers: stub, view: stub, edit: stub, receive: stub, notFound: stub };
    const cases = [['#/', 'title.home'], ['#/create', 'title.create'], ['#/create?product=rose-red', 'title.create'], ['#/flowers', 'title.flowers'], ['#/view/gift-1', 'title.view'], ['#/view/%', 'title.view'], ['#/edit/gift-1', 'title.edit'], ['#/edit/%', 'title.view'], ['#/g/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'title.view'], ['#/g/ผิดรูปแบบ', 'title.view']];
    for (const [hash, key] of cases) {
      const win = fakeWindow(hash);
      const router = createRouter({ container: { textContent: '' }, routes, win, title: (name) => t(keyOf[name]) });
      router.start();
      assert.equal(win.document.title, t(key), hash);
    }

    assert.equal(t('title.home'), 'ของขวัญของฉัน · GiftMicrosite');
    assert.equal(t('title.create'), 'สร้างของขวัญ · GiftMicrosite');
    assert.equal(t('title.view'), 'มีของขวัญถึงคุณ 🎁');
    assert.doesNotMatch(t('title.view'), /\{/); // ไม่มีตัวแปร → ใส่ชื่อหรือข้อความของผู้ใช้ไม่ได้
  });
});
