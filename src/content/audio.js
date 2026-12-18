/* content/audio.js — ข้อมูลเสียง (S23) — pure data
 * SOUND_CUES: จังหวะในหน้าผู้รับ (cue ที่ component ส่งเป็น event "gift:cue") → เสียงประกอบสังเคราะห์ใน services/audio.js
 *   จุดเดียวที่ผูกเสียงกับจังหวะ — component ไม่เรียกเสียงเอง / effect ส่ง cue "effect:<ชื่อ>" จาก runEffects
 * MUSIC_TRACKS: เพลงวน (ไม่บังคับ) — ลงทะเบียนเฉพาะไฟล์ที่มีจริงใน assets/audio/ (ไม่มี = ไม่มีเพลง ไม่ fetch ไม่ error)
 *   id = warm | elegant | playful | xmas | birthday (ตัวเลือกเพลงตามของขวัญ: core/audio.js musicTrackFor)
 *   เพิ่มไฟล์: วางที่ assets/audio/music-<id>.(mp3|ogg) ≤ 700KB + บรรทัดใน CREDITS + entry ที่นี่ (tests/audio.test.js ตรวจ)
 */

/** @type {Readonly<Record<string, string>>} */
export const SOUND_CUES = Object.freeze({
  'box-open': 'box-open',          // แตะกล่อง: ลมเบา + กระดิ่ง
  'envelope-open': 'paper',        // แตะซอง: กระดาษ
  'letter-unfold': 'paper',        // จดหมายเลื่อนออกจากซอง
  'effect:sparkle': 'sparkle',     // ประกายหลังของขวัญหลักหยุด / ตอนปลดล็อก
  'cake-blow': 'blow',             // เป่าเทียน
  'effect:confetti': 'party',      // confetti (ธีม playful / หลังเป่าเทียน)
  'balloons-release': 'pop',       // ปล่อยลูกโป่ง
  'page-turn': 'page',             // เปลี่ยนหน้าการ์ด
  'photo-swap': 'page',            // เปลี่ยนรูปในอัลบั้ม
  'gift-item-tap': 'hug',          // กอดตุ๊กตา / ชิมช็อกโกแลต
  'locked-tap': 'knock'            // แตะตอนยังไม่ถึงเวลาเปิด
});

/** เสียงประกอบทั้งหมด (สังเคราะห์ — ไม่มีไฟล์) */
export const SOUND_NAMES = Object.freeze(['box-open', 'paper', 'sparkle', 'blow', 'party', 'pop', 'page', 'hug', 'knock']);

/** @type {Readonly<Record<string, { src: string }>>} */
export const MUSIC_TRACKS = Object.freeze({});
