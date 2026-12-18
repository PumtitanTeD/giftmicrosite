/* content/reactions.js — ปฏิกิริยาในคำตอบขอบคุณ (pure data)
 * id เก็บใน reply.reaction (ดู docs/DATA-MODEL.md หัวข้อ "คำตอบขอบคุณ") — ห้ามเปลี่ยน id หลังเปิดใช้จริง
 * ข้อความ + emoji อยู่ใน i18n "reply.reaction.<id>" / ลำดับในไฟล์ = ลำดับ chip
 */
export const REACTIONS = Object.freeze(['thanks', 'touched', 'love', 'miss']);
