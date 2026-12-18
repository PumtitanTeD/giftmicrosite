/* envelope.js — ซองจดหมายประกอบจากชั้นภาพจริง (assets/envelopes/, assets/seals/)
 *
 * ชั้น (z) จากล่างขึ้นบน: back → flap-open → letter/plate → front → flap-closed → seal
 * ทุกชั้นของซองใช้ canvas เดียวกัน (GEOMETRY.envelope.canvas) จึงวางซ้อนเต็มกรอบได้ตรงกันโดยไม่มีขอบเหลื่อม
 * พิกัดทั้งหมด (แกนพับฝา ตราผนึก ตำแหน่งจดหมาย) คำนวณจาก src/content/asset-geometry.js แล้วส่งให้ CSS เป็น custom property
 * (styles/envelope.css ไม่มีตัวเลขพิกัดซ้ำ)
 *
 * - buildEnvelopeArt(part, { full }): ตัวซอง — full = ครบ 6 ชั้นสำหรับหน้าผู้รับ / ไม่ full = ซองปิด 4 ชั้น (ตัวอย่างในตัวเลือก)
 * - buildEnvelope(part, names): ซอง + ป้าย "ถึง/จาก" + คำใบ้ = ปุ่มเดียว สำหรับหน้าผู้รับ
 * - decodeEnvelope(art): ถอดรหัสทุกชั้นก่อนให้แตะได้ — reject ถ้าชั้นไหนโหลดไม่ได้ (หน้าผู้รับจะใช้กล่องแทน)
 */
import { GEOMETRY } from '../../content/asset-geometry.js';
import { getPart } from '../../core/parts.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';

const G = GEOMETRY.envelope;
const [W, H] = G.canvas;
const [SHEET_W, SHEET_H] = GEOMETRY.sheet.canvas;
const pct = (value, total) => (value / total * 100).toFixed(4) + '%';

/** ค่าพิกัดทั้งหมดของซองในรูป custom property (เป็น % ของกรอบซอง) */
function geometryVars() {
  const [sealX, sealY] = G.seal.center;
  const half = G.seal.size / 2;
  const letterW = G.letter.x1 - G.letter.x0;
  const letterH = letterW * SHEET_H / SHEET_W;           // ความสูงจดหมาย ในหน่วยของซอง
  return {
    '--env-ratio': `${W} / ${H}`,
    '--env-hinge-y': pct(G.body.y0, H),                  // แกนพับฝา = ขอบบนของตัวซอง
    '--env-seal-x': pct(sealX - half, W),
    '--env-seal-y': pct(sealY - half, H),
    '--env-seal-w': pct(G.seal.size, W),
    '--env-clip-h': pct(G.body.y1, H),                    // จดหมายส่วนที่ต่ำกว่าก้นซองถูกตัด
    '--env-letter-x': pct(G.letter.x0, W),
    '--env-letter-y': pct(G.letter.y0, H),
    '--env-letter-w': pct(letterW, W),
    '--env-letter-rise': '-' + pct(G.letter.y0 - G.letter.outY0, letterH) // translateY % = เทียบกับความสูงจดหมายเอง
  };
}

const layer = (src, cls, width, height, lazy) => /** @type {HTMLImageElement} */ (el('img', {
  class: 'env-layer ' + cls, src, alt: '', width, height, decoding: 'async', loading: lazy ? 'lazy' : null
}));

/**
 * @param {import('../../content/catalog.js').EnvelopePart} part
 * @param {{ full?: boolean }} [options]
 * @returns {{ root: HTMLElement, sheet: HTMLImageElement | null, images: HTMLImageElement[] }}
 */
export function buildEnvelopeArt(part, { full = false } = {}) {
  const seal = getPart('seal', part.seal);
  const lazy = !full; // ตัวเลือก: โหลดเมื่อเลื่อนมาถึง / หน้าผู้รับ: โหลดทันที (ถอดรหัสก่อนให้แตะ)
  const back = layer(part.back, 'env-back', W, H, lazy);
  const flapOpen = full ? layer(part.flapOpen, 'env-flap-open', W, H, false) : null;
  const sheet = full ? layer(part.sheet, 'env-sheet', SHEET_W, SHEET_H, false) : null;
  const front = layer(part.front, 'env-front', W, H, lazy);
  const flapClosed = layer(part.flapClosed, 'env-flap-closed', W, H, lazy);
  const sealImg = seal ? layer(seal.image, 'env-seal', seal.width, seal.height, lazy) : null;
  const root = el('span', { class: 'env-art', 'data-envelope': part.id, 'aria-hidden': 'true' }, [
    back,
    flapOpen,
    sheet ? el('span', { class: 'env-clip' }, [sheet]) : null,
    front,
    flapClosed,
    sealImg
  ]);
  for (const [name, value] of Object.entries(geometryVars())) root.style.setProperty(name, value); // CSP: ผ่าน CSSOM
  return { root, sheet, images: [back, flapOpen, sheet, front, flapClosed, sealImg].filter(Boolean) };
}

/**
 * ซองปิด + ป้าย = ปุ่มเดียว (หน้าผู้รับ)
 * @param {import('../../content/catalog.js').EnvelopePart} part
 * @param {{ recipientName: string, senderName: string }} names
 */
export function buildEnvelope(part, { recipientName, senderName }) {
  const art = buildEnvelopeArt(part, { full: true });
  const root = /** @type {HTMLButtonElement} */ (el('button', {
    type: 'button',
    class: 'env-btn',
    'aria-label': t('envelope.buttonLabel', { to: recipientName, from: senderName })
  }, [
    el('span', { class: 'env-float' }, [art.root]),
    el('span', { class: 'gift-box-label' }, [
      el('span', { class: 'gift-box-to', text: t('unwrap.to', { to: recipientName }) }),
      el('span', { class: 'gift-box-from', text: t('unwrap.from', { from: senderName }) }),
      el('span', { class: 'gift-box-hint', text: t('envelope.hint') })
    ])
  ]));
  return { root, art: art.root, sheet: /** @type {HTMLImageElement} */ (art.sheet), images: art.images };
}

/**
 * ถอดรหัสทุกชั้น — reject ถ้าชั้นใดโหลดไม่ได้
 * @param {{ images: HTMLImageElement[] }} envelope
 */
export function decodeEnvelope(envelope) {
  return Promise.all(envelope.images.map((image) => image.decode()));
}
