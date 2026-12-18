/* cake-composer.js — วาดเค้ก + เทียนจุดไฟ (core/compose.js composeCake) เป็น DOM (S19)
 * ตัวเดียวใช้ทั้งภาพตัวอย่างในหน้าสร้าง หน้าผู้รับ และรูปย่อหน้ารายการ — วางด้วย % ของกรอบ (renderComposition) จึงย่อขยายได้ทุกขนาด
 * ชั้น: composer-cake / composer-candle / composer-flame / composer-smoke (styles/reader.css)
 * - เปลวไฟ: นิ่งเป็นค่าเริ่มต้น (ภาพตัวอย่าง รูปย่อ) / class is-flicker = กะพริบเบาๆ (หน้าผู้รับ — reduced motion ไม่กะพริบ)
 * - ควันซ่อนอยู่จนกรอบมี class is-blown (เป่าเทียนในหน้าผู้รับ) / --i ของแต่ละเล่ม = ลำดับไล่ดับซ้าย → ขวา
 */
import { composeCake } from '../../core/compose.js';
import { renderComposition } from './bouquet-composer.js';

/**
 * @param {{ productId: string, candleColor: string, candleCount: number }} block
 * @param {{ lazy?: boolean, className?: string }} [options]
 * @returns {ReturnType<typeof renderComposition>}
 */
export function renderCake(block, options = {}) {
  return renderComposition(composeCake(block), { ...options, className: ('composer-cake-art ' + (options.className || '')).trim() });
}
