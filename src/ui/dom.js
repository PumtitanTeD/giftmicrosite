/* dom.js — ตัวช่วยสร้าง DOM, scope สำหรับเก็บกวาด, และ toast
 * ข้อมูลผู้ใช้ใส่ผ่าน { text } (textContent) เท่านั้น — ไม่มีทางใส่ HTML ดิบผ่าน el()
 */

/**
 * @param {string} tag
 * @param {Record<string, string | number | boolean | null | undefined> | null} [attrs]
 *   class → className, text → textContent, true → attribute เปล่า, false/null/undefined → ข้าม
 * @param {(Node | string | null | undefined | false)[]} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = String(value);
      else if (key === 'text') node.textContent = String(value);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, String(value));
    }
  }
  for (const child of children || []) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/**
 * scope ของ view หนึ่งตัว: listener และ timer ทุกตัวที่ลงผ่าน scope จะถูกถอดเมื่อ dispose()
 * view ต้องลง listener ผ่าน scope.on() เสมอ และเรียก dispose() ใน unmount()
 */
export function createScope() {
  const controller = new AbortController();
  /** @type {Set<ReturnType<typeof setTimeout>>} */
  const timers = new Set();
  /** @type {(() => void)[]} */
  const cleanups = [];

  return {
    get disposed() { return controller.signal.aborted; },

    /** addEventListener ที่ถอดเองเมื่อ dispose */
    on(target, type, handler, options) {
      target.addEventListener(type, handler, { ...options, signal: controller.signal });
    },

    /** setTimeout ที่ถูกยกเลิกเมื่อ dispose — คืนฟังก์ชันสำหรับยกเลิกก่อนเวลา */
    timeout(fn, ms) {
      if (controller.signal.aborted) return () => {};
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
      return () => { clearTimeout(id); timers.delete(id); };
    },

    clearTimeouts() {
      timers.forEach(clearTimeout);
      timers.clear();
    },

    /** งานเก็บกวาดเพิ่มเติม (เช่น revoke object URL) รันครั้งเดียวตอน dispose */
    onDispose(fn) {
      if (controller.signal.aborted) fn();
      else cleanups.push(fn);
    },

    dispose() {
      if (controller.signal.aborted) return;
      controller.abort();
      timers.forEach(clearTimeout);
      timers.clear();
      for (const fn of cleanups.splice(0)) {
        try { fn(); } catch (err) { console.error(err); }
      }
    }
  };
}

/**
 * @param {HTMLElement} node element ของ toast (role="status")
 * @param {number} durationMs
 */
export function createToast(node, durationMs) {
  let timer = null;
  return {
    show(message) {
      node.textContent = message;
      node.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => { node.hidden = true; }, durationMs);
    }
  };
}
