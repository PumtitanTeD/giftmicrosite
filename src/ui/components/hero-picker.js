/* hero-picker.js — ส่วน "เลือกของขวัญ" (ของขวัญหลัก 1 ชิ้น) ของหน้าสร้าง/แก้ไข — S19 (เดิม flower-picker.js, S14)
 *
 * โครง: แถบ "ไม่ใส่ของขวัญ (มีแค่ข้อความ)" + แท็บหมวด "ดอกไม้" | "เค้ก" | "ช็อกโกแลต" | "ตุ๊กตา" (S20) — ทั้งหมดเป็น radio กลุ่มเดียว
 *       (hero-kind, ลูกศรเปลี่ยนได้) / แถบแท็บเลื่อนแนวนอนได้ในแถบเมื่อจอแคบ (scroll-strip.js แบบเดียวกับแถบกรอง)
 *       แท็บดอกไม้: โหมดเดิม 3 โหมด (flower-mode: ช่อสำเร็จ / จัดช่อเอง / ดอกเดียว) + ปุ่มภาษาดอกไม้ / แท็บเค้ก: cake-picker.js
 *       แท็บช็อกโกแลต / ตุ๊กตา: gift-item-picker.js (สินค้า category 'gift' ตาม kind)
 *       ทุก panel อยู่ใน DOM ตลอด แสดงทีละ panel → สลับแท็บ/โหมดแล้วค่าที่ตั้งไว้ไม่หาย
 * ของขวัญหลักมีได้ 1 ชิ้น: getValue() คืนเฉพาะของที่เลือกอยู่ (รูปแบบ input ของ createGift: productId / stem / customBouquet / cake)
 *   ช็อกโกแลต / ตุ๊กตา ใช้ productId เหมือนช่อสำเร็จ (block product)
 * mode(): '' (ไม่ใส่) | 'product' | 'custom' | 'stem' | 'cake' | 'chocolate' | 'teddy' — keeping(): ยังไม่เลือกอะไร (ของเดิมที่ระบบไม่รู้จัก — S17)
 *
 * รายละเอียดของแท็บดอกไม้ (S14–S15):
 * - ช่อสำเร็จ: product-picker.js เดิม (มีแถบกรอง)
 * - ดอกเดียว: grid หัวดอก 3 คอลัมน์ (ครอปตาม STEM_HEADS) + วงกลมสีปลอก 4 สี + ภาพตัวอย่างดอก + ปลอก
 * - จัดช่อเอง: ภาพตัวอย่าง (bouquet-composer.js อัปเดตทันที) + ดอก 12 ชนิด ปุ่ม – จำนวน + (รวม 1–12 ดอก)
 *   S15: มือถือ ภาพตัวอย่าง sticky ใต้ topbar ระหว่างเลื่อนรายการ และย่อเหลือสูง ~160px เมื่อติดอยู่ (class is-stuck จาก IntersectionObserver)
 *        desktop วางข้างรายการ
 *              + ดอกเสริม 2 ชนิด (รวม 0–6) + สีกระดาษห่อ + สีริบบิ้น
 *   ปุ่มที่กดไม่ได้ใช้ aria-disabled (focus ไม่หลุดตอนถึงขีดจำกัด) / ตัวนับรวมเป็น live region
 * - S15: ปุ่ม "ดูความหมายดอกไม้" (ทุกโหมด) เปิดเนื้อหาภาษาดอกไม้ใน <dialog> แบบ modal — ไม่เปลี่ยนหน้า ฟอร์มจึงไม่หาย
 *   สร้าง dialog ครั้งแรกที่เปิด / "ส่งดอกนี้" ใน dialog = เลือกดอกนั้นในฟอร์ม (preset) ปิด dialog แล้ว focus ที่ดอกที่เลือก
 *   ปิดเฉยๆ (ปุ่มปิด / Esc / แตะพื้นหลัง) = คืน focus ที่ปุ่มเปิด
 */
import { LIMITS } from '../../config.js';
import { partsOf } from '../../core/parts.js';
import { getProduct } from '../../core/products.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { partName, stemMeaning, stemName } from '../format.js';
import { buildStemHead, renderCustomBouquet, renderStem } from './bouquet-composer.js';
import { buildCakePicker } from './cake-picker.js';
import { buildChoiceGroup } from './choice-cards.js';
import { buildStepper, buildSwatches } from './controls.js';
import { buildFlowerGuide } from './flower-guide.js';
import { buildGiftItemPicker } from './gift-item-picker.js';
import { buildProductPicker } from './product-picker.js';
import { attachScrollStrip } from './scroll-strip.js';

