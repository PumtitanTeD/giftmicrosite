/* views/receive.js — หน้าผู้รับจากลิงก์ลับ #/g/<token> (D4) — ไม่ต้องเข้าสู่ระบบ
 *
 * ลำดับ:
 *   1. token ผิดรูปแบบ / ไม่มี cloud ของ environment นี้ → "ลิงก์นี้เปิดไม่ได้…" (ไม่ส่งอะไรออกไป)
 *   2. mount → open-gift แบบ peek (ไม่นับว่าเปิด) → ชื่อผู้รับ/ผู้ส่ง ธีม การห่อ → กล่องหรือซองปิด
 *      ยังไม่ถึงเวลา (server ตัดสิน) → หน้าล็อก นับถอยหลังด้วยเวลา server (Date.now() + offset จาก serverNow)
 *      นับถึง 0 → ถาม server ใหม่ (peek) — ยังล็อก (นาฬิกาเครื่องเร็ว/ช้า) = นับต่อ / ปลดล็อกแล้ว = กล่องพร้อมแตะ + ประกาย
 *   3. แตะกล่อง → open-gift แบบเต็ม (นับว่าเปิด) → โหลดรูปจาก signed URL เป็น Blob (โหลดไม่ได้ = ขอ URL ใหม่ 1 ครั้ง แล้วจึง error)
 *      → ขั้นแกะเดิมทุกอย่าง (views/view.js createUnwrap: ของขวัญหลัก ของเสริม อัลบั้ม หลายหน้า เสียง) โดยแกะทันทีที่พร้อม
 *   4. ตอบขอบคุณส่งจริง (send-reply) / ท้ายหน้า "อยากส่งของขวัญแบบนี้บ้างไหม" + "สร้างของขวัญ" (ไปหน้าแรก — main.js โหลดแอปเต็มใหม่)
 * - ไม่มี topbar ของแอป ไม่มีแถบตัวอย่าง (ข้ามเวลาไม่ได้) / ไม่เก็บอะไรของผู้รับลง IndexedDB หรือ localStorage (main.js โหมดผู้รับ)
 * - error: 404 ทุกกรณี (หมดอายุ / ปิด / ไม่มี) = ข้อความเดียว ไม่บอกว่ากรณีไหน / เครือข่าย = "เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง" + "ลองใหม่"
 * - token ไม่ถูก log และไม่อยู่ใน DOM / ชื่อหน้า = "มีของขวัญถึงคุณ 🎁" ทุกสถานะ (router + main.js)
 */
import { DEFAULT_THEME, MOTION, SCHEDULE } from '../../config.js';
import { MUSIC_TRACKS } from '../../content/audio.js';
import { musicTrackFor } from '../../core/audio.js';
import { AppError, ErrorCode, isAppError } from '../../core/errors.js';
import { BlockType, normalizeGift } from '../../core/gift.js';
import { peekGift } from '../../core/share.js';
import { isShareToken } from '../../core/share-token.js';
import { getTheme } from '../../core/themes.js';
import { t } from '../../i18n/th.js';
import { buildLoading } from '../components/panels.js';
import { createScope, el } from '../dom.js';
import { runEffects } from '../effects/index.js';
import { errorText } from '../format.js';
import { Href } from '../router.js';
import { buildClosed, celebrateUnlock, createUnwrap, prefersReducedMotion, prepareGift, setupSound, showLocked } from './view.js';

const VIEW_BODY_CLASS = 'is-view'; // ซ่อน topbar ของแอป (เหมือนหน้าตัวอย่าง)

/** ลิงก์ไม่มี / หมดอายุ / ถูกปิด — ข้อความเดียวทุกกรณี */
function buildLinkError() {
  return el('section', { class: 'panel receive-panel' }, [
    el('h1', { class: 'receive-panel-title', text: t('receive.notFound') }),
    el('a', { href: Href.home, class: 'btn btn-primary', text: t('receive.home') })
  ]);
}

