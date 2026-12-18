/* ตรวจระบบธีม: registry ใน config ↔ token ใน themes.css ↔ ชื่อใน i18n ↔ effect registry
 * และ contrast ของสีตัวอักษรตาม WCAG — ถ้าเพิ่มธีมแล้ว test ชุดนี้ไม่ผ่าน ให้แก้ที่ธีม ไม่ใช่ที่ test
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { DEFAULT_THEME, MOTION, SPARKLE, THEMES, THEME_ALIASES } from '../src/config.js';
import { createGift, normalizeGift } from '../src/core/gift.js';
import { THEME_IDS, getTheme, normalizeTheme } from '../src/core/themes.js';
import { has, t } from '../src/i18n/th.js';
import { EFFECTS } from '../src/ui/effects/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readCss = (name) => readFileSync(path.join(ROOT, 'styles', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** token ที่ทุกธีมต้องกำหนด */
const TOKENS = [
  '--gift-bg', '--gift-surface', '--gift-text', '--gift-muted', '--gift-accent',
  '--gift-box', '--gift-ribbon', '--gift-box-shade', '--gift-box-light',
  '--gift-radius', '--gift-photo-radius', '--gift-card-border', '--gift-card-shadow',
  '--gift-name-weight', '--gift-eyebrow-tracking', '--gift-rule-width', '--gift-rule-height',
  '--gift-focus', '--gift-bouquet-shadow', '--gift-bouquet-glow', '--gift-etched-ink', '--gift-etched-shadow',
  '--gift-polaroid', '--gift-polaroid-ink', '--gift-polaroid-shadow', '--gift-lightbox', '--gift-lightbox-ink', // อัลบั้มรูป (S17)
  '--gift-balloon-string' // ลูกโป่ง (S20)
];

/** parser ง่ายๆ: [{ selectors: string[], declarations: Map<name, value> }] (themes.css ไม่มี at-rule ซ้อน) */
function parseRules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selectors: match[1].split(',').map((s) => s.trim()).filter(Boolean),
    declarations: new Map(
      match[2].split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
        const colon = d.indexOf(':');
        return [d.slice(0, colon).trim(), d.slice(colon + 1).trim()];
      })
    )
  }));
}

const RULES = parseRules(readCss('themes.css'));
const blockFor = (themeId) => RULES.find((rule) => rule.selectors.includes(`[data-theme="${themeId}"]`));