const MODES = [
  { value: 'product', key: 'create.flowerModeProduct' },
  { value: 'custom', key: 'create.flowerModeCustom' },
  { value: 'stem', key: 'create.flowerModeStem' }
];
const NONE = '';
const KINDS = [
  { value: 'flower', key: 'create.heroFlowers' },
  { value: 'cake', key: 'create.heroCake' },
  { value: 'chocolate', key: 'create.heroChocolate' },
  { value: 'teddy', key: 'create.heroTeddy' }
];
/** แท็บที่เป็นสินค้า category 'gift' (S20) — ค่า = kind ในแคตตาล็อก */
const ITEM_KINDS = ['chocolate', 'teddy'];

function buildStemPanel(scope) {
  const preview = el('div', { class: 'stem-preview' });
  const choice = buildChoiceGroup({
    name: 'stem',
    legend: t('create.stemPick'),
    className: 'stem-picker',
    selected: partsOf('stem')[0].id,
    options: partsOf('stem').map((part) => ({ value: part.id, title: stemName(part.id), accent: part.accent, media: el('span', { class: 'choice-media' }, [buildStemHead(part).root]) }))
  });
  const update = () => {
    const block = { productId: choice.getValue(), sleeve: sleeves.getValue() };
    preview.replaceChildren(
      renderStem(block, { lazy: true }).root, // lazy: panel ที่ซ่อนอยู่ไม่โหลดภาพก้านเต็ม จนกว่าจะเลือกโหมดนั้น (S15)
      el('p', { class: 'stem-preview-text small', text: t('gift.productLabel', { name: stemName(block.productId), meaning: stemMeaning(block.productId) }) })
    );
  };
  const sleeves = buildSwatches({ name: 'stem-sleeve', legend: t('create.sleeve'), kind: 'sleeve', parts: partsOf('sleeve'), scope, onChange: update });
  scope.on(choice.root, 'change', update);
  update();
  return {
    root: el('div', { class: 'flower-panel', 'data-mode': 'stem' }, [choice.root, sleeves.root, preview]),
    getValue: () => ({ productId: choice.getValue(), sleeve: sleeves.getValue() }),
    /** เลือกดอก (และปลอก ถ้าระบุ) จากภายนอก — ดอกที่ไม่มีในตัวเลือก = ไม่ทำอะไร คืน false */
    select(stemId, sleeve) {
      if (!choice.select(stemId)) return false;
      if (sleeve) sleeves.setValue(sleeve);
      update();
      return true;
    }
  };
}

const GUIDE_TITLE_ID = 'flower-guide-title';

/** dialog ภาษาดอกไม้ (สร้างเมื่อเปิดครั้งแรก) — onSend เลือกดอกในฟอร์ม แล้วคืน element ที่ควรได้ focus */
function buildGuideDialog({ scope, opener, onSend }) {
  let dialog = null;
  let focusAfter = null;
  function build() {
    const close = el('button', { type: 'button', class: 'btn btn-secondary btn-sm flower-dialog-close', text: t('common.close') });
    const guide = buildFlowerGuide({
      scope,
      idPrefix: 'flower-dialog',
      heading: 'h3',
      onSend: (target) => {
        focusAfter = onSend(target);
        dialog.close();
      }
    });
    dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'flower-dialog', 'aria-labelledby': GUIDE_TITLE_ID }, [
      el('div', { class: 'flower-dialog-head' }, [el('h2', { id: GUIDE_TITLE_ID, text: t('flowers.title') }), close]),
      el('div', { class: 'flower-dialog-body' }, [guide.root])
    ]));
    scope.on(close, 'click', () => dialog.close());
    // แตะพื้นหลังนอกกล่อง = ปิด (คลิกที่ตัว dialog เอง ไม่ใช่เนื้อหาข้างใน)
    scope.on(dialog, 'click', (event) => { if (event.target === dialog) dialog.close(); });
    scope.on(dialog, 'close', () => {
      const target = focusAfter || opener;
      focusAfter = null;
      target.focus();
    });
    scope.onDispose(() => { if (dialog.open) dialog.close(); dialog.remove(); });
    document.body.appendChild(dialog); // นอก fieldset ของฟอร์ม: radio ของแถบกรองไม่ปนกับค่าของฟอร์ม
  }
  return {
    open() {
      if (!dialog) build();
      if (!dialog.open) dialog.showModal();
    }
  };
}

