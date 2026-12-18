/* environment.js — เลือก environment ของ cloud จาก hostname (pure — รับ hostname และ CLOUD เข้ามา) (D1)
 * ลำดับ: hosts ตรงตัว → IP วงแลน (เฉพาะ env ที่ lan = true) → ไม่ตรงอะไร = null (ไม่มี cloud)
 * ไม่ตรงอะไรแล้วไม่ตกไปใช้ dev: เว็บที่ deploy ผิดโดเมนต้องไม่เขียนข้อมูลจริงลงโปรเจกต์ dev (หรือกลับกัน)
 */

/** IPv4 วงแลน (RFC 1918) */
export function isPrivateIpv4(hostname) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(hostname));
  if (!match) return false;
  const [a, b] = match.slice(1, 3).map(Number);
  if (match.slice(1).some((part) => Number(part) > 255)) return false;
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/**
 * @param {string} hostname location.hostname
 * @param {{ environments: Record<string, { hosts: readonly string[], lan: boolean }> }} cloud config.CLOUD
 * @returns {string | null} ชื่อ environment หรือ null
 */
export function selectEnvironment(hostname, cloud) {
  const host = String(hostname || '').toLowerCase();
  const entries = Object.entries(cloud.environments);
  const exact = entries.find(([, env]) => env.hosts.some((h) => h.toLowerCase() === host));
  if (exact) return exact[0];
  const lan = isPrivateIpv4(host) ? entries.find(([, env]) => env.lan) : null;
  return lan ? lan[0] : null;
}

/**
 * ค่าที่ client ใช้ต่อ Supabase — ยังไม่ได้ตั้ง (url/key ว่าง) = null
 * @returns {{ name: string, url: string, publishableKey: string } | null}
 */
export function cloudTarget(hostname, cloud) {
  const name = selectEnvironment(hostname, cloud);
  if (!name) return null;
  const env = cloud.environments[name];
  if (!env.url || !env.publishableKey) return null;
  return { name, url: env.url, publishableKey: env.publishableKey };
}
