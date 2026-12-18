/* fixtures.js — ตัวช่วยร่วมของ e2e (ใช้กับ @playwright/test)
 *
 * test (แทน test ของ Playwright): ทุก test ตรวจอัตโนมัติตอนจบว่า
 *   - ไม่มี console.error / exception ที่ไม่ถูกจับ
 *   - ไม่มี CSP violation (ฟัง securitypolicyviolation ในหน้า)
 * และในหน้ามีตัววัด: window.__urls (object URL ที่ยังไม่ revoke) / window.__audio (AudioContext จำลองที่นับเสียง + cue)
 *
 * ข้อมูลตัวอย่างสร้างในหน้าด้วยโมดูลของแอปเอง (seed) — เหมือนผู้ใช้สร้างผ่านฟอร์ม แต่เร็วกว่า
 */
import { test as base, expect } from '@playwright/test';
import { deflateSync } from 'node:zlib';

export { expect };

const INSTRUMENT = `(() => {
  const live = new Set();
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (o) => { const u = create(o); live.add(u); return u; };
  URL.revokeObjectURL = (u) => { live.delete(u); return revoke(u); };
  window.__urls = live;
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  const Real = window.AudioContext;
  const spy = window.__audio = { ctx: 0, starts: 0, stopsNow: 0, cues: [] };
  document.addEventListener('gift:cue', (e) => { spy.cues.push(e.detail.name); }, true);
  if (!Real) return;
  window.AudioContext = class extends Real {
    constructor(...args) {
      super(...args);
      spy.ctx++;
      spy.last = this;
      const wrap = (make) => (...a) => {
        const n = make(...a);
        const start = n.start.bind(n); const stop = n.stop.bind(n);
        n.start = (...x) => { spy.starts++; return start(...x); };
        n.stop = (...x) => { if (!x.length) spy.stopsNow++; return stop(...x); };
        return n;
      };
      this.createOscillator = wrap(Real.prototype.createOscillator.bind(this));
      this.createBufferSource = wrap(Real.prototype.createBufferSource.bind(this));
    }
  };
})()`;

/**
 * test ที่จำลอง network พัง (ออฟไลน์ / server ตอบ 401 403) — Chrome พิมพ์ "Failed to load resource" เป็น console error เอง
 * อนุญาตเฉพาะข้อความของ browser แบบนั้นที่ตรง pattern (error ของแอปเองยังทำให้ test ไม่ผ่าน)
 */
const allowedConsole = new WeakMap();
export function allowResourceErrors(page, pattern = /Failed to load resource|net::ERR_/) {
  allowedConsole.set(page, pattern);
}

/**
 * ตัวตรวจของทุกหน้า: console error / exception / CSP violation + ตัววัดในหน้า — คืนฟังก์ชันตรวจตอนจบ
 * D4: ใช้กับหน้าที่สองของ test ได้ด้วย (เช่น ผู้รับใน browser context แยกจากผู้สร้าง)
 * @param {import('@playwright/test').Page} page
 */
export async function watchPage(page) {
  const errors = [];
  page.on('console', (msg) => {
    const allowed = allowedConsole.get(page);
    if (msg.type() === 'error' && allowed && allowed.test(msg.text())) return;
    if (msg.type() === 'error') errors.push('console.error: ' + msg.text());
    if (/Content Security Policy|Refused to/i.test(msg.text())) errors.push('csp: ' + msg.text());
  });
  page.on('pageerror', (err) => errors.push('exception: ' + err.message));
  await page.addInitScript(INSTRUMENT);
  return async () => {
    const csp = page.isClosed() ? [] : await page.evaluate(() => window.__csp || []).catch(() => []);
    expect(errors, 'console error / exception').toEqual([]);
    expect(csp, 'CSP violation').toEqual([]);
  };
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const check = await watchPage(page);
    await use(page);
    await check();
  }
});

/** ลายเซ็นตัวอย่าง (พิกัด 1000×400) */
export const SIGN = [[100, 200, 160, 120, 240, 260, 320, 140, 400, 230], [620, 180, 700, 120, 780, 250]];

/** เปิดหน้าแรกของแอป (ต้องเปิดก่อน seed เพราะ seed ใช้โมดูลของแอปจาก origin นี้) */
export async function openApp(page, hash = '#/') {
  await page.goto('/' + hash);
  await page.locator('#app > *').first().waitFor();
}

/**
 * สร้างของขวัญใน IndexedDB ผ่านโมดูลของแอป (createGift + storage.save — ผ่าน validate เหมือนบันทึกจากฟอร์ม)
 * input = GiftInput + { envelope?: id, photoCount?: n, scheduleDays?: n }
 * @returns {Promise<string[]>} id ตามลำดับ
 */
