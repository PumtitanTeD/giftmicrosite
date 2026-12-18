/* schedule-picker.js — ส่วน "ตั้งเวลาเปิด" ของหน้าสร้าง/แก้ไข (S22) ต่อจากการห่อ ก่อนธีม
 * - สวิตช์ "ตั้งเวลา" (checkbox role=switch ปิดเป็นค่าเริ่มต้น) → เปิดแล้วมี chip: พรุ่งนี้ 00:00 / พรุ่งนี้ 08:00 /
 *   [วันเทศกาล 00:00 — เมื่อมาจากชุดเทศกาล] / กำหนดเอง (input type=date + type=time แบบ native)
 * - "พรุ่งนี้" คิดจากเวลาตอนบันทึก (ไม่ใช่ตอนเปิดหน้า) / เวลาทั้งหมดเป็นเวลาเครื่องของผู้สร้าง → openAt พร้อม offset + tz
 * - บรรทัดสรุป "เปิดได้ {วันที่} เวลา {เวลา} น. (เวลาตามเครื่องของคุณ)" (live region)
 * - หน้าแก้ไข: ค่าเดิม = เปิดสวิตช์ + "กำหนดเอง" ตามเวลาเดิม — ยังไม่แตะส่วนนี้ = คืนค่าเดิมทุกตัวอักษร
 *   (เวลาเดิมที่ผ่านไปแล้วจึงบันทึกซ้ำได้ — validateGift ยกเว้นค่าที่เหมือน record เดิม)
 * getValue(): null = ไม่ตั้งเวลา / { openAt, tz } — กำหนดเองแต่ยังไม่ครบ = openAt '' (validate แจ้ง invalid)
 * - locked (D4): ปลดล็อกแล้ว (ถึงเวลาเปิด หรือผู้รับเปิดลิงก์แล้ว — core/share.js scheduleEditable) → ทั้งส่วนกดไม่ได้
 *   + "ปลดล็อกแล้ว แก้เวลาไม่ได้" / getValue() คืนค่าเดิมทุกตัวอักษร (DB ห้ามตั้งให้ล็อกกลับ — schedule/passed)
 */
import { SCHEDULE } from '../../config.js';
import { nextAnnual, toOffsetIso, tomorrowAt } from '../../core/schedule.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { formatDate, formatDayMonth, formatTime } from '../format.js';

let pickerCount = 0;
const CUSTOM = 'custom';
const pad = (n) => String(n).padStart(2, '0');
const dateValue = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const timeValue = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** timezone ของเครื่องผู้สร้าง */
function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * @param {{ scope: ReturnType<typeof import('../dom.js').createScope>, initial?: { openAt: string, tz: string } | null, now?: () => Date, locked?: boolean }} config
 * @returns {{ root: HTMLElement, getValue(): { openAt: string, tz: string } | null, setFestival(festival: { openOn: readonly [number, number] }): void, showError(message: string): void, focus(): void }}
 */
