/* share.js — ตรรกะของลิงก์ลับ (D4) — pure: ไม่แตะ DOM / storage / network
 *
 * ฝั่งผู้ส่ง
 * - shareLink: ลิงก์ที่ส่งให้ผู้รับ = <หน้าเว็บ>#/g/<token> (token อยู่ใน #fragment — ไม่ถูกส่งไป server และไม่อยู่ใน Referer)
 * - activeShare: ลิงก์ที่ยังใช้ได้ของของขวัญชิ้นหนึ่ง (ยังไม่ปิด + ยังไม่หมดอายุ) — DB บังคับให้มีได้ครั้งละ 1 ลิงก์ (0003)
 * - shareBadges: ป้ายบนการ์ดหน้ารายการ — "ส่งลิงก์แล้ว" / "ผู้รับเปิดแล้ว" / จำนวนคำตอบ
 * - scheduleEditable: ส่วนตั้งเวลาของหน้าแก้ไขยังแก้ได้ไหม (ปลดล็อกแล้วล็อกกลับไม่ได้ — DECISIONS ข้อ 40)
 * ฝั่งผู้รับ
 * - clockOffset / serverClock: นับถอยหลังตามเวลา server (serverNow จาก open-gift) ไม่เชื่อนาฬิกาเครื่องผู้รับ
 * - peekGift: ข้อมูลหน้ากล่องจาก peek → รูปร่างเดียวกับ Gift เท่าที่หน้ากล่อง/หน้าล็อกใช้ (ชื่อ ธีม การห่อ)
 */
import { openAtOf } from './schedule.js';
import { normalizeTheme } from './themes.js';

/** path ของหน้าผู้รับใน hash router (ui/router.js) */
export const RECEIVE_PREFIX = '#/g/';

/**
 * @param {string} pageUrl URL ของหน้าเว็บ (origin + path — ส่วน # เดิมถูกตัดทิ้ง)
 * @param {string} token
 */
export function shareLink(pageUrl, token) {
  return String(pageUrl).split('#')[0] + RECEIVE_PREFIX + token;
}

/**
 * @typedef {{ id: string, createdAt: string, expiresAt: string, revokedAt: string | null, firstOpenedAt: string | null, openCount: number }} ShareInfo
 * @param {ShareInfo[]} shares ลิงก์ของของขวัญชิ้นเดียว
 * @param {number} nowMs
 * @returns {ShareInfo | null} ลิงก์ที่ใช้ได้ (ถ้ามีหลายลิงก์ — ข้อมูลก่อน 0003 — เอาอันใหม่สุด)
 */
export function activeShare(shares, nowMs) {
  const usable = (shares || []).filter((s) => !s.revokedAt && Date.parse(s.expiresAt) > nowMs);
  usable.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return usable[0] || null;
}

/**
 * ป้ายของของขวัญแต่ละชิ้น
 * - opened: ผู้รับเคยเปิดเห็นเนื้อหาผ่านลิงก์ใดลิงก์หนึ่ง (first_opened_at) — เป็นเรื่องที่เกิดแล้ว ลิงก์ปิดไปแล้วก็ยังจริง
 * - sent: มีลิงก์ที่ใช้ได้ และผู้รับยังไม่เปิด (เปิดแล้วแสดงแค่ "ผู้รับเปิดแล้ว")
 * - replies: คำตอบขอบคุณทั้งหมดของชิ้นนั้น เรียงเก่าไปใหม่
 * @param {(ShareInfo & { giftId: string })[]} shares
 * @param {{ giftId: string, reaction: string, text: string | null, createdAt: string }[]} replies
 * @param {number} nowMs
 * @returns {Map<string, { sent: boolean, opened: boolean, replies: { reaction: string, text: string | null, createdAt: string }[] }>}
 */
export function shareBadges(shares, replies, nowMs) {
  const out = new Map();
  const entry = (giftId) => {
    if (!out.has(giftId)) out.set(giftId, { sent: false, opened: false, replies: [] });
    return out.get(giftId);
  };
  const byGift = new Map();
  for (const share of shares || []) {
    if (!byGift.has(share.giftId)) byGift.set(share.giftId, []);
    byGift.get(share.giftId).push(share);
  }
  for (const [giftId, list] of byGift) {
    const item = entry(giftId);
    item.opened = list.some((s) => !!s.firstOpenedAt);
    item.sent = !item.opened && !!activeShare(list, nowMs);
  }
  const ordered = [...(replies || [])].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const reply of ordered) entry(reply.giftId).replies.push({ reaction: reply.reaction, text: reply.text, createdAt: reply.createdAt });
  return out;
}

/**
 * ส่วนตั้งเวลาเปิดของหน้าแก้ไข: แก้ได้จนถึง openAt / ปลดล็อกแล้ว (ถึงเวลา หรือผู้รับเปิดลิงก์แล้ว) แก้ไม่ได้
 * ตรงกับ trigger schedule/passed ของ DB (0001) — ที่นี่เป็นแค่หน้าจอ ตัดสินจริงที่ DB
 * @param {object} gift
 * @param {ShareInfo[]} shares ลิงก์ของชิ้นนี้ (ไม่มีบัญชี = [])
 * @param {number} nowMs
 */
export function scheduleEditable(gift, shares, nowMs) {
  const at = openAtOf(gift);
  if (at !== null && at <= nowMs) return false;
  return !(shares || []).some((s) => !!s.firstOpenedAt);
}

/**
 * offset ของนาฬิกาเครื่องเทียบกับ server (ms ที่ต้องบวกกับ Date.now() ให้เป็นเวลา server)
 * ใช้จุดกึ่งกลางของเวลาส่ง–รับ (server ตอบระหว่างทาง) — ค่าคลาดได้ไม่เกินครึ่งหนึ่งของเวลาไป-กลับ
 * @param {string} serverNowIso
 * @param {number} sentAt Date.now() ก่อนส่ง
 * @param {number} receivedAt Date.now() หลังได้คำตอบ
 * @returns {number} อ่าน serverNow ไม่ได้ = 0
 */
export function clockOffset(serverNowIso, sentAt, receivedAt) {
  const server = Date.parse(String(serverNowIso || ''));
  if (Number.isNaN(server)) return 0;
  return Math.round(server - (sentAt + receivedAt) / 2);
}

/** @typedef {{ locked: boolean, openAt: string | null, serverNow: string, recipient: string, sender: string, theme: string | null, packaging: object | null }} PeekResult */

/**
 * ข้อมูลหน้ากล่องจาก peek ในรูปเดียวกับ Gift เท่าที่กล่อง/ซอง/หน้าล็อกต้องใช้ (ไม่มีข้อความ ของขวัญ รูป)
 * ธีมที่ระบบไม่รู้จัก = ธีมเริ่มต้น / การห่อที่อ่านไม่ได้ = กล่อง
 * @param {PeekResult} peek
 */
export function peekGift(peek) {
  const theme = normalizeTheme(peek.theme);
  const packaging = peek.packaging && typeof peek.packaging === 'object' && !Array.isArray(peek.packaging) ? peek.packaging : undefined;
  const gift = {
    recipient: { name: typeof peek.recipient === 'string' ? peek.recipient : '' },
    sender: { name: typeof peek.sender === 'string' ? peek.sender : '' },
    theme,
    blocks: []
  };
  if (packaging) gift.packaging = packaging;
  return gift;
}