/** เชื่อมต่อไม่ได้ + ลองใหม่ */
function buildRetry(err, scope, onRetry) {
  const retry = el('button', { type: 'button', class: 'btn btn-primary', text: t('common.retry') });
  scope.on(retry, 'click', onRetry);
  return el('section', { class: 'panel receive-panel', role: 'alert' }, [
    el('h1', { class: 'receive-panel-title', text: errorText(err) }),
    retry
  ]);
}

/**
 * @param {Object} deps
 * @param {null | ReturnType<typeof import('../../services/cloud/receiver.js').createReceiverApi>} deps.api null = hostname นี้ไม่มี cloud
 * @param {any} [deps.audio] services/audio.js (ค่าเปิดเสียงไม่จำลงเครื่อง — main.js)
 * @returns {import('../router.js').View}
 */
export function createReceiveView({ api, audio = null }) {
  let scope = null;
  let container = null;
  let token = '';

  function restart() {
    if (scope) scope.dispose();
    scope = createScope();
    start(scope);
  }

  /** 404 → ลิงก์เปิดไม่ได้ / อย่างอื่น → ลองใหม่ (เริ่มใหม่ตั้งแต่ peek) */
  function fail(err, view) {
    if (view.disposed) return;
    const error = isAppError(err) ? err : new AppError(ErrorCode.CloudOffline, { cause: err });
    container.replaceChildren(isAppError(error, ErrorCode.LinkNotFound) ? buildLinkError() : buildRetry(error, view, restart));
    const action = container.querySelector('a, button');
    if (action) action.focus();
  }

  async function start(view) {
    document.body.classList.add(VIEW_BODY_CLASS);
    view.onDispose(() => document.body.classList.remove(VIEW_BODY_CLASS));
    if (!api || !isShareToken(token)) { // รูปแบบผิด = ไม่ถาม server (เหมือน 404 ทุกอย่าง)
      container.replaceChildren(buildLinkError());
      return;
    }
    const cancelLoading = view.timeout(() => container.replaceChildren(buildLoading(DEFAULT_THEME)), MOTION.loadingDelayMs);
    let peek;
    try {
      peek = await api.open(token, { peek: true });
    } catch (err) {
      cancelLoading();
      fail(err, view);
      return;
    }
    cancelLoading();
    if (view.disposed) return;
    const sound = setupSound(audio, container, peekGift(peek).theme, view);
    await present(peek, view, sound);
  }

  /**
   * หน้าล็อก (ถ้ายังไม่ถึงเวลา) → กล่อง/ซองปิดที่แตะได้
   * @param {import('../../core/share.js').PeekResult & { clockOffset: number }} peek
   */
  async function present(peek, view, sound) {
    let fromLock = false;
    while (peek.locked && peek.openAt) {
      const offset = peek.clockOffset || 0;
      const now = () => Date.now() + offset;
      // server ยังบอกว่าล็อก แต่นาฬิกาที่คำนวณได้ถึงเวลาแล้ว (ค่าคลาดของ offset) → นับอย่างน้อย 1 tick ก่อนถามใหม่ ไม่ถามรัว
      const openAt = Math.max(Date.parse(peek.openAt), now() + SCHEDULE.tickMs);
      const unlocked = await showLocked(container, peekGift(peek), openAt, view, sound, { now });
      if (!unlocked || view.disposed) return;
      fromLock = true;
      try {
        peek = await api.open(token, { peek: true });
      } catch (err) {
        fail(err, view);
        return;
      }
      if (view.disposed) return;
    }

    const gift = peekGift(peek);
    const closed = await buildClosed(gift, view);
    if (!closed) return;
    const stage = el('article', { class: 'gift-view', 'data-theme': gift.theme, 'data-state': 'closed' }, [closed.root, ...(sound ? [sound.chip()] : [])]);
    container.replaceChildren(...(sound ? [sound.corner] : []), stage);
    const stopAmbient = runEffects(getTheme(gift.theme).ambient || [], stage, { reducedMotion: prefersReducedMotion() });
    view.onDispose(stopAmbient);
    if (fromLock) celebrateUnlock(stage, view);
    closed.root.focus({ preventScroll: true });

    let busy = false;
    view.on(closed.root, 'click', async () => {
      if (busy) return;
      busy = true;
      closed.root.setAttribute('aria-busy', 'true');
      const hint = closed.root.querySelector('.gift-box-hint');
      if (hint) hint.textContent = t('gift.loading');
      try {
        const full = await api.open(token);
        if (view.disposed) return;
        if (full.locked) { // ผู้ส่งเลื่อนเวลาเปิดไปอนาคตระหว่างนี้ (ก่อนผู้รับเคยเปิด) — server ตัดสิน
          stopAmbient();
          await present(full, view, sound);
          return;
        }
        await unwrapFull(full, view, sound, stopAmbient);
      } catch (err) {
        fail(err, view);
      }
    });
  }

  /** รูปของ block photo จาก signed URL → object URL (revoke ตอน unmount) — โหลดไม่ได้ = ขอ URL ใหม่ 1 ครั้ง */
  async function loadPhotos(gift, assets, view) {
    /** @type {Map<string, string>} */
    const urls = new Map();
    /** @type {Map<string, { width: number, height: number }>} */
    const sizes = new Map();
    view.onDispose(() => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    });
    const wanted = [...new Set(gift.blocks.filter((block) => block.type === BlockType.Photo).map((block) => block.assetId))];
    const fetchAll = async (ids, signed) => {
      const failed = [];
      for (const id of ids) {
        const entry = signed && signed[id];
        if (!entry || typeof entry.url !== 'string') continue; // ไม่มีบน server → แสดงแบบไม่มีรูป (เหมือนรูปหายในเครื่อง)
        try {
          const blob = await api.image(entry.url);
          if (view.disposed) return [];
          urls.set(id, URL.createObjectURL(blob));
          if (entry.width > 0 && entry.height > 0) sizes.set(id, { width: entry.width, height: entry.height });
        } catch {
          failed.push(id);
        }
      }
      return failed;
    };
    let failed = await fetchAll(wanted, assets);
    if (failed.length && !view.disposed) {
      const again = await api.open(token); // signed URL ใหม่ (เช่น ของเดิมหมดอายุ)
      if (again.locked) throw new AppError(ErrorCode.CloudFailed);
      failed = await fetchAll(failed, again.assets);
      if (failed.length) throw new AppError(ErrorCode.CloudOffline, { details: { reason: 'images' } });
    }
    return { urls, sizes };
  }

  async function unwrapFull(full, view, sound, stopPeekAmbient) {
    const gift = normalizeGift(structuredClone(full.gift));
    if (!gift) throw new AppError(ErrorCode.LinkNotFound); // อ่านไม่ได้ (เช่น schema ใหม่กว่าเว็บนี้) — แสดงแบบลิงก์เปิดไม่ได้
    const { urls, sizes } = await loadPhotos(gift, full.assets, view);
    if (view.disposed) return;
    const prepared = await prepareGift(gift, view, { urls, sizes });
    if (!prepared) return;

    const footer = el('div', { class: 'receive-footer' }, [
      el('p', { class: 'receive-footer-text', text: t('receive.cta') }),
      el('a', { href: Href.home, class: 'btn btn-secondary btn-sm receive-footer-action', text: t('receive.create') })
    ]);
    const track = musicTrackFor(gift);
    const unwrap = createUnwrap(gift, prepared.content, view, prepared.envelope, {
      closedExtras: sound ? [sound.chip()] : [],
      reply: { enabled: true, onSend: ({ reaction, text }) => api.reply(token, reaction, text) },
      footer,
      onOpened: () => { if (audio && track) audio.startMusic(MUSIC_TRACKS[track].src); },
      onClosed: () => { if (audio) audio.stopMusic(); }
    });
    stopPeekAmbient(); // ambient ของ createUnwrap เริ่มเอง
    container.replaceChildren(...(sound ? [sound.corner] : []), unwrap.view);
    unwrap.open(); // ผู้รับแตะกล่องไปแล้ว — แกะทันที (กล่องของขั้นแกะหน้าตาเดียวกับกล่องที่แตะ)
  }

  return {
    mount(target, params) {
      container = target;
      token = typeof params.token === 'string' ? params.token : '';
      scope = createScope();
      start(scope);
    },
    unmount() {
      if (scope) scope.dispose();
      scope = null;
    }
  };
}
