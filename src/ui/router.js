/* router.js — hash router: #/  #/create[?product=<id>|?stem=<id>]  #/flowers  #/view/<id>  #/edit/<id>  #/g/<token>
 * query (ส่วนหลัง ?) ใช้กับหน้าสร้างเท่านั้น — เส้นทางอื่นไม่สนใจ query
 * #/g/<token> (D4) = หน้าผู้รับจากลิงก์ลับ — token ส่งต่อให้ view ตามตัวอักษร (view ตรวจรูปแบบเอง ไม่ถอดรหัส ไม่ log)
 * parseHash() เป็น pure function (test ด้วย node ได้) — ไฟล์นี้ต้องไม่แตะ DOM ตอน import
 * ทุก view เป็น object ที่มี mount(container, params) และ unmount()
 * view ที่มี canLeave() (หน้าสร้าง/แก้ไข — S16): ก่อนเปลี่ยน route ถาม view ก่อน คืน false = อยู่หน้าเดิม
 *   router ใส่ลำดับ (routerIndex) ใน history.state ของทุกรายการ → ตอบ "ยกเลิก" แล้วเดินกลับไปรายการเดิมด้วย history.go()
 *   ไม่สร้างรายการซ้ำ (S17) — view เดิมไม่ถูก mount ใหม่ สิ่งที่กรอกไว้จึงไม่หาย
 */

/**
 * @typedef {{ name: 'home' | 'create' | 'flowers' | 'view' | 'edit' | 'receive' | 'notFound', params: Record<string, string> }} RouteMatch
 * @typedef {{ mount(container: HTMLElement, params: Record<string, string>): void, unmount(): void, canLeave?(): boolean }} View
 */

export const Href = Object.freeze({
  home: '#/',
  create: '#/create',
  flowers: '#/flowers',
  /** หน้าสร้างที่เลือกดอกไว้แล้ว เช่น { product: 'rose-red' } หรือ { stem: 'tulip-red' } (S15 — ปุ่ม "ส่งดอกนี้") */
  createWith: (query) => '#/create?' + new URLSearchParams(query).toString(),
  view: (id) => '#/view/' + encodeURIComponent(id),
  /** หน้าแก้ไขของขวัญ (S16) */
  edit: (id) => '#/edit/' + encodeURIComponent(id)
});

/** query string → object ของ string (ถอดรหัส %-encoding แบบไม่ throw) */
function parseQuery(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [key, value] of new URLSearchParams(text)) if (!(key in out)) out[key] = value; // key ซ้ำ: ใช้ตัวแรก
  return out;
}

/**
 * @param {string | null | undefined} hash เช่น "#/view/abc"
 * @returns {RouteMatch}
 */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#/, '') || '/';
  const q = raw.indexOf('?');
  const path = (q >= 0 ? raw.slice(0, q) : raw) || '/';
  if (path === '/') return { name: 'home', params: {} };
  if (path === '/create') return { name: 'create', params: q >= 0 ? parseQuery(raw.slice(q + 1)) : {} };
  if (path === '/flowers') return { name: 'flowers', params: {} };
  const receive = /^\/g\/([^/]+)$/.exec(path);
  if (receive) return { name: 'receive', params: { token: receive[1] } };

  const withId = /^\/(view|edit)\/(.+)$/.exec(path);
  if (withId) {
    try {
      return { name: /** @type {'view' | 'edit'} */ (withId[1]), params: { id: decodeURIComponent(withId[2]) } };
    } catch {
      return { name: 'notFound', params: {} }; // %-encoding ผิด
    }
  }
  return { name: 'home', params: {} }; // เส้นทางที่ไม่รู้จัก → หน้ารายการ
}

/**
 * @param {Object} options
 * @param {HTMLElement} options.container
 * @param {Record<string, () => View>} options.routes ตัวสร้าง view ต่อชื่อ route (ต้องมี home)
 * @param {(name: RouteMatch['name']) => string} [options.title] ชื่อหน้า (document.title) ต่อ route
 *   ตั้งจากชื่อ route เท่านั้น ไม่รับ params — ชื่อหน้าจึงไม่มีทางมีข้อมูลของผู้ใช้
 * @param {Window} [options.win]
 */
export function createRouter({ container, routes, title, win = window }) {
  /** @type {View | null} */
  let current = null;
  let currentIndex = 0;   // ลำดับของรายการ history ที่แสดงอยู่ (เก็บใน history.state.routerIndex ของแต่ละรายการ)
  let restoring = false;  // กำลังเดินกลับไปรายการเดิมหลังตอบ "ยกเลิก" — hashchange ที่ตามมาไม่ต้อง render

  const stateIndex = () => {
    const state = win.history ? win.history.state : null;
    return state && typeof state === 'object' && Number.isInteger(state.routerIndex) ? state.routerIndex : null;
  };

  /**
   * hashchange: ถาม view ปัจจุบันก่อน — ไม่ยอม = เดินกลับไปรายการ history เดิม (ไม่ render ใหม่ สิ่งที่กรอกไว้จึงไม่หาย)
   * รายการใหม่ (คลิกลิงก์ / ตั้ง hash) ยังไม่มีลำดับ = อยู่ถัดจากรายการเดิม 1 → go(-1)
   * ย้อน/ไปข้างหน้าด้วยปุ่มของ browser = รายการที่มีลำดับแล้ว → go(ระยะห่าง) — history จึงไม่มีรายการซ้ำ (S17)
   */
  function onHashChange() {
    if (restoring) {
      restoring = false;
      return;
    }
    if (current && typeof current.canLeave === 'function' && !current.canLeave()) {
      const target = stateIndex();
      const delta = currentIndex - (target === null ? currentIndex + 1 : target);
      if (delta !== 0) {
        restoring = true;
        win.history.go(delta);
      }
      return;
    }
    render();
  }

  function render() {
    const match = parseHash(win.location.hash);
    const index = stateIndex();
    if (index === null && win.history) {
      // รายการใหม่: ต่อจากรายการก่อนหน้า (โหลดหน้าครั้งแรก = 0) — คง state อื่นที่อาจมีอยู่
      currentIndex = current ? currentIndex + 1 : 0;
      const state = win.history.state && typeof win.history.state === 'object' ? win.history.state : {};
      win.history.replaceState({ ...state, routerIndex: currentIndex }, '');
    } else if (index !== null) {
      currentIndex = index;
    }
    if (current) {
      const previous = current;
      current = null;
      try { previous.unmount(); } catch (err) { console.error(err); }
    }
    container.textContent = '';
    if (title) win.document.title = title(routes[match.name] ? match.name : 'home');
    current = (routes[match.name] || routes.home)();
    current.mount(container, match.params);
    win.scrollTo(0, 0);
  }

  return {
    start() {
      win.addEventListener('hashchange', onHashChange);
      render();
    },
    stop() {
      win.removeEventListener('hashchange', onHashChange);
      if (current) { current.unmount(); current = null; }
    },
    /** สร้าง view ของ route ปัจจุบันใหม่ (D3: เข้า/ออกจากระบบ — ใช้ storage ใหม่) ไม่ถาม canLeave — ผู้เรียกเลือกเฉพาะหน้าที่ไม่มีฟอร์ม */
    reload() {
      render();
    },
    /** ไปยัง hash ที่ระบุ — ถ้าเป็น hash เดิมจะ render ใหม่ */
    navigate(href) {
      if (win.location.hash === href) render();
      else win.location.hash = href;
    }
  };
}
