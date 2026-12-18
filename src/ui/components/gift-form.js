/* gift-form.js — ฟอร์มของขวัญ ใช้ร่วมกันโดยหน้าสร้างและหน้าแก้ไข (S16 — ย้ายมาจาก views/create.js)
 * ลำดับฟอร์ม: ถึง → จาก → ลายเซ็นมือ (S21 ไม่ใส่ก็ได้) → ของขวัญหลัก (ไม่ใส่ก็ได้) → ลูกโป่ง (S20 ของเสริม) → สติกเกอร์ (S21 ของเสริม)
 *   → ข้อความ 1–5 หน้า (+ เทมเพลต) → รูป 0–5 (S17) → การห่อ → ตั้งเวลาเปิด (S22) → ธีม
 *
 * - initial: ค่าเริ่มต้นจาก giftToInput (หน้าแก้ไข) / ไม่ใส่ = ฟอร์มเปล่า (หน้าสร้าง)
 *   รูปเดิม: initialPhotos (Blob ที่ view โหลดจาก storage) — ไม่แก้ = ใช้ asset เดิม ไม่เขียนรูปซ้ำ (components/photo-picker.js)
 *   keepHero / keepPackaging (S17): ของเดิมที่ระบบไม่รู้จัก — ส่วนนั้นแสดงแถบแจ้งและคงของเดิมไว้จนกว่าผู้ใช้จะเลือกใหม่เอง
 * - festivals (S18 หน้าสร้างเท่านั้น): ชุดเทศกาลบนสุดของฟอร์ม — แตะแล้วตั้งธีม + ช่อเทศกาล + ซองเทศกาล + เปิด panel เทมเพลตที่โอกาสนั้น
 *   ไม่แตะข้อความที่เขียนไว้ / ธีม ดอกไม้ หรือการห่อถูกเลือกไว้แล้ว (และไม่ใช่ชุดนี้อยู่แล้ว) → ถามก่อน / แจ้งด้วย toast
 *   S21: ยังไม่ได้เลือกสติกเกอร์ → ใส่สติกเกอร์ของชุดให้ 2 ชิ้น (เลือกไว้แล้ว = ไม่แตะ)
 *   S22: เพิ่ม chip วันของเทศกาลในส่วนตั้งเวลาเปิด (ไม่เปิดสวิตช์ให้)
 * - ฟอร์มรวบรวมค่า (GiftInput) → build(input) ของ view ได้ { gift, assets } → validate + แสดง error ที่ช่อง → onSave(gift, assets)
 *   ข้อความบันทึกผ่าน messagePages เท่านั้น — หน้าเปล่าท้ายสุดถูกตัดทิ้งก่อนบันทึก
 * - isDirty(): ค่าในฟอร์มต่างจากตอนเปิด (เทียบ snapshot ของค่าที่จะบันทึก — เปลี่ยนแล้วเปลี่ยนกลับ = ไม่ dirty)
 *   ใช้ถามก่อนออกจากหน้า: เปลี่ยน route (view.canLeave) และ reload/ปิดแท็บ (beforeunload — กล่องของ browser)
 *   บันทึกสำเร็จ → ถือว่าไม่ dirty ทันที (ก่อน view เปลี่ยนหน้า)
 */