export async function seed(page, inputs) {
  return page.evaluate(async (list) => {
    const { createGift, envelopePackaging } = await import('/src/core/gift.js');
    const { toOffsetIso } = await import('/src/core/schedule.js');
    const { createStorage } = await import('/src/services/storage/index.js');
    const storage = createStorage();
    const photo = async (hue) => {
      const c = new OffscreenCanvas(640, 480); const g = c.getContext('2d');
      g.fillStyle = 'hsl(' + hue + ',65%,62%)'; g.fillRect(0, 0, 640, 480);
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
      return { blob, mime: 'image/jpeg', width: 640, height: 480, bytes: blob.size };
    };
    const ids = [];
    for (const input of list) {
      const photos = [];
      for (let i = 0; i < (input.photoCount || 0); i++) photos.push({ image: await photo(i * 67), caption: i % 2 ? 'รูปที่ ' + (i + 1) : '' });
      const schedule = input.scheduleDays ? { openAt: toOffsetIso(new Date(Date.now() + input.scheduleDays * 86400000)), tz: 'Asia/Bangkok' } : null;
      const { gift, assets } = createGift({ recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['สุขสันต์นะ ขอให้มีแต่เรื่องดีๆ'], ...input, photos, schedule, packaging: input.envelope ? envelopePackaging(input.envelope) : null });
      await storage.gifts.save(gift, assets);
      ids.push(gift.id);
    }
    return ids;
  }, inputs);
}

/** เขียน record ดิบลง IndexedDB (ข้าม validate — จำลองข้อมูลจาก sector เก่าหรือเวอร์ชันใหม่กว่า) */
export async function putRaw(page, record) {
  await page.evaluate((rec) => new Promise((resolve, reject) => {
    const open = indexedDB.open('giftmicrosite');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('gifts', 'readwrite');
      tx.objectStore('gifts').put(rec);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), record);
}

export async function rawGift(page, id) {
  return page.evaluate((key) => new Promise((resolve) => {
    const open = indexedDB.open('giftmicrosite');
    open.onsuccess = () => {
      const q = open.result.transaction('gifts').objectStore('gifts').get(key);
      q.onsuccess = () => { open.result.close(); resolve(q.result || null); };
    };
  }), id);
}

/** หน้าผู้รับของของขวัญนี้ (โหมดตัวอย่าง) รอจนกล่อง/ซองพร้อมแตะ */
export async function openGift(page, id) {
  await page.goto('/#/view/' + encodeURIComponent(id));
  await page.locator('.gift-box-btn, .env-btn').first().waitFor();
}

/** แกะ: แตะกล่อง/ซอง แล้วรอจนสถานะ open */
export async function unwrap(page) {
  // ไม่รอ "นิ่ง": ตอนเครื่องทำงานหนัก (หลาย worker) Playwright เคยเห็นกล่องไม่นิ่งนาน 15 วินาที (1 ครั้งใน 2 รอบของชุดเต็ม)
  // ทั้งที่ reduced motion ปิด animation ของกล่องแล้ว — ผลที่ต้องการตรวจคือแกะได้ (data-state = open) จึงตรวจแค่ว่ามองเห็นแล้วแตะ
  const target = page.locator('.gift-box-btn, .env-btn').first();
  await expect(target).toBeVisible();
  await target.click({ force: true });
  await expect(page.locator('.gift-view')).toHaveAttribute('data-state', 'open', { timeout: 15_000 }); // ช่วงเครื่องทำงานหนัก (4 worker) timer ของแอปช้าได้หลายวินาที
}

export const spy = (page) => page.evaluate(() => ({ ctx: window.__audio.ctx, starts: window.__audio.starts, stopsNow: window.__audio.stopsNow, cues: window.__audio.cues.slice(), state: window.__audio.last ? window.__audio.last.state : null }));

/**
 * สิ่งที่ล้นจอ: กรอบ element ที่เลยขอบซ้าย/ขวา + ตัวหนังสือที่ล้นกรอบของตัวเอง
 * ไม่นับ: ที่ซ่อนอยู่ / อยู่ในกรอบที่ตัดขอบ (overflow hidden/clip) ซึ่งกรอบนั้นอยู่ในจอ = มองไม่เห็น / กรอบรูปเอียงในอัลบั้ม (ตรวจที่ stack แทน)
 * @returns {Promise<{ sw: number, vw: number, over: string[] }>}
 */
export function overflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth; const over = [];
    document.querySelectorAll('body *').forEach((n) => {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.clip === 'rect(0px, 0px, 0px, 0px)' || n.closest('[hidden], dialog:not([open])')) return;
      const r = n.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (n.closest('.gift-polaroid')) return;
      for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) {
        const pc = getComputedStyle(p);
        if (pc.overflowX !== 'visible') { const pr = p.getBoundingClientRect(); if (pr.left >= -0.5 && pr.right <= vw + 0.5) return; }
      }
      if (r.right > vw + 0.5 || r.left < -0.5) over.push(n.tagName + '.' + n.className + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      else if (Array.from(n.childNodes).some((c) => c.nodeType === 3 && c.textContent.trim()) && n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') over.push('INK ' + n.tagName + '.' + n.className + ' ' + n.scrollWidth + '>' + n.clientWidth);
    });
    return { sw: document.documentElement.scrollWidth, vw, over: over.slice(0, 8) };
  });
}