function buildCustomPanel(scope) {
  const MAX = LIMITS.customBouquetStems.max;
  const FILLER_MAX = LIMITS.customBouquetFillers.max;
  const counts = Object.fromEntries([...partsOf('stem'), ...partsOf('filler')].map((part) => [part.id, 0]));
  const art = el('div', { class: 'custom-art' });
  const empty = el('p', { class: 'custom-empty small', text: t('create.customEmpty') });
  const countText = el('span');
  const fullText = el('span');
  const counter = el('p', { class: 'custom-count', 'aria-live': 'polite' }, [countText, fullText]);

  const total = (parts) => parts.reduce((sum, part) => sum + counts[part.id], 0);
  const rows = [];
  const makeRows = (parts, isFiller) => parts.map((part) => {
    const name = isFiller ? partName('filler', part.id) : stemName(part.id);
    const stepper = buildStepper({
      lessLabel: t('create.customLess', { name }),
      moreLabel: t('create.customMore', { name }),
      scope,
      onStep: (delta) => {
        counts[part.id] = Math.max(0, counts[part.id] + delta);
        update();
      }
    });
    rows.push({ part, isFiller, stepper });
    return el('li', { class: 'custom-row' }, [buildStemHead(part).root, el('span', { class: 'custom-name', text: name }), stepper.root]);
  });
  const stemList = el('ul', { class: 'custom-list' }, makeRows(partsOf('stem'), false));
  const fillerList = el('ul', { class: 'custom-list' }, makeRows(partsOf('filler'), true));

  const value = () => ({
    stems: partsOf('stem').filter((part) => counts[part.id] > 0).map((part) => ({ productId: part.id, count: counts[part.id] })),
    fillers: partsOf('filler').filter((part) => counts[part.id] > 0).map((part) => ({ productId: part.id, count: counts[part.id] })),
    wrap: wraps.getValue(),
    ribbon: ribbons.getValue()
  });

  function update() {
    const stems = total(partsOf('stem'));
    const fillers = total(partsOf('filler'));
    for (const row of rows) row.stepper.set(counts[row.part.id], row.isFiller ? fillers < FILLER_MAX : stems < MAX);
    countText.textContent = t('create.customCount', { n: stems, max: MAX });
    fullText.textContent = stems >= MAX ? t('gift.labelSeparator') + t('create.customFull', { max: MAX }) : '';
    empty.hidden = stems > 0;
    art.replaceChildren(renderCustomBouquet(value(), { lazy: true }).root); // ยังไม่มีดอก = เหลือกระดาษห่อ + ริบบิ้น
  }
  const wraps = buildSwatches({ name: 'custom-wrap', legend: t('create.customWrap'), kind: 'wrap', parts: partsOf('wrap'), scope, onChange: update });
  const ribbons = buildSwatches({ name: 'custom-ribbon', legend: t('create.customRibbon'), kind: 'ribbon', parts: partsOf('ribbon'), scope, onChange: update });
  update();

  // ภาพตัวอย่าง sticky: sentinel อยู่เหนือภาพ — เลื่อนพ้นขอบล่างของ topbar = ภาพติดอยู่ → ย่อ (CSS)
  const preview = el('div', { class: 'custom-preview' }, [art, empty, counter]);
  const sentinel = el('div', { class: 'custom-sentinel', 'aria-hidden': 'true' });
  if (typeof IntersectionObserver === 'function') {
    const topbar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0;
    const observer = new IntersectionObserver(([entry]) => {
      preview.classList.toggle('is-stuck', !entry.isIntersecting && entry.boundingClientRect.top < topbar + 1);
    }, { rootMargin: `-${topbar}px 0px 0px 0px` });
    observer.observe(sentinel);
    scope.onDispose(() => observer.disconnect());
  }

  return {
    root: el('div', { class: 'flower-panel', 'data-mode': 'custom' }, [
      sentinel,
      preview,
      el('div', { class: 'custom-controls' }, [
        el('p', { class: 'custom-section-title', text: t('create.customFlowers') }),
        stemList,
        el('p', { class: 'custom-section-title', text: t('create.customFillers') }),
        fillerList,
        wraps.root,
        ribbons.root
      ])
    ]),
    getValue: value,
    /** ค่าเดิมจากของขวัญ (S16) — ดอก/สีที่ไม่มีในแคตตาล็อกถูกข้าม / จำนวนถูกจำกัดตามเพดานเดิม */
    setValue(bouquet) {
      for (const id of Object.keys(counts)) counts[id] = 0;
      const apply = (items, parts, max) => {
        let left = max;
        for (const item of Array.isArray(items) ? items : []) {
          if (!parts.some((part) => part.id === item.productId) || left <= 0) continue;
          counts[item.productId] = Math.min(item.count, left);
          left -= counts[item.productId];
        }
      };
      apply(bouquet.stems, partsOf('stem'), MAX);
      apply(bouquet.fillers, partsOf('filler'), FILLER_MAX);
      wraps.setValue(bouquet.wrap);
      ribbons.setValue(bouquet.ribbon);
      update();
    },
    count: () => total(partsOf('stem')),
    /** ปุ่ม + ตัวแรก — ปลายทางของ focus เมื่อบันทึกทั้งที่ยังไม่มีดอก */
    firstAdd: () => rows[0].stepper.more
  };
}

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {{ productId?: string, stem?: { productId: string, sleeve: string }, customBouquet?: object, cake?: object }} [config.initial]
 *   ของขวัญหลักเดิม (หน้าแก้ไข) รูปแบบเดียวกับ getValue() — ไม่ใส่ / ของที่ไม่มีในตัวเลือก = "ไม่ใส่ของขวัญ"
 * @param {boolean} [config.keep] ของเดิมที่ระบบไม่รู้จัก (S17): ยังไม่เลือกอะไร + แถบแจ้ง "จะเก็บไว้เหมือนเดิม"
 *   จนกว่าผู้ใช้จะเลือกเอง — ระหว่างนั้น keeping() = true และ getValue() = {}
 * @returns {{ root: HTMLElement, getValue(): { productId?: string, stem?: object, customBouquet?: object, cake?: object }, keeping(): boolean, mode(): string, emptyCustom(): boolean, focusCustom(): void, preset(target: { product?: string, stem?: string }): boolean }}
 */
