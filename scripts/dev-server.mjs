/* dev-server.mjs — static server สำหรับพัฒนา (node:http ล้วน ไม่มี dependency)
 *
 *   npm run dev       → http://127.0.0.1:5173  (เฉพาะเครื่องนี้)
 *   npm run dev:lan   → bind 0.0.0.0 และพิมพ์ URL ในวงแลน (เปิดจากมือถือได้)
 *   npm run test:browser → เหมือน dev แต่พิมพ์ URL ของหน้า test ใน browser (tests/browser/)
 *   --port <n> หรือ PORT=<n> เปลี่ยนพอร์ตเริ่มต้น — ถ้าไม่ว่างจะลองพอร์ตถัดไป
 *   --path <path> พิมพ์ URL ที่ชี้ไปยัง path นั้น (เช่น tests/browser/)
 *
 * CSP (D3): ตอนเสิร์ฟ index.html ของ root แทน content ของ meta CSP ด้วยนโยบายของ environment ตาม hostname ที่เปิด
 *   (src/core/csp.js + environment.js + config.CLOUD) — อนุญาตเฉพาะโดเมน Supabase ของ environment นั้น / ไม่ตรง = นโยบายพื้นฐาน
 *
 * ใช้พัฒนาเท่านั้น ไม่ใช่ server สำหรับ production
 */
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CLOUD } from '../src/config.js';
import { contentSecurityPolicy, withCspMeta } from '../src/core/csp.js';
import { cloudTarget } from '../src/core/environment.js';

export const DEFAULT_PORT = 5173;
const MAX_PORT_TRIES = 20;

export const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
});

export function mimeFor(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

/**
 * แปลง path ใน URL เป็น path ในเครื่อง ที่อยู่ใต้ root เท่านั้น
 * คืน null ถ้าไม่ปลอดภัย: ออกนอก root (..), ไฟล์/โฟลเดอร์ที่ขึ้นต้นด้วยจุด (.git ฯลฯ), encoding ผิด, มี null byte
 * @param {string} root โฟลเดอร์ที่เสิร์ฟ (absolute)
 * @param {string} urlPath ส่วน path ของ URL (ยังไม่ decode)
 * @returns {string | null}
 */
export function resolveSafePath(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;

  const segments = decoded.split(/[\\/]+/).filter((s) => s.length > 0);
  if (segments.some((s) => s === '..' || s.startsWith('.'))) return null;

  const base = path.resolve(root);
  const resolved = path.resolve(base, ...segments);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(body);
}

/** hostname จาก header Host (ไม่มี port / IPv6 ในวงเล็บ) */
export function hostnameOf(hostHeader) {
  const host = String(hostHeader || '').trim().toLowerCase();
  if (host.startsWith('[')) return host.slice(1, host.indexOf(']'));
  return host.split(':')[0];
}

/** CSP ของหน้าเว็บเมื่อเปิดด้วย hostname นี้ */
export function cspForHost(hostHeader) {
  const target = cloudTarget(hostnameOf(hostHeader), CLOUD);
  return contentSecurityPolicy(target ? target.url : null);
}

/** index.html → แทนนโยบายใน meta (ไม่มี meta = ไม่แตะ) — ตัวจริงอยู่ที่ core/csp.js (build ของ prod ใช้ร่วม — D5) */
export const withCsp = withCspMeta;

/**
 * @param {{ root: string }} options
 * @returns {http.Server}
 */
export function createDevServer({ root }) {
  return http.createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    const urlPath = (req.url || '/').split(/[?#]/)[0];
    let filePath = resolveSafePath(root, urlPath);
    if (!filePath) {
      send(res, 404, 'Not Found');
      return;
    }

    try {
      let info = await stat(filePath);
      if (info.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
        info = await stat(filePath);
      }
      if (!info.isFile()) throw new Error('not a file');

      if (filePath === path.join(path.resolve(root), 'index.html')) {
        const body = Buffer.from(withCsp(await readFile(filePath, 'utf8'), cspForHost(req.headers.host)), 'utf8');
        res.writeHead(200, { 'Content-Type': mimeFor(filePath), 'Content-Length': body.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }

      res.writeHead(200, {
        'Content-Type': mimeFor(filePath),
        'Content-Length': info.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = createReadStream(filePath);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    } catch {
      send(res, 404, 'Not Found');
    }
  });
}

/**
 * listen ที่ port — ถ้าไม่ว่างลองพอร์ตถัดไป
 * @returns {Promise<number>} พอร์ตที่ใช้จริง
 */
export function listenWithFallback(server, { host, port, tries = MAX_PORT_TRIES }) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    const tryListen = (candidate) => {
      const onError = (err) => {
        if (err.code === 'EADDRINUSE' && ++attempt < tries) tryListen(candidate + 1);
        else reject(err);
      };
      server.once('error', onError);
      server.listen(candidate, host, () => {
        server.removeListener('error', onError);
        resolve(/** @type {import('node:net').AddressInfo} */ (server.address()).port);
      });
    };
    tryListen(port);
  });
}

/** IPv4 ของเครื่องนี้ในวงแลน */
export function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => net.address);
}

/**
 * @param {string[]} argv
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ lan: boolean, port: number, path: string }} path = ส่วนท้าย URL ที่จะพิมพ์ (ไม่มี / นำหน้า)
 */
export function parseArgs(argv, env = process.env) {
  const portFlag = argv.indexOf('--port');
  const requested = Number(portFlag >= 0 ? argv[portFlag + 1] : env.PORT);
  const pathFlag = argv.indexOf('--path');
  const rawPath = pathFlag >= 0 && argv[pathFlag + 1] ? argv[pathFlag + 1] : '';
  return {
    lan: argv.includes('--lan'),
    port: Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : DEFAULT_PORT,
    path: rawPath.replace(/\\/g, '/').replace(/^\/+/, '')
  };
}

async function main() {
  const { lan, port: wanted, path: urlPath } = parseArgs(process.argv.slice(2));
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const host = lan ? '0.0.0.0' : '127.0.0.1';
  const server = createDevServer({ root });
  const port = await listenWithFallback(server, { host, port: wanted });

  console.log('GiftMicrosite dev server');
  if (port !== wanted) console.log(`  (พอร์ต ${wanted} ไม่ว่าง ใช้ ${port} แทน)`);
  console.log(`  เครื่องนี้:  http://127.0.0.1:${port}/${urlPath}`);
  if (lan) {
    const addresses = lanAddresses();
    if (addresses.length === 0) console.log('  วงแลน:    ไม่พบ IP ในวงแลน (ต่อ Wi-Fi อยู่หรือเปล่า?)');
    for (const address of addresses) console.log(`  วงแลน:    http://${address}:${port}/${urlPath}`);
    console.log('  มือถือต้องอยู่ Wi-Fi เดียวกัน และ firewall ต้องอนุญาต Node');
  }
  console.log('  กด Ctrl+C เพื่อหยุด');
}

// รันเมื่อถูกเรียกตรงๆ เท่านั้น (ตอน test จะ import ฟังก์ชันไปใช้โดยไม่เปิด server)
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('เปิด dev server ไม่ได้:', err.message);
    process.exitCode = 1;
  });
}