import { DEFAULT_THEME, LIMITS } from '../../config.js';
import { envelopePackaging, validateGift } from '../../core/gift.js';
import { has, t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { errorText } from '../format.js';
import { buildBalloonPicker } from './balloon-picker.js';
import { buildFestivalKits } from './festival-kits.js';
import { buildHeroPicker } from './hero-picker.js';
import { buildMessagePages } from './message-pages.js';
import { buildPackagingPicker } from './packaging-picker.js';
import { buildPhotoPicker } from './photo-picker.js';
import { buildSchedulePicker } from './schedule-picker.js';
import { buildSignaturePad } from './signature-pad.js';
import { buildStickerPicker } from './sticker-picker.js';
import { buildTemplatePicker } from './template-picker.js';
import { buildThemePicker } from './theme-picker.js';

/** ปัญหาของเวลาเปิด → ข้อความ (invalid = กำหนดเองแต่ยังไม่ครบ) */
const SCHEDULE_ERRORS = { tooSoon: 'create.scheduleTooSoon', tooLate: 'create.scheduleTooLate', invalid: 'create.scheduleIncomplete' };

/**
 * @typedef {import('../../core/gift.js').GiftInput} FormInput
 *
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {{ compress: typeof import('../../services/image.js').compressImage }} config.images
 * @param {(message: string) => boolean} config.confirm
 * @param {string} config.submitLabel
 * @param {(input: FormInput) => { gift: import('../../core/gift.js').Gift, assets: import('../../core/gift.js').Asset[], previous?: import('../../core/gift.js').Gift }} config.build
 *   previous = ของขวัญเดิม (หน้าแก้ไข) — ใช้ตรวจแบบเดียวกับ storage: ดอกไม้/ซองเดิมที่ระบบไม่รู้จักและไม่ถูกแก้ ผ่านได้
 * @param {(gift: import('../../core/gift.js').Gift, assets: import('../../core/gift.js').Asset[]) => Promise<void>} config.onSave
 *   บันทึก + toast + เปลี่ยนหน้า — โยน error = แสดงใต้ฟอร์ม (ฟอร์มยัง dirty)
 * @param {Partial<FormInput>} [config.initial]
 * @param {{ blockId: string, caption?: string, blob: Blob }[]} [config.initialPhotos] รูปเดิมตามลำดับ (หน้าแก้ไข)
 * @param {{ product?: string, stem?: string }} [config.preset] ดอกที่เลือกไว้จากหน้าภาษาดอกไม้ (หน้าสร้าง)
 * @param {boolean} [config.festivals] แสดงชุดเทศกาลบนสุด (หน้าสร้างเท่านั้น — S18)
 * @param {(message: string) => void} [config.notify] toast ของ view (ใช้กับชุดเทศกาล)
 * @param {HTMLElement | null} [config.notice] (D4) แถบบนสุดของฟอร์ม เช่น "ส่งลิงก์แล้ว ผู้รับจะเห็นการแก้ไขนี้ทันที"
 * @param {boolean} [config.scheduleLocked] (D4) ปลดล็อกแล้ว — ส่วนตั้งเวลากดไม่ได้ (คงค่าเดิม)
 * @returns {{ root: HTMLFormElement, isDirty(): boolean, focus(): void }}
 */
export function buildGiftForm({ scope, images, confirm, submitLabel, build, onSave, initial = {}, initialPhotos = [], preset, festivals = false, notify = () => {}, notice = null, scheduleLocked = false }) {
  const view = scope;
  const state = { saving: false };

  const toInput = /** @type {HTMLInputElement} */ (el('input', { id: 'f-to', name: 'to', type: 'text', maxlength: LIMITS.recipientName, required: true, autocomplete: 'off', placeholder: t('create.toPlaceholder') }));
  const fromInput = /** @type {HTMLInputElement} */ (el('input', { id: 'f-from', name: 'from', type: 'text', maxlength: LIMITS.senderName, required: true, autocomplete: 'off', placeholder: t('create.fromPlaceholder') }));
  toInput.value = initial.recipientName || '';
  fromInput.value = initial.senderName || '';

  const formError = el('p', { id: 'form-error', class: 'field-error', role: 'alert', hidden: true });
  const messagePages = buildMessagePages({ scope: view, confirm, initial: initial.messagePages });
  /** ช่องที่ validate ได้ ตามลำดับในฟอร์ม (ช่องแรกที่ผิดได้ focus) — key = field ใน ValidationIssue
   *  message.text = หน้า 1 (อ่านตอนเรียก เพราะลบหน้าแล้วหน้า 1 เปลี่ยนตัวได้) */
  const fieldInputs = () => [['recipient.name', toInput], ['sender.name', fromInput], ['message.text', messagePages.inputs()[0]]];
  const invalidInputs = () => [toInput, fromInput, ...messagePages.inputs()];

  /** ผูก error กับช่องด้วย aria-invalid + aria-describedby (screen reader อ่านข้อความ error เมื่อเข้าช่องนั้น) */
  function setInvalid(input, invalid) {
    if (invalid) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', formError.id);
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }
  function clearFormError() {
    formError.hidden = true;
    invalidInputs().forEach((input) => setInvalid(input, false));
  }
  const flowerPicker = buildHeroPicker({
    scope: view,
    keep: !!initial.keepHero,
    initial: { productId: initial.productId || undefined, stem: initial.stem || undefined, customBouquet: initial.customBouquet || undefined, cake: initial.cake || undefined }
  });
  // ?product=… / ?stem=… — id ที่ไม่รู้จักไม่ทำอะไร (ฟอร์มเริ่มที่ "ไม่ใส่ดอกไม้" ตามปกติ)
  if (preset && preset.product) flowerPicker.preset({ product: preset.product });
  else if (preset && preset.stem) flowerPicker.preset({ stem: preset.stem });
  const balloonPicker = buildBalloonPicker({ initial: initial.balloons || null });
  const stickerPicker = buildStickerPicker({ scope: view, initial: initial.stickers || null, keep: !!initial.keepStickers });
  const signaturePad = buildSignaturePad({ scope: view, initial: initial.signature || null });
  const templatePicker = buildTemplatePicker({ scope: view, getTarget: messagePages.getTarget, confirm });
  messagePages.root.appendChild(templatePicker.root);
  const photoPicker = buildPhotoPicker({ scope: view, images, initial: initialPhotos });
  const packagingPicker = buildPackagingPicker({ scope: view, initial: initial.packaging || undefined, keep: !!initial.keepPackaging });
  const schedulePicker = buildSchedulePicker({ scope: view, initial: initial.schedule || null, locked: scheduleLocked });
  const themePicker = buildThemePicker({ selected: initial.theme || undefined });
  const submitBtn = el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: submitLabel });

  /** ชุดเทศกาล: ตั้งธีม + ช่อ + ซอง + เปิดเทมเพลต (ข้อความที่เขียนไว้ไม่ถูกแตะ) */
  function applyFestival(festival) {
    const packaging = packagingPicker.getValue();
    const flower = flowerPicker.getValue();
    const isThisKit = themePicker.getValue() === festival.theme && flower.productId === festival.product &&
      packaging.type === 'envelope' && packaging.envelopeId === festival.envelope;
    const chosen = flowerPicker.mode() !== '' || packaging.type !== 'box' || themePicker.getValue() !== DEFAULT_THEME;
    if (chosen && !isThisKit && !confirm(t('create.festivalConfirm'))) return;
    themePicker.select(festival.theme);
    flowerPicker.preset({ product: festival.product });
    packagingPicker.setValue(envelopePackaging(festival.envelope));
    if (!stickerPicker.getValue() && festival.stickers) stickerPicker.setValue(festival.stickers); // S21: ยังไม่ได้เลือก = ใส่ให้
    if (festival.openOn) schedulePicker.setFestival(festival);
    templatePicker.openAt(festival.id);
    notify(t('create.festivalApplied', { name: t(`occasion.${festival.id}.name`) }));
  }
  const festivalKits = festivals ? buildFestivalKits({ scope: view, onPick: applyFestival }) : null;

  function showError(node, message) {
    node.textContent = message;
    node.hidden = false;
  }

  function field(id, label, input, hint) {
    return el('div', { class: 'field' }, [el('label', { for: id, text: label }), input, hint || null]);
  }

  function counter(input, max) {
    const node = el('span', { class: 'counter muted small', 'aria-live': 'off' });
    const update = () => {
      const count = input.value.length;
      node.textContent = t('create.counter', { count, max });
      node.classList.toggle('counter-warn', count >= max);
    };
    view.on(input, 'input', update);
    update();
    return node;
  }

  /** ค่าที่จะบันทึก — หน้าเปล่าท้ายสุดตัดทิ้ง (เหลืออย่างน้อย 1 หน้าให้ validation บอกว่ายังขาดข้อความ) */
  function collect() {
    const pageValues = messagePages.getValues();
    while (pageValues.length > 1 && !pageValues[pageValues.length - 1].trim()) pageValues.pop();
    return {
      recipientName: toInput.value,
      senderName: fromInput.value,
      messagePages: pageValues,
      photos: photoPicker.getValue(),
      packaging: packagingPicker.getValue(), // จาก helper ของ core เท่านั้น (BOX_PACKAGING / envelopePackaging)
      keepPackaging: packagingPicker.keeping(),
      ...flowerPicker.getValue(), // ของขวัญหลัก 1 อย่าง: productId / stem / customBouquet / cake (ไม่ใส่ = ไม่มี)
      keepHero: flowerPicker.keeping(),
      balloons: balloonPicker.getValue(), // S20: ของเสริม ไม่นับเป็นของขวัญหลัก (null = ไม่มี)
      stickers: stickerPicker.getValue(), // S21: ของเสริม (null = ไม่มี)
      keepStickers: stickerPicker.keeping(), // S22: ของเดิมมีชิ้นที่ระบบไม่รู้จัก และยังไม่ได้แก้ส่วนนี้
      signature: signaturePad.getValue(), // S21: ลายเซ็นมือ (null = ไม่ได้เซ็น)
      schedule: schedulePicker.getValue(), // S22: null = เปิดได้ทันที
      theme: themePicker.getValue()
    };
  }

  /** snapshot ของค่าที่จะบันทึก (รูป = เลขประจำรูป ไม่ใช่ Blob) */
  function snapshot() {
    return JSON.stringify({ ...collect(), photos: photoPicker.snapshot() });
  }

  const form = /** @type {HTMLFormElement} */ (el('form', { class: 'panel form', novalidate: true }, [
    notice,
    festivalKits ? festivalKits.root : null,
    field('f-to', t('create.to'), toInput, counter(toInput, LIMITS.recipientName)),
    field('f-from', t('create.from'), fromInput, counter(fromInput, LIMITS.senderName)),
    signaturePad.root,
    flowerPicker.root,
    balloonPicker.root,
    stickerPicker.root,
    messagePages.root,
    photoPicker.root,
    packagingPicker.root,
    schedulePicker.root,
    themePicker.root,
    formError,
    submitBtn
  ]));

  view.on(form, 'submit', async (event) => {
    event.preventDefault();
    clearFormError();
    if (state.saving) return; // กันบันทึกซ้ำระหว่างรอ storage
    if (photoPicker.busy()) { showError(formError, t('create.waitPhoto')); return; }

    const input = collect();
    const pageValues = input.messagePages;
    const { gift, assets, previous = null } = build(input);

    const issues = validateGift(gift, { previous });
    const missing = issues
      .filter((issue) => issue.code === 'required' && has('field.' + issue.field))
      .map((issue) => issue.field);
    if (missing.length) {
      showError(formError, t('create.missing', { fields: missing.map((name) => t('field.' + name)).join(t('create.missingSeparator')) }));
      const invalid = fieldInputs().filter(([name]) => missing.includes(name)).map(([, node]) => node);
      fieldInputs().forEach(([, node]) => setInvalid(node, invalid.includes(node)));
      if (invalid[0]) invalid[0].focus();
      return;
    }
    // จัดช่อเองแต่ยังไม่มีดอก → บันทึกไม่ได้ (focus ปุ่ม + ตัวแรก)
    if (flowerPicker.emptyCustom()) {
      showError(formError, t('create.customEmpty'));
      flowerPicker.focusCustom();
      return;
    }
    // หน้าว่างที่อยู่ระหว่างหน้าที่มีข้อความ (หน้าเปล่าท้ายสุดถูกตัดไปแล้ว)
    const emptyIndex = pageValues.findIndex((value) => !value.trim());
    if (emptyIndex >= 0) {
      const node = messagePages.inputs()[emptyIndex];
      showError(formError, t('create.pageEmpty', { n: emptyIndex + 1 }));
      setInvalid(node, true);
      node.focus();
      return;
    }
    // ตั้งเวลาเปิด (S22): ใกล้/ไกลเกินไป หรือกำหนดเองแต่ยังไม่ครบ — ข้อความที่ส่วนตั้งเวลา + ใต้ฟอร์ม แล้ว focus ที่ตัวเลือก
    const scheduleProblem = issues.find((issue) => issue.field.startsWith('schedule'));
    if (scheduleProblem) {
      const message = t(SCHEDULE_ERRORS[scheduleProblem.code] || 'create.scheduleIncomplete');
      schedulePicker.showError(message);
      showError(formError, message);
      schedulePicker.focus();
      return;
    }
    if (issues.length) { showError(formError, t('error.gift/invalid')); return; }

    state.saving = true;
    const before = baseline;
    baseline = snapshot(); // บันทึกแล้วไม่ถามอีก — ตั้งก่อน onSave เพราะ onSave เปลี่ยนหน้าเอง
    try {
      await onSave(gift, assets);
    } catch (err) {
      baseline = before;
      state.saving = false;
      if (!view.disposed) showError(formError, errorText(err));
    }
  });

  // พิมพ์แก้แล้ว: ช่องที่กรอกแล้วหายจากสถานะผิด / ไม่เหลือช่องที่ผิด (หรือเป็น error อื่น) → ซ่อนข้อความเตือน
  view.on(form, 'input', (event) => {
    const input = invalidInputs().find((node) => node === event.target);
    if (input && input.value.trim()) setInvalid(input, false);
    if (!invalidInputs().some((node) => node.getAttribute('aria-invalid') === 'true')) clearFormError();
  });

  let baseline = snapshot();
  const isDirty = () => snapshot() !== baseline;

  // reload / ปิดแท็บ: browser แสดงกล่องยืนยันของตัวเอง (ข้อความกำหนดเองไม่ได้)
  view.on(window, 'beforeunload', (event) => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = ''; // Chrome รุ่นเก่ายังต้องตั้งค่านี้
  });

  return {
    root: form,
    isDirty,
    focus: () => toInput.focus({ preventScroll: true })
  };
}