export function buildHeroPicker({ scope, initial = {}, keep = false }) {
  // ไม่ใส่ + แท็บหมวด = radio กลุ่มเดียว
  const kinds = [NONE, ...KINDS.map((kind) => kind.value)].map((value) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio', name: 'hero-kind', value, class: 'visually-hidden', checked: !keep && value === NONE
  })));
  // โหมดของแท็บดอกไม้ (ค่าเริ่มต้น ช่อสำเร็จ)
  const modeRadios = MODES.map((mode, i) => /** @type {HTMLInputElement} */ (el('input', {
    type: 'radio', name: 'flower-mode', value: mode.value, class: 'visually-hidden', checked: i === 0
  })));
  const keepNotice = el('p', { class: 'keep-notice small', role: 'note', text: t('create.keepUnknown'), hidden: !keep });
  const keeping = () => !kinds.some((radio) => radio.checked);
  const none = el('label', { class: 'flower-none' }, [kinds[0], el('span', { text: t('create.heroNone') })]);
  const tabs = el('div', { class: 'flower-modes hero-kinds', role: 'presentation' }, KINDS.map((kind, i) => el('label', { class: 'flower-mode' }, [kinds[i + 1], el('span', { text: t(kind.key) })])));
  // 4 แท็บ: จอแคบเลื่อนได้ในแถบ (S20)
  attachScrollStrip({ root: tabs, scope, checked: () => { const radio = kinds.find((entry) => entry.checked && entry.value !== NONE); return radio ? radio.parentElement : null; } });
  const modes = el('div', { class: 'flower-modes flower-submodes', role: 'presentation' }, MODES.map((mode, i) => el('label', { class: 'flower-mode' }, [modeRadios[i], el('span', { text: t(mode.key) })])));

  // ของเดิมเป็นช็อกโกแลต/ตุ๊กตา (S20) → แท็บของชนิดนั้น / อื่นๆ → ช่อสำเร็จ
  const initialProduct = getProduct(initial.productId);
  const initialItem = initialProduct && initialProduct.category === 'gift' ? initialProduct : null;
  // selected: ช่อเดิมของของขวัญ (รวมช่อที่เลิกใช้แล้ว — product-picker เพิ่มเป็นตัวเลือกให้)
  const product = buildProductPicker({ scope, name: 'product', selected: (!initialItem && initial.productId) || null, includeNone: false, legend: t('create.flowerModeProduct'), hint: null });
  product.root.classList.add('flower-panel');
  product.root.dataset.mode = 'product';
  const custom = buildCustomPanel(scope);
  const stem = buildStemPanel(scope);
  const cake = buildCakePicker({ scope });
  const items = Object.fromEntries(ITEM_KINDS.map((kind) => [kind, buildGiftItemPicker({ scope, kind, selected: initialItem && initialItem.kind === kind ? initialItem.id : null })]));
  const panels = { product: product.root, custom: custom.root, stem: stem.root };

  const kind = () => { const radio = kinds.find((entry) => entry.checked); return radio ? radio.value : NONE; };
  const flowerMode = () => (modeRadios.find((radio) => radio.checked) || modeRadios[0]).value;
  const mode = () => (kind() === 'flower' ? flowerMode() : kind());

  const guideOpen = el('button', { type: 'button', class: 'btn btn-secondary btn-sm flower-guide-open', text: t('create.flowersGuide') });
  const flowerTab = el('div', { class: 'hero-panel flower-tab', 'data-kind': 'flower' }, [modes, guideOpen, product.root, custom.root, stem.root]);

  const showPanel = () => {
    flowerTab.hidden = kind() !== 'flower';
    cake.root.hidden = kind() !== 'cake';
    for (const [value, item] of Object.entries(items)) item.root.hidden = kind() !== value;
    for (const [key, panel] of Object.entries(panels)) panel.hidden = key !== flowerMode();
  };
  /** '' | 'cake' | 'chocolate' | 'teddy' | โหมดดอกไม้ (product / custom / stem) */
  const setMode = (value) => {
    if (value === NONE || value === 'cake' || ITEM_KINDS.includes(value)) kinds.find((radio) => radio.value === value).checked = true;
    else {
      kinds.find((radio) => radio.value === 'flower').checked = true;
      modeRadios.find((radio) => radio.value === value).checked = true;
    }
    keepNotice.hidden = true;
    showPanel();
  };

  /** เลือกดอกจากภายนอก: { product } → แท็บดอกไม้ โหมดช่อสำเร็จ / { stem } → โหมดดอกเดียว — id ที่ไม่รู้จัก = ไม่เปลี่ยนอะไร คืน false */
  function preset(target) {
    if (target.product && product.select(target.product)) setMode('product');
    else if (target.stem && stem.select(target.stem)) setMode('stem');
    else return false;
    return true;
  }
  /** input ของดอกที่เลือกอยู่ในโหมดปัจจุบัน (ปลายทางของ focus หลัง "ส่งดอกนี้" ใน dialog) */
  const checkedInput = () => panels[flowerMode()] && panels[flowerMode()].querySelector('.choice-option input:checked');

  const guideDialog = buildGuideDialog({ scope, opener: guideOpen, onSend: (target) => (preset(target) && checkedInput()) || guideOpen });
  scope.on(guideOpen, 'click', () => guideDialog.open());
  const root = el('fieldset', { class: 'flower-field hero-field' }, [
    el('legend', { text: t('create.hero') }),
    el('p', { class: 'choice-hint muted small', text: t('create.flowersHint') }),
    keepNotice,
    none,
    tabs,
    flowerTab,
    cake.root,
    ...ITEM_KINDS.map((kind) => items[kind].root)
  ]);
  const onKind = () => {
    keepNotice.hidden = !keeping();
    showPanel();
  };
  scope.on(none, 'change', onKind);
  scope.on(tabs, 'change', onKind);
  scope.on(modes, 'change', showPanel);
  if (initialItem) setMode(initialItem.kind);
  else if (initial.productId && product.getValue() === initial.productId) setMode('product');
  else if (initial.stem && stem.select(initial.stem.productId, initial.stem.sleeve)) setMode('stem');
  else if (initial.customBouquet) { custom.setValue(initial.customBouquet); setMode('custom'); }
  else if (initial.cake) { cake.setValue(initial.cake); setMode('cake'); }
  showPanel();

  return {
    root,
    keeping,
    mode,
    getValue() {
      switch (mode()) {
        case 'product': return { productId: product.getValue() };
        case 'custom': return { customBouquet: custom.getValue() };
        case 'stem': return { stem: stem.getValue() };
        case 'cake': return { cake: cake.getValue() };
        case 'chocolate':
        case 'teddy': return { productId: items[mode()].getValue() };
        default: return {};
      }
    },
    preset,
    emptyCustom: () => mode() === 'custom' && custom.count() === 0,
    focusCustom: () => custom.firstAdd().focus()
  };
}