export function buildSchedulePicker({ scope, initial = null, now = () => new Date(), locked = false }) {
  const uid = ++pickerCount;
  const initialAt = initial ? new Date(Date.parse(initial.openAt)) : null;
  let touched = false;
  /** @type {[number, number] | null} */
  let festivalDay = null;

  const toggle = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', role: 'switch', class: 'schedule-switch-input', checked: !!initial }));
  const switchLabel = el('label', { class: 'schedule-switch' }, [toggle, el('span', { class: 'schedule-switch-track', 'aria-hidden': 'true' }), el('span', { text: t('create.scheduleToggle') })]);

  const radio = (value) => /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name: 'schedule-when-' + uid, value, class: 'visually-hidden' }));
  const chip = (input, text) => el('label', { class: 'template-chip schedule-chip', 'data-when': input.value }, [input, el('span', { text })]);
  const midnight = radio('tomorrow-0');
  const morning = radio('tomorrow-8');
  const festival = radio('festival');
  const custom = radio(CUSTOM);
  const festivalText = el('span');
  const festivalChip = el('label', { class: 'template-chip schedule-chip', 'data-when': 'festival', hidden: true }, [festival, festivalText]);
  const chips = el('div', { class: 'template-occasions schedule-chips', role: 'radiogroup', 'aria-label': t('create.scheduleWhen') }, [
    chip(midnight, t('create.scheduleTomorrowMidnight')),
    chip(morning, t('create.scheduleTomorrowMorning')),
    festivalChip,
    chip(custom, t('create.scheduleCustom'))
  ]);
  (initial ? custom : midnight).checked = true;

  const dateInput = /** @type {HTMLInputElement} */ (el('input', { type: 'date', id: `schedule-date-${uid}`, class: 'schedule-input' }));
  const timeInput = /** @type {HTMLInputElement} */ (el('input', { type: 'time', id: `schedule-time-${uid}`, class: 'schedule-input' }));
  const customBox = el('div', { class: 'schedule-custom' }, [
    el('div', { class: 'field' }, [el('label', { for: dateInput.id, text: t('create.scheduleDate') }), dateInput]),
    el('div', { class: 'field' }, [el('label', { for: timeInput.id, text: t('create.scheduleTime') }), timeInput])
  ]);
  const start = initialAt || tomorrowAt(now(), 8);
  dateInput.value = dateValue(start);
  timeInput.value = timeValue(start);

  const summary = el('p', { class: 'schedule-summary small', 'aria-live': 'polite' });
  const error = el('p', { class: 'field-error schedule-error', role: 'alert', hidden: true });
  const options = el('div', { class: 'schedule-options' }, [chips, customBox, summary, error]);

  const hintId = 'schedule-hint-' + uid;
  const root = el('fieldset', { class: 'choice-group schedule-picker', 'aria-describedby': hintId, disabled: locked }, [
    el('legend', { text: t('create.schedule') }),
    el('p', { id: hintId, class: 'choice-hint muted small', text: t(locked ? 'create.scheduleLocked' : 'create.scheduleHint') }),
    switchLabel,
    options
  ]);

  const selected = () => [midnight, morning, festival, custom].find((input) => input.checked) || midnight;

  /** เวลาเปิดของตัวเลือกปัจจุบัน (Date) — null = กำหนดเองแต่ยังไม่ครบ */
  function target() {
    const value = selected().value;
    if (value === 'tomorrow-0') return tomorrowAt(now(), 0);
    if (value === 'tomorrow-8') return tomorrowAt(now(), 8);
    if (value === 'festival' && festivalDay) return nextAnnual(now(), festivalDay[0], festivalDay[1]);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput.value);
    const time = /^(\d{2}):(\d{2})$/.exec(timeInput.value);
    if (!match || !time) return null;
    const at = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(time[1]), Number(time[2]), 0, 0);
    return Number.isNaN(at.getTime()) ? null : at;
  }

  function paint() {
    options.hidden = !toggle.checked;
    customBox.hidden = selected().value !== CUSTOM;
    const today = now();
    dateInput.min = dateValue(today);
    dateInput.max = dateValue(new Date(today.getFullYear(), today.getMonth(), today.getDate() + SCHEDULE.maxAheadDays));
    const at = toggle.checked ? target() : null;
    summary.hidden = !at;
    summary.textContent = at ? t('create.scheduleSummary', { date: formatDate(at.toISOString()), time: formatTime(at) }) : '';
  }

  const clearError = () => { error.hidden = true; };
  scope.on(root, 'change', () => { touched = true; clearError(); paint(); });
  scope.on(root, 'input', () => { touched = true; clearError(); paint(); });
  paint();

  return {
    root,
    getValue() {
      if (locked) return initial ? { ...initial } : null;
      if (!toggle.checked) return null;
      if (initial && !touched) return { ...initial }; // ยังไม่แตะ = ค่าเดิมทุกตัวอักษร
      const at = target();
      return { openAt: at ? toOffsetIso(at) : '', tz: localTimeZone() };
    },
    /** ชุดเทศกาล: เพิ่ม chip วันถัดไปที่จะถึงของเทศกาลนั้น (ไม่เปิดสวิตช์ให้) */
    setFestival({ openOn }) {
      festivalDay = [openOn[0], openOn[1]];
      festivalText.textContent = t('create.scheduleFestival', { date: formatDayMonth(nextAnnual(now(), openOn[0], openOn[1])) });
      festivalChip.hidden = false;
      paint();
    },
    showError(message) {
      error.textContent = message;
      error.hidden = false;
    },
    focus() {
      (selected().value === CUSTOM ? dateInput : selected()).focus();
    }
  };
}
