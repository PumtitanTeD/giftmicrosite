/* views/create.js — หน้าสร้างของขวัญ (#/create) และหน้าแก้ไข (#/edit/<id>, S16)
 * ทั้งสองหน้าใช้ฟอร์มเดียวกัน (components/gift-form.js) ต่างกันแค่ค่าเริ่มต้น หัวหน้า ปุ่มบันทึก และวิธีประกอบของขวัญ
 * - สร้าง: createGift → บันทึก → ไปหน้าผู้รับ
 * - แก้ไข: โหลดของขวัญ (+ รูปเดิม) → editGift (คง id / createdAt, field ที่ไม่รู้จักอยู่ครบ) → บันทึก → ไปหน้าผู้รับ
 *   asset เดิมที่ไม่มี block อ้างแล้ว (เปลี่ยน/เอารูปออก) storage ลบใน transaction เดียวกับที่บันทึก
 * - ออกจากหน้าทั้งที่มีสิ่งที่ยังไม่บันทึก → canLeave() ถาม confirm (router เรียกก่อนเปลี่ยน route)
 * - D4: ของขวัญที่มีลิงก์ใช้ได้ → แถบ "ส่งลิงก์แล้ว ผู้รับจะเห็นการแก้ไขนี้ทันที" บนสุด
 *   เวลาเปิด: แก้ได้จนถึง openAt / ปลดล็อกแล้ว (ถึงเวลา หรือผู้รับเปิดลิงก์แล้ว) ส่วนตั้งเวลากดไม่ได้ (core/share.js scheduleEditable)
 */
import { BlockType, createGift, editGift, giftToInput } from '../../core/gift.js';
import { activeShare, scheduleEditable } from '../../core/share.js';
import { t } from '../../i18n/th.js';
import { buildGiftForm } from '../components/gift-form.js';
import { buildLoadError, buildNotFound } from '../components/panels.js';
import { createScope, el } from '../dom.js';
import { Href } from '../router.js';

/**
 * @typedef {Object} FormViewDeps
 * @property {import('../../services/storage/index.js').StorageService} storage
 * @property {{ compress: typeof import('../../services/image.js').compressImage }} images
 * @property {{ show(message: string): void }} toast
 * @property {(href: string) => void} navigate
 * @property {(message: string) => boolean} [confirm]
 * @property {string} [defaultSender] (D3) ชื่อแรกจาก Google ของผู้ที่เข้าสู่ระบบ — เติมช่อง "จาก" ของหน้าสร้าง (แก้ได้ / ไม่นับว่าแก้ฟอร์ม)
 */

/** หัวหน้า (ปุ่มกลับ + หัวข้อ) + ฟอร์ม */
function formPage(title, form) {
  return el('section', null, [
    el('div', { class: 'page-head' }, [
      el('div', null, [
        el('a', { href: Href.home, class: 'back', text: t('common.back') }),
        el('h1', { text: title })
      ])
    ]),
    form.root
  ]);
}

/**
 * view ที่มีฟอร์มของขวัญ — setup(container, params, ctx) สร้างฟอร์มแล้วคืน (หรือคืน null ถ้าไม่มีฟอร์ม เช่น ไม่พบของขวัญ)
 * @param {(message: string) => boolean} confirm
 * @param {(container: HTMLElement, params: Record<string, string>, scope: ReturnType<typeof createScope>, retry: () => void) => void | Promise<void>} setup
 *   retry = เปิดหน้านี้ใหม่ (ปุ่ม "ลองใหม่" ตอนโหลดไม่สำเร็จ)
 * @returns {import('../router.js').View & { attach(form: ReturnType<typeof buildGiftForm>): void }}
 */
function formView(confirm, setup) {
  let scope = null;
  let form = null;
  const self = {
    mount(container, params = {}) {
      scope = createScope();
      form = null;
      setup(container, params, scope, () => { self.unmount(); container.textContent = ''; self.mount(container, params); });
    },
    unmount() {
      if (scope) scope.dispose();
      form = null;
    },
    /** มีสิ่งที่ยังไม่บันทึก → ถามก่อน (ไม่มีฟอร์ม / ไม่ได้แก้อะไร = ออกได้เลย) */
    canLeave() {
      return !form || !form.isDirty() || confirm(t('form.leaveConfirm'));
    },
    attach(next) { form = next; }
  };
  return self;
}

