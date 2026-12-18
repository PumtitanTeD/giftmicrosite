/* views/not-found.js — route ที่ลิงก์ผิดรูปแบบ (เช่น %-encoding ผิด) */
import { buildNotFound } from '../components/panels.js';

/** @returns {import('../router.js').View} */
export function createNotFoundView() {
  return {
    mount(container) {
      container.replaceChildren(buildNotFound());
    },
    unmount() {}
  };
}
