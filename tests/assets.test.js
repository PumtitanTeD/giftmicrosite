/* ตรวจไฟล์ภาพใต้ assets/: manifest (sha256) ↔ ไฟล์จริง ↔ แคตตาล็อก (CATALOG + PARTS) ↔ asset-geometry ↔ CREDITS.md
 * ชุด v1 = assets/manifest.json (S10) / ชุด v2 = assets/manifest-v2.json (S17)
 * ฝั่ง node อ่านได้แค่ header ของ WebP — การตรวจพิกเซล (ขอบ/มุมโปร่งใส, bbox จริง) อยู่ใน tests/browser/ (npm run test:browser)
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BALLOON_STRINGS, CAKE_TOPS, CANDLE_WICKS, GEOMETRY, STEM_HEADS } from '../src/content/asset-geometry.js';
import { CATALOG, PARTS } from '../src/content/catalog.js';
import { getPart, hasPart, partsOf } from '../src/core/parts.js';
import { readWebp } from './shared/webp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');
const MANIFEST = JSON.parse(readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
const FILES = MANIFEST.files;
const MANIFEST_V2 = JSON.parse(readFileSync(path.join(ASSETS, 'manifest-v2.json'), 'utf8'));
const FILES_V2 = MANIFEST_V2.files;
/** ทั้งสองชุด — path ไม่ซ้ำกัน (test ด้านล่างตรวจ) */
const byPath = new Map([...FILES, ...FILES_V2].map((file) => [file.path, file]));

/** ขนาดไฟล์สูงสุดตามชนิด (สเปกของชุด asset — บรีฟ S10) — filler ใช้เกณฑ์ของ stem, letter/plate อยู่ในชั้นซอง */
const KB = 1024;
const MAX_BYTES = {
  bouquet: 500 * KB,
  stem: 150 * KB,
  filler: 150 * KB,
  'wrap-back': 300 * KB,
  'wrap-front': 300 * KB,
  ribbon: 150 * KB,
  sleeve: 150 * KB,
  'envelope-layer': 200 * KB,
  seal: 60 * KB
};

/** ชนิด → โฟลเดอร์ปลายทาง และ canvas ตาม GEOMETRY */
const SPEC = {
  bouquet: { dir: 'assets/products', canvas: GEOMETRY.bouquet.canvas },
  stem: { dir: 'assets/stems', canvas: GEOMETRY.stem.canvas },
  filler: { dir: 'assets/stems', canvas: GEOMETRY.stem.canvas },
  'wrap-back': { dir: 'assets/wrapping', canvas: GEOMETRY.bouquet.canvas },
  'wrap-front': { dir: 'assets/wrapping', canvas: GEOMETRY.bouquet.canvas },
  ribbon: { dir: 'assets/wrapping', canvas: GEOMETRY.bouquet.canvas },
  sleeve: { dir: 'assets/wrapping', canvas: GEOMETRY.stem.canvas },
  'envelope-layer': { dir: 'assets/envelopes', canvas: GEOMETRY.envelope.canvas },
  seal: { dir: 'assets/seals', canvas: GEOMETRY.seal.canvas }
};
const isSheet = (file) => /-(letter|plate)\.webp$/.test(file.path);
const canvasOf = (file) => (isSheet(file) ? GEOMETRY.sheet.canvas : SPEC[file.kind].canvas);

/** ไฟล์ทั้งหมดใต้ assets/ (path แบบ assets/...) */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [path.relative(ROOT, full).split(path.sep).join('/')];
  });
}
const ALL = walk(ASSETS);
const IMAGES = ALL.filter((file) => /\.(webp|png|jpe?g|svg|gif)$/i.test(file));

/** path ทุกตัวที่แคตตาล็อกอ้าง พร้อมขนาดที่ประกาศ */
function catalogRefs() {
  const refs = [];
  const add = (file, width, height, owner) => refs.push({ file, width, height, owner });
  for (const product of CATALOG) {
    add(product.image, product.width, product.height, `product ${product.id}`);
    add(product.thumb, product.thumbWidth, product.thumbHeight, `product ${product.id} thumb`);
  }
  for (const [kind, parts] of Object.entries(PARTS)) {
    for (const part of parts) {
      const owner = `${kind} ${part.id}`;
      if (kind === 'wrap') {
        add(part.back, part.width, part.height, owner);
        add(part.front, part.width, part.height, owner);
      } else if (kind === 'envelope') {
        for (const layer of ['back', 'front', 'flapClosed', 'flapOpen']) add(part[layer], part.width, part.height, owner);
        add(part.sheet, part.sheetWidth, part.sheetHeight, owner);
      } else {
        add(part.image, part.width, part.height, owner);
        if (part.thumb) add(part.thumb, part.thumbSize, part.thumbSize, owner + ' thumb');
      }
    }
  }
  return refs;
}

