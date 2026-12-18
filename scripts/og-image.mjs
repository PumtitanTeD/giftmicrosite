/* og-image.mjs — สร้างภาพพรีวิวลิงก์ (og:image) 1200×630 จาก asset เดิมในแคตตาล็อก (D4)
 *
 *   node scripts/og-image.mjs   → social/og-image.jpg
 *
 * - ภาพกลางเท่านั้น: ช่อดอกไม้ 3 ช่อ + ลูกโป่ง บนพื้นครีม — ไม่มีตัวหนังสือ ไม่มีชื่อหรือข้อความใดๆ ของผู้ใช้
 *   (ทุกลิงก์ใช้ภาพเดียวกัน — ลิงก์อยู่ใน #fragment server จึงไม่รู้ว่าเป็นของขวัญชิ้นไหนอยู่แล้ว)
 * - ใช้ Chrome ที่ติดตั้งในเครื่องผ่าน @playwright/test (devDependency ที่มีอยู่) — ไม่ใช่ส่วนของแอป ไม่มี build step
 * - ไฟล์ asset อ่านจาก assets/ ด้วย file:// — หน้าชั่วคราวเขียนไว้ใน os.tmpdir() (ไม่ใช่หน้าเว็บของแอป) แล้วลบทิ้ง
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'social', 'og-image.jpg');
const asset = (file) => pathToFileURL(path.join(ROOT, 'assets', file)).href;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { position: relative; background: radial-gradient(ellipse 60% 70% at 50% 58%, #fff8ee 0%, #f8ecdb 55%, #f1dfc6 100%); }
  img { position: absolute; display: block; }
  .glow { position: absolute; left: 360px; top: 120px; width: 480px; height: 480px; border-radius: 50%; background: radial-gradient(circle, rgba(232,96,140,.16), rgba(232,96,140,0) 70%); }
  .center { left: 470px; top: 46px; height: 600px; }
  .left { left: 250px; top: 150px; height: 470px; transform: rotate(-9deg); }
  .right { left: 735px; top: 150px; height: 470px; transform: rotate(9deg); }
  .b1 { left: 90px; top: 40px; height: 230px; transform: rotate(-8deg); }
  .b2 { left: 1040px; top: 20px; height: 250px; transform: rotate(7deg); }
  .b3 { left: 160px; top: 10px; height: 170px; transform: rotate(6deg); opacity: .95; }
</style></head><body>
  <div class="glow"></div>
  <img class="b1" src="${asset('gifts/balloon-pink.webp')}" alt="">
  <img class="b3" src="${asset('gifts/balloon-gold.webp')}" alt="">
  <img class="b2" src="${asset('gifts/balloon-heart.webp')}" alt="">
  <img class="left" src="${asset('products/tulip-mix.webp')}" alt="">
  <img class="right" src="${asset('products/peony-pink.webp')}" alt="">
  <img class="center" src="${asset('products/rose-red.webp')}" alt="">
</body></html>`;

const dir = mkdtempSync(path.join(os.tmpdir(), 'giftmicrosite-og-'));
const pageFile = path.join(dir, 'og.html');
writeFileSync(pageFile, html);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(pageFile).href, { waitUntil: 'load' });
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  mkdirSync(path.dirname(OUT), { recursive: true });
  await page.screenshot({ path: OUT, type: 'jpeg', quality: 86 });
  console.log('เขียนแล้ว:', path.relative(ROOT, OUT));
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
