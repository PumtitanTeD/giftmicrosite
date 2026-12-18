/* content/templates.js — เทมเพลตข้อความ (pure data)
 * เก็บแค่ id: ชื่อโอกาสอยู่ใน i18n "occasion.<id>.name" / ข้อความอยู่ใน "template.<id>.<n>"
 * ลำดับในไฟล์ = ลำดับที่แสดง (chip โอกาส → การ์ดข้อความ)
 * เพิ่มโอกาส/ข้อความ: เพิ่ม id ที่นี่ + ข้อความใน i18n แล้วรัน npm test (tests/templates.test.js ตรวจครบ)
 */

/**
 * @typedef {Object} Occasion
 * @property {string} id
 * @property {readonly string[]} templates id ของข้อความในโอกาสนี้ (n ใน template.<id>.<n>)
 */

/** @type {readonly Occasion[]} */
export const OCCASIONS = Object.freeze([
  'birthday', 'anniversary', 'thanks', 'sorry', 'miss', 'cheer', 'congrats', 'mother',
  'christmas', 'newyear', 'valentine' // เทศกาล (S18)
].map((id) => Object.freeze({ id, templates: Object.freeze(['1', '2', '3']) })));