/** ไม่ล้นจอ (ไม่มี horizontal scroll และไม่มี element/ตัวหนังสือล้น) — ignore = regex ของ class ที่ยอมให้เลยขอบ (เช่น ลูกโป่งที่ลอยออก) */
export async function expectNoOverflow(page, label, ignore = /gift-sticker|gift-balloon/) {
  const o = await overflow(page);
  const over = o.over.filter((x) => !ignore.test(x));
  expect({ label, sw: o.sw, over }, label).toEqual({ label, sw: o.vw, over: [] });
}

/** สติกเกอร์ที่ทับตัวหนังสือหรือส่วนที่กดได้ของการ์ด (ใช้วงในของสติกเกอร์ — ขอบโปร่งใสทับได้) */
export function stickerOverlaps(page) {
  return page.evaluate(() => {
    const view = document.querySelector('.gift-view'); const card = view && view.querySelector('.gift-view-card'); const layer = card && card.querySelector('.gift-stickers');
    if (!layer) return [];
    const c = card.getBoundingClientRect(); const rects = [];
    const range = document.createRange(); const w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode; if (!n.textContent.trim() || n.parentElement.closest('.visually-hidden')) continue; range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.width) rects.push(['text', r]); }
    for (const n of view.querySelectorAll('button, a[href], svg')) { if (!layer.contains(n)) { const r = n.getBoundingClientRect(); if (r.width) rects.push([n.className.baseVal ?? n.className, r]); } }
    const out = [];
    for (const img of layer.querySelectorAll('.gift-sticker')) {
      if (getComputedStyle(img).display === 'none') continue;
      const s = img.offsetWidth, a = (parseFloat(img.style.getPropertyValue('--sticker-angle')) || 0) * Math.PI / 180, h = s * (1 - 46 / 300) / 2 * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
      const cx = c.left + img.offsetLeft + s / 2, cy = c.top + img.offsetTop + s / 2;
      for (const [what, r] of rects) if (cx - h < r.right && r.left < cx + h && cy - h < r.bottom && r.top < cy + h) out.push(img.dataset.sticker + '×' + String(what).slice(0, 20));
    }
    return out;
  });
}

/** เป้าแตะที่เล็กกว่า 44px ใน selector ที่ระบุ (ที่มองเห็นอยู่) */
export function smallTargets(page, selector) {
  return page.evaluate((sel) => Array.from(document.querySelectorAll(sel)).filter((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && getComputedStyle(n).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5);
  }).map((n) => n.className + ' ' + Math.round(n.getBoundingClientRect().width) + '×' + Math.round(n.getBoundingClientRect().height)), selector);
}

/** PNG สีเดียว (สร้างใน node ไม่ต้องมีไฟล์) สำหรับ setInputFiles */
export function pngBuffer(width = 64, height = 48, [r, g, b] = [220, 120, 140]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** เลือก radio/checkbox ที่ซ่อนตา (visually-hidden) ด้วยการแตะ label ของมัน — แบบที่ผู้ใช้ทำ */
export async function choose(page, name, value) {
  const input = page.locator(`input[name="${name}"][value="${value}"]`);
  await page.locator('label', { has: input }).first().click();
  await expect(input).toBeChecked();
}

/**
 * แตะส่วนที่มองเห็นและกดได้จริงของ element (เช่น ลูกโป่งที่ส่วนล่างอยู่หลังของขวัญหลัก — ผู้ใช้แตะส่วนที่โผล่)
 * หาจุดในกรอบที่ elementFromPoint ตกที่ element นั้น (หรือลูกของมัน) — ไม่มีจุดไหนแตะได้ = ผู้ใช้แตะไม่ได้จริง → test ไม่ผ่าน
 */
export async function tapVisible(page, selector) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  const point = await target.evaluate((node) => {
    const r = node.getBoundingClientRect();
    for (let fy = 0.5; fy > 0.04; fy -= 0.075) {
      for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const x = r.left + r.width * fx; const y = r.top + r.height * fy;
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit === node || node.contains(hit))) return { x, y };
      }
    }
    return null;
  });
  expect(point, `ไม่มีส่วนไหนของ ${selector} ที่แตะได้`).not.toBeNull();
  await page.mouse.click(point.x, point.y);
}
