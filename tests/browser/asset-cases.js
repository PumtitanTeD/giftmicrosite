/* asset-cases.js — ตรวจพิกเซลของภาพใต้ assets/ ด้วยตัวถอดรหัสของ browser (ฝั่ง node อ่านได้แค่ header)
 * - ถอดรหัสได้ และขนาดจริงตรงกับที่แคตตาล็อกประกาศ
 * - ขอบภาพทั้ง 4 ด้าน (รวมมุม) โปร่งใส — วางบนพื้นธีมสีใดก็ไม่เห็นกรอบ
 *   ชุด v1 และ v2 (อยู่ใน manifest) ต้องเป็น 0 สนิท / ภาพชุดแรก (S7) และภาพย่อ ยอม alpha ≤ 3 (มองไม่เห็น: rose-red.webp มีขอบ alpha 1)
 * - bbox ใน manifest อยู่ในส่วนที่มีพิกเซลจริง (ข้อมูลพิกัดเชื่อถือได้)
 */
import { CATALOG, PARTS } from '../../src/content/catalog.js';

const ROOT = new URL('../../', import.meta.url);
const LEGACY_MAX_EDGE_ALPHA = 3;

/** path ที่แคตตาล็อกอ้าง พร้อมขนาดที่ประกาศ จัดกลุ่มตามโฟลเดอร์ */
function groups() {
  const refs = [];
  const add = (file, width, height) => refs.push({ file, width, height });
  for (const p of CATALOG) {
    add(p.image, p.width, p.height);
    add(p.thumb, p.thumbWidth, p.thumbHeight);
  }
  for (const [kind, parts] of Object.entries(PARTS)) {
    for (const part of parts) {
      if (kind === 'wrap') { add(part.back, part.width, part.height); add(part.front, part.width, part.height); }
      else if (kind === 'envelope') {
        for (const layer of ['back', 'front', 'flapClosed', 'flapOpen']) add(part[layer], part.width, part.height);
        add(part.sheet, part.sheetWidth, part.sheetHeight);
      } else add(part.image, part.width, part.height);
    }
  }
  const byDir = new Map();
  for (const ref of refs) {
    const dir = ref.file.split('/').slice(0, 2).join('/');
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push(ref);
  }
  return byDir;
}

async function pixels(file) {
  const img = new Image();
  img.src = new URL(file, ROOT).href;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return { width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data };
}

function inspect({ width, height, data }) {
  const alpha = (x, y) => data[(y * width + x) * 4 + 3];
  let edge = 0;
  for (let x = 0; x < width; x++) edge = Math.max(edge, alpha(x, 0), alpha(x, height - 1));
  for (let y = 0; y < height; y++) edge = Math.max(edge, alpha(0, y), alpha(width - 1, y));
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { edge, bbox: [x0, y0, x1, y1] };
}

/** @returns {Promise<Array<{ name: string, run(ctx: { assert: any }): Promise<void> }>>} */
export async function assetCases() {
  // ชุด v1 (S10) + ชุด v2 (S17) — ทั้งสองชุดต้องขอบโปร่งใสสนิท และ bbox อยู่ในพิกเซลจริง
  const manifests = await Promise.all(['assets/manifest.json', 'assets/manifest-v2.json'].map(async (file) => (await fetch(new URL(file, ROOT))).json()));
  const byPath = new Map(manifests.flatMap((manifest) => manifest.files).map((file) => [file.path, file]));
  return [...groups()].map(([dir, refs]) => ({
    name: `[ภาพ] ${dir}/ (${refs.length} ไฟล์): ถอดรหัสได้ ขนาดตรง ขอบและมุมโปร่งใส bbox ตรง manifest`,
    async run({ assert }) {
      for (const ref of refs) {
        const px = await pixels(ref.file);
        assert.deepEqual([px.width, px.height], [ref.width, ref.height], `${ref.file}: ขนาด`);
        const { edge, bbox } = inspect(px);
        const entry = byPath.get(ref.file);
        const maxEdge = entry ? 0 : LEGACY_MAX_EDGE_ALPHA;
        assert.ok(edge <= maxEdge, `${ref.file}: ขอบภาพไม่โปร่งใส (alpha สูงสุดที่ขอบ ${edge} เกิน ${maxEdge})`);
        if (!entry) continue; // ภาพชุดแรกและภาพย่อไม่มีใน manifest
        const [mx0, my0, mx1, my1] = entry.bbox;
        // manifest ใช้เกณฑ์ alpha ต่างกันเล็กน้อยต่อชุด และขอบขวา/ล่างเป็นแบบไม่รวม → ยอม 1px
        assert.ok(mx0 >= bbox[0] && my0 >= bbox[1] && mx1 <= bbox[2] + 1 && my1 <= bbox[3] + 1,
          `${ref.file}: bbox manifest ${JSON.stringify(entry.bbox)} ไม่อยู่ในพิกเซลจริง ${JSON.stringify(bbox)}`);
      }
    }
  }));
}
