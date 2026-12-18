/* signature-pad.js — แผ่นเซ็นลายมือในหน้าสร้าง/แก้ไข (S21) ใต้ช่อง "จากใคร"
 * - canvas อัตราส่วน 5:2 กว้างเต็มฟอร์ม (CSS) / ความละเอียดตาม devicePixelRatio — วาดใหม่เมื่อขนาดเปลี่ยน (ResizeObserver)
 * - pointer events (นิ้ว ปากกา เมาส์ ตัวเดียวกัน) + setPointerCapture / touch-action: none เฉพาะบนแผ่น → หน้ายังเลื่อนได้นอกแผ่น
 * - พิกัดเก็บแบบ normalize 0–1000 × 0–400 (core/signature.js) จบเส้นแล้วลดจุด (RDP) / เพดานจุดรวมและจำนวนเส้น:
 *   ถึงเพดาน → หยุดรับเส้นใหม่ + "ลายเซ็นยาวเกินไป ลองเซ็นให้สั้นลง" (ย้อนเส้น / ล้าง แล้วเซ็นต่อได้)
 * - ปุ่ม "ย้อนเส้น" (เอาเส้นล่าสุดออก) และ "ล้าง" — ไม่มีเส้น = aria-disabled
 * - หน้าแก้ไข: initial = เส้นเดิม
 * getValue() คืนเส้น (number[][]) หรือ null เมื่อไม่ได้เซ็น (รูปแบบ input.signature ของ createGift)
 */
import { SIGNATURE } from '../../config.js';
import { addStroke, bezierSegments, isSignatureFull, toSignatureSpace } from '../../core/signature.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

let padCount = 0;

/**
 * @param {{ scope: ReturnType<typeof import('../dom.js').createScope>, initial?: readonly (readonly number[])[] | null }} config
 * @returns {{ root: HTMLElement, getValue(): number[][] | null }}
 */
export function buildSignaturePad({ scope, initial = null }) {
  const uid = ++padCount;
  /** @type {number[][]} */
  let strokes = Array.isArray(initial) ? initial.map((stroke) => [...stroke]) : [];
  /** @type {{ id: number, points: number[] } | null} */
  let drawing = null;

  const canvas = /** @type {HTMLCanvasElement} */ (el('canvas', { class: 'signature-canvas', role: 'img', 'aria-label': t('create.signaturePad') }));
  const undo = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: t('create.signatureUndo') });
  const clear = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: t('create.signatureClear') });
  const warning = el('p', { class: 'field-error signature-warning', role: 'alert', hidden: true, text: t('create.signatureTooLong') });
  const hintId = 'signature-hint-' + uid;
  const titleId = 'signature-title-' + uid;
  const root = el('div', { class: 'field signature-field', role: 'group', 'aria-labelledby': titleId, 'aria-describedby': hintId }, [
    el('p', { id: titleId, class: 'signature-title', text: t('create.signature') }),
    el('p', { id: hintId, class: 'muted small signature-hint', text: t('create.signatureHint') }),
    el('div', { class: 'signature-pad' }, [canvas]),
    el('div', { class: 'signature-actions' }, [undo, clear]),
    warning
  ]);

  const ctx = canvas.getContext('2d');
  let scale = 1; // px ของ canvas ต่อหน่วยพิกัด

  function ink() {
    return getComputedStyle(canvas).color || '#000';
  }

  /** smooth = เส้นที่เก็บแล้ว (ลดจุดแล้ว) วาดเป็นเส้นโค้งแบบเดียวกับหน้าผู้รับ (S22) / เส้นที่กำลังลาก = ตามจุดดิบ */
  function strokePath(points, smooth) {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0] * scale, points[1] * scale);
    if (points.length === 2) ctx.lineTo(points[0] * scale + 0.01, points[1] * scale); // จุดเดียว: หัวเส้นกลมทำให้เห็นเป็นจุด
    else if (smooth) {
      for (const { c1, c2, to } of bezierSegments(points)) ctx.bezierCurveTo(c1[0] * scale, c1[1] * scale, c2[0] * scale, c2[1] * scale, to[0] * scale, to[1] * scale);
    } else {
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i] * scale, points[i + 1] * scale);
    }
    ctx.stroke();
  }

  function redraw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink();
    ctx.lineWidth = SIGNATURE.stroke * scale;
    for (const stroke of strokes) strokePath(stroke, true);
    if (drawing) strokePath(drawing.points, false);
  }

  function paint() {
    const empty = strokes.length === 0;
    undo.setAttribute('aria-disabled', String(empty));
    clear.setAttribute('aria-disabled', String(empty));
    warning.hidden = !isSignatureFull(strokes);
  }

  /** ขนาดจริงของแผ่น × DPR → ขนาด canvas (วาดใหม่ทั้งหมด) */
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    scale = canvas.width / SIGNATURE.width;
    redraw();
  }

  const point = (event) => {
    const rect = canvas.getBoundingClientRect();
    return toSignatureSpace(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
  };

  scope.on(canvas, 'pointerdown', (event) => {
    if (drawing || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault(); // ไม่เลือกข้อความ / ไม่เลื่อนหน้า
    if (isSignatureFull(strokes)) { warning.hidden = false; return; } // ถึงเพดาน: ไม่รับเส้นใหม่
    try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer จบไปแล้ว (แตะเร็วมาก) — วาดต่อได้โดยไม่ capture */ }
    drawing = { id: event.pointerId, points: point(event) };
    redraw();
  });
  scope.on(canvas, 'pointermove', (event) => {
    if (!drawing || event.pointerId !== drawing.id) return;
    const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
    for (const item of events.length ? events : [event]) drawing.points.push(...point(item));
    redraw();
  });
  const end = (event) => {
    if (!drawing || event.pointerId !== drawing.id) return;
    const { points } = drawing;
    drawing = null;
    strokes = addStroke(strokes, points).strokes;
    redraw();
    paint();
  };
  scope.on(canvas, 'pointerup', end);
  scope.on(canvas, 'pointercancel', end);

  scope.on(undo, 'click', () => {
    if (!strokes.length) return;
    strokes = strokes.slice(0, -1);
    redraw();
    paint();
  });
  scope.on(clear, 'click', () => {
    if (!strokes.length) return;
    strokes = [];
    redraw();
    paint();
  });

  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    scope.onDispose(() => observer.disconnect());
  }
  scope.timeout(resize, 0);
  paint();

  return {
    root,
    getValue: () => (strokes.length ? strokes.map((stroke) => [...stroke]) : null)
  };
}