/**
 * @param {FormViewDeps} deps
 * @returns {import('../router.js').View}
 */
export function createCreateView({ storage, images, toast, navigate, confirm = (message) => window.confirm(message), defaultSender = '' }) {
  const view = formView(confirm, (container, params, scope) => {
    const form = buildGiftForm({
      scope,
      images,
      confirm,
      submitLabel: t('create.submit'),
      preset: { product: params.product, stem: params.stem }, // จากปุ่ม "ส่งดอกนี้" ในหน้าภาษาดอกไม้
      initial: defaultSender ? { senderName: defaultSender } : {},
      festivals: true, // ชุดเทศกาลแตะเดียว — หน้าสร้างเท่านั้น (S18)
      notify: (message) => toast.show(message),
      build: (input) => createGift(input),
      onSave: async (gift, assets) => {
        await storage.gifts.save(gift, assets);
        if (scope.disposed) return;
        toast.show(t('create.saved'));
        navigate(Href.view(gift.id)); // ไปดูฝั่งผู้รับทันที — ปุ่ม "กลับ" บนแถบตัวอย่างพากลับหน้ารายการ
      }
    });
    view.attach(form);
    container.appendChild(formPage(t('create.title'), form));
    form.focus();
  });
  return view;
}

/**
 * @param {FormViewDeps} deps
 * @returns {import('../router.js').View}
 */
export function createEditView({ storage, images, toast, navigate, confirm = (message) => window.confirm(message) }) {
  const view = formView(confirm, async (container, params, scope, retry) => {
    let existing;
    /** @type {{ blockId: string, caption: string, blob: Blob }[]} */
    const initialPhotos = [];
    try {
      existing = await storage.gifts.get(params.id);
      // รูปเดิมตามลำดับ — แสดงด้วยรูปย่อ (ถ้ามี) / รูปหาย/เปิดไม่ได้ → ไม่อยู่ในฟอร์ม (บันทึกแล้ว photo block นั้นถูกตัดออก)
      for (const block of existing ? existing.blocks.filter((b) => b.type === BlockType.Photo) : []) {
        const thumb = block.thumbAssetId ? await storage.assets.get(block.thumbAssetId).catch(() => null) : null;
        const asset = thumb || await storage.assets.get(block.assetId).catch(() => null);
        if (scope.disposed) return;
        if (asset) initialPhotos.push({ blockId: block.id, caption: block.caption || '', blob: asset.blob });
      }
    } catch (err) {
      if (!scope.disposed) container.replaceChildren(buildLoadError(err, { scope, onRetry: retry }));
      return;
    }
    if (scope.disposed) return;
    if (!existing) { container.replaceChildren(buildNotFound()); return; }

    // D4: ลิงก์ของชิ้นนี้ (ของในบัญชีเท่านั้น) — อ่านไม่ได้ = ไม่มีแถบเตือน (บันทึกยังผ่านกติกาของ DB ตามเดิม)
    const shares = storage.shares ? await storage.shares.list(existing.id).catch(() => []) : [];
    if (scope.disposed) return;
    const notice = activeShare(shares, Date.now())
      ? el('p', { class: 'form-notice', role: 'note', text: t('edit.sharedWarning') }) : null;

    const initial = giftToInput(existing);
    const form = buildGiftForm({
      notice,
      scheduleLocked: !scheduleEditable(existing, shares, Date.now()),
      scope,
      images,
      confirm,
      submitLabel: t('edit.submit'),
      initial,
      initialPhotos,
      // previous: ดอกไม้/ซองเดิมที่ระบบไม่รู้จักและไม่ถูกแก้ ผ่านการตรวจได้ (กติกาเดียวกับ storage — S17)
      build: (input) => ({ ...editGift(existing, input), previous: existing }),
      onSave: async (gift, assets) => {
        await storage.gifts.save(gift, assets);
        if (scope.disposed) return;
        toast.show(t('edit.saved'));
        navigate(Href.view(gift.id));
      }
    });
    view.attach(form);
    container.replaceChildren(formPage(t('edit.title'), form));
    form.focus();
  });
  return view;
}
