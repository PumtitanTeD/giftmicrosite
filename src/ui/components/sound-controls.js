/* sound-controls.js — ปุ่มเสียงของหน้าผู้รับ (S23)
 * - chip "เปิดเสียง" (aria-pressed = เสียงเปิดอยู่) ใต้กล่อง/ซองตอนยังปิด — ไอคอนลำโพงเป็น SVG (ตกแต่ง)
 * - ปุ่มมุมขวาบน (fixed) ตลอดเวลา: aria-label "เปิดเสียง" / "ปิดเสียง" ตามสิ่งที่จะเกิดเมื่อกด + ไอคอนลำโพง/ปิดเสียง
 * - ทั้งสองสลับค่าเดียวกันใน audio service (จำค่าต่อผู้ดู) และอัปเดตตามกันผ่าน subscribe
 * - การกดคือ user gesture: เปิดเสียง = สร้าง AudioContext ตอนนั้น (ไม่มีเสียงก่อนแตะครั้งแรก)
 */
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** ไอคอนลำโพง: on = มีคลื่นเสียง / off = มีกากบาท */
function speakerIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'sound-icon' })) svg.setAttribute(key, value);
  const path = (d, cls) => { const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); if (cls) p.setAttribute('class', cls); return p; };
  svg.append(
    path('M4 9v6h4l5 4V5L8 9H4z'),
    path('M16.5 8.5a5 5 0 0 1 0 7', 'sound-wave'),
    path('M19 6a8.5 8.5 0 0 1 0 12', 'sound-wave'),
    path('M17 9l5 6M22 9l-5 6', 'sound-mute')
  );
  return svg;
}

/**
 * @param {Object} config
 * @param {ReturnType<typeof import('../../services/audio.js').createAudioService>} config.audio
 * @param {ReturnType<typeof import('../dom.js').createScope>} config.scope
 * @param {string} config.theme data-theme ของปุ่มมุม (อยู่นอก .gift-view จึงต้องมี token ของธีมเอง)
 * @returns {{ chip(): HTMLElement, corner: HTMLElement }}
 */
export function buildSoundControls({ audio, scope, theme }) {
  const chips = new Set();
  const corner = el('button', { type: 'button', class: 'sound-toggle', 'data-theme': theme }, [speakerIcon()]);

  function paint(on) {
    corner.setAttribute('aria-label', t(on ? 'sound.off' : 'sound.on'));
    corner.classList.toggle('is-on', on);
    for (const chip of chips) {
      chip.setAttribute('aria-pressed', String(on));
      chip.classList.toggle('is-on', on);
    }
  }
  const toggle = () => audio.setEnabled(!audio.enabled);
  scope.on(corner, 'click', toggle);
  const unsubscribe = audio.subscribe(paint);
  scope.onDispose(unsubscribe);

  return {
    corner,
    /** chip ใหม่ (กล่องปิด / หน้าล็อก) — ผูกกับค่าเดียวกัน */
    chip() {
      const chip = el('button', { type: 'button', class: 'sound-chip', 'aria-pressed': String(audio.enabled) }, [speakerIcon(), el('span', { text: t('sound.on') })]);
      chips.add(chip);
      scope.on(chip, 'click', toggle);
      paint(audio.enabled);
      return chip;
    },
    refresh: () => paint(audio.enabled)
  };
}
