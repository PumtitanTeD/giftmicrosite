/* packaging-picker.js — ส่วน "การห่อ" ในหน้าสร้าง: กล่องของขวัญ (ค่าเริ่มต้น) / ซองจดหมาย
 *
 * - legend "เลือกการห่อ" + การ์ดใหญ่ 2 ใบ (radio) — ตัวอย่าง: กล่องแบบนิ่ง / ซองปิดแบบแรกในแคตตาล็อก
 * - เลือกซอง → แสดงกลุ่ม "เลือกแบบซอง" 3 คอลัมน์ แบ่งหัวข้อ "กระดาษ" / "แผ่นอะคริลิก" / "เทศกาล" (S18) (radio กลุ่มเดียว)
 *   ตัวอย่างในการ์ด = ซองปิดประกอบจากชั้นจริง (components/envelope.js) ไม่มีไฟล์ภาพย่อแยก
 *   สร้าง grid ซองครั้งแรกที่เลือก "ซองจดหมาย" (ไม่โหลดภาพซองถ้าไม่ได้ใช้)
 * - initial (S16 หน้าแก้ไข): packaging เดิม (ผ่าน packagingOf) — ซองที่ไม่มีในแคตตาล็อก = กล่อง
 * - keep (S17): ค่าเดิมที่ระบบไม่รู้จัก → ยังไม่เลือกทั้งกล่องและซอง + แถบแจ้ง "จะเก็บไว้เหมือนเดิม" จนกว่าผู้ใช้จะเลือกเอง
 * - getValue(): ค่าจาก helper ของ core เท่านั้น — BOX_PACKAGING หรือ envelopePackaging(id)
 */
import { partsOf } from '../../core/parts.js';
import { BOX_PACKAGING, envelopePackaging } from '../../core/gift.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { envelopeName, envelopeNameParts } from '../format.js';
import { buildChoiceGroup } from './choice-cards.js';
import { buildEnvelopeArt } from './envelope.js';
import { buildGiftBoxArt } from './gift-box.js';

const BOX = 'box';
const ENVELOPE = 'envelope';
const MATERIAL_SECTIONS = [
  { id: 'paper', key: 'create.envelopePaper' },
  { id: 'acrylic', key: 'create.envelopeAcrylic' },
  { id: 'seasonal', key: 'create.envelopeSeasonal' } // S18
];

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {string} [config.name]
 * @param {import('../../core/gift.js').Packaging} [config.initial]
 * @param {boolean} [config.keep] คงค่าเดิมที่ระบบไม่รู้จัก (S17)
 * @returns {{ root: HTMLElement, getValue(): import('../../core/gift.js').Packaging, keeping(): boolean }}
 */
export function buildPackagingPicker({ scope, name = 'packaging', initial = BOX_PACKAGING, keep = false }) {
  const [firstEnvelope] = partsOf('envelope');
  const initialEnvelope = initial.type === ENVELOPE && partsOf('envelope').some((part) => part.id === initial.envelopeId) ? initial.envelopeId : null;
  const keepNotice = el('p', { class: 'keep-notice small', role: 'note', text: t('create.keepUnknown'), hidden: !keep });
  const type = buildChoiceGroup({
    name,
    legend: t('create.packaging'),
    header: keepNotice,
    className: 'packaging-picker',
    selected: initialEnvelope ? ENVELOPE : BOX,
    noneSelected: keep,
    options: [
      {
        value: BOX,
        title: t('create.packagingBox'),
        media: el('span', { class: 'choice-media theme-preview', 'data-theme': 'warm', 'aria-hidden': 'true' }, [buildGiftBoxArt({ mini: true }).root])
      },
      {
        value: ENVELOPE,
        title: t('create.packagingEnvelope'),
        media: el('span', { class: 'choice-media envelope-preview', 'aria-hidden': 'true' }, [buildEnvelopeArt(firstEnvelope).root])
      }
    ]
  });

  /** @type {ReturnType<typeof buildChoiceGroup> | null} */
  let envelopes = null;
  const slot = el('div', { class: 'envelope-slot', hidden: true });

  function ensureEnvelopes() {
    if (envelopes) return;
    envelopes = buildChoiceGroup({
      name: `${name}-envelope`,
      legend: t('create.envelopes'),
      className: 'envelope-picker',
      selected: initialEnvelope || firstEnvelope.id,
      sections: MATERIAL_SECTIONS.map((section) => ({ id: section.id, title: t(section.key) })),
      options: partsOf('envelope').map((part) => ({
        value: part.id,
        title: envelopeName(part.id),
        titleParts: envelopeNameParts(part.id),
        section: part.section || part.material, // ซองเทศกาลอยู่หัวข้อของตัวเอง (S18)
        media: el('span', { class: 'choice-media envelope-preview' }, [buildEnvelopeArt(part).root])
      }))
    });
    slot.appendChild(envelopes.root);
  }

  const update = () => {
    const isEnvelope = type.getValue() === ENVELOPE;
    if (isEnvelope) ensureEnvelopes();
    slot.hidden = !isEnvelope;
    keepNotice.hidden = type.getValue() !== null; // เลือกเองแล้ว = เลิกคงค่าเดิม
  };
  scope.on(type.root, 'change', update);
  update();

  return {
    root: el('div', { class: 'packaging-field' }, [type.root, slot]),
    keeping: () => type.getValue() === null,
    /** ตั้งค่าจากภายนอก (ชุดเทศกาล S18): ซองที่มีในตัวเลือก → ซองนั้น / อย่างอื่น → กล่อง */
    setValue(packaging) {
      if (packaging && packaging.type === ENVELOPE && partsOf('envelope').some((part) => part.id === packaging.envelopeId)) {
        type.select(ENVELOPE);
        ensureEnvelopes();
        envelopes.select(packaging.envelopeId);
      } else {
        type.select(BOX);
      }
      update();
    },
    getValue() {
      return type.getValue() === ENVELOPE && envelopes ? envelopePackaging(envelopes.getValue()) : BOX_PACKAGING;
    }
  };
}