function hexToRgb(hex) {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  assert.ok(match, `ต้องเป็นสี hex: ${hex}`);
  const full = match[1].length === 3 ? match[1].replace(/./g, '$&$&') : match[1];
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('theme registry (config)', () => {
  it('มี 6 ธีม: warm, elegant, playful + เทศกาล xmas, newyear, valentine (S18) และค่าเริ่มต้นคือ warm', () => {
    assert.deepEqual(THEME_IDS, ['warm', 'elegant', 'playful', 'xmas', 'newyear', 'valentine']);
    assert.equal(DEFAULT_THEME, 'warm');
    assert.ok(THEME_IDS.includes(DEFAULT_THEME));
  });

  it('id ไม่ซ้ำ และแต่ละธีมมี effects เป็น array', () => {
    assert.equal(new Set(THEME_IDS).size, THEME_IDS.length);
    for (const theme of THEMES) assert.ok(Array.isArray(theme.effects) && Array.isArray(theme.ambient), theme.id);
  });

  it('แก้ registry ตอนรันไม่ได้ (frozen)', () => {
    assert.ok(Object.isFrozen(THEMES) && Object.isFrozen(THEMES[0]) && Object.isFrozen(THEMES[0].effects));
    assert.ok(Object.isFrozen(THEME_ALIASES));
  });

  it('alias ทุกตัวชี้ไปที่ธีมที่มีจริง และไม่ทับ id ของธีม', () => {
    for (const [alias, target] of Object.entries(THEME_ALIASES)) {
      assert.ok(THEME_IDS.includes(target), `${alias} → ${target}`);
      assert.ok(!THEME_IDS.includes(alias), `alias "${alias}" ซ้ำกับ id ของธีม`);
    }
    assert.equal(THEME_ALIASES.default, 'warm');
  });

  it('effect ทุกชื่อใน config มีใน effect registry และมีเวลาใน MOTION', () => {
    for (const theme of THEMES) {
      for (const name of [...theme.effects, ...theme.ambient]) {
        assert.equal(typeof EFFECTS[name], 'function', `${theme.id}: ไม่มี effect "${name}"`);
        assert.equal(typeof MOTION[name + 'Ms'], 'number', `ไม่มี MOTION.${name}Ms`);
      }
    }
    assert.deepEqual(getTheme('playful').effects, ['confetti']);
    // S18: หิมะตลอดเวลา (ambient) / พลุ / หัวใจ ตอนแกะ
    assert.deepEqual([getTheme('xmas').ambient, getTheme('xmas').effects], [['snow'], []]);
    assert.deepEqual([getTheme('newyear').effects, getTheme('valentine').effects], [['fireworks'], ['hearts']]);
    assert.deepEqual(THEMES.filter((theme) => theme.ambient.length).map((theme) => theme.id), ['xmas']);
    assert.equal(MOTION.confettiMs, 1200);
  });
});

describe('เวลาของขั้นแกะ (config.MOTION)', () => {
  it('มีช่อดอกไม้: สั่น + ฝาลอย + ช่อลอยขึ้น + การ์ดขึ้น รวมไม่เกิน ~2.2 วินาที', () => {
    assert.equal(MOTION.bouquetRiseMs, 700);
    const total = MOTION.shakeMs + MOTION.lidMs + MOTION.bouquetRiseMs + MOTION.revealMs;
    assert.ok(total <= 2200, `รวม ${total}ms`);
  });

  it('S12: มีช่อดอกไม้ + ประกายหลังช่อหยุด (เล่นพร้อมการ์ดขึ้น) จบภายใน 2.2 วินาที', () => {
    const settled = MOTION.shakeMs + MOTION.lidMs + MOTION.bouquetRiseMs;
    const total = settled + Math.max(MOTION.revealMs, MOTION.sparkleMs + SPARKLE.staggerMs);
    assert.ok(total <= 2200, `รวม ${total}ms`);
    assert.equal(SPARKLE.count, 6);
  });

  it('ไม่มีช่อดอกไม้: สั่น + ฝาลอย + กล่องจางหาย + การ์ดขึ้น รวมไม่เกิน ~1.5 วินาที', () => {
    const total = MOTION.shakeMs + MOTION.lidMs + MOTION.boxOutMs + MOTION.revealMs;
    assert.ok(total <= 1500, `รวม ${total}ms`);
  });

  it('ช่อดอกไม้แกว่งรอบละ 4 วินาที และเวลาทุกค่าเป็นจำนวนบวก', () => {
    assert.equal(MOTION.bouquetSwayMs, 4000);
    for (const [name, ms] of Object.entries(MOTION)) assert.ok(Number.isFinite(ms) && ms > 0, name);
  });
});

describe('normalizeTheme', () => {
  it('id ที่รู้จัก → คงเดิม', () => {
    for (const id of THEME_IDS) assert.equal(normalizeTheme(id), id);
  });

  it('alias: "default" (ข้อมูลเดิม) → warm', () => {
    assert.equal(normalizeTheme('default'), 'warm');
  });

  it('ไม่รู้จัก / ไม่ใช่ string → DEFAULT_THEME', () => {
    for (const bad of ['neon', '', 'WARM', ' warm', 'constructor', 'toString', '__proto__', 42, null, undefined, {}, ['warm']]) {
      assert.equal(normalizeTheme(bad), DEFAULT_THEME, String(bad));
    }
  });

  it('getTheme คืน entry ของธีมที่ normalize แล้วเสมอ', () => {
    assert.equal(getTheme('default').id, 'warm');
    assert.equal(getTheme('nope').id, 'warm');
    assert.equal(getTheme('elegant').id, 'elegant');
  });

  it('ของขวัญเดิมที่เก็บ theme "default" อ่านออกมาเป็น warm โดยข้อมูลที่เก็บไม่ต้องเปลี่ยน', () => {
    const { gift } = createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค' });
    const stored = { ...gift, theme: 'default' };
    assert.equal(normalizeGift(stored).theme, 'warm');
    assert.equal(stored.theme, 'default');
    assert.equal(normalizeGift({ ...gift, theme: 'neon-2030' }).theme, 'warm');
  });

  it('createGift เก็บ id ของธีมที่เลือก', () => {
    for (const id of THEME_IDS) {
      assert.equal(createGift({ recipientName: 'ก', senderName: 'ข', messageText: 'ค', theme: id }).gift.theme, id);
    }
  });
});

describe('themes.css ↔ registry', () => {
  it('ทุก id ใน THEMES มีบล็อก [data-theme="id"] ที่กำหนด token ครบทุกตัว', () => {
    for (const id of THEME_IDS) {
      const block = blockFor(id);
      assert.ok(block, `ไม่มีบล็อก [data-theme="${id}"] ใน themes.css`);
      const missing = TOKENS.filter((token) => !block.declarations.get(token));
      assert.deepEqual(missing, [], `${id} ขาด token`);
    }
  });

  it('ไม่มี token --gift-* นอกรายการ (เพิ่ม token ใหม่ต้องเพิ่มให้ทุกธีม)', () => {
    for (const id of THEME_IDS) {
      const extra = [...blockFor(id).declarations.keys()].filter((name) => name.startsWith('--gift-') && !TOKENS.includes(name));
      assert.deepEqual(extra, [], id);
    }
  });

  it('ไม่มีบล็อกของธีมที่ไม่อยู่ใน registry', () => {
    const inCss = new Set(RULES.flatMap((rule) => rule.selectors).map((s) => (/\[data-theme="([^"]+)"\]/.exec(s) || [])[1]).filter(Boolean));
    assert.deepEqual([...inCss].sort(), [...THEME_IDS].sort());
  });

  it('fallback: .gift-view ใช้บล็อกเดียวกับธีมเริ่มต้น และมาก่อนบล็อกธีมอื่น', () => {
    const fallback = blockFor(DEFAULT_THEME);
    assert.ok(fallback.selectors.includes('.gift-view'), '.gift-view ต้องอยู่ใน selector ของบล็อก ' + DEFAULT_THEME);
    assert.equal(RULES.indexOf(fallback), 0, 'บล็อก fallback ต้องเป็นบล็อกแรก (specificity เท่ากัน ลำดับจึงตัดสิน)');
  });

  it('ทุก var(--gift-*) ที่ CSS ใช้ เป็น token ในรายการ (กันพิมพ์ผิด)', () => {
    const unknown = [];
    for (const file of readdirSync(path.join(ROOT, 'styles'))) {
      for (const match of readCss(file).matchAll(/var\((--gift-[\w-]+)/g)) {
        if (!TOKENS.includes(match[1])) unknown.push(`${file}: ${match[1]}`);
      }
    }
    assert.deepEqual(unknown, []);
  });

  it('ทุก token ถูกใช้จริงใน CSS', () => {
    const used = new Set();
    for (const file of readdirSync(path.join(ROOT, 'styles'))) {
      for (const match of readCss(file).matchAll(/var\((--gift-[\w-]+)/g)) used.add(match[1]);
    }
    assert.deepEqual(TOKENS.filter((token) => !used.has(token)), []);
  });

  it('unwrap.css และ reader.css ไม่มีสีตายตัว (rgba / hsl / hex / ชื่อสี) — สีมาจาก token เท่านั้น', () => {
    for (const file of ['unwrap.css', 'reader.css', 'envelope.css']) {
      const css = readCss(file);
      assert.doesNotMatch(css, /rgba?\(/i, file);
      assert.doesNotMatch(css, /hsla?\(/i, file);
      assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, file);
      assert.doesNotMatch(css, /:\s*(white|black|red|gray|grey)\b/i, file);
    }
  });
});

describe('ชื่อธีมใน i18n', () => {
  it('ทุกธีมมีชื่อและคำอธิบาย', () => {
    for (const id of THEME_IDS) {
      assert.ok(has(`theme.${id}.name`), `ขาด theme.${id}.name`);
      assert.ok(has(`theme.${id}.desc`), `ขาด theme.${id}.desc`);
    }
    assert.equal(t('theme.warm.name'), 'อบอุ่น');
    assert.equal(t('theme.elegant.name'), 'เรียบหรู');
    assert.equal(t('theme.playful.name'), 'สนุกสดใส');
  });

  it('หน้ารายการแสดงชื่อธีมในบรรทัด meta', () => {
    assert.equal(t('home.metaTheme', { theme: t('theme.elegant.name') }), 'ธีมเรียบหรู');
    assert.equal(['จาก ปั๊ม', '13 พ.ย. 2569', t('home.metaTheme', { theme: t('theme.elegant.name') })].join(t('home.metaSeparator')), 'จาก ปั๊ม · 13 พ.ย. 2569 · ธีมเรียบหรู');
  });
});

describe('contrast (WCAG AA สำหรับตัวอักษร ≥ 4.5:1)', () => {
  const PAIRS = [
    ['--gift-text', '--gift-surface'],
    ['--gift-muted', '--gift-surface'],
    ['--gift-accent', '--gift-surface'],
    ['--gift-text', '--gift-bg'],
    ['--gift-muted', '--gift-bg'],
    ['--gift-polaroid-ink', '--gift-polaroid'], // คำบรรยายบนกรอบโพลารอยด์ (S17) — บนจดหมายกระดาษใช้หมึกของซองแทน (e2e วัด)
    ['--gift-lightbox-ink', '--gift-lightbox']  // คำบรรยายและปุ่มใน dialog ดูรูปใหญ่ (S17)
  ];

  for (const id of THEME_IDS) {
    it(id, () => {
      const tokens = blockFor(id).declarations;
      const failed = PAIRS
        .map(([fg, bg]) => ({ pair: `${fg} บน ${bg}`, ratio: +contrast(tokens.get(fg), tokens.get(bg)).toFixed(2) }))
        .filter((result) => result.ratio < 4.5);
      assert.deepEqual(failed, []);
    });
  }

  for (const id of THEME_IDS) {
    it(`${id}: ขอบ focus เห็นชัด (WCAG non-text ≥ 3:1 กับพื้นและการ์ด)`, () => {
      const tokens = blockFor(id).declarations;
      for (const bg of ['--gift-bg', '--gift-surface']) {
        const ratio = contrast(tokens.get('--gift-focus'), tokens.get(bg));
        assert.ok(ratio >= 3, `--gift-focus บน ${bg} = ${ratio.toFixed(2)}`);
      }
    });
  }

  it('ตัวคำนวณ contrast ถูกต้อง (ค่าอ้างอิง)', () => {
    assert.equal(+contrast('#000000', '#ffffff').toFixed(2), 21);
    assert.equal(+contrast('#777777', '#ffffff').toFixed(2), 4.48);
    assert.equal(+contrast('#fff', '#ffffff').toFixed(2), 1);
  });
});