const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} ห่างจาก ${expected} เกิน ${tolerance}px`);

describe('assets/manifest.json (ชุด giftmicrosite-assets-v1)', () => {
  it('มี 100 ไฟล์ตามโฟลเดอร์ที่กำหนด: products 10 / stems 14 / wrapping 16 / envelopes 50 / seals 10', () => {
    assert.equal(FILES.length, 100);
    const count = {};
    for (const file of FILES) count[path.posix.dirname(file.path)] = (count[path.posix.dirname(file.path)] || 0) + 1;
    assert.deepEqual(count, { 'assets/envelopes': 50, 'assets/products': 10, 'assets/seals': 10, 'assets/stems': 14, 'assets/wrapping': 16 });
    assert.equal(new Set(FILES.map((file) => file.path)).size, FILES.length, 'path ซ้ำ');
  });

  it('ชื่อไฟล์: ตัวพิมพ์เล็กคั่นด้วยขีด .webp ชื่อเดียวกับต้นทาง และอยู่ในโฟลเดอร์ตามชนิด', () => {
    for (const file of FILES) {
      const name = path.posix.basename(file.path);
      assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*\.webp$/, file.path);
      assert.equal(name, path.posix.basename(file.source), file.path);
      assert.ok(SPEC[file.kind], `${file.path}: ชนิด ${file.kind} ไม่รู้จัก`);
      assert.equal(path.posix.dirname(file.path), SPEC[file.kind].dir, file.path);
    }
  });

  it('ไฟล์มีจริง และ sha256 ตรงกับ manifest (ไฟล์ไม่ถูกแก้หลังนำเข้า)', () => {
    for (const file of FILES) {
      const full = path.join(ROOT, file.path);
      assert.ok(existsSync(full), `ไม่พบ ${file.path}`);
      const sha = createHash('sha256').update(readFileSync(full)).digest('hex');
      assert.equal(sha, file.sha256, file.path);
    }
  });

  it('ขนาด canvas ตรงกับ manifest และสเปกของชนิด (asset-geometry) / มี alpha / ไม่ใช่ภาพเคลื่อนไหว', () => {
    for (const file of FILES) {
      const info = readWebp(path.join(ROOT, file.path));
      assert.deepEqual([info.width, info.height], file.canvas, file.path + ' (manifest)');
      assert.deepEqual([info.width, info.height], [...canvasOf(file)], file.path + ' (สเปก)');
      assert.equal(info.alpha, true, file.path);
      assert.equal(info.animated, false, file.path);
    }
  });

  it('ขนาดไฟล์ตรงกับ manifest และไม่เกินเกณฑ์ของชนิด (bouquet 500 / stem 150 / wrap 300 / ribbon 150 / sleeve 150 / ชั้นซอง 200 / seal 60 KB)', () => {
    assert.deepEqual(Object.keys(MAX_BYTES).sort(), Object.keys(SPEC).sort(), 'ทุกชนิดต้องมีเกณฑ์');
    for (const file of FILES) {
      const { bytes } = readWebp(path.join(ROOT, file.path));
      assert.equal(bytes, file.bytes, file.path);
      assert.ok(bytes <= MAX_BYTES[file.kind], `${file.path} = ${(bytes / KB).toFixed(1)}KB เกิน ${MAX_BYTES[file.kind] / KB}KB`);
    }
  });

  it('bbox ใน manifest อยู่ใน canvas และไม่ชิดขอบ (ขอบภาพต้องโปร่งใส)', () => {
    for (const file of FILES) {
      const [x0, y0, x1, y1] = file.bbox;
      const [w, h] = file.canvas;
      assert.ok(x0 > 0 && y0 > 0 && x1 < w && y1 < h && x0 < x1 && y0 < y1, `${file.path} ${JSON.stringify(file.bbox)}`);
    }
  });
});

describe('ไฟล์ใต้ assets/', () => {
  it('ไม่มี pattern, decor หรือ preview ใน repo (อยู่ใน asset-inbox/ ซึ่ง git ไม่เก็บ)', () => {
    assert.deepEqual(ALL.filter((file) => /(-pattern\.|\/decor-|preview|contact-sheet|\.png$)/.test(file)), []);
    assert.match(readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^asset-inbox\/$/m);
  });

  it('ภาพทุกไฟล์มีเจ้าของ: ชุด v1 อยู่ใน manifest และแคตตาล็อกอ้างถึงทุกไฟล์ (ไม่มีไฟล์ค้าง)', () => {
    const referenced = new Set(catalogRefs().map((ref) => ref.file));
    assert.deepEqual(IMAGES.filter((file) => !referenced.has(file)), []);
    const legacy = IMAGES.filter((file) => !byPath.has(file));
    // นอก manifest มีได้แค่ภาพช่อชุดแรก (S7) ภาพย่อที่ทำจากภาพช่อ และรูปย่อหัวดอก (S15)
    assert.deepEqual(legacy.filter((file) => !/^assets\/products\/[a-z0-9-]+(-thumb)?\.webp$/.test(file) && !/^assets\/stems\/(stem|filler)-[a-z0-9-]+-thumb\.webp$/.test(file)
      && !/^assets\/gifts\/(choc|bear)-[a-z0-9-]+-thumb\.webp$/.test(file)), []); // + รูปย่อช็อกโกแลต/ตุ๊กตา (S20)
  });

  it('CREDITS.md มีบรรทัดของทุกไฟล์ภาพ พร้อมแหล่งที่มาและ license (หรือ "รอปั๊มยืนยัน")', () => {
    const credits = readFileSync(path.join(ASSETS, 'CREDITS.md'), 'utf8');
    const rows = credits.split('\n').filter((line) => line.startsWith('| `'));
    for (const file of IMAGES) {
      const name = file.replace(/^assets\//, '');
      const row = rows.find((line) => line.startsWith('| `' + name + '`'));
      assert.ok(row, `CREDITS.md ไม่มีบรรทัดของ ${name}`);
      const cells = row.split('|').map((cell) => cell.trim()).filter(Boolean);
      assert.equal(cells.length, 5, row);
      assert.ok(cells[2].length > 0 && cells[3].length > 0, `${name}: ต้องระบุแหล่งที่มาและ license`);
    }
    for (const file of FILES) {
      const row = rows.find((line) => line.startsWith('| `' + file.path.replace(/^assets\//, '') + '`'));
      assert.match(row, /สร้างด้วย ChatGPT image generation \(OpenAI\) 2026-11-14 · สไตล์อ้างอิงภาพเดิมของปั๊ม/, file.path);
      assert.match(row, /\| รอปั๊มยืนยัน \|/, file.path);
    }
    for (const file of FILES_V2) {
      const row = rows.find((line) => line.startsWith('| `' + file.path.replace(/^assets\//, '') + '`'));
      assert.ok(row, 'CREDITS.md ไม่มีบรรทัดของ ' + file.path);
      // S19: จดหมายเทศกาลที่ฝ่ายวางแผนสร้างใหม่ (source v2-letter-fix/)
      const source = file.source.startsWith('v2-letter-fix/') ? 'สร้างใหม่โดยฝ่ายวางแผนจากลายเดิม 2026-11-15' : 'สร้างด้วย ChatGPT image generation \\(OpenAI\\) 2026-11-15';
      assert.match(row, new RegExp('\\| ' + source + ' \\| รอปั๊มยืนยัน \\|'), file.path);
    }
    assert.equal(rows.length, IMAGES.length, 'มีบรรทัดของไฟล์ที่ไม่มีอยู่จริง');
  });
});

describe('ชิ้นส่วนในแคตตาล็อก (PARTS)', () => {
  it('ครบทุกชนิดและจำนวน (รวม hidden): stem 12 / filler 2 / wrap 4 / ribbon 4 / sleeve 4 / envelope 13 / seal 13 / ชุด v2', () => {
    assert.deepEqual(Object.fromEntries(Object.entries(PARTS).map(([kind, parts]) => [kind, parts.length])),
      { stem: 12, filler: 2, wrap: 4, ribbon: 4, sleeve: 4, envelope: 13, seal: 13, cake: 5, candle: 3, fx: 2, balloon: 5, sticker: 24, tape: 3 });
  });

  it('S17 hidden → เปิดครบแล้ว: ชุด v2 ทุกชนิด (เทป S17 / ซองเทศกาล S18 / เค้ก S19 / ลูกโป่ง S20 / สติกเกอร์ S21) / hasPart · getPart · partsOf มองไม่เห็นของที่ hidden', () => {
    for (const kind of ['cake', 'candle', 'fx', 'balloon', 'sticker']) assert.ok(PARTS[kind].every((part) => !part.hidden), kind);
    assert.ok(PARTS.tape.every((part) => !part.hidden));
    assert.deepEqual(PARTS.tape.map((part) => part.id), ['tape-pink-dots', 'tape-mint-stripes', 'tape-gold-kraft']);
    // S18: ซองและตราเทศกาลเปิดแล้ว
    for (const kind of ['envelope', 'seal']) assert.deepEqual(PARTS[kind].filter((part) => part.hidden), [], kind);
    for (const kind of ['stem', 'filler', 'wrap', 'ribbon', 'sleeve']) assert.ok(PARTS[kind].every((part) => !part.hidden), kind);
    for (const [kind, parts] of Object.entries(PARTS)) {
      for (const part of parts) {
        assert.equal(hasPart(kind, part.id), !part.hidden, `${kind} ${part.id}`);
        assert.equal(getPart(kind, part.id), part.hidden ? null : part, `${kind} ${part.id}`);
      }
      assert.deepEqual(partsOf(kind), parts.filter((part) => !part.hidden), kind);
    }
    assert.deepEqual(partsOf('nope'), []);
  });

  it('frozen และ id ไม่ซ้ำในชนิดเดียวกัน', () => {
    assert.ok(Object.isFrozen(PARTS));
    for (const [kind, parts] of Object.entries(PARTS)) {
      assert.ok(Object.isFrozen(parts) && parts.every((part) => Object.isFrozen(part)), kind);
      const ids = parts.map((part) => part.id);
      assert.equal(new Set(ids).size, ids.length, kind);
      for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${kind} ${id}`);
    }
  });

  it('ทุก path ที่อ้างมีจริง และ width/height ตรงกับขนาดจริงของไฟล์', () => {
    for (const ref of catalogRefs()) {
      const full = path.join(ROOT, ref.file);
      assert.ok(existsSync(full), `${ref.owner}: ไม่พบ ${ref.file}`);
      const info = readWebp(full);
      assert.deepEqual([info.width, info.height], [ref.width, ref.height], `${ref.owner}: ${ref.file}`);
    }
  });

  it('ชนิดใน manifest ตรงกับชนิดที่แคตตาล็อกใช้', () => {
    const kindOf = (file) => byPath.get(file)?.kind;
    for (const part of PARTS.stem) assert.equal(kindOf(part.image), 'stem', part.id);
    for (const part of PARTS.filler) assert.equal(kindOf(part.image), 'filler', part.id);
    for (const part of PARTS.wrap) assert.deepEqual([kindOf(part.back), kindOf(part.front)], ['wrap-back', 'wrap-front'], part.id);
    for (const part of PARTS.ribbon) assert.equal(kindOf(part.image), 'ribbon', part.id);
    for (const part of PARTS.sleeve) assert.equal(kindOf(part.image), 'sleeve', part.id);
    for (const part of PARTS.seal) assert.equal(kindOf(part.image), 'seal', part.id);
    for (const part of PARTS.envelope) {
      for (const layer of ['back', 'front', 'flapClosed', 'flapOpen', 'sheet']) assert.equal(kindOf(part[layer]), 'envelope-layer', `${part.id} ${layer}`);
    }
    for (const product of CATALOG.filter((p) => byPath.has(p.image))) assert.equal(kindOf(product.image), product.category === 'gift' ? product.kind : 'bouquet', product.id);
    // S20: ช็อกโกแลต 3 + ตุ๊กตา 3 เป็นสินค้า (ของขวัญหลัก) ใช้ภาพชุด v2 ที่นำเข้าใน S17
    assert.deepEqual(CATALOG.filter((p) => p.category === 'gift').map((p) => [p.id, kindOf(p.image)]),
      [['choc-heart', 'chocolate'], ['choc-gold', 'chocolate'], ['choc-kraft', 'chocolate'], ['bear-brown', 'teddy'], ['bear-white', 'teddy'], ['bear-pink', 'teddy']]);
    assert.equal(CATALOG.filter((p) => FILES.some((file) => file.path === p.image)).length, 10, 'ช่อชุด v1 ทั้ง 10 ช่ออยู่ในแคตตาล็อก');
    assert.equal(CATALOG.filter((p) => p.category === 'flower' && FILES_V2.some((file) => file.path === p.image)).length, 3, 'ช่อเทศกาลชุด v2 3 ช่ออยู่ในแคตตาล็อก');
    for (const kind of ['cake', 'candle', 'balloon', 'sticker', 'tape']) {
      for (const part of PARTS[kind]) assert.equal(kindOf(part.image), kind, `${kind} ${part.id}`);
    }
    assert.deepEqual(PARTS.fx.map((part) => kindOf(part.image)), ['flame', 'smoke']);
  });

  it('ซอง: กระดาษใช้ letter / อะคริลิกใช้ plate และตราประทับที่คู่กันมีอยู่จริง', () => {
    const seals = new Set(PARTS.seal.map((seal) => seal.id));
    for (const part of PARTS.envelope) {
      assert.ok(['paper', 'acrylic'].includes(part.material), part.id);
      assert.ok(part.sheet.endsWith(part.material === 'acrylic' ? '-plate.webp' : '-letter.webp'), part.id);
      assert.ok(seals.has(part.seal), part.id);
    }
  });
});

describe('src/content/asset-geometry.js', () => {
  const bbox = (file) => {
    const [x0, y0, x1, y1] = byPath.get(file).bbox;
    return { x0, y0, x1, y1 };
  };
  const inside = (inner, outer) => inner.x0 >= outer.x0 && inner.y0 >= outer.y0 && inner.x1 <= outer.x1 && inner.y1 <= outer.y1;

  it('frozen ทั้งก้อน', () => {
    assert.ok(Object.isFrozen(GEOMETRY) && Object.isFrozen(GEOMETRY.envelope.notch) && Object.isFrozen(GEOMETRY.envelope.notch[0]));
    assert.ok(Object.isFrozen(STEM_HEADS));
  });

  it('ค่าตามสเปกของชุด asset', () => {
    assert.deepEqual(GEOMETRY.bouquet, { canvas: [1120, 1400], neck: [560, 1000], flowerZone: { y0: 120, y1: 820 }, ribbonCenter: [560, 1010] });
    assert.deepEqual(GEOMETRY.stem, { canvas: [600, 1500], headCenter: [300, 330], headWidth: 300, sleeveBow: [300, 1050], sleeveZone: { y0: 700, y1: 1450 } });
    assert.deepEqual(GEOMETRY.envelope, {
      canvas: [1400, 1000],
      body: { x0: 150, y0: 380, x1: 1250, y1: 940, radius: 16 },
      notch: [[150, 380], [1250, 380], [700, 700]],
      flapClosedApex: [700, 760],
      flapOpenApex: [700, 40],
      seal: { center: [700, 740], size: 200 },
      letter: { x0: 260, x1: 1140, y0: 400, outY0: 40 }
    });
    // จดหมายในซอง: อยู่ในตัวซองแนวนอน เริ่มใต้ปากซอง และเลื่อนขึ้นไม่เกินขอบบนของ canvas
    const { body, letter } = GEOMETRY.envelope;
    assert.ok(letter.x0 > body.x0 && letter.x1 < body.x1 && letter.y0 > body.y0 && letter.outY0 >= 0 && letter.outY0 < body.y0);
    assert.deepEqual(GEOMETRY.sheet, { canvas: [1000, 1400], paper: { x0: 60, y0: 60, x1: 940, y1: 1340 }, textSafe: { x0: 180, y0: 180, x1: 820, y1: 1220 }, textSafeNarrow: { x0: 110, y0: 110, x1: 890, y1: 1290 } });
  });

  it('ซอง: body ตรงกับ bbox ของชั้น back/front และปลายฝาปิด/เปิดตรงกับ bbox ของฝา (±6px)', () => {
    const g = GEOMETRY.envelope;
    for (const part of PARTS.envelope) {
      for (const layer of [part.back, part.front]) {
        const b = bbox(layer);
        near(b.x0, g.body.x0, 6, layer + ' x0');
        near(b.x1, g.body.x1, 6, layer + ' x1');
        near(b.y1, g.body.y1, 6, layer + ' y1');
      }
      near(bbox(part.flapClosed).y1, g.flapClosedApex[1], 6, part.flapClosed + ' ปลายฝาปิด');
      near(bbox(part.flapOpen).y0, g.flapOpenApex[1], 6, part.flapOpen + ' ปลายฝาเปิด');
      const s = bbox(part.sheet);
      for (const key of ['x0', 'y0', 'x1', 'y1']) near(s[key], GEOMETRY.sheet.paper[key], 6, `${part.sheet} ${key}`);
    }
    const [cx, cy] = g.seal.center;
    assert.ok(cx - g.seal.size / 2 >= g.body.x0 && cx + g.seal.size / 2 <= g.body.x1 && cy + g.seal.size / 2 <= g.body.y1, 'ตราประทับอยู่บนตัวซอง');
  });

  it('แผ่นข้างใน: พื้นที่ข้อความอยู่ในแผ่น และแผ่นอยู่ใน canvas', () => {
    const { canvas, paper, textSafe } = GEOMETRY.sheet;
    assert.ok(inside(textSafe, paper));
    assert.ok(inside(paper, { x0: 0, y0: 0, x1: canvas[0], y1: canvas[1] }));
  });

  it('ช่อดอกไม้: ปมโบว์และคออยู่กลางภาพ และอยู่ใน bbox ของโบว์ / ปลอกก้านเดี่ยวอยู่ในช่วง sleeveZone', () => {
    const g = GEOMETRY.bouquet;
    for (const part of PARTS.ribbon) {
      const b = bbox(part.image);
      near((b.x0 + b.x1) / 2, g.ribbonCenter[0], 6, part.image + ' จุดกลาง');
      assert.ok(g.ribbonCenter[1] > b.y0 && g.ribbonCenter[1] < b.y1, part.image);
    }
    assert.equal(g.neck[0], g.canvas[0] / 2);
    for (const part of PARTS.sleeve) {
      const b = bbox(part.image);
      assert.ok(b.y0 >= GEOMETRY.stem.sleeveZone.y0 && b.y1 <= GEOMETRY.stem.sleeveZone.y1, part.image);
      assert.ok(GEOMETRY.stem.sleeveBow[1] > b.y0 && GEOMETRY.stem.sleeveBow[1] < b.y1, part.image + ' โบว์');
    }
  });

  it('STEM_HEADS: มีครบทุกก้าน กรอบหัวดอกอยู่ใน bbox ของไฟล์ และกว้างใกล้ headWidth', () => {
    const ids = [...PARTS.stem, ...PARTS.filler].map((part) => part.id);
    assert.deepEqual(Object.keys(STEM_HEADS).sort(), [...ids].sort());
    for (const part of [...PARTS.stem, ...PARTS.filler]) {
      const head = STEM_HEADS[part.id];
      if (head === null) continue;
      const b = bbox(part.image);
      assert.ok(inside(head, { x0: b.x0 - 2, y0: b.y0 - 2, x1: b.x1 + 2, y1: b.y1 + 2 }), part.id);
      assert.ok(head.y0 > GEOMETRY.stem.headCenter[1], `${part.id}: หัวดอกในไฟล์อยู่ต่ำกว่าตำแหน่งประกอบ (ต้องเลื่อน)`);
      near(head.x1 - head.x0, GEOMETRY.stem.headWidth, 70, part.id + ' ความกว้างหัว');
    }
    assert.equal(STEM_HEADS.eucalyptus, null, 'ยูคาลิปตัสเป็นใบล้วน');
  });
});

describe('assets/manifest-v2.json (ชุด giftmicrosite-assets-v2 — S17)', () => {
  /** ขนาดไฟล์สูงสุดตามชนิด (บรีฟ S17) */
  const MAX_V2 = {
    cake: 400 * KB, candle: 30 * KB, flame: 20 * KB, smoke: 30 * KB, chocolate: 400 * KB, teddy: 400 * KB, balloon: 60 * KB,
    bouquet: 500 * KB, 'envelope-layer': 200 * KB, seal: 60 * KB, sticker: 40 * KB, tape: 30 * KB
  };
  const SPEC_V2 = {
    cake: { dir: 'assets/cakes', canvas: GEOMETRY.cake.canvas },
    candle: { dir: 'assets/cakes', canvas: GEOMETRY.candle.canvas },
    flame: { dir: 'assets/cakes', canvas: GEOMETRY.flame.canvas },
    smoke: { dir: 'assets/cakes', canvas: GEOMETRY.smoke.canvas },
    chocolate: { dir: 'assets/gifts', canvas: GEOMETRY.gift.canvas },
    teddy: { dir: 'assets/gifts', canvas: GEOMETRY.gift.canvas },
    balloon: { dir: 'assets/gifts', canvas: GEOMETRY.balloon.canvas },
    bouquet: { dir: 'assets/products', canvas: GEOMETRY.bouquet.canvas },
    'envelope-layer': { dir: 'assets/envelopes', canvas: GEOMETRY.envelope.canvas },
    seal: { dir: 'assets/seals', canvas: GEOMETRY.seal.canvas },
    sticker: { dir: 'assets/stickers', canvas: GEOMETRY.sticker.canvas },
    tape: { dir: 'assets/stickers', canvas: GEOMETRY.tape.canvas }
  };
  const canvasV2 = (file) => (file.kind === 'envelope-layer' && /-letter\.webp$/.test(file.path) ? GEOMETRY.sheet.canvas : SPEC_V2[file.kind].canvas);
  const FIX = ['sticker-firework', 'sticker-love-letter', 'sticker-santa-hat', 'sticker-snowman', 'sticker-two-hearts', 'sticker-xmas-tree', 'tape-mint-stripes'];

  it('69 ไฟล์ตามโฟลเดอร์: cakes 10 / gifts 11 / products 3 / envelopes 15 / seals 3 / stickers 27 — ไม่ซ้ำกับชุด v1', () => {
    assert.equal(MANIFEST_V2.set, 'giftmicrosite-assets-v2');
    assert.equal(FILES_V2.length, 69);
    const count = {};
    for (const file of FILES_V2) count[path.posix.dirname(file.path)] = (count[path.posix.dirname(file.path)] || 0) + 1;
    assert.deepEqual(count, { 'assets/cakes': 10, 'assets/gifts': 11, 'assets/products': 3, 'assets/envelopes': 15, 'assets/seals': 3, 'assets/stickers': 27 });
    assert.equal(byPath.size, FILES.length + FILES_V2.length, 'path ซ้ำระหว่างชุด');
  });

  it('ชื่อไฟล์ตัวพิมพ์เล็กคั่นด้วยขีด ชื่อเดียวกับต้นทาง อยู่ในโฟลเดอร์ตามชนิด / ไฟล์ fix 7 ไฟล์มาจาก v2-batch4-fix (sha256 ของ fix)', () => {
    for (const file of FILES_V2) {
      const name = path.posix.basename(file.path);
      assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*\.webp$/, file.path);
      assert.equal(name, path.posix.basename(file.source), file.path);
      assert.ok(SPEC_V2[file.kind], `${file.path}: ชนิด ${file.kind}`);
      assert.equal(path.posix.dirname(file.path), SPEC_V2[file.kind].dir, file.path);
      assert.match(file.source, /^v2-(batch[1-4](-fix)?|letter-fix)\//, file.path);
    }
    const fixed = FILES_V2.filter((file) => file.source.startsWith('v2-batch4-fix/')).map((file) => path.posix.basename(file.path, '.webp')).sort();
    assert.deepEqual(fixed, FIX);
    // S19: จดหมายเทศกาล 3 ไฟล์มาจาก v2-letter-fix (sha256 ตาม brief ตรวจเต็มจากไฟล์)
    assert.deepEqual(FILES_V2.filter((file) => file.source.startsWith('v2-letter-fix/')).map((file) => [path.posix.basename(file.path), file.sha256]).sort(), [
      ['env-newyear-letter.webp', '6fcccbff27f167ed267594d28435b72084d982323f5f5aaef2ceb1b96e7a529e'],
      ['env-valentine-letter.webp', '4270ea311f1cd10d9219d7fb7f47658579c05187157a41d06eec2923ec773f36'],
      ['env-xmas-letter.webp', 'c723679b936033d17b40655f6c8c9dc61c5df7f2f1e2e79c9407ed08b827c243']
    ]);
  });

  it('ไฟล์มีจริง sha256 และขนาดไฟล์ตรง manifest', () => {
    for (const file of FILES_V2) {
      const full = path.join(ROOT, file.path);
      assert.ok(existsSync(full), `ไม่พบ ${file.path}`);
      assert.equal(createHash('sha256').update(readFileSync(full)).digest('hex'), file.sha256, file.path);
      assert.equal(statSync(full).size, file.bytes, file.path);
    }
  });

  it('canvas ตรง manifest และ GEOMETRY ของชนิด / มี alpha / ไม่ใช่ภาพเคลื่อนไหว', () => {
    for (const file of FILES_V2) {
      const info = readWebp(path.join(ROOT, file.path));
      assert.deepEqual([info.width, info.height], file.canvas, file.path + ' (manifest)');
      assert.deepEqual([info.width, info.height], [...canvasV2(file)], file.path + ' (สเปก)');
      assert.equal(info.alpha, true, file.path);
      assert.equal(info.animated, false, file.path);
    }
  });

  it('ขนาดไฟล์ไม่เกินเกณฑ์ (cake 400 / candle 30 / flame 20 / smoke 30 / choc·bear 400 / balloon 60 / bouquet 500 / ชั้นซอง 200 / seal 60 / sticker 40 / tape 30 KB)', () => {
    assert.deepEqual(Object.keys(MAX_V2).sort(), Object.keys(SPEC_V2).sort());
    for (const file of FILES_V2) assert.ok(file.bytes <= MAX_V2[file.kind], `${file.path} = ${(file.bytes / KB).toFixed(1)}KB เกิน ${MAX_V2[file.kind] / KB}KB`);
  });

  it('bbox อยู่ใน canvas และไม่ชิดขอบ (มุมและขอบโปร่งใส — ตรวจพิกเซลจริงใน npm run test:browser)', () => {
    for (const file of FILES_V2) {
      const [x0, y0, x1, y1] = file.bbox;
      const [w, h] = file.canvas;
      assert.ok(x0 > 0 && y0 > 0 && x1 < w && y1 < h && x0 < x1 && y0 < y1, `${file.path} ${JSON.stringify(file.bbox)}`);
    }
  });

  it('asset-geometry: CAKE_TOPS / CANDLE_WICKS / BALLOON_STRINGS ตรงกับ manifest ทุกตัว และอยู่ในภาพ', () => {
    const id = (file) => path.posix.basename(file.path, '.webp');
    const inBox = ([x, y], [x0, y0, x1, y1]) => x >= x0 - 2 && x <= x1 + 2 && y >= y0 - 2 && y <= y1 + 2;
    const cakes = FILES_V2.filter((file) => file.kind === 'cake');
    assert.deepEqual(Object.keys(CAKE_TOPS).sort(), cakes.map(id).sort());
    for (const file of cakes) {
      assert.deepEqual(CAKE_TOPS[id(file)], { y: file.top_y, x0: file.top_x_range[0], x1: file.top_x_range[1] }, file.path);
      assert.ok(inBox([file.top_x_range[0], file.top_y], file.bbox) && inBox([file.top_x_range[1], file.top_y], file.bbox), file.path);
    }
    const candles = FILES_V2.filter((file) => file.kind === 'candle');
    assert.deepEqual(Object.keys(CANDLE_WICKS).sort(), candles.map(id).sort());
    for (const file of candles) {
      assert.deepEqual([...CANDLE_WICKS[id(file)]], file.wick_top, file.path);
      assert.ok(inBox(file.wick_top, file.bbox), file.path);
    }
    const balloons = FILES_V2.filter((file) => file.kind === 'balloon');
    assert.deepEqual(Object.keys(BALLOON_STRINGS).sort(), balloons.map(id).sort());
    for (const file of balloons) {
      assert.deepEqual([...BALLOON_STRINGS[id(file)]], file.string_end, file.path);
      assert.ok(inBox(file.string_end, file.bbox), file.path);
    }
    assert.ok(Object.isFrozen(CAKE_TOPS) && Object.isFrozen(CANDLE_WICKS) && Object.isFrozen(BALLOON_STRINGS));
  });

  it('ไม่มี pattern / previews / QA ใน repo', () => {
    assert.deepEqual(ALL.filter((file) => /(-pattern\.|preview|contact-sheet|QA|\.json$)/i.test(file) && !/^assets\/manifest(-v2)?\.json$/.test(file)), []);
  });
});
